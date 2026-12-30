import { usePreferences } from './CRMPreferences';
import { OperationsHeader } from './OperationsHeader';
import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen, Plus, Trash2, Printer, X,
  Wallet, CreditCard, Building2, AlertCircle, CheckCircle,
  Edit3, Save, ArrowDownRight, FileText, Banknote, BarChart3,
  Eye, EyeOff, Store, Wrench, TrendingUp, TrendingDown, ShoppingBag, Coins,
  Tag, Percent, ChevronRight, ArrowLeftRight, Lightbulb, Package
} from 'lucide-react';
import { CRMOrder, PageType, InventoryItem, SPKJasa } from '../../types';
import {
  subscribeToJournalEntries,
  addJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  JournalEntryModel,
  getLocalJournalEntries,
  subscribeToInventory
} from '../../lib/firestoreService';

const uid = () => Math.random().toString(36).substring(2, 9);
const formatRp = (n: number) => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const formatDate = (d: string) => {
  try { return new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return d; }
};
const isoToday = () => new Date().toISOString().split('T')[0];

type SumberDana = 'kas_tangan' | 'bank_mandiri';
type KategoriJurnal = 'toko' | 'bengkel';
type EntryMode = 'pengeluaran' | 'transfer';

type JurnalEntry = JournalEntryModel;

interface ManualExpenseForm {
  mode: EntryMode;
  tanggal: string;
  keterangan: string;
  jumlah: string;
  sumber: SumberDana;
}

const SUMBER_OPTIONS: { value: SumberDana; label: string; noAkun: string }[] = [
  { value: 'kas_tangan',   label: 'Kas di Tangan', noAkun: '1-1120' },
  { value: 'bank_mandiri', label: 'Bank',          noAkun: '1-1210' },
];

export function getJasaMaterialSplit(j: SPKJasa, inventoryList: InventoryItem[] = []) {
  const key = (j.nama || '').trim().toLowerCase();
  const matched = inventoryList.find(
    inv => inv.name?.trim().toLowerCase() === key || (inv.skuCode && inv.skuCode.toLowerCase() === key)
  );
  const isPromo = Boolean(
    j.isPaketPromo ??
    matched?.isPaketPromo ??
    (j.nama || '').toUpperCase().includes('PROMO') ??
    (matched?.name || '').toUpperCase().includes('PROMO')
  );

  let porsiMaterial = 0;
  let porsiJasa = 0;

  if (isPromo) {
    if (j.porsiMaterial != null && j.porsiMaterial > 0) {
      porsiMaterial = j.porsiMaterial;
    } else if (matched?.porsiMaterial != null && matched.porsiMaterial > 0) {
      porsiMaterial = matched.porsiMaterial;
    } else {
      porsiMaterial = (j.harga === 119000 ? 27000 : Math.round(j.harga * 0.25));
    }

    if (j.porsiJasa != null && j.porsiJasa > 0) {
      porsiJasa = j.porsiJasa;
    } else if (matched?.porsiJasa != null && matched.porsiJasa > 0) {
      porsiJasa = matched.porsiJasa;
    } else {
      porsiJasa = Math.max(0, j.harga - porsiMaterial);
    }
  } else {
    porsiJasa = j.harga;
    porsiMaterial = 0;
  }

  // Pembagian murni Jasa (Bengkel) & Material (Toko), tidak ada margin
  const porsiBengkel = porsiJasa;

  return { isPromo, porsiMaterial, porsiBengkel, porsiJasa };
}

function generateDailyJurnal(
  orders: CRMOrder[],
  kategori: KategoriJurnal,
  manualDates: string[] = [],
  inventoryList: InventoryItem[] = []
): JurnalEntry[] {
  const dateSet = new Set<string>();
  dateSet.add(isoToday());

  for (const d of manualDates) {
    if (d) dateSet.add(d);
  }

  const dateMap: Record<string, CRMOrder[]> = {};
  for (const order of orders) {
    if (!order.totalPrice || order.totalPrice === 0) continue;
    if (order.status === 'cancelled') continue;
    const tgl = order.createdAt?.split('T')[0] || isoToday();
    if (!dateMap[tgl]) dateMap[tgl] = [];
    dateMap[tgl].push(order);
    dateSet.add(tgl);
  }

  const sortedDates = Array.from(dateSet).sort();
  const entries: JurnalEntry[] = [];

  for (const tgl of sortedDates) {
    const dayOrders = dateMap[tgl] || [];

    if (kategori === 'toko') {
      let totalSparepartCash = 0;
      let totalSparepartTF = 0;
      let totalMaterialPromoCash = 0;
      let totalMaterialPromoTF = 0;

      for (const ord of dayOrders) {
        const metode = ord.metodePembayaran || 'cash';

        // 1. Penjualan Sparepart Fisik
        const spareparts = ord.spareparts || [];
        const subTotalParts = spareparts.reduce((s, p) => s + (p.hargaSatuan * p.qty), 0);
        if (subTotalParts > 0) {
          if (metode === 'cash') totalSparepartCash += subTotalParts;
          else totalSparepartTF += subTotalParts;
        }

        // 2. Material dari Paket Jasa Masuk ke JURNAL TOKO
        const jasaList = ord.jasaList || [];
        for (const j of jasaList) {
          if (!j.nama || j.harga <= 0) continue;
          const { porsiMaterial } = getJasaMaterialSplit(j, inventoryList);
          if (porsiMaterial > 0) {
            if (metode === 'cash') totalMaterialPromoCash += porsiMaterial;
            else totalMaterialPromoTF += porsiMaterial;
          }
        }
      }

      const totalTokoCash = totalSparepartCash + totalMaterialPromoCash;
      const totalTokoTF = totalSparepartTF + totalMaterialPromoTF;

      // 1. Baris Paten Toko: Pendapatan Cash (Sparepart + Material)
      entries.push({
        id: 'auto-toko-cash-' + tgl,
        tanggal: tgl,
        ref: '',
        keterangan: totalMaterialPromoCash > 0 ? 'Pendapatan Cash (Sparepart & Material Paket)' : 'Pendapatan Cash',
        noAkunDebet: '1-1120',
        namaAkunDebet: 'Kas di Tangan',
        debet: totalTokoCash,
        noAkunKredit: '4-1001',
        namaAkunKredit: 'Penjualan Sparepart & Material',
        kredit: totalTokoCash,
        type: 'pendapatan_cash',
        kategoriJurnal: 'toko',
        isManual: false,
      });

      // 2. Baris Paten Toko: Pendapatan TF/Qris/EDC (Sparepart + Material)
      entries.push({
        id: 'auto-toko-tf-' + tgl,
        tanggal: tgl,
        ref: '',
        keterangan: totalMaterialPromoTF > 0 ? 'Pendapatan TF/Qris/EDC (Sparepart & Material Paket)' : 'Pendapatan TF/Qris/EDC',
        noAkunDebet: '1-1210',
        namaAkunDebet: 'Bank',
        debet: totalTokoTF,
        noAkunKredit: '4-1001',
        namaAkunKredit: 'Penjualan Sparepart & Material',
        kredit: totalTokoTF,
        type: 'pendapatan_tf',
        kategoriJurnal: 'toko',
        isManual: false,
      });

      // 3. Baris HPP (Sparepart + Material)
      const totalHPP = Math.round((totalTokoCash + totalTokoTF) * 0.7);
      if (totalHPP > 0) {
        entries.push({
          id: 'auto-toko-hpp-' + tgl,
          tanggal: tgl,
          ref: '',
          keterangan: 'Pengambilan sparepart & material TOKO DODY KEMRENYES',
          noAkunDebet: '5-1000',
          namaAkunDebet: 'Harga Pokok Penjualan (HPP)',
          debet: totalHPP,
          noAkunKredit: '1-1400',
          namaAkunKredit: 'Persediaan Barang Dagangan',
          kredit: totalHPP,
          type: 'hpp',
          kategoriJurnal: 'toko',
          isHPP: true,
          isManual: false,
        });
      }
    } else {
      // KATEGORI BENGKEL: Hanya porsi JASA murni & margin pengerjaan yang masuk
      let totalJasaCash = 0;
      let totalJasaTF = 0;

      for (const ord of dayOrders) {
        const jasaList = ord.jasaList || [];
        const metode = ord.metodePembayaran || 'cash';

        for (const j of jasaList) {
          if (!j.nama || j.harga <= 0) continue;
          const { porsiBengkel } = getJasaMaterialSplit(j, inventoryList);
          if (porsiBengkel > 0) {
            if (metode === 'cash') totalJasaCash += porsiBengkel;
            else totalJasaTF += porsiBengkel;
          }
        }
      }

      // 1. Baris Paten Bengkel: Pendapatan Cash Jasa Servis
      entries.push({
        id: 'auto-bengkel-cash-' + tgl,
        tanggal: tgl,
        ref: '',
        keterangan: 'Pendapatan Cash (Jasa Servis)',
        noAkunDebet: '1-1120',
        namaAkunDebet: 'Kas di Tangan',
        debet: totalJasaCash,
        noAkunKredit: '4-1002',
        namaAkunKredit: 'Pendapatan Jasa',
        kredit: totalJasaCash,
        type: 'pendapatan_cash',
        kategoriJurnal: 'bengkel',
        isManual: false,
      });

      // 2. Baris Paten Bengkel: Pendapatan TF/Qris/EDC Jasa Servis
      entries.push({
        id: 'auto-bengkel-tf-' + tgl,
        tanggal: tgl,
        ref: '',
        keterangan: 'Pendapatan TF/Qris/EDC (Jasa Servis)',
        noAkunDebet: '1-1210',
        namaAkunDebet: 'Bank',
        debet: totalJasaTF,
        noAkunKredit: '4-1002',
        namaAkunKredit: 'Pendapatan Jasa',
        kredit: totalJasaTF,
        type: 'pendapatan_tf',
        kategoriJurnal: 'bengkel',
        isManual: false,
      });
    }
  }

  return entries;
}

interface CRMJurnalProps {
  orders: CRMOrder[];
  activeTab?: KategoriJurnal;
  onNavigate: (page: PageType) => void;
}

export function CRMJurnal({ orders, activeTab: propTab = 'toko', onNavigate }: CRMJurnalProps) {
  const prefs = usePreferences();
  const [currentTab, setCurrentTab] = useState<KategoriJurnal>(propTab);

  useEffect(() => {
    if (propTab) setCurrentTab(propTab);
  }, [propTab]);

  const today = isoToday();
  const currentYear = new Date().getFullYear();
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const [selectedMonth, setSelectedMonth] = useState<string>(`${currentYear}-${currentMonth}`);

  const getMonthDateRange = (yearMonth: string) => {
    const [y, m] = yearMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      from: `${yearMonth}-01`,
      to: `${yearMonth}-${String(lastDay).padStart(2, '0')}`
    };
  };

  const initialRange = getMonthDateRange(`${currentYear}-${currentMonth}`);
  const [filterDateFrom, setFilterDateFrom] = useState<string>(initialRange.from);
  const [filterDateTo, setFilterDateTo] = useState<string>(initialRange.to);
  const [filterType, setFilterType] = useState<string>('semua');
  const [showHPP, setShowHPP] = useState(prefs.showCosts);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingManual, setEditingManual] = useState<JurnalEntry | null>(null);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [manualEntries, setManualEntries] = useState<JurnalEntry[]>(getLocalJournalEntries);
  const [showSummary, setShowSummary] = useState(prefs.summary);

  const handleMonthChange = (ym: string) => {
    setSelectedMonth(ym);
    if (ym) {
      const range = getMonthDateRange(ym);
      setFilterDateFrom(range.from);
      setFilterDateTo(range.to);
    }
  };

  const [form, setForm] = useState<ManualExpenseForm>({
    mode: 'pengeluaran',
    tanggal: today,
    keterangan: '',
    jumlah: '',
    sumber: 'kas_tangan'
  });

  useEffect(() => {
    const unsub = subscribeToJournalEntries((entries) => {
      setManualEntries(entries);
    });
    return () => unsub();
  }, []);

  const [inventoryList, setInventoryList] = useState<InventoryItem[]>([]);

  useEffect(() => {
    const unsub = subscribeToInventory((items) => {
      setInventoryList(items);
    });
    return () => unsub();
  }, []);

  const tabManualEntries = useMemo(() => {
    return manualEntries.filter(e => {
      const kat = e.kategoriJurnal || 'toko';
      return kat === currentTab;
    });
  }, [manualEntries, currentTab]);

  const autoEntries = useMemo(() => {
    const manualDates = tabManualEntries.map(e => e.tanggal);
    return generateDailyJurnal(orders, currentTab, manualDates, inventoryList);
  }, [orders, currentTab, tabManualEntries, inventoryList]);

  const combinedEntries = useMemo(() => {
    const all = [...autoEntries, ...tabManualEntries];
    return all.sort((a, b) => {
      const dt = a.tanggal.localeCompare(b.tanggal);
      if (dt !== 0) return dt;
      const getPriority = (e: JurnalEntry) => {
        if (e.type === 'pendapatan_cash') return 1;
        if (e.type === 'pendapatan_tf') return 2;
        if (e.isHPP) return 3;
        return 4;
      };
      const pA = getPriority(a);
      const pB = getPriority(b);
      if (pA !== pB) return pA - pB;
      return (a.id || '').localeCompare(b.id || '');
    });
  }, [autoEntries, tabManualEntries]);

  const prefixRef = currentTab === 'toko' ? 'JU-' : 'JB-';

  // Filter berdasarkan periode tanggal terpilih
  const rawFiltered = useMemo(() => combinedEntries.filter(e => {
    if (e.tanggal < filterDateFrom || e.tanggal > filterDateTo) return false;
    if (!showHPP && e.isHPP) return false;
    if (filterType === 'cash' && e.type !== 'pendapatan_cash') return false;
    if (filterType === 'tf' && e.type !== 'pendapatan_tf') return false;
    if (filterType === 'pengeluaran' && e.type !== 'manual_pengeluaran') return false;
    if (filterType === 'transfer' && e.type !== 'transfer_dana') return false;
    return true;
  }), [combinedEntries, filterDateFrom, filterDateTo, filterType, showHPP]);

  // Beri nomor Ref berurutan mulai dari 001 untuk periode ini
  const filtered = useMemo(() => {
    let c = 1;
    return rawFiltered.map(e => ({
      ...e,
      ref: prefixRef + String(c++).padStart(3, '0')
    }));
  }, [rawFiltered, prefixRef]);

  // ─── KALKULASI DETAIL KEUNTUNGAN TOKO (HARGA JUAL - HARGA BELI) ───
  const profitDetailsToko = useMemo(() => {
    const periodOrders = orders.filter(o => {
      if (o.status === 'cancelled') return false;
      const tgl = (o.createdAt ? o.createdAt.split('T')[0] : (o.serviceDate || isoToday()));
      if (tgl < filterDateFrom || tgl > filterDateTo) return false;
      if (filterType === 'cash' && o.metodePembayaran !== 'cash') return false;
      if (filterType === 'tf' && o.metodePembayaran === 'cash') return false;
      return true;
    });

    const itemMap: Record<string, {
      nama: string;
      qty: number;
      hargaBeli: number;
      hargaJual: number;
      totalBeli: number;
      totalJual: number;
      keuntungan: number;
    }> = {};

    let totalBeliCash = 0;
    let totalBeliTF = 0;
    let totalJualCash = 0;
    let totalJualTF = 0;

    for (const ord of periodOrders) {
      const isCash = (ord.metodePembayaran || 'cash').toLowerCase() === 'cash';
      const parts = ord.spareparts || [];
      for (const p of parts) {
        if (!p.nama || p.qty <= 0) continue;
        const key = p.nama.trim().toLowerCase();

        // Cari harga beli di database inventory
        const matchedInv = inventoryList.find(
          inv => inv.name?.trim().toLowerCase() === key || inv.skuCode === p.id
        );

        const buyPrice = matchedInv?.buyPrice && matchedInv.buyPrice > 0
          ? matchedInv.buyPrice
          : Math.round(p.hargaSatuan * 0.7); // Fallback jika belum diisi modalnya di inventory

        const sellPrice = p.hargaSatuan || 0;
        const qty = p.qty;

        if (!itemMap[key]) {
          itemMap[key] = {
            nama: p.nama,
            qty: 0,
            hargaBeli: buyPrice,
            hargaJual: sellPrice,
            totalBeli: 0,
            totalJual: 0,
            keuntungan: 0,
          };
        }

        const subBeli = buyPrice * qty;
        const subJual = sellPrice * qty;

        itemMap[key].qty += qty;
        itemMap[key].totalBeli += subBeli;
        itemMap[key].totalJual += subJual;
        itemMap[key].keuntungan += (subJual - subBeli);

        if (isCash) {
          totalBeliCash += subBeli;
          totalJualCash += subJual;
        } else {
          totalBeliTF += subBeli;
          totalJualTF += subJual;
        }
      }

      // Material dari Paket Jasa Promo ikut masuk ke Laporan Keuntungan Toko
      const jasaList = ord.jasaList || [];
      for (const j of jasaList) {
        if (!j.nama || j.harga <= 0) continue;
        const keyJasa = j.nama.trim().toLowerCase();
        const { porsiMaterial } = getJasaMaterialSplit(j, inventoryList);

        if (porsiMaterial > 0) {
          const matKey = `mat-promo-${keyJasa}`;
          const matName = `[Material Paket] ${j.nama}`;

          if (!itemMap[matKey]) {
            itemMap[matKey] = {
              nama: matName,
              qty: 0,
              hargaBeli: 0,
              hargaJual: porsiMaterial,
              totalBeli: 0,
              totalJual: 0,
              keuntungan: 0,
            };
          }

          itemMap[matKey].qty += 1;
          itemMap[matKey].totalBeli += 0;
          itemMap[matKey].totalJual += porsiMaterial;
          itemMap[matKey].keuntungan += porsiMaterial;

          if (isCash) {
            totalBeliCash += 0;
            totalJualCash += porsiMaterial;
          } else {
            totalBeliTF += 0;
            totalJualTF += porsiMaterial;
          }
        }
      }
    }

    const items = Object.values(itemMap).sort((a, b) => b.keuntungan - a.keuntungan);
    const totalJual = items.reduce((s, i) => s + i.totalJual, 0);
    const totalBeli = items.reduce((s, i) => s + i.totalBeli, 0);
    const totalKeuntunganKotor = totalJual - totalBeli;

    return {
      items,
      totalJual,
      totalBeli,
      totalKeuntunganKotor,
      totalBeliCash,
      totalBeliTF,
      totalJualCash,
      totalJualTF,
      marginPersen: totalJual > 0 ? Math.round((totalKeuntunganKotor / totalJual) * 100) : 0
    };
  }, [orders, filterDateFrom, filterDateTo, filterType, inventoryList]);

  // ─── KALKULASI DETAIL PENDAPATAN JASA BENGKEL (PER JENIS JASA & ALOKASI MATERIAL) ───
  const profitDetailsBengkel = useMemo(() => {
    const periodOrders = orders.filter(o => {
      if (o.status === 'cancelled') return false;
      const tgl = (o.createdAt ? o.createdAt.split('T')[0] : (o.serviceDate || isoToday()));
      if (tgl < filterDateFrom || tgl > filterDateTo) return false;
      if (filterType === 'cash' && o.metodePembayaran !== 'cash') return false;
      if (filterType === 'tf' && o.metodePembayaran === 'cash') return false;
      return true;
    });

    const jasaMap: Record<string, {
      nama: string;
      count: number;
      tarif: number;
      total: number;
      isPaketPromo?: boolean;
      porsiJasa?: number;
      porsiMaterial?: number;
      materialDesc?: string;
      totalPorsiJasa: number;
      totalPorsiMaterial: number;
    }> = {};

    for (const ord of periodOrders) {
      const jasaList = ord.jasaList || [];
      for (const j of jasaList) {
        if (!j.nama || j.harga <= 0) continue;
        const key = j.nama.trim().toLowerCase();

        const { isPromo, porsiMaterial, porsiJasa } = getJasaMaterialSplit(j, inventoryList);

        const matchedInv = inventoryList.find(
          inv => inv.name?.trim().toLowerCase() === key || (inv.skuCode && inv.skuCode.toLowerCase() === key)
        );

        if (!jasaMap[key]) {
          jasaMap[key] = {
            nama: j.nama,
            count: 0,
            tarif: j.harga,
            total: 0,
            isPaketPromo: isPromo,
            porsiJasa,
            porsiMaterial,
            materialDesc: j.materialDesc || matchedInv?.materialDesc,
            totalPorsiJasa: 0,
            totalPorsiMaterial: 0,
          };
        }

        jasaMap[key].count += 1;
        jasaMap[key].total += j.harga;
        jasaMap[key].totalPorsiJasa += porsiJasa;
        jasaMap[key].totalPorsiMaterial += porsiMaterial;
      }
    }

    const items = Object.values(jasaMap).sort((a, b) => b.totalPorsiJasa - a.totalPorsiJasa);
    const totalJasa = items.reduce((s, i) => s + i.total, 0);
    const totalCount = items.reduce((s, i) => s + i.count, 0);
    const totalPorsiJasa = items.reduce((s, i) => s + i.totalPorsiJasa, 0);
    const totalPorsiMaterial = items.reduce((s, i) => s + i.totalPorsiMaterial, 0);

    return {
      items,
      totalJasa,
      totalCount,
      totalPorsiJasa,
      totalPorsiMaterial,
    };
  }, [orders, filterDateFrom, filterDateTo, filterType, inventoryList]);

  const summary = useMemo(() => {
    let totalCash = 0, totalTF = 0, totalPKas = 0, totalPBank = 0;
    let transferKasToBank = 0, transferBankToKas = 0;
    for (const e of filtered) {
      if (e.isHPP) continue;
      if (e.type === 'pendapatan_cash') totalCash += e.debet;
      if (e.type === 'pendapatan_tf') totalTF += e.debet;
      if (e.type === 'manual_pengeluaran') {
        if (e.sumberDana === 'kas_tangan') totalPKas += e.kredit;
        else totalPBank += e.kredit;
      }
      if (e.type === 'transfer_dana') {
        const amount = e.kredit || e.debet || 0;
        if (e.sumberDana === 'kas_tangan') transferKasToBank += amount;
        else transferBankToKas += amount;
      }
    }

    // Untuk Jurnal Toko: Keluar Kas & Bank mengikutkan Pembelian Sparepart (HPP)
    const hppCash = currentTab === 'toko' ? (profitDetailsToko.totalBeliCash || 0) : 0;
    const hppTF = currentTab === 'toko' ? (profitDetailsToko.totalBeliTF || 0) : 0;

    const keluarKas = totalPKas + hppCash;
    const keluarBank = totalPBank + hppTF;

    const saldoKas = totalCash - keluarKas - transferKasToBank + transferBankToKas;
    const saldoBank = totalTF - keluarBank + transferKasToBank - transferBankToKas;
    const netMutasiKas = transferBankToKas - transferKasToBank;
    const netMutasiBank = transferKasToBank - transferBankToKas;

    return {
      totalCash,
      totalTF,
      totalPKas,
      totalPBank,
      transferKasToBank,
      transferBankToKas,
      netMutasiKas,
      netMutasiBank,
      hppCash,
      hppTF,
      keluarKas,
      keluarBank,
      saldoKas,
      saldoBank
    };
  }, [filtered, currentTab, profitDetailsToko]);

  const handleSaveExpense = async () => {
    if (isSavingExpense) return;
    const isTransfer = form.mode === 'transfer';
    if (!form.jumlah || isNaN(Number(form.jumlah)) || Number(form.jumlah) <= 0) return;
    if (!isTransfer && !form.keterangan.trim()) return;
    const jumlah = Math.abs(Number(form.jumlah));
    const si = SUMBER_OPTIONS.find(s => s.value === form.sumber)!;
    const targetOption = SUMBER_OPTIONS.find(s => s.value !== form.sumber)!;

    const entryData = isTransfer
      ? {
          tanggal: form.tanggal,
          ref: '',
          keterangan: form.keterangan.trim() || `Pengalihan Dana: ${si.label} → ${targetOption.label}`,
          noAkunDebet: targetOption.noAkun,
          namaAkunDebet: targetOption.label,
          debet: jumlah,
          noAkunKredit: si.noAkun,
          namaAkunKredit: si.label,
          kredit: jumlah,
          type: 'transfer_dana',
          sumberDana: form.sumber,
          kategoriJurnal: currentTab,
          isManual: true,
          isHPP: false,
        }
      : {
          tanggal: form.tanggal,
          ref: '',
          keterangan: form.keterangan.trim(),
          noAkunDebet: currentTab === 'toko' ? '2-1210' : '5-9999',
          namaAkunDebet: currentTab === 'toko' ? 'TOKO DODY KEMRENYES / Beban Toko' : 'Beban Operasional Bengkel',
          debet: jumlah,
          noAkunKredit: si.noAkun,
          namaAkunKredit: si.label,
          kredit: jumlah,
          type: 'manual_pengeluaran',
          sumberDana: form.sumber,
          kategoriJurnal: currentTab,
          isManual: true,
          isHPP: false,
        };

    setIsSavingExpense(true);
    setSaveError(null);
    try {
      if (editingManual) {
        await updateJournalEntry(editingManual.id, entryData);
      } else {
        await addJournalEntry(entryData);
      }
      setShowAddModal(false);
      setEditingManual(null);
      resetForm();
    } catch (err: any) {
      const detail = err?.message || 'Periksa koneksi dan akses admin Supabase.';
      setSaveError(`${isTransfer ? 'Pengalihan dana' : 'Pengeluaran'} gagal disimpan ke database: ${detail}`);
    } finally {
      setIsSavingExpense(false);
    }
  };

  const delManual = async (id: string) => {
    try {
      await deleteJournalEntry(id);
    } catch (err: any) {
      const detail = err?.message || 'Periksa koneksi dan akses admin Supabase.';
      alert(`Data gagal dihapus dari database: ${detail}`);
    }
  };

  const editManual = (entry: JurnalEntry) => {
    setSaveError(null);
    setEditingManual(entry);
    setForm({
      mode: entry.type === 'transfer_dana' ? 'transfer' : 'pengeluaran',
      tanggal: entry.tanggal,
      keterangan: entry.keterangan,
      jumlah: String(entry.kredit || entry.debet),
      sumber: (entry.sumberDana === 'kas_tangan' ? 'kas_tangan' : 'bank_mandiri')
    });
    setShowAddModal(true);
  };

  const resetForm = (mode: EntryMode = 'pengeluaran') =>
    setForm({ mode, tanggal: isoToday(), keterangan: '', jumlah: '', sumber: 'kas_tangan' });

  const totalDebet = filtered.reduce((s, e) => s + e.debet, 0);
  const totalKredit = filtered.reduce((s, e) => s + e.kredit, 0);
  const isBalanced = Math.abs(totalDebet - totalKredit) < 1;


  const typeColor = (e: JurnalEntry) => {
    if (e.isHPP) return 'bg-slate-50';
    if (e.type === 'pendapatan_cash') return 'bg-emerald-50/50 hover:bg-emerald-50';
    if (e.type === 'pendapatan_tf') return 'bg-blue-50/50 hover:bg-blue-50';
    if (e.type === 'manual_pengeluaran') return 'bg-red-50/40 hover:bg-red-50';
    if (e.type === 'transfer_dana') return 'bg-sky-50/60 hover:bg-sky-50';
    return '';
  };

  const typeBadge = (e: JurnalEntry) => {
    if (e.isHPP) return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-600">HPP</span>;
    if (e.type === 'pendapatan_cash') return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">CASH</span>;
    if (e.type === 'pendapatan_tf') return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">TF</span>;
    if (e.type === 'manual_pengeluaran') return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">KELUAR</span>;
    if (e.type === 'transfer_dana') return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">MUTASI</span>;
    return null;
  };

  const switchTab = (tab: KategoriJurnal) => {
    setCurrentTab(tab);
    onNavigate(tab === 'toko' ? 'crm-jurnal-toko' : 'crm-jurnal-bengkel');
  };

  return (
    <div className="w-full min-w-0 min-h-screen bg-[#f4f6fb] pb-12 font-sans">
      <div className="sm:sticky sm:top-0 z-20 print:hidden">
        <OperationsHeader title="Jurnal Keuangan" icon={<BookOpen size={19}/>}
          tabs={[{id:'toko',label:'Jurnal Toko'},{id:'bengkel',label:'Jurnal Bengkel'}]}
          active={currentTab} select={id=>switchTab(id === 'toko' ? 'toko' : 'bengkel')}
          actions={<>
            <button onClick={() => setShowSummary(v => !v)} className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-all">
              {showSummary ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showSummary ? 'Sembunyikan' : 'Tampilkan'} Ringkasan
            </button>

            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-all">
              <Printer className="w-3.5 h-3.5" /> Cetak
            </button>
            <button onClick={() => { setEditingManual(null); setSaveError(null); resetForm('transfer'); setShowAddModal(true); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold transition-all">
              <ArrowLeftRight size={15}/>Pengalihan Dana
            </button>
            <button onClick={() => { setEditingManual(null); setSaveError(null); resetForm('pengeluaran'); setShowAddModal(true); }}
              className="flex items-center gap-1.5 px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
              <Plus size={15}/>Tambah Pengeluaran
            </button>
          </>}/>
      </div>
      <div className="w-full min-w-0 px-4 sm:px-6 pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-base text-slate-900">{currentTab === 'toko' ? 'Penjualan sparepart' : 'Pendapatan jasa bengkel'}</h2>
          <button className="rounded px-3 py-2 bg-blue-50 text-blue-700 text-xs font-semibold print:hidden" onClick={()=>handleMonthChange(currentYear+'-'+currentMonth)}>Bulan ini</button>
        </div>

        {/* ── FILTER BAR ── */}
        <div className="journal-filters bg-white rounded border border-slate-200 p-3.5 flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wide">Bulan</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={e => handleMonthChange(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded text-xs font-bold text-slate-700 bg-blue-50/50 focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wide">Dari Tanggal</label>
            <input type="date" value={filterDateFrom} onChange={e => { setFilterDateFrom(e.target.value); setSelectedMonth(''); }} className="px-3 py-2 border border-slate-200 rounded text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wide">Sampai Tanggal</label>
            <input type="date" value={filterDateTo} onChange={e => { setFilterDateTo(e.target.value); setSelectedMonth(''); }} className="px-3 py-2 border border-slate-200 rounded text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wide">Tipe Transaksi</label>
            <select value={filterType} onChange={e => setFilterType(e.target.value)} className="px-3 py-2 border border-slate-200 rounded text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-[160px]">
              <option value="semua">Semua Transaksi</option>
              <option value="cash">Tunai</option>
              <option value="tf">Transfer</option>
              <option value="pengeluaran">Pengeluaran</option>
              <option value="transfer">Pengalihan Dana</option>
            </select>
          </div>

          {currentTab === 'toko' && (
            <label className="flex items-center gap-2 cursor-pointer pb-2">
              <input type="checkbox" checked={showHPP} onChange={e=>setShowHPP(e.target.checked)} className="size-4 accent-blue-600"/>
              <span className="text-xs font-semibold text-slate-600">Tampilkan HPP</span>
            </label>
          )}

          <div className="ml-auto self-end pb-1">
            <span className="text-xs text-slate-500 font-medium">
              Periode: <span className="font-bold text-slate-700">{formatDate(filterDateFrom)} — {formatDate(filterDateTo)}</span> ({filtered.length} baris)
            </span>
          </div>
        </div>

        {/* ── SUMMARY CARDS ── */}
        {showSummary && (
          <div className="metric-strip grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3">
            {[
              {
                label: 'Cash Masuk',
                value: summary.totalCash,
                Icon: Banknote,
                bg: 'bg-emerald-50',
                ring: 'ring-emerald-200',
                iconBg: 'bg-emerald-500',
                text: 'text-emerald-700',
                sub: currentTab === 'toko' ? 'Total sparepart cash' : 'Total jasa cash'
              },
              {
                label: 'Transfer Masuk',
                value: summary.totalTF,
                Icon: CreditCard,
                bg: 'bg-blue-50',
                ring: 'ring-blue-200',
                iconBg: 'bg-blue-500',
                text: 'text-blue-700',
                sub: currentTab === 'toko' ? 'Total sparepart TF' : 'Total jasa TF'
              },
              {
                label: 'Keluar Kas',
                value: summary.keluarKas,
                Icon: ArrowDownRight,
                bg: 'bg-red-50',
                ring: 'ring-red-200',
                iconBg: 'bg-red-500',
                text: 'text-red-700',
                sub: currentTab === 'toko' ? 'Beban + Beli Sparepart' : 'Pengeluaran kas di tangan'
              },
              {
                label: 'Keluar Bank',
                value: summary.keluarBank,
                Icon: Building2,
                bg: 'bg-orange-50',
                ring: 'ring-orange-200',
                iconBg: 'bg-orange-500',
                text: 'text-orange-700',
                sub: currentTab === 'toko' ? 'Beban + Beli Sparepart' : 'Pengeluaran transfer bank'
              },
              {
                label: 'Saldo Kas di Tangan',
                value: summary.saldoKas,
                Icon: Wallet,
                bg: summary.saldoKas >= 0 ? 'bg-emerald-50' : 'bg-red-50',
                ring: summary.saldoKas >= 0 ? 'ring-emerald-200' : 'ring-red-200',
                iconBg: summary.saldoKas >= 0 ? 'bg-emerald-500' : 'bg-red-500',
                text: summary.saldoKas >= 0 ? 'text-emerald-700' : 'text-red-700',
                sub: currentTab === 'toko' ? 'Sisa Bersih Kas Toko' : 'Cash - Keluar Kas'
              },
              {
                label: 'Saldo Bank',
                value: summary.saldoBank,
                Icon: BarChart3,
                bg: summary.saldoBank >= 0 ? 'bg-blue-50' : 'bg-red-50',
                ring: summary.saldoBank >= 0 ? 'ring-blue-200' : 'ring-red-200',
                iconBg: summary.saldoBank >= 0 ? 'bg-blue-500' : 'bg-red-500',
                text: summary.saldoBank >= 0 ? 'text-blue-700' : 'text-red-700',
                sub: currentTab === 'toko' ? 'Sisa Bersih Bank Toko' : 'TF - Keluar Bank'
              },
            ].map((c, i) => (
              <div key={i} className="rounded border border-slate-200 bg-white p-4 break-words">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide leading-tight">{c.label}</span>
                  <div className={'w-7 h-7 rounded ' + c.iconBg + ' flex items-center justify-center'}>
                    <c.Icon className="w-3.5 h-3.5 text-white" />
                  </div>
                </div>
                <p className={'text-sm font-bold ' + c.text + ' leading-tight'}>{formatRp(c.value)}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{c.sub}</p>
              </div>
            ))}
          </div>
        )}

        {/* ── JURNAL TABLE ── */}
        <div className="bg-white rounded border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <FileText className={'w-4 h-4 ' + (currentTab === 'toko' ? 'text-blue-600' : 'text-emerald-600')} />
              <span className="text-sm font-bold text-slate-800">
                {currentTab === 'toko' ? 'Jurnal Toko' : 'Jurnal Bengkel'} — {formatDate(filterDateFrom)} s/d {formatDate(filterDateTo)}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-200 inline-block" /> Tunai</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-200 inline-block" /> Transfer</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-200 inline-block" /> Pengeluaran Manual</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-200 inline-block" /> Pengalihan Dana</span>
            </div>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel data, geser ke samping">
            <table className="crm-records w-full text-xs">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] whitespace-nowrap">TANGGAL</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] whitespace-nowrap">REF</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] min-w-[220px]">KETERANGAN</th>
                  <th className="px-3 py-2.5 text-center font-bold text-[11px]">TIPE</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] whitespace-nowrap">NO AKUN (D)</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] min-w-[130px]">NAMA AKUN (D)</th>
                  <th className="px-3 py-2.5 text-right font-bold text-[11px] text-emerald-300 whitespace-nowrap">DEBET</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] whitespace-nowrap">NO AKUN (K)</th>
                  <th className="px-3 py-2.5 text-left font-bold text-[11px] min-w-[130px]">NAMA AKUN (K)</th>
                  <th className="px-3 py-2.5 text-right font-bold text-[11px] text-red-300 whitespace-nowrap">KREDIT</th>
                  <th className="px-3 py-2.5 text-center font-bold text-[11px]">AKSI</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={11} className="px-4 py-14 text-center text-slate-500 text-xs">
                    <BookOpen className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                    Belum ada transaksi pada periode ini.<br />
                    <span className="text-[11px]">
                      {currentTab === 'toko'
                        ? 'Transaksi sparepart otomatis muncul dari SPK, atau klik "+ Tambah Pengeluaran".'
                        : 'Transaksi jasa otomatis muncul dari SPK, atau klik "+ Tambah Pengeluaran".'}
                    </span>
                  </td></tr>
                )}
                {filtered.map((entry, idx) => {
                  const isNewDate = idx === 0 || entry.tanggal !== filtered[idx - 1].tanggal;
                  return (
                    <tr
                      key={entry.id}
                      className={'hover:brightness-95 transition-all ' + typeColor(entry) + (isNewDate && idx > 0 ? ' border-t-2 border-slate-300' : ' border-b border-slate-100')}
                    >
                      <td className={'px-3 py-2.5 font-semibold whitespace-nowrap ' + (isNewDate ? 'text-slate-900 font-bold' : 'text-slate-500')}>
                        {formatDate(entry.tanggal)}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-indigo-700 whitespace-nowrap">{entry.ref}</td>
                      <td className="px-3 py-2.5 text-slate-800 font-medium max-w-[280px]">
                        <div>{entry.keterangan}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">{typeBadge(entry)}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{entry.noAkunDebet}</td>
                      <td className="px-3 py-2.5 text-slate-700 font-medium">{entry.namaAkunDebet}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-700 whitespace-nowrap">{entry.debet > 0 ? formatRp(entry.debet) : '–'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">{entry.noAkunKredit}</td>
                      <td className="px-3 py-2.5 text-slate-700 font-medium">{entry.namaAkunKredit}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-red-600 whitespace-nowrap">{entry.kredit > 0 ? formatRp(entry.kredit) : '–'}</td>
                      <td data-field="Aksi" className="px-3 py-2.5 text-center">
                        {entry.isManual ? (
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => editManual(entry)} className="w-6 h-6 rounded bg-indigo-100 text-indigo-600 hover:bg-indigo-200 flex items-center justify-center transition-all" title="Edit"><Edit3 className="w-3 h-3" /></button>
                            <button onClick={() => delManual(entry.id)} className="w-6 h-6 rounded bg-red-100 text-red-600 hover:bg-red-200 flex items-center justify-center transition-all" title="Hapus"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-medium px-2 py-0.5 bg-slate-100 rounded">Otomatis</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-800 text-white border-t border-slate-700">
                    <td colSpan={6} className="px-3 py-3 font-bold text-sm text-right">TOTAL MUTASI JURNAL</td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-300 text-sm whitespace-nowrap">{formatRp(totalDebet)}</td>
                    <td colSpan={2} className="px-3 py-3" />
                    <td className="px-3 py-3 text-right font-bold text-red-300 text-sm whitespace-nowrap">{formatRp(totalKredit)}</td>
                    <td className="px-3 py-3" />
                  </tr>
                  <tr className="bg-slate-900 text-slate-200 text-xs">
                    <td colSpan={11} className="px-3 py-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-4 flex-wrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Banknote className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            Total Cash Masuk: <b className="text-emerald-400 font-mono">{formatRp(summary.totalCash)}</b>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            Total TF Masuk: <b className="text-blue-400 font-mono">{formatRp(summary.totalTF)}</b>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <ArrowDownRight className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            Total Pengeluaran: <b className="text-red-400 font-mono">{formatRp(summary.keluarKas + summary.keluarBank)}</b>
                          </span>
                          {(summary.transferKasToBank > 0 || summary.transferBankToKas > 0) && (
                            <span className="inline-flex items-center gap-1.5">
                              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                              Pengalihan Dana: <b className="text-sky-300 font-mono">{formatRp(summary.transferKasToBank + summary.transferBankToKas)}</b>
                            </span>
                          )}
                        </div>
                        <div>
                          {isBalanced
                            ? <span className="inline-flex items-center gap-1 text-emerald-400 font-bold"><CheckCircle className="w-3.5 h-3.5" /> Jurnal seimbang (balanced)</span>
                            : <span className="inline-flex items-center gap-1 text-red-400 font-bold"><AlertCircle className="w-3.5 h-3.5" /> Tidak seimbang — selisih {formatRp(Math.abs(totalDebet - totalKredit))}</span>
                          }
                        </div>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* ── RINCIAN SALDO KAS & BANK ── */}
        {showSummary && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Kas */}
              <div className="bg-white rounded border border-emerald-200 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded bg-emerald-500 flex items-center justify-center"><Banknote className="w-4 h-4 text-white" /></div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Kas di Tangan ({currentTab === 'toko' ? 'Toko' : 'Bengkel'})</h3>
                      <p className="text-[10px] text-slate-500">Rincian pendapatan kas, modal, beban & pengalihan dana</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {/* 1. Cash Masuk */}
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-xs text-slate-600 font-medium">Cash Masuk ({currentTab === 'toko' ? 'Penjualan Sparepart' : 'Jasa'})</span>
                      <span className="text-xs font-bold text-emerald-700 font-mono">{formatRp(summary.totalCash)}</span>
                    </div>

                    {/* 2. Beli Sparepart (HPP) - Khusus Tab Toko */}
                    {currentTab === 'toko' && (
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-xs text-amber-800 font-medium">Beli Sparepart (HPP / Modal):</span>
                        <span className="text-xs font-bold text-amber-700 font-mono">
                          - {formatRp(profitDetailsToko.totalBeliCash || 0)}
                        </span>
                      </div>
                    )}

                    {/* 3. Pengeluaran Kas (Alat/Beban) */}
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-xs text-slate-600 font-medium">Pengeluaran Kas di Tangan (Alat/Beban)</span>
                      <span className="text-xs font-bold text-red-600 font-mono">- {formatRp(summary.totalPKas)}</span>
                    </div>

                    {/* 3b. Pengalihan Dana (Kas <-> Bank) */}
                    {(summary.transferKasToBank > 0 || summary.transferBankToKas > 0) && (
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-xs text-sky-700 font-medium">Pengalihan Dana (Kas ↔ Bank)</span>
                        <span className={'text-xs font-bold font-mono ' + (summary.netMutasiKas >= 0 ? 'text-emerald-700' : 'text-sky-700')}>
                          {summary.netMutasiKas >= 0 ? '+ ' : '- '}{formatRp(Math.abs(summary.netMutasiKas))}
                        </span>
                      </div>
                    )}

                    {/* 4. Sisa Saldo di Kas */}
                    {(() => {
                      const modalKas = currentTab === 'toko' ? (profitDetailsToko.totalBeliCash || 0) : 0;
                      const labaBersihKas = summary.totalCash - modalKas - summary.totalPKas + summary.netMutasiKas;
                      return (
                        <div className={'flex justify-between py-2.5 rounded px-3 border ' + (labaBersihKas >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200')}>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Sisa Saldo di Kas</span>
                            <span className="text-[10px] text-emerald-700 font-semibold block">Setelah modal, beban & pengalihan dana</span>
                          </div>
                          <span className={'text-sm font-bold font-mono self-center ' + (labaBersihKas >= 0 ? 'text-emerald-700' : 'text-red-700')}>
                            {formatRp(labaBersihKas)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Bank */}
              <div className="bg-white rounded border border-blue-200 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded bg-blue-500 flex items-center justify-center"><Building2 className="w-4 h-4 text-white" /></div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Bank Transfer ({currentTab === 'toko' ? 'Toko' : 'Bengkel'})</h3>
                      <p className="text-[10px] text-slate-500">Rincian transfer masuk, modal, beban & pengalihan dana</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {/* 1. TF Masuk */}
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-xs text-slate-600 font-medium">TF Masuk ({currentTab === 'toko' ? 'Penjualan Sparepart' : 'Jasa'})</span>
                      <span className="text-xs font-bold text-blue-700 font-mono">{formatRp(summary.totalTF)}</span>
                    </div>

                    {/* 2. Beli Sparepart (HPP) - Khusus Tab Toko */}
                    {currentTab === 'toko' && (
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-xs text-amber-800 font-medium">Beli Sparepart (HPP / Modal):</span>
                        <span className="text-xs font-bold text-amber-700 font-mono">
                          - {formatRp(profitDetailsToko.totalBeliTF || 0)}
                        </span>
                      </div>
                    )}

                    {/* 3. Pengeluaran Transfer Bank (Alat/Beban) */}
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-xs text-slate-600 font-medium">Pengeluaran Transfer Bank (Alat/Beban)</span>
                      <span className="text-xs font-bold text-red-600 font-mono">- {formatRp(summary.totalPBank)}</span>
                    </div>

                    {/* 3b. Pengalihan Dana (Kas <-> Bank) */}
                    {(summary.transferKasToBank > 0 || summary.transferBankToKas > 0) && (
                      <div className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="text-xs text-sky-700 font-medium">Pengalihan Dana (Kas ↔ Bank)</span>
                        <span className={'text-xs font-bold font-mono ' + (summary.netMutasiBank >= 0 ? 'text-emerald-700' : 'text-sky-700')}>
                          {summary.netMutasiBank >= 0 ? '+ ' : '- '}{formatRp(Math.abs(summary.netMutasiBank))}
                        </span>
                      </div>
                    )}

                    {/* 4. Sisa Saldo di Bank */}
                    {(() => {
                      const modalTF = currentTab === 'toko' ? (profitDetailsToko.totalBeliTF || 0) : 0;
                      const labaBersihBank = summary.totalTF - modalTF - summary.totalPBank + summary.netMutasiBank;
                      return (
                        <div className={'flex justify-between py-2.5 rounded px-3 border ' + (labaBersihBank >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200')}>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Sisa Saldo di Bank</span>
                            <span className="text-[10px] text-emerald-700 font-semibold block">Setelah modal, beban & pengalihan dana</span>
                          </div>
                          <span className={'text-sm font-bold font-mono self-center ' + (labaBersihBank >= 0 ? 'text-emerald-700' : 'text-red-700')}>
                            {formatRp(labaBersihBank)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {/* ── KOTAK ANALISIS: ARUS KAS vs KEUNTUNGAN BERSIH YANG BOLEH DIAMBIL ── */}
            <div className="bg-white rounded p-4 sm:p-5 text-slate-900 border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                    <BarChart3 size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Analisis Alokasi Saldo &amp; Keuntungan Bersih</h4>
                    <p className="text-[11px] text-slate-500">Rekap uang masuk, modal sparepart keluar, beban operasional &amp; sisa saldo laba</p>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Sisa Saldo Bersih Riil (Kas + Bank)</span>
                  <span className="text-base font-bold font-mono text-emerald-700">
                    {formatRp(
                      (summary.saldoKas + summary.saldoBank) -
                      (currentTab === 'toko' ? profitDetailsToko.totalBeli : 0)
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* 1. Modal Berjalan */}
                <div className="bg-amber-50/50 border border-amber-200 rounded p-3">
                  <div className="flex items-center justify-between text-amber-800 mb-1">
                    <span className="font-bold text-[11px]">1. Modal Sparepart (HPP)</span>
                    <Coins size={14} className="text-amber-600 shrink-0" />
                  </div>
                  <p className="text-sm font-bold font-mono text-amber-700">
                    {formatRp(currentTab === 'toko' ? profitDetailsToko.totalBeli : 0)}
                  </p>
                  <p className="text-[10px] text-slate-600 mt-1 leading-tight">
                    Uang modal yang sudah keluar ke supplier untuk kulakan / pembelian sparepart yang terpasang di SPK.
                  </p>
                </div>

                {/* 2. Pengeluaran */}
                <div className="bg-red-50/50 border border-red-200 rounded p-3">
                  <div className="flex items-center justify-between text-red-800 mb-1">
                    <span className="font-bold text-[11px]">
                      2. {currentTab === 'toko' ? 'Beban / Alat Toko' : 'Beban Operasional Bengkel'} (Kas + Bank)
                    </span>
                    <TrendingDown size={14} className="text-red-600 shrink-0" />
                  </div>
                  <p className="text-sm font-bold font-mono text-red-700">
                    {formatRp(summary.totalPKas + summary.totalPBank)}
                  </p>
                  <p className="text-[10px] text-slate-600 mt-1 leading-tight">
                    Total pengeluaran operasional (alat, bensin, dll) yang keluar dari <strong>Kas di Tangan</strong> maupun <strong>Bank Transfer</strong>.
                  </p>
                </div>

                {/* 3. Keuntungan Bersih Riil */}
                <div className="bg-emerald-50/60 border border-emerald-200 rounded p-3">
                  <div className="flex items-center justify-between text-emerald-800 mb-1">
                    <span className="font-bold text-[11px]">3. Sisa Saldo Bersih (Profit)</span>
                    <Wallet size={14} className="text-emerald-600 shrink-0" />
                  </div>
                  <p className="text-sm font-bold font-mono text-emerald-700">
                    {formatRp(
                      currentTab === 'toko'
                        ? profitDetailsToko.totalKeuntunganKotor - (summary.totalPKas + summary.totalPBank)
                        : (summary.totalCash + summary.totalTF) - (summary.totalPKas + summary.totalPBank)
                    )}
                  </p>
                  <p className="text-[10px] text-emerald-800/80 mt-1 leading-tight">
                    Sisa saldo uang bersih yang saat ini benar-benar ada dan aman ditarik setelah modal part &amp; beban lunas.
                  </p>
                </div>
              </div>

              {/* Tips Edukasi */}
              <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-600 flex items-start gap-2">
                <Lightbulb size={15} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <span className="text-amber-700 font-bold">Rumus Putaran:</span>{' '}
                  Saat ada order SPK baru, gunakan uang dari <strong>Modal Kulakan</strong> untuk beli part. Saat SPK selesai dan dibayar pelanggan, uang modal akan kembali lagi ke saldo Bank + margin keuntungan baru otomatis bertambah ke <strong>Keuntungan Bersih</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── LAPORAN KEUNTUNGAN TOKO (MARGIN SPAREPART: HARGA JUAL - HARGA BELI) ── */}
        {currentTab === 'toko' ? (
          <div className="bg-white rounded border border-slate-200 overflow-hidden mt-6">
            <div className="bg-white border-b border-slate-200 p-4 text-slate-900 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-blue-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold tracking-tight text-slate-900">Laporan Keuntungan Toko (Sparepart)</h2>
                    <span className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold px-2 py-0.5 rounded">
                      Margin: {profitDetailsToko.marginPersen}%
                    </span>
                    <span className="bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                      Periode: {formatDate(filterDateFrom)} — {formatDate(filterDateTo)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perhitungan keuntungan per item: (Harga Jual - Harga Beli) × Qty Terjual pada periode tanggal terpilih
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Total Keuntungan Kotor Toko</span>
                <span className="text-xl font-bold font-mono text-emerald-700">
                  {formatRp(profitDetailsToko.totalKeuntunganKotor)}
                </span>
              </div>
            </div>

            {/* 4 KPI Summary Cards */}
            <div className="metric-strip p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white p-3.5 rounded border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-slate-500">Total Harga Jual (Omset)</span>
                  <ShoppingBag className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-base font-bold text-slate-800">{formatRp(profitDetailsToko.totalJual)}</div>
                <span className="text-[10px] text-slate-500">Semua item sparepart</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-slate-500">Total Harga Beli (Modal)</span>
                  <Coins className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-base font-bold text-amber-700">{formatRp(profitDetailsToko.totalBeli)}</div>
                <span className="text-[10px] text-slate-500">HPP modal pengadaan</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-emerald-200 bg-emerald-50/40">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-emerald-800">Total Keuntungan Sparepart</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-base font-bold text-emerald-600">{formatRp(profitDetailsToko.totalKeuntunganKotor)}</div>
                <span className="text-[10px] text-emerald-700 font-semibold">Harga Jual - Harga Beli</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-blue-200 bg-blue-50/40">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-blue-800">Laba Bersih Toko</span>
                  <Wallet className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-base font-bold text-blue-600">
                  {formatRp(profitDetailsToko.totalKeuntunganKotor - (summary.totalPKas + summary.totalPBank))}
                </div>
                <span className="text-[10px] text-blue-600 font-semibold">Setelah Beban Toko</span>
              </div>
            </div>

            {/* Rincian Per Item Sparepart */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="px-3 py-2.5 text-center font-bold w-12">NO</th>
                    <th className="px-3 py-2.5 text-left font-bold min-w-[200px]">NAMA SPAREPART</th>
                    <th className="px-3 py-2.5 text-center font-bold w-20">QTY</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[120px] text-amber-800">HARGA BELI (MODAL)</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[120px] text-blue-800">HARGA JUAL</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[130px] text-emerald-700">KEUNTUNGAN / PCS</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[140px] text-emerald-700">TOTAL KEUNTUNGAN</th>
                  </tr>
                </thead>
                <tbody>
                  {profitDetailsToko.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-500">
                        Belum ada data penjualan sparepart pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    profitDetailsToko.items.map((item, idx) => {
                      const untungPerPcs = item.hargaJual - item.hargaBeli;
                      return (
                        <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                          <td className="px-3 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2.5 font-bold text-slate-800">{item.nama}</td>
                          <td className="px-3 py-2.5 text-center font-bold">
                            <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">{item.qty}</span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium text-amber-800">{formatRp(item.hargaBeli)}</td>
                          <td className="px-3 py-2.5 text-right font-medium text-blue-800">{formatRp(item.hargaJual)}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                            +{formatRp(untungPerPcs)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-emerald-700 bg-emerald-50/30">
                            {formatRp(item.keuntungan)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {profitDetailsToko.items.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 text-slate-900 border-t-2 border-slate-200 font-bold">
                      <td colSpan={2} className="px-3 py-3 text-right text-xs">TOTAL KESELURUHAN</td>
                      <td className="px-3 py-3 text-center text-xs">
                        {profitDetailsToko.items.reduce((s, i) => s + i.qty, 0)}
                      </td>
                      <td className="px-3 py-3 text-right text-xs font-mono text-amber-700">{formatRp(profitDetailsToko.totalBeli)}</td>
                      <td className="px-3 py-3 text-right text-xs font-mono text-blue-700">{formatRp(profitDetailsToko.totalJual)}</td>
                      <td className="px-3 py-3 text-right text-xs text-emerald-700">Total Untung</td>
                      <td className="px-3 py-3 text-right text-sm font-mono text-emerald-700 whitespace-nowrap bg-emerald-50">
                        {formatRp(profitDetailsToko.totalKeuntunganKotor)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        ) : (
          /* Tab Bengkel - Laporan Keuntungan & Rincian Jasa */
          <div className="bg-white rounded border border-slate-200 overflow-hidden mt-6">
            <div className="bg-white border-b border-slate-200 p-4 text-slate-900 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-blue-600 flex items-center justify-center shrink-0">
                  <Wrench className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold tracking-tight text-slate-900">Laporan Pendapatan Jasa Bengkel</h2>
                    <span className="bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-extrabold px-2 py-0.5 rounded">
                      JASA SERVIS
                    </span>
                    <span className="bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
                      Periode: {formatDate(filterDateFrom)} — {formatDate(filterDateTo)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Total pendapatan pengerjaan jasa servis dikurangi operasional bengkel pada periode terpilih
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Laba Bersih Bengkel</span>
                <span className="text-xl font-bold font-mono text-blue-700">
                  {formatRp(summary.totalCash + summary.totalTF - (summary.totalPKas + summary.totalPBank))}
                </span>
              </div>
            </div>

            {/* 5 KPI Summary Cards Tab Bengkel */}
            <div className="metric-strip p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="bg-white p-3.5 rounded border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-slate-500">Total Pendapatan Jasa</span>
                  <Wrench className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-base font-bold text-blue-700">{formatRp(summary.totalCash + summary.totalTF)}</div>
                <span className="text-[10px] text-slate-500">Cash + TF Jasa</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-emerald-200 bg-emerald-50/30">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-emerald-800">Porsi Jasa (Bengkel)</span>
                  <Coins className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-base font-bold text-emerald-700">{formatRp(profitDetailsBengkel.totalPorsiJasa)}</div>
                <span className="text-[10px] text-emerald-600 font-semibold">Pendapatan jasa teknisi</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-amber-200 bg-amber-50/30">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-amber-800">Alokasi Material (Toko)</span>
                  <Tag className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-base font-bold text-amber-700">{formatRp(profitDetailsBengkel.totalPorsiMaterial)}</div>
                <span className="text-[10px] text-amber-600 font-semibold">Dialokasikan ke Jurnal Toko</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-slate-500">Biaya Operasional</span>
                  <ArrowDownRight className="w-4 h-4 text-red-500" />
                </div>
                <div className="text-base font-bold text-red-600">{formatRp(summary.totalPKas + summary.totalPBank)}</div>
                <span className="text-[10px] text-slate-500">Pengeluaran Kas & Bank</span>
              </div>

              <div className="bg-white p-3.5 rounded border border-blue-200 bg-blue-50/40">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-blue-800">Laba Bersih Bengkel</span>
                  <Wallet className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-base font-bold text-blue-600">
                  {formatRp(summary.totalCash + summary.totalTF - (summary.totalPKas + summary.totalPBank))}
                </div>
                <span className="text-[10px] text-blue-700 font-semibold">Setelah Beban Bengkel</span>
              </div>
            </div>

            {/* Rincian Jenis Jasa Servis yang Dikerjakan */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="px-3 py-2.5 text-center font-bold w-12">NO</th>
                    <th className="px-3 py-2.5 text-left font-bold min-w-[220px]">NAMA JASA SERVIS & MATERIAL</th>
                    <th className="px-3 py-2.5 text-center font-bold w-24">TINDAKAN</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[120px] text-slate-700">TARIF PELANGGAN</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[130px] text-emerald-800">PORSI JASA (BENGKEL)</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[130px] text-amber-800">PORSI MATERIAL (TOKO)</th>
                    <th className="px-3 py-2.5 text-right font-bold min-w-[150px] text-blue-800">TOTAL MASUK BENGKEL</th>
                  </tr>
                </thead>
                <tbody>
                  {profitDetailsBengkel.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-500">
                        Belum ada data pengerjaan jasa servis pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    profitDetailsBengkel.items.map((item, idx) => (
                      <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                        <td className="px-3 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-800">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{item.nama}</span>
                            {item.isPaketPromo && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold">
                                <Package className="w-2.5 h-2.5 shrink-0" /> JASA PAKET
                              </span>
                            )}
                          </div>
                          {item.isPaketPromo && item.materialDesc && (
                            <p className="text-[10px] text-slate-500 mt-0.5 font-normal">
                              Bahan: {item.materialDesc}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold">
                          <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded">{item.count}x</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-slate-600">
                          {formatRp(Math.round(item.total / item.count))}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-emerald-800">
                          <span className="font-bold">{formatRp(item.totalPorsiJasa)}</span>
                          {item.isPaketPromo && item.count > 1 && (
                            <p className="text-[10px] text-slate-500 font-normal">({formatRp(item.porsiJasa || 0)}/spk)</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-amber-800">
                          <span className="font-bold">{formatRp(item.totalPorsiMaterial)}</span>
                          {item.isPaketPromo && item.count > 1 && (
                            <p className="text-[10px] text-slate-500 font-normal">({formatRp(item.porsiMaterial || 0)}/spk)</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-blue-700 bg-blue-50/30">
                          {formatRp(item.totalPorsiJasa)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {profitDetailsBengkel.items.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 text-slate-900 border-t-2 border-slate-200 font-bold">
                      <td colSpan={2} className="px-3 py-3 text-right text-xs">TOTAL KESELURUHAN JASA</td>
                      <td className="px-3 py-3 text-center text-xs">
                        {profitDetailsBengkel.totalCount} Tindakan
                      </td>
                      <td className="px-3 py-3 text-right text-xs text-slate-400">-</td>
                      <td className="px-3 py-3 text-right text-xs font-mono text-emerald-700">
                        {formatRp(profitDetailsBengkel.totalPorsiJasa)}
                      </td>
                      <td className="px-3 py-3 text-right text-xs font-mono text-amber-700">
                        {formatRp(profitDetailsBengkel.totalPorsiMaterial)}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-mono text-blue-700 whitespace-nowrap bg-blue-50">
                        {formatRp(profitDetailsBengkel.totalPorsiJasa)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL TAMBAH PENGELUARAN MANUAL ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded w-full max-w-md border border-slate-200 overflow-hidden" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
            <div className={'px-5 py-4 flex items-center justify-between sticky top-0 z-10 text-white ' + (form.mode === 'transfer' ? 'bg-sky-700' : 'bg-blue-700')}>

              <div>
                <h2 className="text-base font-bold">
                  {editingManual
                    ? (form.mode === 'transfer' ? 'Edit Pengalihan Dana' : 'Edit Pengeluaran')
                    : form.mode === 'transfer'
                      ? ('Pengalihan Dana ' + (currentTab === 'toko' ? 'Toko' : 'Bengkel'))
                      : ('+ Tambah Pengeluaran ' + (currentTab === 'toko' ? 'Toko' : 'Bengkel'))}
                </h2>
                <p className="text-[11px] opacity-80">
                  {form.mode === 'transfer'
                    ? 'Pindahkan saldo antara Kas di Tangan dan Bank'
                    : 'Catat biaya operasional & belanja manual'}
                </p>
              </div>
              <button onClick={() => { setShowAddModal(false); setEditingManual(null); setSaveError(null); resetForm(); }}
                className="w-8 h-8 rounded bg-white/20 hover:bg-white/30 flex items-center justify-center transition-all">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Mode Switcher */}
              {!editingManual && (
                <div className="grid grid-cols-2 gap-1.5 rounded bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => { setSaveError(null); setForm(f => ({ ...f, mode: 'pengeluaran' })); }}
                    className={'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold transition-all ' + (form.mode === 'pengeluaran' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                  >
                    <ArrowDownRight className="w-3.5 h-3.5" /> Pengeluaran
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSaveError(null); setForm(f => ({ ...f, mode: 'transfer' })); }}
                    className={'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold transition-all ' + (form.mode === 'transfer' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Pengalihan Dana
                  </button>
                </div>
              )}

              {/* Tanggal */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Tanggal</label>
                <input type="date" value={form.tanggal} onChange={e => setForm(f => ({ ...f, tanggal: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>

              {/* Arah Pengalihan (Transfer Mode) */}
              {form.mode === 'transfer' && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 mb-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    Arah Pengalihan Dana
                  </label>
                  <div className="space-y-2">
                    <button type="button" onClick={() => setForm(f => ({ ...f, sumber: 'kas_tangan' }))}
                      className={'w-full flex items-center gap-3 px-3 py-2.5 rounded border-2 text-sm font-semibold transition-all ' + (form.sumber === 'kas_tangan' ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
                      <div className={'w-7 h-7 rounded flex items-center justify-center ' + (form.sumber === 'kas_tangan' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500')}>
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-left flex-1">
                        <div className="text-xs font-bold">Kas di Tangan → Bank</div>
                        <div className="text-[10px] text-slate-500">Setor tunai / TF ke Bank (Kas berkurang, Bank bertambah)</div>
                      </div>
                      {form.sumber === 'kas_tangan' && <CheckCircle className="w-4 h-4 text-sky-600" />}
                    </button>
                    <button type="button" onClick={() => setForm(f => ({ ...f, sumber: 'bank_mandiri' }))}
                      className={'w-full flex items-center gap-3 px-3 py-2.5 rounded border-2 text-sm font-semibold transition-all ' + (form.sumber === 'bank_mandiri' ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
                      <div className={'w-7 h-7 rounded flex items-center justify-center ' + (form.sumber === 'bank_mandiri' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500')}>
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-left flex-1">
                        <div className="text-xs font-bold">Bank → Kas di Tangan</div>
                        <div className="text-[10px] text-slate-500">Tarik tunai dari Bank (Bank berkurang, Kas bertambah)</div>
                      </div>
                      {form.sumber === 'bank_mandiri' && <CheckCircle className="w-4 h-4 text-sky-600" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Keterangan */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {form.mode === 'transfer' ? 'Keterangan (Opsional)' : 'Keterangan / Pengeluaran'}
                </label>
                <input
                  type="text"
                  placeholder={form.mode === 'transfer'
                    ? (form.sumber === 'kas_tangan'
                        ? 'Contoh: Setor tunai ke rekening Bank...'
                        : 'Contoh: Tarik tunai untuk kas kecil...')
                    : (currentTab === 'toko'
                        ? 'Contoh: BELI PER, BELI SPAREPART CASH, ANGGARAN BENSIN...'
                        : 'Contoh: BELI MAJUN, OLI TES, MAKAN SIANG MEKANIK...')}
                  value={form.keterangan} onChange={e => setForm(f => ({ ...f, keterangan: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded text-sm text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>

              {/* Jumlah */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {form.mode === 'transfer' ? 'Jumlah Pengalihan (Rp)' : 'Jumlah Pengeluaran (Rp)'}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">Rp</span>
                  <input type="number" placeholder="0" value={form.jumlah} onChange={e => setForm(f => ({ ...f, jumlah: e.target.value }))}
                    className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded text-sm font-bold text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-300" min="0" />
                </div>
                {form.jumlah && !isNaN(Number(form.jumlah)) && <p className="text-[11px] text-slate-500 mt-1 ml-1">{formatRp(Number(form.jumlah))}</p>}
              </div>

              {/* Sumber Dana (Pengeluaran Mode) */}
              {form.mode === 'pengeluaran' && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 mb-1.5">
                    <ArrowDownRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    Ambil dari (Sumber Dana)
                  </label>
                  <div className="space-y-2">
                    {SUMBER_OPTIONS.map(opt => (
                      <button key={opt.value} type="button" onClick={() => setForm(f => ({ ...f, sumber: opt.value }))}
                        className={'w-full flex items-center gap-3 px-3 py-2.5 rounded border-2 text-sm font-semibold transition-all ' + (form.sumber === opt.value ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
                        <div className={'w-7 h-7 rounded flex items-center justify-center ' + (form.sumber === opt.value ? 'bg-blue-500' : 'bg-slate-100')}>
                          {opt.value === 'kas_tangan' ? <Banknote className={'w-3.5 h-3.5 ' + (form.sumber === opt.value ? 'text-white' : 'text-slate-500')} /> : <Building2 className={'w-3.5 h-3.5 ' + (form.sumber === opt.value ? 'text-white' : 'text-slate-500')} />}
                        </div>
                        <div className="text-left flex-1">
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[10px] text-slate-500">
                            {opt.value === 'kas_tangan' ? 'Mengurangi saldo Kas di Tangan (Cash)' : 'Mengurangi saldo rekening Bank (TF)'}
                          </div>
                        </div>
                        {form.sumber === opt.value && <CheckCircle className="w-4 h-4 text-blue-600" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview */}
              {form.jumlah && !isNaN(Number(form.jumlah)) && Number(form.jumlah) > 0 && (() => {
                const amt = Math.abs(Number(form.jumlah));
                if (form.mode === 'transfer') {
                  const isKasToBank = form.sumber === 'kas_tangan';
                  const delta = editingManual && editingManual.type === 'transfer_dana'
                    ? (editingManual.sumberDana === 'kas_tangan' ? (editingManual.kredit || editingManual.debet || 0) : -(editingManual.kredit || editingManual.debet || 0))
                    : 0;
                  const baseKas = summary.saldoKas + delta;
                  const baseBank = summary.saldoBank - delta;
                  const nextKas = baseKas + (isKasToBank ? -amt : amt);
                  const nextBank = baseBank + (isKasToBank ? amt : -amt);
                  return (
                    <div className="rounded p-3 text-xs bg-sky-50 text-sky-800 border border-sky-200 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5">
                        <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>{formatRp(amt)} dipindahkan dari {isKasToBank ? 'Kas di Tangan ke Bank' : 'Bank ke Kas di Tangan'}</span>
                      </div>
                      <div className="text-[11px] text-sky-700">
                        Estimasi Saldo Kas: <b className="font-mono">{formatRp(nextKas)}</b> · Estimasi Saldo Bank: <b className="font-mono">{formatRp(nextBank)}</b>
                      </div>
                      <div className="text-[10px] text-sky-600">
                        Tidak dihitung sebagai beban, sehingga laba bersih tetap sama.
                      </div>
                    </div>
                  );
                }
                return (
                  <div className="rounded p-3 text-xs font-medium bg-red-50 text-red-700 border border-red-100 flex items-center gap-1.5">
                    <ArrowDownRight className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>{formatRp(amt)} akan dikurangi dari {SUMBER_OPTIONS.find(s => s.value === form.sumber)?.label}</span>
                  </div>
                );
              })()}

              {/* Error */}
              {saveError && (
                <div className="flex items-start gap-2 rounded p-3 text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span className="break-words">{saveError}</span>
                </div>
              )}

              {/* Buttons */}
              <div className="flex gap-3 pt-1">
                <button onClick={() => { setShowAddModal(false); setEditingManual(null); setSaveError(null); resetForm(); }}
                  disabled={isSavingExpense}
                  className="flex-1 px-4 py-2.5 rounded border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 transition-all disabled:opacity-50">Batal</button>
                <button
                  onClick={handleSaveExpense}
                  disabled={isSavingExpense || (form.mode === 'pengeluaran' && !form.keterangan.trim()) || !form.jumlah || isNaN(Number(form.jumlah)) || Number(form.jumlah) <= 0}
                  className={'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed ' + (form.mode === 'transfer' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-blue-600 hover:bg-blue-700')}

                >
                  <Save className="w-4 h-4" />
                  {isSavingExpense
                    ? 'Menyimpan...'
                    : editingManual
                      ? 'Simpan Perubahan'
                      : form.mode === 'transfer'
                        ? 'Simpan Pengalihan'
                        : 'Simpan Pengeluaran'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
