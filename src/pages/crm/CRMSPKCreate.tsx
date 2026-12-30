import { usePreferences } from './CRMPreferences';
import { checkPartStock } from '../../lib/spkStock';
import { partUnit, partUnitOptions } from '../../types';
import { NotaCorporatePrint, ReminderPanel } from './ServiceInvoice';
import type { ServiceReminder } from '../../types';
import { customerTypeLookup } from '../../lib/spkCustomerType';
import { kmDigits } from '../../lib/odometer';
import React, { useState, useMemo, useCallback } from 'react';
import {
  ChevronLeft, ChevronRight, Search, Car, User, Phone, MapPin,
  CheckCircle, AlertTriangle, XCircle, Plus, Trash2, Printer,
  Save, Clock, Wrench, FileText, ClipboardList, Receipt, CreditCard,
  Banknote, Check, ArrowLeft, Calendar, Hash, Gauge, Palette,
  Settings2, AlertCircle, Info, RefreshCw, DollarSign, Percent,
  ShoppingCart, BarChart3, ChevronDown, Fuel, UserCheck, ShieldCheck,
  Building, CheckSquare, Layers, Users, Share2
} from 'lucide-react';
import {
  CustomerItem, SACheckItem, SACheckResult,
  SPKSparepart, SPKJasa, EmployeeItem, CRMOrder, InventoryItem
} from '../../types';
import { addSPK, saveBookingSPK, DEFAULT_EMPLOYEES } from '../../lib/firestoreService';

/* ─── PROPS ──────────────────────────────────────────────────────────── */
interface CRMSPKCreateProps {
  orders?: CRMOrder[];
  customers?: CustomerItem[];
  employees?: EmployeeItem[];
  inventory?: InventoryItem[];
  onNavigate: (page: any) => void;
  initialCustomer?: CustomerItem | null;
  editingOrder?: CRMOrder | null;
  onSaveSuccess?: () => void;
}

/* ─── HELPERS ────────────────────────────────────────────────────────── */
const uid = () => Math.random().toString(36).substring(2, 9);
const formatRp = (n: number) =>
  'Rp ' + Math.round(n || 0).toLocaleString('id-ID');

function makeCheck(label: string): SACheckItem {
  return { id: uid(), label, result: '', catatan: '' };
}

/* ─── CHECKLIST DATA ─────────────────────────────────────────────────── */
const EKSTERIOR_ITEMS = [
  'Body & Panel Pintu', 'Cat & Poles Bodi', 'Kaca Depan & Belakang',
  'Lampu Depan (Headlamp)', 'Lampu Belakang (Tailamp)',
  'Bumper Depan & Belakang', 'Spion Kiri & Kanan',
  'Wiper Depan & Belakang', 'Antena & Roof Rail', 'Handle Pintu & Kunci',
].map(makeCheck);

const INTERIOR_ITEMS = [
  'Dashboard & Panel Instrumen', 'AC Kabin & Blower',
  'Audio / Head Unit', 'Kursi & Sandaran', 'Karpet & Plafon',
  'Power Window Semua Pintu', 'Sabuk Pengaman (Seatbelt)',
  'Central Lock & Alarm', 'Handle & Trim Pintu', 'Spidometer & Indikator',
].map(makeCheck);

const MESIN_ITEMS = [
  'Oli Mesin (Level & Kondisi)', 'Filter Oli Mesin', 'Filter Udara',
  'Air Radiator & Coolant', 'Aki / Baterai (Tegangan)',
  'Alternator & Dinamo Starter', 'V-Belt & Timing Belt',
  'Busi & Kabel Busi', 'Selang & Klem Radiator',
  'Sistem Bahan Bakar & Injektor', 'Catalytic Converter & Knalpot', 'Kompresor & Extra Fan AC',
].map(makeCheck);

const KAKI_ITEMS = [
  'Ban Depan (Tekanan & Keausan)', 'Ban Belakang (Tekanan & Keausan)',
  'Rem Depan (Kampas & Cakram)', 'Rem Belakang (Kampas & Tromol)',
  'Minyak Rem (Level & Kondisi)', 'Shock Absorber Depan',
  'Shock Absorber Belakang', 'Tie Rod & Ball Joint',
  'Sistem Kemudi (Rack End / EPS)', 'Kopling / Transmisi Matic',
  'CV Joint & As Roda', 'Per / Pegas Suspensi',
].map(makeCheck);

const LPA_ITEMS = [
  'Kunci Kontak & Remote Kendaraan', 'Buku Servis & STNK Asli',
  'Ban Serep & Toolkit Lengkap', 'Dongkrak & Kunci Roda',
  'Kelengkapan Interior (Karpet, Barang Pelanggan)', 'Kebersihan Eksterior & Body',
  'Kebersihan Interior & Kabin Wangi', 'Semua Lampu & Indikator Berfungsi Normal',
  'AC Dingin & Blower Berfungsi Normal', 'Audio & Kelistrikan Normal',
  'Power Window & Central Lock Berfungsi', 'Rem Utama & Rem Parkir Pakem',
  'Tekanan Semua Ban Sesuai Standar', 'Tidak Ada Kebocoran Oli / Air / Minyak Rem',
].map(makeCheck);

/* ─── STEP CONFIG ────────────────────────────────────────────────────── */
const STEPS = [
  { id: 1, label: 'Informasi Kendaraan & Staf', short: 'Kendaraan & Staf', icon: Car,           desc: 'Data mobil, pelanggan & penugasan staf' },
  { id: 2, label: 'Pengecekan SA (4 Tahap)',   short: 'Inspeksi SA',       icon: ClipboardList, desc: 'Pemeriksaan 44 titik komponen' },
  { id: 3, label: 'Nota Sparepart & Jasa',      short: 'Sparepart & Jasa',  icon: ShoppingCart,  desc: 'Rincian material, jasa & diskon' },
  { id: 4, label: 'Lembar LPA Akhir',           short: 'LPA Akhir',         icon: FileText,      desc: 'Quality control & uji jalan' },
  { id: 5, label: 'Nota Resmi & Pembayaran',    short: 'Nota & Selesai',    icon: Receipt,       desc: 'Pembayaran, simpan & cetak nota' },
];

/* ─── RESULT BUTTON GROUP ────────────────────────────────────────────── */
function ResultBtnGroup({ value, onChange }: { value: SACheckResult; onChange: (v: SACheckResult) => void }) {
  return (
    <div className="flex gap-1">
      {(['ok', 'perhatian', 'segera'] as SACheckResult[]).map(v => {
        const cfg = {
          ok:        { label: 'OK',      Icon: CheckCircle,   active: 'bg-emerald-500 text-white border-emerald-500', inactive: 'bg-white text-slate-400 border-slate-200 hover:border-emerald-300 hover:text-emerald-600' },
          perhatian: { label: 'Perlu',   Icon: AlertTriangle, active: 'bg-amber-500 text-white border-amber-500',     inactive: 'bg-white text-slate-400 border-slate-200 hover:border-amber-300 hover:text-amber-600' },
          segera:    { label: 'Ganti',   Icon: XCircle,       active: 'bg-blue-500 text-white border-blue-500',         inactive: 'bg-white text-slate-400 border-slate-200 hover:border-blue-300 hover:text-blue-600' },
        }[v];
        const active = value === v;
        return (
          <button key={v} type="button" onClick={() => onChange(active ? '' : v)}
            className={`flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-bold border transition-all ${active ? cfg.active : cfg.inactive}`}>
            <cfg.Icon size={11} /> {cfg.label}
          </button>
        );
      })}
    </div>
  );
}

/* ─── SA CHECK TABLE ─────────────────────────────────────────────────── */
function SACheckTable({ title, icon, items, onChange }: {
  title: string; icon: React.ReactNode;
  items: SACheckItem[]; onChange: (u: SACheckItem[]) => void;
}) {
  const upd = (i: number, p: Partial<SACheckItem>) => {
    const c = [...items]; c[i] = { ...c[i], ...p }; onChange(c);
  };
  const ok   = items.filter(x => x.result === 'ok').length;
  const warn = items.filter(x => x.result === 'perhatian').length;
  const bad  = items.filter(x => x.result === 'segera').length;
  const unchecked = items.filter(x => !x.result).length;
  const pct = Math.round(((items.length - unchecked) / items.length) * 100);

  return (
    <div className="bg-white rounded border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center">{icon}</span>
          <div>
            <h4 className="text-sm font-black text-slate-800">{title}</h4>
            <p className="text-[11px] text-slate-400">{items.length} komponen diperiksa</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-2 text-[11px] font-bold">
            <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-1 rounded"><CheckCircle size={10} />{ok}</span>
            <span className="flex items-center gap-1 text-amber-600 bg-amber-50 px-2 py-1 rounded"><AlertTriangle size={10} />{warn}</span>
            <span className="flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-1 rounded"><XCircle size={10} />{bad}</span>
          </div>
          <div className="text-right hidden sm:block">
            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5">{pct}% diperiksa</p>
          </div>
        </div>
      </div>

      {/* Rows */}
      <div className="divide-y divide-slate-50">
        {items.map((item, i) => (
          <div key={item.id} className={`px-5 py-3 transition-colors ${item.result === 'segera' ? 'bg-blue-50/50' : item.result === 'perhatian' ? 'bg-amber-50/40' : item.result === 'ok' ? 'bg-emerald-50/20' : 'hover:bg-slate-50/50'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-2.5 flex-1">
                <span className="w-5 h-5 rounded bg-slate-100 flex items-center justify-center text-[10px] text-slate-400 font-bold flex-shrink-0">{i + 1}</span>
                <span className="text-xs font-semibold text-slate-700">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-7 sm:ml-0">
                <ResultBtnGroup value={item.result} onChange={r => upd(i, { result: r })} />
              </div>
            </div>
            {(item.result === 'perhatian' || item.result === 'segera') && (
              <div className="mt-2 ml-7">
                <input type="text" value={item.catatan}
                  onChange={e => upd(i, { catatan: e.target.value })}
                  placeholder="Catatan detail kondisi..."
                  className={`w-full text-xs px-3 py-2 rounded border focus:outline-none font-medium ${item.result === 'segera' ? 'bg-blue-50 border-blue-200 placeholder-blue-300 focus:border-blue-400' : 'bg-amber-50 border-amber-200 placeholder-amber-300 focus:border-amber-400'}`}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* --- CORPORATE PRINTABLE NOTA / INVOICE (A4 OPTIMIZED) --- */

/* ═══════════════════════════════════════════════════════════════════════ */
/*  MAIN PAGE COMPONENT                                                    */
/* ═══════════════════════════════════════════════════════════════════════ */
export function CRMSPKCreate({ orders = [], customers = [], employees = [], inventory = [], onNavigate, editingOrder, initialCustomer, onSaveSuccess }: CRMSPKCreateProps) {
  const [step, setStep] = useState(1);
  const recordId = React.useRef(editingOrder?.id);
  const saveLock = React.useRef(false);
  const createdAt = React.useRef(editingOrder?.createdAt);
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(toastTimer.current), []);
  const spkRoot = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const main = spkRoot.current?.closest('main');
    if (main) main.scrollTop = 0;
  }, [step]);
  const [saving, setSaving] = useState(false);
  const [issued, setIssued] = useState(false);
  const isFinal = step === STEPS.length && issued;
  const [activeCheckTab, setActiveCheckTab] = useState(0);
  const [draftToast, setDraftToast] = useState(false);

  // Catalog Picker Modals
  const [showPartCatalogModal, setShowPartCatalogModal] = useState(false);
  const [showJasaCatalogModal, setShowJasaCatalogModal] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogJasaTab, setCatalogJasaTab] = useState<'all' | 'paket' | 'reguler'>('all');

  // Focused Autocomplete Dropdown State
  const [activePartSearchId, setActivePartSearchId] = useState<string | null>(null);
  const [activeJasaSearchId, setActiveJasaSearchId] = useState<string | null>(null);

  /* ── Step 1: Data Pelanggan & Kendaraan & Staf ── */
  const [platSearch, setPlatSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null);
  const [kilometer, setKilometer] = useState('');
  const [noRangka, setNoRangka] = useState('');
  const [noMesin, setNoMesin] = useState('');
  const [fuelType, setFuelType] = useState('Bensin');
  const [keluhan, setKeluhan] = useState('');

  // Staff Dropdowns (Dynamic from Employee list)
  const [selectedSaId, setSelectedSaId] = useState('');
  const [saCustomName, setSaCustomName] = useState('');
  const [selectedFaId, setSelectedFaId] = useState('');
  const [faCustomName, setFaCustomName] = useState('');
  const [selectedMekanikId, setSelectedMekanikId] = useState('');
  const [mekanikCustomName, setMekanikCustomName] = useState('');
  const [selectedKasirId, setSelectedKasirId] = useState('');
  const [kasirCustomName, setKasirCustomName] = useState('');

  /* ── Step 2: SA Check ── */
  const [eksterior, setEksterior]   = useState<SACheckItem[]>(EKSTERIOR_ITEMS.map(i => ({ ...i, id: uid() })));
  const [interior, setInterior]     = useState<SACheckItem[]>(INTERIOR_ITEMS.map(i => ({ ...i, id: uid() })));
  const [mesin, setMesin]           = useState<SACheckItem[]>(MESIN_ITEMS.map(i => ({ ...i, id: uid() })));
  const [kakiKaki, setKakiKaki]     = useState<SACheckItem[]>(KAKI_ITEMS.map(i => ({ ...i, id: uid() })));
  const [saCatatan, setSaCatatan]   = useState('');

  /* ── Step 3: Sparepart & Jasa ── */
  const [spareparts, setSpareparts] = useState<SPKSparepart[]>([]);
  const [jasaList, setJasaList]     = useState<SPKJasa[]>([]);
  const [diskon, setDiskon]         = useState(0);
  const prefs = usePreferences();
  const [pajak, setPajak]           = useState(prefs.tax);

  /* ── Step 4: LPA ── */
  const [lpaChecklist, setLpaChecklist] = useState<SACheckItem[]>(LPA_ITEMS.map(i => ({ ...i, id: uid() })));
  const [lpaTestDrive, setLpaTestDrive] = useState(true);
  const [lpaCatatan, setLpaCatatan]     = useState('');

  /* ── Step 5: Pembayaran & Nota Akhir ── */
  const [metodeBayar, setMetodeBayar] = useState<'cash' | 'transfer' | 'kredit'>(prefs.payment);
  const [serviceReminders, setServiceReminders] = useState<ServiceReminder[]>([]);
  const [dibayar, setDibayar]         = useState(0);

  const safeEmployees = employees || [];
  const safeCustomers = customers || [];
  const safeInventory = inventory || [];

  // Filter inventory by type
  const inventoryParts = useMemo(() => {
    return safeInventory.filter(i => (i.type === 'sparepart' || !i.type) && i.isActive !== false);
  }, [safeInventory]);

  const inventoryJasa = useMemo(() => {
    return safeInventory
      .filter(i => i.type === 'jasa' && i.isActive !== false)
      .map(i => {
        const isPaketPromo = Boolean(
          i.isPaketPromo ||
          (i.porsiJasa != null && i.porsiJasa > 0) ||
          (i.name || '').toUpperCase().includes('PROMO') ||
          (i.skuCode || '').toUpperCase().startsWith('PROMO') ||
          (i.skuCode || '').toUpperCase().startsWith('PKT')
        );
        return {
          ...i,
          isPaketPromo,
        };
      });
  }, [safeInventory]);

  const paketJasaCount = useMemo(() => inventoryJasa.filter(j => j.isPaketPromo).length, [inventoryJasa]);
  const regulerJasaCount = useMemo(() => inventoryJasa.length - paketJasaCount, [inventoryJasa, paketJasaCount]);

  const filteredCatalogJasa = useMemo(() => {
    const q = (catalogSearch || '').toLowerCase().trim();
    const isKeywordPromo = q.includes('promo') || q.includes('paket') || q.includes('pembagian');

    return inventoryJasa.filter(j => {
      // Filter berdasarkan Tab
      if (catalogJasaTab === 'paket' && !j.isPaketPromo) return false;
      if (catalogJasaTab === 'reguler' && j.isPaketPromo) return false;

      if (!q) return true;

      // Jika user mencari promo/paket/pembagian dan item ini paket promo, langsung sertakan
      if (isKeywordPromo && j.isPaketPromo) return true;

      const matchName = (j.name || '').toLowerCase().includes(q);
      const matchCategory = (j.category && String(j.category).toLowerCase().includes(q));
      const matchSku = (j.skuCode && String(j.skuCode).toLowerCase().includes(q));
      const matchMaterial = (j.materialDesc && String(j.materialDesc).toLowerCase().includes(q));

      return matchName || matchCategory || matchSku || matchMaterial;
    });
  }, [inventoryJasa, catalogSearch, catalogJasaTab]);

  // Initialize or Pre-fill when editing an existing Order/SPK
  const initialized = React.useRef('');
  React.useEffect(() => {
    if (editingOrder) {
      if (initialized.current === editingOrder.id) return;
      initialized.current = editingOrder.id;
      setServiceReminders(editingOrder.serviceReminders ?? []);
      recordId.current = editingOrder.id;
      createdAt.current = editingOrder.createdAt;
      if (editingOrder.draftStep && editingOrder.draftStep >= 1 && editingOrder.draftStep <= STEPS.length) {
        setStep(editingOrder.draftStep);
        setActiveCheckTab(editingOrder.draftCheckTab ?? 0);
      }
      setLpaTestDrive(editingOrder.lpaTestDriveOk ?? true);
      const existingCust: CustomerItem = safeCustomers.find(c => editingOrder.customerId
        ? c.id === editingOrder.customerId
        :
        (editingOrder.phone && c.phone === editingOrder.phone) ||
        (editingOrder.customerName && c.name.toLowerCase() === editingOrder.customerName?.toLowerCase()) ||
        (editingOrder.licensePlate && c.licensePlate?.toLowerCase() === editingOrder.licensePlate?.toLowerCase())
      ) || {
        id: editingOrder.customerId || ('cust-' + editingOrder.id),
        name: editingOrder.customerName || 'Pelanggan',
        phone: editingOrder.phone || '',
        address: editingOrder.locationAddress || '',
        carBrand: editingOrder.carBrand || 'Toyota',
        carModel: editingOrder.carModel || '',
        carYear: editingOrder.carYear || '2022',
        licensePlate: editingOrder.licensePlate || '',
        customerType: editingOrder.customerType || 'BARU',
        createdAt: editingOrder.createdAt || new Date().toISOString(),
      };

      const profile = editingOrder.status === 'pending' ? {
        ...existingCust,
        carBrand: editingOrder.carBrand || existingCust.carBrand,
        carModel: editingOrder.carModel || existingCust.carModel,
        carYear: editingOrder.carYear || existingCust.carYear,
        licensePlate: editingOrder.licensePlate || existingCust.licensePlate,
      } : existingCust;
      setSelectedCustomer(profile);
      setPlatSearch(profile.licensePlate || '');
      setKilometer(kmDigits(editingOrder.kilometer || (editingOrder.status === 'pending' ? profile.kilometer : '')));
      setNoRangka(editingOrder.noRangka || profile.vinNumber || '');
      setNoMesin(editingOrder.noMesin || profile.engineNumber || '');
      setFuelType(editingOrder.status === 'pending' ? profile.fuelType || 'Bensin' : editingOrder.fuelType || profile.fuelType || 'Bensin');
      setKeluhan(editingOrder.keluhan ?? editingOrder.notes ?? '');

      // Match SA
      if (editingOrder.saId) {
        setSelectedSaId(editingOrder.saId);
        setSaCustomName(editingOrder.saName || '');
      } else if (editingOrder.saName) {
        const found = safeEmployees.find(e => e.name.toLowerCase() === editingOrder.saName?.toLowerCase());
        if (found) {
          setSelectedSaId(found.id);
        } else {
          setSelectedSaId('custom');
          setSaCustomName(editingOrder.saName);
        }
      }

      // Match Mekanik
      if (editingOrder.mekanikId) {
        setSelectedMekanikId(editingOrder.mekanikId);
        setMekanikCustomName(editingOrder.mekanikName || '');
      } else if (editingOrder.mekanikName) {
        const found = safeEmployees.find(e => e.name.toLowerCase() === editingOrder.mekanikName?.toLowerCase());
        if (found) {
          setSelectedMekanikId(found.id);
        } else {
          setSelectedMekanikId('custom');
          setMekanikCustomName(editingOrder.mekanikName);
        }
      }

      // Match FA
      if (editingOrder.faId) {
        setSelectedFaId(editingOrder.faId);
        setFaCustomName(editingOrder.faName || '');
      } else if (editingOrder.faName) {
        const found = safeEmployees.find(e => e.name.toLowerCase() === editingOrder.faName?.toLowerCase());
        if (found) {
          setSelectedFaId(found.id);
        } else {
          setSelectedFaId('custom');
          setFaCustomName(editingOrder.faName);
        }
      }

      // Match Kasir
      if (editingOrder.kasirId) {
        setSelectedKasirId(editingOrder.kasirId);
        setKasirCustomName(editingOrder.kasirName || '');
      } else if (editingOrder.kasirName) {
        const found = safeEmployees.find(e => e.name.toLowerCase() === editingOrder.kasirName?.toLowerCase());
        if (found) {
          setSelectedKasirId(found.id);
        } else {
          setSelectedKasirId('custom');
          setKasirCustomName(editingOrder.kasirName);
        }
      }

      // Booking requests are not invoice lines. Restore only explicitly saved items.
      setSpareparts(editingOrder.spareparts ?? []);
      setJasaList(editingOrder.jasaList ?? []);

      if (editingOrder.saCheckEksterior && editingOrder.saCheckEksterior.length > 0) setEksterior(editingOrder.saCheckEksterior);
      if (editingOrder.saCheckInterior && editingOrder.saCheckInterior.length > 0) setInterior(editingOrder.saCheckInterior);
      if (editingOrder.saCheckMesin && editingOrder.saCheckMesin.length > 0) setMesin(editingOrder.saCheckMesin);
      if (editingOrder.saCheckKakiKaki && editingOrder.saCheckKakiKaki.length > 0) setKakiKaki(editingOrder.saCheckKakiKaki);
      if (editingOrder.lpaChecklist && editingOrder.lpaChecklist.length > 0) setLpaChecklist(editingOrder.lpaChecklist);
      if (editingOrder.saCatatanUmum) setSaCatatan(editingOrder.saCatatanUmum);
      if (editingOrder.lpaCatatan) setLpaCatatan(editingOrder.lpaCatatan);
      if (typeof editingOrder.diskon === 'number') setDiskon(editingOrder.diskon);
      if (typeof editingOrder.pajakPersen === 'number') setPajak(editingOrder.pajakPersen);
      if (editingOrder.metodePembayaran) setMetodeBayar(editingOrder.metodePembayaran);
      if (typeof editingOrder.dibayar === 'number') setDibayar(editingOrder.dibayar);
    } else if (initialCustomer && !initialized.current) {
      initialized.current = initialCustomer.id;
      handleSelectCustomer(initialCustomer);
    }
  }, [editingOrder, initialCustomer, safeCustomers, safeEmployees]);

  /* ── Filter Staff strictly by HRD Role ── */
  const activeEmployees = useMemo(() => {
    return safeEmployees.filter(e => e.status !== 'inactive');
  }, [safeEmployees]);

  const saList = useMemo(() => {
    return activeEmployees.filter(e => e.role === 'SA' || e.role === 'Manager');
  }, [activeEmployees]);

  const faList = useMemo(() => {
    return activeEmployees.filter(e => e.role === 'FA' || e.role === 'Foreman' || e.role === 'Manager');
  }, [activeEmployees]);

  const mekanikList = useMemo(() => {
    return activeEmployees.filter(e => e.role === 'Mekanik');
  }, [activeEmployees]);

  const kasirList = useMemo(() => {
    return activeEmployees.filter(e => e.role === 'Kasir' || e.role === 'FA');
  }, [activeEmployees]);

  // Derive active names — returns null when nothing has been selected yet
  const effectiveSaName = useMemo(() => {
    if (!selectedSaId) return null;
    if (selectedSaId === 'custom') return saCustomName || null;
    const found = safeEmployees.find(e => e.id === selectedSaId);
    return found ? found.name : (saCustomName || null);
  }, [selectedSaId, saCustomName, safeEmployees]);

  const effectiveFaName = useMemo(() => {
    if (!selectedFaId) return null;
    if (selectedFaId === 'custom') return faCustomName || null;
    const found = safeEmployees.find(e => e.id === selectedFaId);
    return found ? found.name : (faCustomName || null);
  }, [selectedFaId, faCustomName, safeEmployees]);

  const effectiveMekanikName = useMemo(() => {
    if (!selectedMekanikId) return null;
    if (selectedMekanikId === 'custom') return mekanikCustomName || null;
    const found = safeEmployees.find(e => e.id === selectedMekanikId);
    return found ? found.name : (mekanikCustomName || null);
  }, [selectedMekanikId, mekanikCustomName, safeEmployees]);

  const effectiveKasirName = useMemo(() => {
    if (!selectedKasirId) return null;
    if (selectedKasirId === 'custom') return kasirCustomName || null;
    const found = safeEmployees.find(e => e.id === selectedKasirId);
    return found ? found.name : (kasirCustomName || null);
  }, [selectedKasirId, kasirCustomName, safeEmployees]);

  /* ── SPK Number ── */
  const spkNumber = useMemo(() => {
    if (editingOrder?.spkNumber) return editingOrder.spkNumber;
    if (editingOrder?.id) return editingOrder.id;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `SPK/${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}/${uid().toUpperCase()}`;
  }, [editingOrder]);

  /* ── Financials ── */
  const subParts  = spareparts.reduce((s, p) => s + (p.qty || 0) * (p.hargaSatuan || 0), 0);
  const subJasa   = jasaList.reduce((s, j) => s + (j.harga || 0), 0);
  const subtotal  = subParts + subJasa;
  const discAmt   = subtotal * (diskon / 100);
  const taxAmt    = (subtotal - discAmt) * (pajak / 100);
  const grand     = Math.round(subtotal - discAmt + taxAmt);
  const kembalian = Math.max(0, dibayar - grand);

  /* ── Autocomplete ── */
  const platSuggestions = useMemo(() => {
    const q = platSearch.toLowerCase().replace(/\s/g, '');
    if (!q) return safeCustomers.slice(0, 10);
    return safeCustomers.filter(c =>
      (c.licensePlate || '').toLowerCase().replace(/\s/g, '').includes(q) ||
      (c.name || '').toLowerCase().includes(q) ||
      (((c.carBrand || '') + ' ' + (c.carModel || '')).toLowerCase()).includes(q)
    ).slice(0, 10);
  }, [platSearch, safeCustomers]);

  /* ── Select Customer Callback ── */
  const handleSelectCustomer = (c: CustomerItem) => {
    setServiceReminders([]);
    setSelectedCustomer(c);
    setPlatSearch(c.licensePlate);
    setKilometer(kmDigits(c.kilometer));
    setNoRangka(c.vinNumber || "");
    setNoMesin(c.engineNumber || "");
    setFuelType(c.fuelType || "Bensin");
  };

  /* ── Sparepart CRUD ── */
  const addPart   = () => setSpareparts(p => [...p, { id: uid(), nama: '', qty: 1, satuan: 'pcs', hargaSatuan: 0 }]);
  const updPart   = (id: string, patch: Partial<SPKSparepart>) => setSpareparts(p => p.map(x => x.id === id ? { ...x, ...patch } : x));
  const delPart   = (id: string) => setSpareparts(p => p.filter(x => x.id !== id));
  const addJasa_  = () => setJasaList(j => [...j, { id: uid(), nama: '', harga: 0 }]);
  const updJasa   = (id: string, patch: Partial<SPKJasa>) => setJasaList(j => j.map(x => x.id === id ? { ...x, ...patch } : x));
  const delJasa   = (id: string) => setJasaList(j => j.filter(x => x.id !== id));

  /* ── Navigation validation ── */
  const savedOrder = orders.find(o => o.id === recordId.current) ?? editingOrder;
  const stockRows = useMemo(() => checkPartStock(spareparts, inventoryParts, savedOrder?.stockUsage),
    [spareparts, inventoryParts, savedOrder?.stockUsage]);
  const stockError = stockRows.find(row => row.error)?.error;
  const canGoNext = () => {
    if (step === 1) return !!selectedCustomer;
    if (step === 3) return !stockError && (spareparts.length > 0 || jasaList.length > 0);
    return true;
  };

  /* ── SA summary counts ── */
  const allChecks = [...eksterior, ...interior, ...mesin, ...kakiKaki];
  const allOk     = allChecks.filter(x => x.result === 'ok').length;
  const allWarn   = allChecks.filter(x => x.result === 'perhatian').length;
  const allBad    = allChecks.filter(x => x.result === 'segera').length;
  const allTotal  = allChecks.length;

  /* ── Save SPK (Draft or Final) ── */
  const handleSave = async (isDraft = false, targetStep = step) => {
    if (saveLock.current || (!isDraft && step !== STEPS.length)) return;
    if (!selectedCustomer) {
      alert('Pilih pelanggan dan unit kendaraan terlebih dahulu pada Langkah 1.');
      return;
    }
    if (stockError) {
      alert(stockError);
      return;
    }
    if (spareparts.some(p => p.inventoryId && (!Number.isFinite(p.qty) || p.qty <= 0))) {
      alert('Jumlah sparepart dari katalog harus lebih dari nol.');
      return;
    }
    saveLock.current = true;
    setSaving(true);
    setDraftToast(false);
    try {
      createdAt.current ??= new Date().toISOString();
      const customerType = customerTypeLookup(orders)({
        id: recordId.current,
        createdAt: createdAt.current,
        customerId: selectedCustomer.id,
        phone: selectedCustomer.phone,
      });
      const docPayload: any = {
        customerType,
        spkNumber,
        createdAt: createdAt.current,
        draftStep: isDraft ? targetStep : undefined,
        draftCheckTab: isDraft ? activeCheckTab : undefined,
        updatedAt: new Date().toISOString(),
        status: isDraft ? 'draft' : 'selesai',
        customerId: selectedCustomer.id,
        kmRecordedAt: editingOrder && editingOrder.status !== 'pending'
          ? editingOrder.kmRecordedAt || editingOrder.createdAt : new Date().toISOString(),
        customerName: selectedCustomer.name,
        phone: selectedCustomer.phone,
        address: selectedCustomer.address,
        carBrand: selectedCustomer.carBrand,
        carModel: selectedCustomer.carModel,
        carYear: selectedCustomer.carYear,
        licensePlate: selectedCustomer.licensePlate,
        transmission: selectedCustomer.transmission || 'Matic',
        carColor: selectedCustomer.carColor || '',
        kilometer,
        noRangka,
        noMesin,
        fuelType,
        keluhan,
        saId: selectedSaId,
        saName: effectiveSaName || '',
        faId: selectedFaId,
        faName: effectiveFaName || '',
        mekanikId: selectedMekanikId,
        mekanikName: effectiveMekanikName || '',
        kasirId: selectedKasirId,
        kasirName: effectiveKasirName || '',
        saCheckEksterior: eksterior,
        saCheckInterior: interior,
        saCheckMesin: mesin,
        saCheckKakiKaki: kakiKaki,
        saAdvisorName: effectiveSaName || '',
        saCatatanUmum: saCatatan,
        spareparts,
        jasaList,
        diskon,
        pajakPersen: pajak,
        lpaChecklist,
        lpaTeknisi: effectiveMekanikName || '',
        lpaTestDriveOk: lpaTestDrive,
        lpaCatatan,
        metodePembayaran: metodeBayar,
        serviceReminders,
        grandTotal: grand,
        dibayar,
        kembalian,
      };

      const orderPayload: Partial<CRMOrder> = {
        customerName: selectedCustomer.name,
        phone: selectedCustomer.phone,
        carBrand: selectedCustomer.carBrand,
        carModel: selectedCustomer.carModel,
        carYear: selectedCustomer.carYear,
        licensePlate: selectedCustomer.licensePlate,
        locationAddress: editingOrder?.locationAddress || selectedCustomer.address,
        serviceType: jasaList[0]?.nama || 'Servis & Perbaikan SPK',
        totalPrice: grand,
        status: isDraft ? (editingOrder?.status === 'completed' ? 'completed' : 'process') : 'completed',
        saName: effectiveSaName || '',
        mekanikName: effectiveMekanikName || '',
        customerType,
        kilometer,
        noRangka,
        noMesin,
        fuelType,
        notes: keluhan,
        spareparts,
        jasaList,
        saCheckEksterior: eksterior,
        saCheckInterior: interior,
        saCheckMesin: mesin,
        saCheckKakiKaki: kakiKaki,
        lpaChecklist,
        saCatatanUmum: saCatatan,
        lpaCatatan,
        diskon,
        pajakPersen: pajak,
        metodePembayaran: metodeBayar,
        dibayar,
        kembalian,
      };

      if (recordId.current) {
        await saveBookingSPK({ ...editingOrder, ...docPayload, ...orderPayload, id: recordId.current });
      } else {
        recordId.current = await addSPK(docPayload);
      }
      if (isDraft) {
        setIssued(false);
        if (spkRoot.current) {
          const url = new URL(window.location.href);
          url.searchParams.set('draft', recordId.current);
          window.history.replaceState(window.history.state, '', url);
          setStep(targetStep);
          setDraftToast(true);
          clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setDraftToast(false), 2500);
        }
      } else {
        setIssued(true);
        onSaveSuccess?.();
      }
    } catch (e) {
      console.error(e);
      alert(e instanceof Error && e.message.startsWith('Stok:') ? e.message : 'Gagal menyimpan data SPK. Silakan coba kembali.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  /* ── Print Handler (A4 Optimized) ── */
  const goToStep = (next: number) => {
    if (saving || isFinal) return;
    if (next < step) setStep(next);
    if (next === step + 1 && canGoNext()) return handleSave(true, next);
  };

  const handlePrint = () => {
    const el = document.getElementById('nota-print-area');
    if (!el) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
      <html lang="id">
        <head>
          <title>Nota servis</title>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <style>
            @page {
              size: A4 portrait;
              margin: 14mm 16mm 14mm 16mm;
            }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
              font-size: 11px;
              color: #0f172a;
              background: #fff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
              color-adjust: exact;
            }
            table { border-collapse: collapse; width: 100%; }
            ul { padding-left: 14px; }
            @media print {
              body { margin: 0; padding: 0; }
              @page { size: A4 portrait; margin: 14mm 16mm; }
            }
          </style>
        </head>
        <body>
          ${el.innerHTML}
        </body>
      </html>`);
    w.document.title = "Nota SPK - " + spkNumber;
    w.document.close();
    w.focus();
    if (w.document.readyState === "complete") w.print();
    else w.addEventListener("load", () => w.print(), {once:true});
  };

  const spkData = {
    subParts, subJasa, subtotal, discAmt, taxAmt, grand, serviceReminders,
    spkNumber, customerName: selectedCustomer?.name || '', phone: selectedCustomer?.phone || '',
    address: selectedCustomer?.address || '', carBrand: selectedCustomer?.carBrand || '',
    carModel: selectedCustomer?.carModel || '', carYear: selectedCustomer?.carYear || '',
    licensePlate: selectedCustomer?.licensePlate || '', transmission: selectedCustomer?.transmission || 'Matic',
    carColor: selectedCustomer?.carColor || '', kilometer, noRangka, noMesin, fuelType, keluhan,
    saName: effectiveSaName || '', faName: effectiveFaName || '', mekanikName: effectiveMekanikName || '', kasirName: effectiveKasirName || '',
    spareparts, jasaList, diskon, pajak, metodeBayar, dibayar,
  };

  /* ── CHECK TAB CONFIG ── */
  const checkTabs = [
    { label: 'Eksterior',   icon: <Car size={14} />,        count: EKSTERIOR_ITEMS.length, items: eksterior, set: setEksterior },
    { label: 'Interior',    icon: <Settings2 size={14} />,  count: INTERIOR_ITEMS.length,  items: interior,  set: setInterior },
    { label: 'Mesin & Kelistrikan', icon: <Wrench size={14} />, count: MESIN_ITEMS.length, items: mesin,  set: setMesin },
    { label: 'Kaki-kaki & Rem',     icon: <Gauge size={14} />,  count: KAKI_ITEMS.length,  items: kakiKaki, set: setKakiKaki },
  ];

  /* ════════════════════════════════════ RENDER ════════════════════════ */
  return (
    <div ref={spkRoot} inert={saving} aria-busy={saving} className="spk-form w-full min-w-0 min-h-screen bg-[#f4f6fb] font-sans pb-12 [&_button]:rounded [&_button]:shadow-none">

      {/* Toast Notification */}
      {draftToast && (
        <div className="fixed top-5 right-5 z-[9999] flex items-center gap-2.5 bg-emerald-600 text-white px-5 py-3 rounded text-xs font-bold pointer-events-none">
          <CheckCircle size={16} />
          <span>Draf tersimpan. Tahap {step} dari {STEPS.length}.</span>
        </div>
      )}

      {/* ── Top Header ─────────────────────────────────────────────── */}
      <div className="spk-header bg-white border-b border-slate-200 sticky top-0 z-20 print:hidden">
        <div className="w-full min-w-0 px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
          <button onClick={() => onNavigate('crm-orders')}
            className="flex items-center gap-1.5 text-slate-500 hover:text-slate-900 text-xs font-semibold transition-colors">
            <ArrowLeft size={15} /> Daftar SPK
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-slate-500 text-xs">{editingOrder?.status === 'pending' ? 'Buat SPK dari Booking' : editingOrder ? 'Edit SPK & Nota' : 'Formulir SPK Baru'}</span>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs font-mono text-slate-500 bg-slate-100 px-3 py-1.5 rounded font-bold">{spkNumber}</span>
            
            {/* Draft Save Button (Accessible anywhere) */}
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saving || !selectedCustomer}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold transition-all disabled:opacity-40"
              title="Simpan draf SPK sementara agar tidak hilang"
            >
              <Save size={13} />
              <span>{saving ? 'Menyimpan...' : 'Simpan Draf'}</span>
            </button>

            {isFinal ? (
              <button onClick={handlePrint}
                className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded transition-all">
                <Printer size={13} /> Cetak Nota Resmi
              </button>
            ) : (
              <button onClick={() => onNavigate('crm-orders')}
                className="flex items-center gap-2 px-3 py-2 text-slate-500 hover:text-blue-600 text-xs font-semibold border border-slate-200 hover:border-blue-200 rounded transition-all">
                <XCircle size={13} /> Tutup
              </button>
            )}
          </div>
        </div>

        {editingOrder?.customerId && editingOrder.status === 'pending' && (
          <div className="border-t border-blue-100 bg-blue-50 px-4 sm:px-6 py-2 text-xs text-blue-900 flex flex-wrap gap-x-5 gap-y-1">
            <strong>{editingOrder.isEmergency ? 'Kunjungan prioritas' : [editingOrder.serviceDate, editingOrder.serviceTime].filter(Boolean).join(' / ')}</strong>
            <span>{editingOrder.locationAddress}</span>
            <span>{editingOrder.serviceType}</span>
          </div>
        )}

        <nav aria-label="Tahapan SPK" className="grid grid-cols-5 px-3 sm:px-6 border-t border-slate-100">
          {STEPS.map(s => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button key={s.id} type="button" aria-label={s.label} aria-current={active ? 'step' : undefined}
                disabled={saving || isFinal || active || s.id > step + 1 || (s.id === step + 1 && !canGoNext())}
                onClick={() => goToStep(s.id)}
                className={`flex flex-col lg:flex-row items-center justify-center gap-1 lg:gap-2 py-3 border-b-2 text-xs font-semibold enabled:hover:bg-slate-50
                  ${active ? 'border-blue-600 text-blue-700 bg-blue-50' : 'border-transparent text-slate-500'}`}>
                <span className={`grid place-items-center size-6 shrink-0 rounded ${active ? 'bg-blue-600 text-white' : done ? 'bg-blue-100 text-blue-700' : 'bg-slate-100'}`}>
                  {done ? <Check size={15}/> : s.id}
                </span>
                <span className="hidden sm:block">{s.short}</span>
                <span className="sm:hidden text-[10px]">{['Unit','Inspeksi','Nota','LPA','Bayar'][s.id-1]}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Content Area ─────────────────────────────────────────────── */}
      <div className="w-full min-w-0 px-4 sm:px-6 py-6">
        <div className="flex gap-6">

          <div className={step > 1 && selectedCustomer ? "hidden xl:block w-72 shrink-0 space-y-4 print:hidden" : "hidden"}>
            {/* Kendaraan Info Card */}
            {selectedCustomer && (
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded p-4 text-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] text-slate-500  font-bold">Unit Terpilih</p>
                  <span className="font-mono font-bold text-xs bg-blue-600 text-white px-2 py-0.5 rounded">{selectedCustomer.licensePlate}</span>
                </div>
                <p className="font-bold text-sm text-white">{selectedCustomer.name}</p>
                <p className="text-xs text-slate-300 mt-0.5">{selectedCustomer.carBrand} {selectedCustomer.carModel} • {selectedCustomer.carYear}</p>
                
                <div className="mt-3 pt-3 border-t border-white/10 space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mekanik:</span>
                    {effectiveMekanikName
                      ? <span className="font-semibold text-white">{effectiveMekanikName}</span>
                      : <span className="italic text-slate-500 text-[10px]">Belum dipilih</span>
                    }
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">SA In Charge:</span>
                    {effectiveSaName
                      ? <span className="font-semibold text-white">{effectiveSaName}</span>
                      : <span className="italic text-slate-500 text-[10px]">Belum dipilih</span>
                    }
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">FA / Foreman:</span>
                    {effectiveFaName
                      ? <span className="font-semibold text-white">{effectiveFaName}</span>
                      : <span className="italic text-slate-500 text-[10px]">Belum dipilih</span>
                    }
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Kasir:</span>
                    {effectiveKasirName
                      ? <span className="font-semibold text-white">{effectiveKasirName}</span>
                      : <span className="italic text-slate-500 text-[10px]">Belum dipilih</span>
                    }
                  </div>
                </div>

                {step >= 3 && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-1">
                    <div className="flex justify-between text-xs"><span className="text-slate-500">Total Biaya:</span><span className="text-blue-400 font-bold">{formatRp(grand)}</span></div>
                  </div>
                )}
              </div>
            )}
            {step === 5 && <ReminderPanel items={serviceReminders} change={setServiceReminders} locked={isFinal}/>}
          </div>

          {/* ── RIGHT: Step Content ── */}
          <div className="flex-1 min-w-0 space-y-5">

            {/* ══ STEP 1: Kendaraan, Pelanggan & Staf In Charge ════════════ */}
            {step === 1 && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Car size={22} className="text-blue-600 shrink-0" />
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">Kendaraan dan staf</h2>
                      <p className="text-xs text-slate-500 mt-1">Pilih kendaraan, isi keluhan, lalu tentukan petugas.</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('crm-employees')}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <Users size={13} className="text-blue-600" />
                    <span>Kelola Data Karyawan</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1.75fr)_minmax(420px,1fr)] gap-5 items-start">
                <div className="min-w-0">
                {!selectedCustomer && (
                <div className="bg-white rounded border border-slate-200 overflow-hidden">
                  <div className="p-5 border-b border-slate-100">
                    <label className="block text-xs font-bold text-slate-700  mb-2">
                      Cari Plat Nomor / Nama Pelanggan
                    </label>
                    <div className="relative">
                      <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input type="text" value={platSearch}
                        onChange={e => { setPlatSearch(e.target.value); if (selectedCustomer) setSelectedCustomer(null); }}
                        placeholder="Ketik plat nomor (cth: B 1234 ABC) atau nama pelanggan..."
                        autoFocus
                        className="w-full pl-11 pr-4 py-3 rounded border border-slate-300 focus:ring-2 focus:ring-blue-100 focus:border-blue-500 focus:outline-none text-sm font-medium transition-colors bg-slate-50 focus:bg-white"
                      />
                    </div>
                  </div>


                    <div className="p-5">
                      <p className="text-[11px] font-bold text-slate-500  mb-3">
                        {platSearch ? `${platSuggestions.length} hasil ditemukan` : `${customers.length} pelanggan terdaftar`}
                      </p>
                      {platSuggestions.length === 0 ? (
                        <div className="text-center py-10 text-slate-500">
                          <Car size={36} className="mx-auto mb-2 opacity-20" />
                          <p className="font-semibold text-sm">Data kendaraan tidak ditemukan</p>
                          <p className="text-xs mt-1">Daftarkan pelanggan baru terlebih dahulu di Database Pelanggan</p>
                          <button onClick={() => onNavigate('crm-customers')}
                            className="mt-3 px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 transition-all">
                            + Tambah Pelanggan Baru
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(270px,1fr))] gap-3">
                          {platSuggestions.map(c => (
                            <button key={c.id} onClick={() => handleSelectCustomer(c)}
                              className="text-left p-3.5 rounded border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all group">
                              <div className="flex items-start gap-3">
                                <div className="w-9 h-9 rounded bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center flex-shrink-0 transition-colors">
                                  <Car size={16} className="text-slate-500 group-hover:text-blue-600 transition-colors" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-bold text-slate-900 text-xs truncate">{c.name}</p>
                                  <p className="text-[11px] text-slate-500 truncate">{c.carBrand} {c.carModel} • {c.carYear}</p>
                                  <span className="inline-block mt-1 font-mono text-xs font-bold text-blue-700">{c.licensePlate}</span>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                </div>
                )}

                {/* Selected customer detail & Additional Vehicle Form */}
                {selectedCustomer && (
                  <div className="bg-white rounded border border-slate-200 overflow-hidden">
                    <div className="px-6 py-4 bg-slate-900 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded bg-blue-600 flex items-center justify-center flex-shrink-0">
                          <User size={18} className="text-white" />
                        </div>
                        <div>
                          <p className="font-bold text-white text-sm">{selectedCustomer.name}</p>
                          <p className="text-slate-300 text-xs">{selectedCustomer.phone} • {selectedCustomer.address || 'Alamat tidak terdata'}</p>
                        </div>
                      </div>
                      <button onClick={() => { setSelectedCustomer(null); setPlatSearch(''); }} className="text-white transition-colors text-xs font-semibold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded">
                        Ganti Kendaraan
                      </button>
                    </div>

                    <div className="p-6 space-y-5">
                      {/* Vehicle Specs Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { icon: Car,      label: 'Kendaraan',  value: `${selectedCustomer.carBrand} ${selectedCustomer.carModel}` },
                          { icon: Hash,     label: 'Plat Nomor', value: selectedCustomer.licensePlate, red: true },
                          { icon: Calendar, label: 'Tahun / Transmisi', value: `${selectedCustomer.carYear} / ${selectedCustomer.transmission || 'Matic'}` },
                          { icon: Palette,  label: 'Warna Unit', value: selectedCustomer.carColor || '—' },
                        ].map((f, i) => (
                          <div key={i} className="bg-slate-50 rounded p-3 border border-slate-100">
                            <p className="text-[10px] text-slate-500 font-bold  mb-1">{f.label}</p>
                            <p className={`font-bold text-xs ${f.red ? 'text-blue-600 font-mono' : 'text-slate-900'}`}>{f.value}</p>
                          </div>
                        ))}
                      </div>

                      {/* Extended Vehicle Info Form */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block text-xs font-bold text-slate-700  mb-1.5">
                            Kilometer Masuk (Odo) <span className="text-blue-500">*</span>
                          </label>
                          <div className="relative">
                            <Gauge size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input type="text" inputMode="numeric" value={kilometer} onChange={e => setKilometer(kmDigits(e.target.value).slice(0, 9))}
                              placeholder="cth: 45.200 km"
                              className="w-full pl-9 pr-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 font-bold" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700  mb-1.5">
                            Nomor Rangka (VIN)
                          </label>
                          <input type="text" value={noRangka} onChange={e => setNoRangka(e.target.value)}
                            placeholder="MH1JF31..."
                            className="w-full px-3.5 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 font-mono" />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700  mb-1.5">
                            Jenis Bahan Bakar
                          </label>
                          <select value={fuelType} onChange={e => setFuelType(e.target.value)}
                            className="w-full px-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 bg-white font-semibold">
                            <option value="Bensin">Bensin (Gasoline)</option>
                            <option value="Diesel">Diesel (Solar/DEX)</option>
                            <option value="Hybrid">Hybrid (HEV/PHEV)</option>
                            <option value="EV">Electric (EV / Listrik)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700  mb-1.5">
                          Keluhan / Permintaan Servis Pelanggan
                        </label>
                        <textarea value={keluhan} onChange={e => setKeluhan(e.target.value)} rows={2}
                          placeholder="Tuliskan keluhan yang dirasakan pelanggan, bunyi aneh, getaran, atau servis berkala..."
                          className="w-full px-3.5 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 resize-none font-medium" />
                      </div>
                    </div>
                  </div>
                )}

                </div>
                <div className="min-w-0 bg-white rounded border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="p-2 rounded bg-blue-50 text-blue-600">
                        <Users size={16} />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Penugasan staf</h3>
                        <p className="text-xs text-slate-500">Pilih petugas untuk SPK ini.</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-1 min-[1900px]:grid-cols-2 gap-4">
                    {/* 1. Service Advisor */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 ">Service Advisor (SA) <span className="text-blue-500">*</span>
                      </label>
                      <select
                        value={selectedSaId}
                        onChange={e => setSelectedSaId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-500 bg-white font-bold text-slate-800"
                      >
                        <option value="">{saList.length > 0 ? '-- Pilih SA Bertugas --' : '-- Belum Ada Karyawan Role SA --'}</option>
                        {saList.map(sa => (
                          <option key={sa.id} value={sa.id}>{sa.name} ({sa.role} - {sa.nik || 'Staf'})</option>
                        ))}
                        {selectedSaId && !saList.some(sa => sa.id === selectedSaId) && selectedSaId !== 'custom' && (
                          <option value={selectedSaId}>{effectiveSaName || selectedSaId}</option>
                        )}
                        <option value="custom">+ Input Nama SA Manual</option>
                      </select>
                      {selectedSaId === 'custom' && (
                        <input
                          type="text"
                          value={saCustomName}
                          onChange={e => setSaCustomName(e.target.value)}
                          placeholder="Ketik nama SA..."
                          className="w-full mt-1.5 px-3 py-2 rounded border border-blue-300 text-xs focus:outline-none focus:border-blue-500 font-semibold"
                        />
                      )}
                    </div>

                    {/* 2. Front Advisor */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 ">Front Advisor (FA) / Foreman
                      </label>
                      <select
                        value={selectedFaId}
                        onChange={e => setSelectedFaId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-teal-500 bg-white font-bold text-slate-800"
                      >
                        <option value="">{faList.length > 0 ? '-- Pilih FA / Foreman --' : '-- Belum Ada FA / Foreman --'}</option>
                        {faList.map(fa => (
                          <option key={fa.id} value={fa.id}>{fa.name} ({fa.role})</option>
                        ))}
                        {selectedFaId && !faList.some(fa => fa.id === selectedFaId) && selectedFaId !== 'custom' && (
                          <option value={selectedFaId}>{effectiveFaName || selectedFaId}</option>
                        )}
                        <option value="custom">+ Input Nama FA Manual</option>
                      </select>
                      {selectedFaId === 'custom' && (
                        <input
                          type="text"
                          value={faCustomName}
                          onChange={e => setFaCustomName(e.target.value)}
                          placeholder="Ketik nama FA..."
                          className="w-full mt-1.5 px-3 py-2 rounded border border-teal-300 text-xs focus:outline-none focus:border-teal-500 font-semibold"
                        />
                      )}
                    </div>

                    {/* 3. Mekanik Pelaksana */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 ">Mekanik / Teknisi <span className="text-blue-500">*</span>
                      </label>
                      <select
                        value={selectedMekanikId}
                        onChange={e => setSelectedMekanikId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-amber-500 bg-white font-bold text-slate-800"
                      >
                        <option value="">{mekanikList.length > 0 ? '-- Pilih Mekanik Pelaksana --' : '-- Belum Ada Karyawan Role Mekanik --'}</option>
                        {mekanikList.map(mk => (
                          <option key={mk.id} value={mk.id}>{mk.name} ({mk.role})</option>
                        ))}
                        {selectedMekanikId && !mekanikList.some(mk => mk.id === selectedMekanikId) && selectedMekanikId !== 'custom' && (
                          <option value={selectedMekanikId}>{effectiveMekanikName || selectedMekanikId}</option>
                        )}
                        <option value="custom">+ Input Nama Mekanik Manual</option>
                      </select>
                      {selectedMekanikId === 'custom' && (
                        <input
                          type="text"
                          value={mekanikCustomName}
                          onChange={e => setMekanikCustomName(e.target.value)}
                          placeholder="Ketik nama Mekanik..."
                          className="w-full mt-1.5 px-3 py-2 rounded border border-amber-300 text-xs focus:outline-none focus:border-amber-500 font-semibold"
                        />
                      )}
                    </div>

                    {/* 4. Kasir */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 ">Kasir / Keuangan
                      </label>
                      <select
                        value={selectedKasirId}
                        onChange={e => setSelectedKasirId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-white font-bold text-slate-800"
                      >
                        <option value="">{kasirList.length > 0 ? '-- Pilih Kasir / Finance --' : '-- Belum Ada Karyawan Role Kasir --'}</option>
                        {kasirList.map(ks => (
                          <option key={ks.id} value={ks.id}>{ks.name} ({ks.role})</option>
                        ))}
                        {selectedKasirId && !kasirList.some(ks => ks.id === selectedKasirId) && selectedKasirId !== 'custom' && (
                          <option value={selectedKasirId}>{effectiveKasirName || selectedKasirId}</option>
                        )}
                        <option value="custom">+ Input Nama Kasir Manual</option>
                      </select>
                      {selectedKasirId === 'custom' && (
                        <input
                          type="text"
                          value={kasirCustomName}
                          onChange={e => setKasirCustomName(e.target.value)}
                          placeholder="Ketik nama Kasir..."
                          className="w-full mt-1.5 px-3 py-2 rounded border border-emerald-300 text-xs focus:outline-none focus:border-emerald-500 font-semibold"
                        />
                      )}
                    </div>
                  </div>
                </div>
                </div>
              </>
            )}

            {/* ══ STEP 2: Pengecekan SA (4 Tahap) ═══════════════════════ */}
            {step === 2 && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded bg-amber-500 flex items-center justify-center flex-shrink-0">
                      <ClipboardList size={18} className="text-white" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Pengecekan Service Advisor (SA)</h2>
                      <p className="text-sm text-slate-500">Inspeksi komprehensif 4 kategori • SA In Charge: <strong className="text-slate-700">{effectiveSaName || '—'}</strong></p>
                    </div>
                  </div>

                  <div className="hidden sm:flex gap-2 text-xs font-bold">
                    <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded border border-emerald-100"><CheckCircle size={12} /> {allOk} OK</span>
                    {allWarn > 0 && <span className="flex items-center gap-1 text-amber-600 bg-amber-50 px-3 py-1.5 rounded border border-amber-100"><AlertTriangle size={12} /> {allWarn} Perhatian</span>}
                    {allBad > 0 && <span className="flex items-center gap-1 text-blue-600 bg-blue-50 px-3 py-1.5 rounded border border-blue-100"><XCircle size={12} /> {allBad} Segera Ganti</span>}
                  </div>
                </div>

                {/* Tab Navigation */}
                <div className="bg-white rounded border border-slate-200 overflow-hidden">
                  <div className="inspection-tabs flex border-b border-slate-100 overflow-x-auto">
                    {checkTabs.map((tab, i) => {
                      const tabOk   = tab.items.filter(x => x.result === 'ok').length;
                      const tabWarn = tab.items.filter(x => x.result === 'perhatian').length;
                      const tabBad  = tab.items.filter(x => x.result === 'segera').length;
                      const isActive = activeCheckTab === i;
                      return (
                        <button key={i} onClick={() => setActiveCheckTab(i)}
                          className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold flex-shrink-0 border-b-2 transition-all
                            ${isActive ? 'border-blue-600 text-blue-600 bg-blue-50/50' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
                          <span>{tab.icon}</span>
                          <span className="hidden sm:inline">{tab.label}</span>
                          <span className="sm:hidden">{['Ekst.','Int.','Mesin','Kaki'][i]}</span>
                          <div className="flex gap-1">
                            {tabOk > 0 && <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[9px] flex items-center justify-center font-bold">{tabOk}</span>}
                            {tabWarn > 0 && <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-700 text-[9px] flex items-center justify-center font-bold">{tabWarn}</span>}
                            {tabBad > 0 && <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 text-[9px] flex items-center justify-center font-bold">{tabBad}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-5">
                    {checkTabs.map((tab, i) => i === activeCheckTab && (
                      <SACheckTable
                        key={i}
                        title={`Tahap ${i+1} — ${tab.label}`}
                        icon={tab.icon}
                        items={tab.items}
                        onChange={tab.set}
                      />
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded border border-slate-200 p-4">
                  <label className="block text-xs font-bold text-slate-700  mb-2">Catatan Tambahan Service Advisor</label>
                  <input value={saCatatan} onChange={e => setSaCatatan(e.target.value)} placeholder="Catatan rekomendasi atau keluhan tambahan..."
                    className="w-full px-4 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 font-medium" />
                </div>
              </>
            )}

            {/* ══ STEP 3: Nota Sparepart & Jasa ════════════════════════ */}
            {step === 3 && (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-blue-600 flex items-center justify-center flex-shrink-0">
                    <ShoppingCart size={18} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Rincian Sparepart & Jasa Servis</h2>
                    <p className="text-sm text-slate-500">Input kebutuhan suku cadang, ongkos kerja, dan hitung potongan harga</p>
                  </div>
                </div>

                {allBad > 0 && (
                  <div className="bg-blue-50 border border-blue-200 rounded p-4 flex items-start gap-3">
                    <AlertCircle size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-blue-700">Terdapat {allBad} komponen berstatus "Segera Ganti" dari hasil pengecekan SA</p>
                      <p className="text-[11px] text-blue-500 mt-0.5">Pastikan suku cadang pengganti sudah dimasukkan ke dalam daftar di bawah ini.</p>
                    </div>
                  </div>
                )}

                {/* Spareparts */}
                <div className="bg-white rounded border border-slate-200 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <span>Daftar Suku Cadang / Material</span>
                        {inventoryParts.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                            {inventoryParts.length} Produk Database
                          </span>
                        )}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">{spareparts.length} item • Total: {formatRp(subParts)}</p>
                    </div>
                    <div className="catalog-buttons flex items-center gap-2">
                      {inventoryParts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => { setCatalogSearch(''); setShowPartCatalogModal(true); }}
                          className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded border border-blue-200 transition-all active:scale-95"
                        >
                          <Search size={13} />
                          <span>Pilih dari Katalog</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={addPart}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded transition-all active:scale-95"
                      >
                        <Plus size={13} />
                        <span>Tambah Part</span>
                      </button>
                    </div>
                  </div>

                  {spareparts.length === 0 ? (
                    <div className="py-8 text-center text-slate-500 text-xs">
                      Belum ada sparepart. Klik "+ Tambah Part" atau "Pilih dari Katalog" jika terdapat pergantian suku cadang.
                    </div>
                  ) : (
                    <>
                      <div className="spk-part-columns px-5 py-2 bg-slate-50 border-b border-slate-100 grid grid-cols-12 gap-2 text-[10px] font-bold text-slate-500 ">
                        <div className="col-span-5">Nama Part / Kode Barang (Cari Produk)</div>
                        <div className="col-span-2 text-center">Qty</div>
                        <div className="col-span-2">Satuan</div>
                        <div className="col-span-2 text-right">Harga Jual (Rp)</div>
                        <div className="col-span-1"></div>
                      </div>
                      <div className="divide-y divide-slate-50">
                        {spareparts.map((p,index) => {
                          const {item,summary,error} = stockRows[index];
                          const query = (p.nama || '').toLowerCase().trim();
                          const matches = query && inventoryParts.length > 0
                            ? inventoryParts.filter(i =>
                                i.name.toLowerCase().includes(query) ||
                                (i.skuCode && i.skuCode.toLowerCase().includes(query)) ||
                                (i.category && String(i.category).toLowerCase().includes(query))
                              ).slice(0, 5)
                            : [];

                          return (
                            <div key={p.id} className="spk-part-row px-5 py-3 grid grid-cols-12 gap-2 items-center relative">
                              <div className="spk-part-name col-span-5 relative">
                                <label className="spk-mobile-field-label">Nama sparepart / kode SKU</label>
                                <input
                                  value={p.nama}
                                  onFocus={() => setActivePartSearchId(p.id)}
                                  onChange={e => {
                                    updPart(p.id, { nama: e.target.value, inventoryId: undefined });
                                    setActivePartSearchId(p.id);
                                  }}
                                  placeholder="Cari nama part / kode SKU"
                                  className="w-full px-3 py-2 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 font-semibold"
                                />

                                {p.nama && <div className="mt-1 space-y-1 text-[11px]">
                                  {summary && <p className="font-semibold text-slate-700">{summary}</p>}
                                  {error && <p role="alert" className="font-bold text-red-700">{error}</p>}
                                  {!p.inventoryId && (item ? (
                                    <button type="button" className="text-blue-700 font-semibold underline" onClick={()=>{
                                      updPart(p.id,{inventoryId:item.id, nama:item.name, satuan:partUnit(item.unit)});
                                      setActivePartSearchId(null);
                                    }}>Masih manual - hubungkan ke {item.skuCode || item.name} untuk memotong stok</button>
                                  ) : !error && <p className="text-slate-500">Manual - pilih dari katalog untuk memotong stok</p>)}
                                </div>}
                                {/* Autocomplete Dropdown */}
                                {activePartSearchId === p.id && matches.length > 0 && (
                                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded max-h-48 overflow-y-auto">
                                    <div className="p-1">
                                      <div className="px-2 py-1 text-[10px] font-bold text-slate-500  bg-slate-50 rounded">
                                        Hasil dari Kelola Produk:
                                      </div>
                                      {matches.map(inv => (
                                        <button
                                          key={inv.id}
                                          type="button"
                                          onClick={() => {
                                            updPart(p.id, {
                                              nama: inv.name,
                                              inventoryId: inv.id,
                                              satuan: partUnit(inv.unit),
                                              hargaSatuan: inv.sellPrice || 0,
                                            });
                                            setActivePartSearchId(null);
                                          }}
                                          className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 rounded text-xs flex items-center justify-between gap-2 group transition-colors"
                                        >
                                          <div>
                                            <p className="font-bold text-slate-800 group-hover:text-blue-600">
                                              {inv.name}
                                            </p>
                                            <p className="text-[10px] text-slate-500">
                                              {inv.skuCode ? `[${inv.skuCode}] ` : ''}{inv.category} • Stok: {inv.stock ?? 0} {partUnit(inv.unit)}
                                            </p>
                                          </div>
                                          <span className="font-mono font-bold text-blue-600 text-xs whitespace-nowrap">
                                            {formatRp(inv.sellPrice)}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              <label className="spk-part-field spk-part-qty col-span-2">
                                <span className="spk-mobile-field-label">Qty</span>
                                <input
                                  type="number"
                                  value={p.qty || ''}
                                  aria-invalid={!!error}
                                  onFocus={()=>setActivePartSearchId(null)}
                                  min={1}
                                  onChange={e => updPart(p.id, { qty: Number(e.target.value) })}
                                  className="w-full px-2 py-2 rounded border border-slate-200 text-xs text-center focus:outline-none focus:border-blue-400 font-bold aria-invalid:border-red-500 aria-invalid:bg-red-50"
                                />
                              </label>

                              <label className="spk-part-field spk-part-unit col-span-2">
                                <span className="spk-mobile-field-label">Satuan</span>
                                <select
                                  disabled={!!p.inventoryId}
                                  value={partUnit(p.satuan)}
                                  onChange={e => updPart(p.id, { satuan: e.target.value })}
                                  className="w-full px-2 py-2 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 bg-white font-medium"
                                >
                                  {partUnitOptions(p.satuan).map(s => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                </select>
                              </label>

                              <label className="spk-part-field spk-part-price col-span-2">
                                <span className="spk-mobile-field-label">Harga jual (Rp)</span>
                                <input
                                  type="number"
                                  value={p.hargaSatuan || ''}
                                  min={0}
                                  onChange={e => updPart(p.id, { hargaSatuan: Number(e.target.value) })}
                                  placeholder="0"
                                  className="w-full px-3 py-2 rounded border border-slate-200 text-xs text-right focus:outline-none focus:border-blue-400 font-mono font-bold"
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() => delPart(p.id)}
                                className="spk-part-delete col-span-1 flex justify-center text-slate-300 hover:text-blue-500 transition-colors"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex justify-end">
                        <p className="text-xs font-bold text-slate-600">Subtotal Sparepart: <span className="text-blue-600 font-mono text-sm">{formatRp(subParts)}</span></p>
                      </div>
                    </>
                  )}
                </div>

                {/* Jasa Pekerjaan */}
                <div className="bg-white rounded border border-slate-200 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <span>Biaya Jasa Servis</span>
                        {inventoryJasa.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                            {inventoryJasa.length} Jasa Database
                          </span>
                        )}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">Mekanik Pelaksana: <strong>{effectiveMekanikName || '—'}</strong> • Total: {formatRp(subJasa)}</p>
                    </div>
                    <div className="catalog-buttons flex items-center gap-2">
                      {inventoryJasa.length > 0 && (
                        <button
                          type="button"
                          onClick={() => { setCatalogSearch(''); setShowJasaCatalogModal(true); }}
                          className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded border border-emerald-200 transition-all active:scale-95"
                        >
                          <Search size={13} />
                          <span>Pilih dari Katalog Jasa</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={addJasa_}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded transition-all active:scale-95"
                      >
                        <Plus size={13} />
                        <span>Tambah Jasa</span>
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-50">
                    {jasaList.length === 0 && (
                      <p className="py-6 px-4 text-center text-xs text-slate-500">
                        Belum ada jasa. Pilih dari katalog atau klik Tambah Jasa.
                      </p>
                    )}
                    {jasaList.map(j => {
                      const query = (j.nama || '').toLowerCase().trim();
                      const isQPromo = query.includes('promo') || query.includes('paket') || query.includes('pembagian');
                      const matches = query && inventoryJasa.length > 0
                        ? inventoryJasa.filter(inv =>
                            (isQPromo && inv.isPaketPromo) ||
                            inv.name.toLowerCase().includes(query) ||
                            (inv.category && String(inv.category).toLowerCase().includes(query)) ||
                            (inv.skuCode && inv.skuCode.toLowerCase().includes(query)) ||
                            (inv.materialDesc && inv.materialDesc.toLowerCase().includes(query))
                          ).slice(0, 8)
                        : [];

                      return (
                        <div key={j.id} className="spk-jasa-row px-5 py-3 flex items-start gap-3 relative">
                          <Wrench size={13} className="spk-jasa-icon text-slate-500 flex-shrink-0 mt-2.5" />
                          <div className="spk-jasa-name flex-1 relative">
                            <label className="spk-mobile-field-label">Nama pekerjaan / jasa</label>
                            <input
                              value={j.nama}
                              onFocus={() => setActiveJasaSearchId(j.id)}
                              onChange={e => {
                                updJasa(j.id, { nama: e.target.value });
                                setActiveJasaSearchId(j.id);
                              }}
                              placeholder="Cari jenis pekerjaan / pilih jasa"
                              className="w-full px-3 py-2 rounded border border-slate-200 text-xs focus:outline-none focus:border-blue-400 font-semibold"
                            />

                            {/* Badge & Info Paket Pembagian Terpilih */}
                            {j.isPaketPromo && (
                              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-300 flex items-center gap-1">
                                  🎁 Jasa Paket Pembagian
                                </span>
                                {(j.porsiJasa != null || j.porsiMaterial != null) && (
                                  <span className="text-[11px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                                    Alokasi: <span className="text-emerald-700 font-bold">Jasa {formatRp(j.porsiJasa || 0)}</span> + <span className="text-amber-800 font-bold">Material {formatRp(j.porsiMaterial || 0)}</span>
                                  </span>
                                )}
                                {j.materialDesc && (
                                  <span className="text-[10px] text-slate-500 italic">
                                    • {j.materialDesc}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Autocomplete Dropdown */}
                            {activeJasaSearchId === j.id && matches.length > 0 && (
                              <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded max-h-56 overflow-y-auto">
                                <div className="p-1">
                                  <div className="px-2 py-1 text-[10px] font-bold text-slate-500  bg-slate-50 rounded">
                                    Hasil dari Kelola Jasa:
                                  </div>
                                  {matches.map(inv => (
                                    <button
                                      key={inv.id}
                                      type="button"
                                      onClick={() => {
                                        updJasa(j.id, {
                                          nama: inv.name,
                                          harga: inv.sellPrice || 0,
                                          isPaketPromo: Boolean(inv.isPaketPromo),
                                          porsiJasa: inv.porsiJasa,
                                          porsiMaterial: inv.porsiMaterial,
                                          materialDesc: inv.materialDesc,
                                        });
                                        setActiveJasaSearchId(null);
                                      }}
                                      className="w-full text-left px-2.5 py-2 hover:bg-emerald-50 rounded text-xs flex items-center justify-between gap-2 group transition-colors"
                                    >
                                      <div>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <p className="font-bold text-slate-800 group-hover:text-emerald-700">
                                            {inv.name}
                                          </p>
                                          {inv.isPaketPromo && (
                                            <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 text-[9px] font-bold border border-amber-300">
                                              🎁 PAKET
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[10px] text-slate-500 mt-0.5">
                                          {inv.skuCode ? `[${inv.skuCode}] ` : ''}{inv.category} {inv.durationMinutes ? `• ${inv.durationMinutes} mnt` : ''}
                                          {inv.isPaketPromo && (inv.porsiJasa != null || inv.porsiMaterial != null) ? ` • Jasa: ${formatRp(inv.porsiJasa || 0)} | Mat: ${formatRp(inv.porsiMaterial || 0)}` : ''}
                                        </p>
                                      </div>
                                      <span className="font-mono font-bold text-emerald-700 text-xs whitespace-nowrap">
                                        {formatRp(inv.sellPrice)}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          <label className="spk-jasa-price w-40">
                            <span className="spk-mobile-field-label">Biaya jasa (Rp)</span>
                            <input
                              type="number"
                              value={j.harga || ''}
                              min={0}
                              onChange={e => updJasa(j.id, { harga: Number(e.target.value) })}
                              placeholder="0"
                              className="w-full px-3 py-2 rounded border border-slate-200 text-xs text-right focus:outline-none focus:border-blue-400 font-mono font-bold"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => delJasa(j.id)}
                            className="spk-jasa-delete text-slate-300 hover:text-blue-500 transition-colors flex-shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex justify-end">
                    <p className="text-xs font-bold text-slate-600">Subtotal Jasa Servis: <span className="text-slate-900 font-mono text-sm">{formatRp(subJasa)}</span></p>
                  </div>
                </div>

                {/* MODAL CATALOG: SPAREPARTS */}
                {showPartCatalogModal && (
                  <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                      <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">Katalog Sparepart & Material</h3>
                          <p className="text-xs text-slate-500">Pilih suku cadang langsung dengan harga jual database</p>
                        </div>
                        <button
                          onClick={() => setShowPartCatalogModal(false)}
                          className="w-7 h-7 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="p-3 border-b border-slate-100">
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={catalogSearch}
                            onChange={e => setCatalogSearch(e.target.value)}
                            placeholder="Cari nama part, kode SKU, atau kategori..."
                            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded focus:outline-none focus:border-blue-400"
                            autoFocus
                          />
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3 divide-y divide-slate-100">
                        {inventoryParts
                          .filter(p =>
                            !catalogSearch ||
                            p.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
                            (p.skuCode && p.skuCode.toLowerCase().includes(catalogSearch.toLowerCase())) ||
                            (p.category && String(p.category).toLowerCase().includes(catalogSearch.toLowerCase()))
                          )
                          .map(p => (
                            <div key={p.id} className="py-2.5 px-2 flex items-center justify-between hover:bg-slate-50 rounded gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-xs text-slate-900">{p.name}</span>
                                  {p.skuCode && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
                                      {p.skuCode}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {p.category} • Stok: <strong className={p.stock <= p.minStock ? 'text-amber-600' : 'text-slate-700'}>{p.stock} {partUnit(p.unit)}</strong>
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-bold text-xs text-blue-600">
                                  {formatRp(p.sellPrice)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSpareparts(prev => [
                                      ...prev,
                                      {
                                        id: uid(),
                                        inventoryId: p.id,
                                        nama: p.name,
                                        qty: 1,
                                        satuan: partUnit(p.unit),
                                        hargaSatuan: p.sellPrice || 0,
                                      }
                                    ]);
                                    setShowPartCatalogModal(false);
                                  }}
                                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold active:scale-95 transition-all"
                                >
                                  + Pilih
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* MODAL CATALOG: JASA */}
                {showJasaCatalogModal && (
                  <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                      <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">Katalog Biaya Jasa Servis</h3>
                          <p className="text-xs text-slate-500">Pilih jenis jasa servis resmi</p>
                        </div>
                        <button
                          onClick={() => setShowJasaCatalogModal(false)}
                          className="w-7 h-7 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="p-3 border-b border-slate-100 bg-slate-50/50 space-y-2.5">
                        {/* Tab Filter: Semua, Paket Pembagian, Reguler */}
                        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded">
                          <button
                            type="button"
                            onClick={() => setCatalogJasaTab('all')}
                            className={`flex-1 py-1.5 px-3 rounded text-xs font-bold transition-all ${
                              catalogJasaTab === 'all'
                                ? 'bg-white text-slate-900'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            Semua Jasa ({inventoryJasa.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatalogJasaTab('paket')}
                            className={`flex-1 py-1.5 px-3 rounded text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                              catalogJasaTab === 'paket'
                                ? 'bg-amber-500 text-white'
                                : 'text-amber-800 hover:bg-amber-100/60'
                            }`}
                          >
                            <span>🎁 Pembagian Jasa Paket</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                              catalogJasaTab === 'paket' ? 'bg-white text-amber-700' : 'bg-amber-200 text-amber-900'
                            }`}>
                              {paketJasaCount}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatalogJasaTab('reguler')}
                            className={`flex-1 py-1.5 px-3 rounded text-xs font-bold transition-all ${
                              catalogJasaTab === 'reguler'
                                ? 'bg-white text-slate-900'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            Jasa Reguler ({regulerJasaCount})
                          </button>
                        </div>

                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={catalogSearch}
                            onChange={e => setCatalogSearch(e.target.value)}
                            placeholder="Cari nama jasa, SKU (misal: PKT- / PROMO-), bahan, atau kategori..."
                            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded focus:outline-none focus:border-emerald-500 bg-white font-medium"
                            autoFocus
                          />
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3 divide-y divide-slate-100">
                        {filteredCatalogJasa.length === 0 ? (
                          <div className="py-12 text-center text-slate-500">
                            <p className="text-xs font-bold text-slate-600">Tidak ada jasa yang sesuai</p>
                            <p className="text-[11px] mt-1 text-slate-500">Coba ganti kata kunci pencarian atau pilih tab "Semua Jasa"</p>
                          </div>
                        ) : (
                          filteredCatalogJasa.map(j => (
                            <div
                              key={j.id}
                              className={`py-3 px-3 flex items-center justify-between rounded gap-3 transition-colors ${
                                j.isPaketPromo ? 'hover:bg-amber-50/50 bg-amber-50/20 my-0.5 border border-amber-100/60' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-bold text-xs text-slate-900">{j.name}</p>
                                  {j.isPaketPromo && (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-300">
                                      🎁 PEMBAGIAN JASA PAKET
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {j.skuCode && <span className="font-mono font-semibold text-slate-500 mr-1">[{j.skuCode}]</span>}
                                  {j.category} {j.durationMinutes ? `• Estimasi: ${j.durationMinutes} menit` : ''}
                                </p>
                                {j.isPaketPromo && (
                                  <div className="mt-1 flex items-center gap-2 flex-wrap text-[11px]">
                                    <span className="font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-amber-200">
                                      Alokasi: <span className="text-emerald-700">Jasa {formatRp(j.porsiJasa || 0)}</span> + <span className="text-amber-800">Material {formatRp(j.porsiMaterial || 0)}</span>
                                    </span>
                                    {j.materialDesc && (
                                      <span className="text-slate-500 italic text-[10px]">
                                        • Bahan: {j.materialDesc}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-3 flex-shrink-0">
                                <span className="font-mono font-bold text-xs text-emerald-700">
                                  {formatRp(j.sellPrice)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setJasaList(prev => [
                                      ...prev,
                                      {
                                        id: uid(),
                                        nama: j.name,
                                        harga: j.sellPrice || 0,
                                        isPaketPromo: Boolean(j.isPaketPromo),
                                        porsiJasa: j.porsiJasa,
                                        porsiMaterial: j.porsiMaterial,
                                        materialDesc: j.materialDesc,
                                      }
                                    ]);
                                    setShowJasaCatalogModal(false);
                                  }}
                                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold active:scale-95 transition-all flex items-center gap-1"
                                >
                                  + Pilih
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Diskon & Kalkulasi Total */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded border border-slate-200 p-5 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 ">Potongan Harga & Pajak</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">Diskon (%)</label>
                        <input type="number" value={diskon} min={0} max={100} onChange={e => setDiskon(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded border border-slate-200 text-xs font-bold focus:outline-none focus:border-blue-400 text-center" />
                        {diskon > 0 && <p className="text-[11px] text-amber-600 mt-1 font-semibold">- {formatRp(discAmt)}</p>}
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">PPN / Pajak (%)</label>
                        <input type="number" value={pajak} min={0} max={100} onChange={e => setPajak(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded border border-slate-200 text-xs font-bold focus:outline-none focus:border-blue-400 text-center" />
                        {pajak > 0 && <p className="text-[11px] text-slate-500 mt-1">+ {formatRp(taxAmt)}</p>}
                      </div>
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded p-5 text-white space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 ">Ringkasan Biaya</h3>
                    <div className="space-y-1.5 text-xs text-slate-300">
                      <div className="flex justify-between"><span>Subtotal Suku Cadang:</span><span className="font-mono">{formatRp(subParts)}</span></div>
                      <div className="flex justify-between"><span>Subtotal Jasa Servis:</span><span className="font-mono">{formatRp(subJasa)}</span></div>
                      {diskon > 0 && <div className="flex justify-between text-amber-400 font-semibold"><span>Diskon ({diskon}%):</span><span className="font-mono">- {formatRp(discAmt)}</span></div>}
                      {pajak > 0 && <div className="flex justify-between text-slate-500"><span>PPN ({pajak}%):</span><span className="font-mono">+ {formatRp(taxAmt)}</span></div>}
                      <div className="border-t border-white/15 pt-2 mt-1 flex justify-between items-center text-sm font-bold text-white">
                        <span>TOTAL TAGIHAN:</span>
                        <span className="text-xl font-mono text-blue-400">{formatRp(grand)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ══ STEP 4: Lembar LPA Akhir ══════════════════════════════ */}
            {step === 4 && (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-purple-600 flex items-center justify-center flex-shrink-0">
                    <FileText size={18} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Lembar Pemeriksaan Akhir (LPA)</h2>
                    <p className="text-sm text-slate-500">Verifikasi kualitas dan kelengkapan unit sebelum diserahkan kepada pelanggan</p>
                  </div>
                </div>

                <div className="bg-white rounded border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700  mb-2">Hasil Uji Jalan (Test Drive)</label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setLpaTestDrive(true)}
                        className={`flex-1 py-2.5 rounded text-xs font-bold border-2 transition-all ${lpaTestDrive ? 'bg-emerald-500 text-white border-emerald-500' : 'border-slate-200 text-slate-500 hover:border-emerald-300'}`}>
                        Normal & Layak Jalan
                      </button>
                      <button type="button" onClick={() => setLpaTestDrive(false)}
                        className={`flex-1 py-2.5 rounded text-xs font-bold border-2 transition-all ${!lpaTestDrive ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-200 text-slate-500 hover:border-amber-300'}`}>
                        Ada Catatan
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700  mb-2">Catatan Penyerahan Unit</label>
                    <input value={lpaCatatan} onChange={e => setLpaCatatan(e.target.value)} placeholder="Catatan kebersihan, barang bawaan, dll..."
                      className="w-full px-3.5 py-2.5 rounded border border-slate-200 text-xs focus:outline-none focus:border-purple-400 font-medium" />
                  </div>
                </div>

                <SACheckTable
                  title="Checklist Kelengkapan & Kondisi Akhir Kendaraan (14 Poin QC)"
                  icon={<CheckCircle size={16} className="text-purple-600" />}
                  items={lpaChecklist}
                  onChange={setLpaChecklist}
                />
              </>
            )}

            {/* ══ STEP 5: Nota Resmi & Pembayaran ════════════════════════ */}
            {step === 5 && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded bg-emerald-600 flex items-center justify-center flex-shrink-0">
                      <Receipt size={18} className="text-white" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Nota servis & pembayaran</h2>
                      <p className="text-sm text-slate-500">Periksa rincian biaya dan pengingat sebelum mencetak nota.</p>
                    </div>
                  </div>

                  <button
                    onClick={handlePrint}
                    className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded transition-all active:scale-95"
                  >
                    <Printer size={15} /> Cetak Nota / PDF
                  </button>
                </div>

                {/* Metode Bayar & Kasir */}
                <div className="bg-white rounded border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-xs font-bold text-slate-800 ">Metode Pembayaran {effectiveKasirName ? `(Kasir: ${effectiveKasirName})` : ''}</h3>
                    <span className="text-xs font-bold text-slate-500">Total: <strong className="text-blue-600 font-mono text-sm">{formatRp(grand)}</strong></span>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {(['cash', 'transfer', 'kredit'] as const).map(m => (
                      <button key={m} type="button" onClick={() => setMetodeBayar(m)}
                        className={`flex flex-col items-center gap-2 py-3 rounded border-2 transition-all font-bold text-xs capitalize ${metodeBayar === m ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-500 hover:border-slate-400'}`}>
                        {m === 'cash' ? <Banknote size={18} /> : m === 'transfer' ? <CreditCard size={18} /> : <RefreshCw size={18} />}
                        {m === 'cash' ? 'Cash / Tunai' : m === 'transfer' ? 'Transfer Bank' : 'Debit / Kredit'}
                      </button>
                    ))}
                  </div>

                  {metodeBayar === 'cash' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600  mb-1">Nominal Diterima Kasir (Rp)</label>
                        <input type="number" value={dibayar || ''} onChange={e => setDibayar(Number(e.target.value))}
                          placeholder={String(grand)} className="w-full px-3.5 py-2.5 rounded border-2 border-slate-200 focus:border-blue-400 text-xs font-mono font-bold focus:outline-none" />
                      </div>
                      {dibayar > 0 && (
                        <div className={`flex flex-col justify-center px-4 py-2 rounded text-xs font-bold ${dibayar >= grand ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-600 border border-blue-200'}`}>
                          <span className="text-[10px] uppercase">{dibayar >= grand ? 'Uang Kembalian' : 'Kekurangan Bayar'}</span>
                          <span className="text-sm font-mono">{formatRp(Math.abs(dibayar - grand))}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="xl:hidden"><ReminderPanel items={serviceReminders} change={setServiceReminders} locked={isFinal}/></div>
                {/* NOTA RESMI PRINTABLE VIEW */}
                <div className="bg-white rounded border border-slate-200 overflow-x-auto p-6">
                  <NotaCorporatePrint spkData={spkData} />
                </div>

                {/* Save Button */}
                {!isFinal && (
                  <button onClick={() => handleSave(false)} disabled={saving}
                    className="w-full flex items-center justify-center gap-3 py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-base rounded transition-all active:scale-[0.98]">
                    {saving ? <><Clock size={18} className="animate-spin" /> Menyimpan SPK ke Database...</> : <><Save size={18} /> Simpan SPK & Terbitkan Faktur Resmi</>}
                  </button>
                )}

                {isFinal && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded p-5 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
                      <Check size={24} />
                    </div>
                    <div className="invoice-actions flex flex-wrap justify-center gap-3 pt-2">
                      <button onClick={handlePrint} className="px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded transition-all flex items-center gap-1.5">
                        <Printer size={13} /> Cetak Nota Sekarang
                      </button>
                      {selectedCustomer?.phone && (
                        <a
                          href={`https://wa.me/${selectedCustomer.phone.replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(
                            'Halo ' + selectedCustomer.name + ', terima kasih sudah servis di Dody Kemrenyes. Buku servis untuk SPK ' + spkNumber + ' bisa dibuka di ' + new URL('/buku-servis?spk=' + encodeURIComponent(spkNumber), import.meta.env.VITE_WEBSITE_URL || (import.meta.env.DEV ? 'http://localhost:2000' : 'https://dodykemrenyes.com')).href
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded transition-all flex items-center gap-1.5"
                        >
                          <Share2 size={13} /> Kirim Buku Servis ke WA Customer
                        </a>
                      )}
                      <button onClick={() => onNavigate('crm-orders')} className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded hover:bg-slate-50 transition-all">
                        Lihat Daftar SPK
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── BOTTOM NAVIGATION ─────────────────────────────────── */}
            {!isFinal && (
              <div className="spk-steps sticky bottom-0 z-10 bg-white rounded border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <button onClick={() => step === 1 ? onNavigate('crm-orders') : setStep(s => s - 1)}
                  className="flex items-center gap-2 px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded transition-all">
                  <ChevronLeft size={14} />
                  {step === 1 ? 'Daftar SPK' : 'Tahap Sebelumnya'}
                </button>

                {/* Center: Save Draft & Steps indicator */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    disabled={saving || !selectedCustomer}
                    className="flex items-center gap-1.5 px-4 py-2 rounded border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold transition-all disabled:opacity-40"
                    title="Simpan sementara draf SPK agar perubahan tidak hilang"
                  >
                    <Save size={13} />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Draf'}</span>
                  </button>

                  <div className="hidden sm:flex items-center gap-1">
                    {STEPS.map(s => (
                      <div key={s.id} className={`h-1.5 rounded-full transition-all ${step === s.id ? 'w-6 bg-blue-600' : step > s.id ? 'w-1.5 bg-emerald-500' : 'w-1.5 bg-slate-200'}`} />
                    ))}
                  </div>
                </div>

                {step < 5 ? (
                  <button type="button" onClick={() => goToStep(step + 1)} disabled={saving || !canGoNext()}
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded transition-all">
                    {saving ? 'Menyimpan...' : 'Lanjut: ' + (STEPS[step]?.short || 'Selanjutnya')} <ChevronRight size={14} />
                  </button>
                ) : (
                  <button onClick={() => handleSave(false)} disabled={saving}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded transition-all">
                    {saving ? <><Clock size={14} className="animate-spin" /> Menyimpan...</> : <><Save size={14} /> Terbitkan & Simpan SPK</>}
                  </button>
                )}
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
