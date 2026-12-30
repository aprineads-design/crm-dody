import { OperationsHeader } from './OperationsHeader';
import { usePreferences } from './CRMPreferences';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingCart, Plus, Trash2, Edit, CheckCircle, X, Package,
  Clock, AlertTriangle, FileText, Phone, Search, PackageCheck,
  Sparkles, Link2, Unlink
} from 'lucide-react';
import {
  PurchaseOrder, POItem, InventoryItem, POStatus,
  PRODUCT_CATEGORIES, partUnit, partUnitOptions
} from '../../types';
import {
  subscribeToPurchaseOrders, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder,
  subscribeToInventory, findMatchingSparepart, syncPOItemsToInventory
} from '../../lib/firestoreService';

const STATUS_CONFIG: Record<POStatus, { label: string; color: string; bg: string }> = {
  draft:     { label: 'Draf',       color: 'text-slate-600',   bg: 'bg-slate-100 border-slate-200' },
  ordered:   { label: 'Dikirim',    color: 'text-blue-700',    bg: 'bg-blue-50 border-blue-200' },
  received:  { label: 'Diterima',   color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', color: 'text-red-600',     bg: 'bg-red-50 border-red-200' },
};

const CATEGORY_PREFIX: Record<string, string> = {
  'SERVICE AC': 'AC',
  'TUNE UP': 'TU',
  'GANTI OLI': 'OL',
  'REM & KAMPAS': 'RM',
  'KELISTRIKAN': 'KL',
  'KAKI-KAKI': 'KK',
  'MESIN': 'MS',
  'TRANSMISI': 'TR',
  'BODY & CAT': 'BC',
  'SPAREPART UMUM': 'SP',
  'JASA LAINNYA': 'JL',
};

const formatRp = (n?: number) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const formatQty = (n?: number) => (Number(n) || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });

const createEmptyItem = (defaultMinStock = 5): POItem => ({
  id: Date.now().toString() + '-' + Math.random().toString(36).slice(2, 6),
  inventoryId: '',
  skuCode: '',
  name: '',
  category: 'SPAREPART UMUM',
  qty: 1,
  unit: 'pcs',
  buyPrice: 0,
  sellPrice: 0,
  minStock: defaultMinStock,
  warrantyDays: 30,
  notes: '',
  totalPrice: 0,
  syncedQty: 0,
});

const EMPTY_PO: Omit<PurchaseOrder, 'id' | 'createdAt'> = {
  poNumber: '',
  supplier: '',
  supplierPhone: '',
  status: 'received',
  items: [],
  totalAmount: 0,
  notes: '',
  stockSynced: false,
};

function generateSkuCode(category: string | undefined, name: string, existingSkus: Set<string>): string {
  const prefix = CATEGORY_PREFIX[(category || '').toUpperCase()] ||
    (name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2) || 'SP');
  for (let attempt = 0; attempt < 50; attempt++) {
    const num = String(Math.floor(100 + Math.random() * 900));
    const candidate = `${prefix}-${num}`;
    if (!existingSkus.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

export function CRMPurchasing() {
  const prefs = usePreferences();
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null);
  const [form, setForm] = useState<Omit<PurchaseOrder, 'id' | 'createdAt'>>(EMPTY_PO);
  const [syncToStock, setSyncToStock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingPOId, setSyncingPOId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeSuggestId, setActiveSuggestId] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeToPurchaseOrders(setPos);
    const u2 = subscribeToInventory(setInventory);
    return () => { u1(); u2(); };
  }, []);

  const sparepartCatalog = useMemo(
    () => inventory.filter(i => i && i.type === 'sparepart'),
    [inventory]
  );

  const existingSkuSet = useMemo(() => {
    const s = new Set<string>();
    sparepartCatalog.forEach(i => { if (i.skuCode) s.add(i.skuCode.trim().toUpperCase()); });
    form.items.forEach(i => { if (i.skuCode) s.add(i.skuCode.trim().toUpperCase()); });
    return s;
  }, [sparepartCatalog, form.items]);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const recalcTotal = (items: POItem[]) =>
    items.reduce((sum, i) => sum + ((Number(i.qty) || 0) * (Number(i.buyPrice) || 0)), 0);

  const openAdd = () => {
    const poNum = 'PO-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Math.floor(Math.random() * 900 + 100));
    const initialItem = createEmptyItem(prefs.minStock);
    setEditingPO(null);
    setActiveSuggestId(null);
    setSyncToStock(true);
    setForm({
      ...EMPTY_PO,
      poNumber: poNum,
      status: 'received',
      items: [initialItem],
      totalAmount: 0,
      stockSynced: false,
    });
    setShowModal(true);
  };

  const openEdit = (po: PurchaseOrder) => {
    setEditingPO(po);
    setActiveSuggestId(null);
    const normalizedItems: POItem[] = (po.items || []).map(item => {
      const qty = Number(item.qty) || 0;
      const buyPrice = Number(item.buyPrice) || 0;
      const matched = item.inventoryId ? sparepartCatalog.find(c => c.id === item.inventoryId) : undefined;
      return {
        ...item,
        skuCode: item.skuCode || matched?.skuCode || '',
        category: item.category || matched?.category || 'SPAREPART UMUM',
        unit: partUnit(item.unit || matched?.unit),
        qty,
        buyPrice,
        sellPrice: item.sellPrice ?? matched?.sellPrice ?? 0,
        minStock: item.minStock ?? matched?.minStock ?? prefs.minStock,
        warrantyDays: item.warrantyDays ?? matched?.warrantyDays ?? 30,
        notes: item.notes ?? '',
        totalPrice: qty * buyPrice,
        syncedQty: item.syncedQty ?? (po.stockSynced ? qty : 0),
      };
    });
    setSyncToStock(po.status !== 'cancelled' && (!!po.stockSynced || po.status === 'received'));
    setForm({
      poNumber: po.poNumber,
      supplier: po.supplier,
      supplierPhone: po.supplierPhone || '',
      status: po.status,
      items: normalizedItems,
      totalAmount: recalcTotal(normalizedItems),
      notes: po.notes || '',
      orderedAt: po.orderedAt,
      receivedAt: po.receivedAt,
      stockSynced: po.stockSynced,
      stockSyncedAt: po.stockSyncedAt,
    });
    setShowModal(true);
  };

  const addItem = () => {
    const newItem = createEmptyItem(prefs.minStock);
    const updated = [...form.items, newItem];
    setForm(p => ({ ...p, items: updated, totalAmount: recalcTotal(updated) }));
  };

  const updateItem = (idx: number, patch: Partial<POItem>) => {
    setForm(p => {
      const updated = p.items.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        next.totalPrice = (Number(next.qty) || 0) * (Number(next.buyPrice) || 0);
        return next;
      });
      return { ...p, items: updated, totalAmount: recalcTotal(updated) };
    });
  };

  const linkCatalogItem = (idx: number, inv: InventoryItem) => {
    updateItem(idx, {
      inventoryId: inv.id,
      skuCode: inv.skuCode || '',
      name: inv.name || '',
      category: inv.category || 'SPAREPART UMUM',
      unit: partUnit(inv.unit),
      buyPrice: Number(inv.buyPrice) || 0,
      sellPrice: Number(inv.sellPrice) || 0,
      minStock: Number(inv.minStock ?? prefs.minStock),
      warrantyDays: Number(inv.warrantyDays ?? 30),
    });
    setActiveSuggestId(null);
  };

  const unlinkCatalogItem = (idx: number) => {
    updateItem(idx, { inventoryId: '' });
  };

  const removeItem = (idx: number) => {
    const target = form.items[idx];
    if (target && (target.syncedQty || 0) > 0) {
      const ok = window.confirm(
        `Item "${target.name || target.skuCode}" sudah pernah dimasukkan ke stok sparepart (${formatQty(target.syncedQty)} ${partUnit(target.unit)}).\n\nMenghapus baris ini dari PO tidak otomatis mengurangi stok di Katalog Sparepart. Lanjutkan?`
      );
      if (!ok) return;
    }
    const updated = form.items.filter((_, i) => i !== idx);
    setForm(p => ({ ...p, items: updated, totalAmount: recalcTotal(updated) }));
  };

  const handleAutoSku = (idx: number) => {
    const item = form.items[idx];
    if (!item) return;
    const code = generateSkuCode(item.category, item.name, existingSkuSet);
    updateItem(idx, { skuCode: code, inventoryId: item.inventoryId });
  };

  const getSuggestions = (item: POItem) => {
    const q = (item.name || item.skuCode || '').trim().toLowerCase();
    if (!q || q.length < 1) return [];
    return sparepartCatalog
      .filter(inv =>
        (inv.name || '').toLowerCase().includes(q) ||
        (inv.skuCode || '').toLowerCase().includes(q) ||
        (inv.category || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  };

  const validateForm = () => {
    if (!form.poNumber.trim() || !form.supplier.trim()) {
      alert('Nomor PO dan Nama Supplier wajib diisi!');
      return false;
    }
    if (form.items.length === 0) {
      alert('Tambahkan minimal 1 item sparepart ke dalam PO!');
      return false;
    }
    const shouldSync = syncToStock && form.status !== 'cancelled';
    for (let i = 0; i < form.items.length; i++) {
      const item = form.items[i];
      const label = `Item #${i + 1}`;
      if (!item.name.trim()) {
        alert(`${label}: Nama Sparepart wajib diisi!`);
        return false;
      }
      if (!Number.isFinite(Number(item.qty)) || Number(item.qty) <= 0) {
        alert(`${label} (${item.name}): Jumlah (Qty) harus lebih dari 0!`);
        return false;
      }
      if (Number(item.buyPrice) < 0 || !Number.isFinite(Number(item.buyPrice))) {
        alert(`${label} (${item.name}): Harga Beli / HPP tidak valid!`);
        return false;
      }
      if (Number(item.sellPrice ?? 0) < 0 || !Number.isFinite(Number(item.sellPrice ?? 0))) {
        alert(`${label} (${item.name}): Harga Jual tidak valid!`);
        return false;
      }
      if (shouldSync) {
        const match = findMatchingSparepart(
          { inventoryId: item.inventoryId, skuCode: item.skuCode, name: item.name },
          sparepartCatalog
        );
        if (match.ambiguous) {
          alert(`${label} (${item.skuCode || item.name}): Ditemukan lebih dari satu sparepart yang cocok di katalog. Periksa duplikat SKU/nama terlebih dahulu.`);
          return false;
        }
        if (!match.item && !(item.skuCode || '').trim()) {
          alert(`${label} (${item.name}): Kode SKU wajib diisi agar sparepart baru bisa langsung masuk ke katalog & stok! Klik tombol "Auto" jika ingin dibuatkan kode otomatis.`);
          return false;
        }
      }
    }
    return true;
  };

  const handleSave = async () => {
    if (saving || !validateForm()) return;
    setSaving(true);
    let stockAlreadySynced = false;
    try {
      const normalizedItems: POItem[] = form.items.map(item => {
        const qty = Number(item.qty) || 0;
        const buyPrice = Math.max(0, Number(item.buyPrice) || 0);
        return {
          ...item,
          skuCode: (item.skuCode || '').toUpperCase().trim(),
          name: (item.name || '').toUpperCase().trim(),
          category: (item.category || 'SPAREPART UMUM').toUpperCase().trim(),
          unit: partUnit(item.unit),
          qty,
          buyPrice,
          sellPrice: Math.max(0, Number(item.sellPrice) || 0),
          minStock: Math.max(0, Number(item.minStock ?? prefs.minStock)),
          warrantyDays: Math.max(0, Number(item.warrantyDays ?? 30)),
          notes: (item.notes || '').trim(),
          totalPrice: qty * buyPrice,
        };
      });

      const shouldSync = syncToStock && form.status !== 'cancelled';
      let finalItems = normalizedItems;
      let stockSynced = Boolean(editingPO?.stockSynced);
      let stockSyncedAt = editingPO?.stockSyncedAt;
      let syncMsg = '';

      if (shouldSync) {
        const syncRes = await syncPOItemsToInventory(normalizedItems, { defaultMinStock: prefs.minStock });
        stockAlreadySynced = syncRes.createdCount > 0 || syncRes.updatedCount > 0;
        finalItems = syncRes.items;
        stockSynced = true;
        stockSyncedAt = syncRes.stockSyncedAt;
        const parts: string[] = [];
        if (syncRes.createdCount > 0) parts.push(`${syncRes.createdCount} sparepart baru dibuat`);
        if (syncRes.updatedCount > 0) parts.push(`${syncRes.updatedCount} stok diperbarui`);
        syncMsg = parts.length > 0 ? ` (${parts.join(', ')})` : ' (stok sudah sesuai)';
      }

      const payload: Omit<PurchaseOrder, 'id' | 'createdAt'> = {
        ...form,
        poNumber: form.poNumber.trim().toUpperCase(),
        supplier: form.supplier.trim(),
        supplierPhone: (form.supplierPhone || '').trim(),
        items: finalItems,
        totalAmount: recalcTotal(finalItems),
        notes: (form.notes || '').trim(),
        stockSynced,
        stockSyncedAt,
        ...(form.status === 'received' && !form.receivedAt ? { receivedAt: new Date().toISOString() } : {}),
        ...(form.status === 'ordered' && !form.orderedAt ? { orderedAt: new Date().toISOString() } : {}),
      };

      if (editingPO) {
        await updatePurchaseOrder(editingPO.id, payload);
        showToast(`PO berhasil diperbarui${syncMsg}!`);
      } else {
        await addPurchaseOrder(payload);
        showToast(`PO berhasil dibuat${syncMsg}!`);
      }
      setShowModal(false);
    } catch (err: any) {
      const msg = err?.message || 'Gagal menyimpan PO.';
      if (stockAlreadySynced) {
        alert(`Perhatian: Stok sparepart sudah terlanjur diperbarui, tetapi dokumen PO gagal disimpan.\n\nDetail: ${msg}\n\nHarap periksa data stok sebelum mencoba ulang agar tidak dobel.`);
      } else {
        alert(msg);
      }
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncExistingPO = async (po: PurchaseOrder) => {
    if (!po.items || po.items.length === 0) {
      showToast('PO ini belum memiliki item untuk dimasukkan ke stok.', 'error');
      return;
    }
    if (syncingPOId) return;
    setSyncingPOId(po.id);
    try {
      const syncRes = await syncPOItemsToInventory(po.items, { defaultMinStock: prefs.minStock });
      await updatePurchaseOrder(po.id, {
        status: 'received',
        receivedAt: po.receivedAt || new Date().toISOString(),
        items: syncRes.items,
        totalAmount: recalcTotal(syncRes.items),
        stockSynced: true,
        stockSyncedAt: syncRes.stockSyncedAt,
      });
      const parts: string[] = [];
      if (syncRes.createdCount > 0) parts.push(`${syncRes.createdCount} sparepart baru`);
      if (syncRes.updatedCount > 0) parts.push(`${syncRes.updatedCount} stok ditambah`);
      showToast(`Stok sparepart diperbarui${parts.length ? `: ${parts.join(', ')}` : ' (sudah sesuai)'}!`);
    } catch (err: any) {
      alert(err?.message || 'Gagal menyinkronkan stok PO.');
      showToast(err?.message || 'Gagal menyinkronkan stok PO.', 'error');
    } finally {
      setSyncingPOId(null);
    }
  };

  const handleDelete = async (po: PurchaseOrder) => {
    const extra = po.stockSynced
      ? '\n\nCatatan: PO ini sudah disinkronkan ke stok sparepart. Menghapus PO tidak mengurangi stok di Katalog Sparepart.'
      : '';
    if (!window.confirm(`Hapus PO "${po.poNumber}"?${extra}`)) return;
    await deletePurchaseOrder(po.id);
    showToast('PO berhasil dihapus.');
  };

  const handleStatusChange = async (po: PurchaseOrder, newStatus: POStatus) => {
    if (newStatus === 'received' && !po.stockSynced && po.items.length > 0) {
      await handleSyncExistingPO(po);
      return;
    }
    try {
      await updatePurchaseOrder(po.id, {
        status: newStatus,
        ...(newStatus === 'received' ? { receivedAt: po.receivedAt || new Date().toISOString() } : {}),
        ...(newStatus === 'ordered' ? { orderedAt: po.orderedAt || new Date().toISOString() } : {}),
      });
      showToast(`Status PO diubah ke "${STATUS_CONFIG[newStatus]?.label}"`);
    } catch (err: any) {
      showToast(err?.message || 'Gagal mengubah status PO.', 'error');
    }
  };

  const totalDraft = pos.filter(p => p.status === 'draft').length;
  const totalOrdered = pos.filter(p => p.status === 'ordered').length;
  const totalReceived = pos.filter(p => p.status === 'received').length;

  const visiblePOs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pos.filter(po => {
      if (statusFilter !== 'all' && po.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (po.poNumber || '').toLowerCase().includes(q) ||
        (po.supplier || '').toLowerCase().includes(q) ||
        (po.items || []).some(i =>
          (i.name || '').toLowerCase().includes(q) ||
          (i.skuCode || '').toLowerCase().includes(q)
        )
      );
    });
  }, [pos, statusFilter, search]);

  const modalTotalQty = useMemo(
    () => form.items.reduce((sum, i) => sum + (Number(i.qty) || 0), 0),
    [form.items]
  );

  return (
    <div className="w-full min-w-0 min-h-screen font-sans bg-[#f4f6fb] [&_button]:shadow-none">
      {toast && (
        <div className={`fixed top-5 right-5 z-[9999] flex items-center gap-3 px-5 py-3 rounded text-xs font-bold text-white ${toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}>
          {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <OperationsHeader
        title="Pembelian & PO"
        icon={<ShoppingCart size={19} />}
        tabs={[{ id: 'all', label: 'Semua PO' }, ...Object.entries(STATUS_CONFIG).map(([id, cfg]) => ({ id, label: cfg.label }))]}
        active={statusFilter}
        select={setStatusFilter}
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
          >
            <Plus size={15} />Buat PO
          </button>
        }
      />

      <div className="w-full min-w-0 px-4 sm:px-6 py-4 space-y-4">
        {/* Stats */}
        <div className="metric-strip grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total PO', value: pos.length, color: 'text-slate-900', bg: 'bg-slate-100', icon: FileText },
            { label: 'PO Draft', value: totalDraft, color: 'text-amber-700', bg: 'bg-amber-100', icon: Clock },
            { label: 'PO Dikirim', value: totalOrdered, color: 'text-blue-700', bg: 'bg-blue-100', icon: ShoppingCart },
            { label: 'Sudah Diterima', value: totalReceived, color: 'text-emerald-700', bg: 'bg-emerald-100', icon: CheckCircle },
          ].map(s => (
            <div key={s.label} className="bg-white rounded border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-bold text-slate-400 uppercase">{s.label}</p>
                <div className={`w-7 h-7 rounded ${s.bg} flex items-center justify-center`}>
                  <s.icon size={14} className={s.color} />
                </div>
              </div>
              <p className={`text-3xl font-black ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* PO Table */}
        <div className="bg-white rounded border border-slate-200 overflow-hidden">
          <div className="stock-filters flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Daftar Purchase Order ({visiblePOs.length})
            </p>
            <div className="relative min-w-[260px] flex-1 sm:flex-initial">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari No. PO, supplier, nama/SKU..."
                className="w-full pl-9 pr-3.5 py-2 text-xs border border-slate-200 rounded bg-white focus:border-blue-400 outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel data, geser ke samping">
            <table className="crm-records min-w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                  <th className="px-5 py-3">NO. PO</th>
                  <th className="px-3 py-3">SUPPLIER</th>
                  <th className="px-3 py-3">ITEM &amp; QTY</th>
                  <th className="px-3 py-3 text-right">TOTAL</th>
                  <th className="px-3 py-3 text-center">STATUS &amp; STOK</th>
                  <th className="px-3 py-3">TANGGAL</th>
                  <th className="px-3 py-3 text-center">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePOs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-16 text-slate-400">
                      <div className="flex flex-col items-center gap-3">
                        <ShoppingCart size={32} className="text-slate-300" />
                        <p className="font-bold text-slate-600">
                          {search.trim()
                            ? 'Tidak ada PO yang cocok dengan pencarian'
                            : statusFilter === 'all' ? 'Belum ada pembelian' : 'Tidak ada PO dengan status ini'}
                        </p>
                        <button
                          onClick={openAdd}
                          className="px-4 py-2 rounded bg-blue-600 text-white font-black text-xs hover:bg-blue-700 transition-colors cursor-pointer"
                        >
                          + Buat PO
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : visiblePOs.map(po => {
                  const cfg = STATUS_CONFIG[po.status] || STATUS_CONFIG.draft;
                  const totalQty = (po.items || []).reduce((s, i) => s + (Number(i.qty) || 0), 0);
                  const previewItems = (po.items || []).slice(0, 2);
                  const remainingCount = Math.max(0, (po.items || []).length - 2);
                  return (
                    <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-4 align-top">
                        <span className="font-mono font-bold text-blue-700 text-[11px] bg-blue-50 px-2 py-0.5 rounded border border-blue-100 inline-block">
                          {po.poNumber}
                        </span>
                      </td>
                      <td className="px-3 py-4 align-top">
                        <p className="font-bold text-slate-800">{po.supplier}</p>
                        {po.supplierPhone && (
                          <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Phone size={10} />{po.supplierPhone}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-4 align-top">
                        <p className="font-bold text-slate-800">
                          {po.items.length} jenis <span className="text-slate-400 font-semibold">· {formatQty(totalQty)} qty</span>
                        </p>
                        {previewItems.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[10px] text-slate-500">
                            {previewItems.map((it, i) => (
                              <p key={it.id || i} className="truncate max-w-[260px]">
                                {it.skuCode ? <span className="font-mono font-bold text-slate-600">[{it.skuCode}]</span> : null}{' '}
                                {it.name} · {formatQty(it.qty)} {partUnit(it.unit)}
                              </p>
                            ))}
                            {remainingCount > 0 && (
                              <p className="text-slate-400 font-semibold">+{remainingCount} item lainnya</p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-4 text-right align-top">
                        <span className="font-black text-slate-900 font-mono">{formatRp(po.totalAmount)}</span>
                      </td>
                      <td className="px-3 py-4 text-center align-top">
                        <div className="flex flex-col items-center gap-1.5">
                          <select
                            value={po.status}
                            disabled={syncingPOId === po.id}
                            onChange={e => handleStatusChange(po, e.target.value as POStatus)}
                            className={`px-2.5 py-1 text-[10px] font-black rounded border cursor-pointer outline-none ${cfg.bg} ${cfg.color}`}
                          >
                            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                              <option key={k} value={k}>{v.label}</option>
                            ))}
                          </select>
                          {po.stockSynced ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <PackageCheck size={11} /> Stok Masuk
                            </span>
                          ) : po.status !== 'cancelled' && po.items.length > 0 ? (
                            <button
                              type="button"
                              disabled={syncingPOId === po.id}
                              onClick={() => handleSyncExistingPO(po)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 hover:bg-emerald-50 text-amber-700 hover:text-emerald-700 border border-amber-200 hover:border-emerald-200 text-[10px] font-bold cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              <Package size={11} /> {syncingPOId === po.id ? 'Sinkron...' : 'Masukkan Stok'}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium">Belum masuk stok</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-4 align-top">
                        <p className="text-[11px] text-slate-600 font-semibold">
                          {new Date(po.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      </td>
                      <td data-field="Aksi" className="px-3 py-4 text-center align-top">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            aria-label="Edit PO"
                            title="Edit PO"
                            onClick={() => openEdit(po)}
                            className="p-1.5 rounded text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            aria-label="Hapus PO"
                            title="Hapus PO"
                            onClick={() => handleDelete(po)}
                            className="p-1.5 rounded text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Buat / Edit PO */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-white shrink-0">
                <div>
                  <h2 className="font-black text-slate-900 text-base">
                    {editingPO ? 'Edit Purchase Order' : 'Buat Purchase Order Baru'}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ketik langsung kode SKU, nama sparepart, satuan, jumlah, HPP &amp; harga jual — siap masuk ke Katalog Sparepart.
                  </p>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  aria-label="Tutup"
                  className="p-2 rounded text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-5 overflow-y-auto flex-1">
                {/* PO Info */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Nomor PO *</label>
                    <input
                      value={form.poNumber}
                      onChange={e => setForm(p => ({ ...p, poNumber: e.target.value.toUpperCase() }))}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Status PO</label>
                    <select
                      value={form.status}
                      onChange={e => {
                        const nextStatus = e.target.value as POStatus;
                        setForm(p => ({ ...p, status: nextStatus }));
                        if (nextStatus === 'cancelled') setSyncToStock(false);
                        else if (nextStatus === 'received' && !editingPO?.stockSynced) setSyncToStock(true);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-semibold"
                    >
                      {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Nama Supplier *</label>
                    <input
                      value={form.supplier}
                      onChange={e => setForm(p => ({ ...p, supplier: e.target.value }))}
                      placeholder="PT. Sparepart Utama"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">No. HP Supplier</label>
                    <input
                      value={form.supplierPhone || ''}
                      onChange={e => setForm(p => ({ ...p, supplierPhone: e.target.value }))}
                      placeholder="08xxxxxxxxxx"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400"
                    />
                  </div>
                </div>

                {/* Direct-to-Inventory Toggle */}
                <label className={`flex items-start gap-3 p-3.5 rounded border transition-colors ${
                  form.status === 'cancelled'
                    ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                    : syncToStock
                      ? 'bg-emerald-50/70 border-emerald-200 cursor-pointer'
                      : 'bg-slate-50 border-slate-200 cursor-pointer hover:bg-slate-100/70'
                }`}>
                  <input
                    type="checkbox"
                    checked={syncToStock && form.status !== 'cancelled'}
                    disabled={form.status === 'cancelled'}
                    onChange={e => setSyncToStock(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <PackageCheck size={14} className={syncToStock && form.status !== 'cancelled' ? 'text-emerald-600' : 'text-slate-400'} />
                      Langsung masukkan ke stok sparepart saat disimpan
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {editingPO?.stockSynced
                        ? 'PO ini sudah tersinkron ke Katalog Sparepart. Jika jumlah (Qty) diubah, hanya selisihnya yang ditambahkan/disesuaikan ke stok sehingga tidak terjadi stok dobel.'
                        : 'Item dengan kode SKU / nama yang sama otomatis menambah stok sparepart yang sudah ada. Item baru otomatis dibuat di Katalog Sparepart lengkap dengan kode SKU, kategori, satuan, HPP, dan harga jual.'}
                    </p>
                  </div>
                </label>

                {/* Items Section */}
                <div>
                  <div className="flex items-center justify-between mb-2.5 gap-2 flex-wrap">
                    <div>
                      <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                        Daftar Item Sparepart ({form.items.length})
                      </h3>
                      <p className="text-[10px] text-slate-500">
                        Ketik langsung nama atau kode SKU sparepart. Jika sudah ada di katalog, Anda bisa klik saran untuk mengisi otomatis.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addItem}
                      className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      <Plus size={13} /> Tambah Item
                    </button>
                  </div>

                  <div className="space-y-3">
                    {form.items.length === 0 && (
                      <div className="text-center py-8 border border-dashed border-slate-300 rounded bg-slate-50/60">
                        <Package size={24} className="text-slate-300 mx-auto mb-2" />
                        <p className="text-xs text-slate-500 font-semibold">Belum ada item sparepart.</p>
                        <button
                          type="button"
                          onClick={addItem}
                          className="mt-2 px-3 py-1.5 text-xs font-bold rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          + Tambah Item Pertama
                        </button>
                      </div>
                    )}

                    {form.items.map((item, idx) => {
                      const match = findMatchingSparepart(
                        { inventoryId: item.inventoryId, skuCode: item.skuCode, name: item.name },
                        sparepartCatalog
                      );
                      const matchedInv = match.item;
                      const prevSynced = Number(item.syncedQty) || 0;
                      const deltaQty = Number(((Number(item.qty) || 0) - prevSynced).toFixed(3));
                      const projectedStock = matchedInv
                        ? Math.max(0, Number((Number(matchedInv.stock || 0) + (syncToStock && form.status !== 'cancelled' ? deltaQty : 0)).toFixed(3)))
                        : Number(item.qty) || 0;
                      const isHppWarning = (Number(item.sellPrice) || 0) > 0 && (Number(item.buyPrice) || 0) > (Number(item.sellPrice) || 0);
                      const suggestions = activeSuggestId === item.id ? getSuggestions(item) : [];

                      return (
                        <div key={item.id} className="p-3.5 bg-slate-50/90 rounded border border-slate-200 space-y-3">
                          {/* Item Card Header */}
                          <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-slate-200/80">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-black text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                                Item #{idx + 1}
                              </span>
                              {match.ambiguous ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold">
                                  <AlertTriangle size={11} /> Lebih dari 1 sparepart cocok di katalog
                                </span>
                              ) : matchedInv ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  <Link2 size={11} />
                                  Katalog: [{matchedInv.skuCode}] Stok {formatQty(matchedInv.stock)} {partUnit(matchedInv.unit)}
                                  {syncToStock && form.status !== 'cancelled' && (
                                    <> → jadi <strong>{formatQty(projectedStock)} {partUnit(matchedInv.unit)}</strong></>
                                  )}
                                </span>
                              ) : (item.name.trim() || (item.skuCode || '').trim()) ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                  <Package size={11} />
                                  {syncToStock && form.status !== 'cancelled'
                                    ? `Sparepart Baru (stok awal ${formatQty(item.qty)} ${partUnit(item.unit)})`
                                    : 'Item Baru (belum ada di katalog)'}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-semibold">
                                  Ketik Kode SKU &amp; Nama Sparepart
                                </span>
                              )}

                              {item.inventoryId && !prevSynced && (
                                <button
                                  type="button"
                                  onClick={() => unlinkCatalogItem(idx)}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-red-600 underline cursor-pointer"
                                >
                                  <Unlink size={10} /> Lepas tautan
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              aria-label={`Hapus item #${idx + 1}`}
                              onClick={() => removeItem(idx)}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          {/* Row 1: SKU, Kategori, Nama Sparepart */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="text-[11px] font-bold text-slate-600">
                                  Kode SKU {syncToStock && !matchedInv ? '*' : ''}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleAutoSku(idx)}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                                  title="Buat kode SKU otomatis"
                                >
                                  <Sparkles size={10} /> Auto
                                </button>
                              </div>
                              <input
                                type="text"
                                value={item.skuCode || ''}
                                onChange={e => updateItem(idx, {
                                  skuCode: e.target.value.toUpperCase(),
                                  ...(prevSynced ? {} : { inventoryId: '' }),
                                })}
                                placeholder="Contoh: FLT-001"
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-mono uppercase font-bold"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Kategori</label>
                              <select
                                value={item.category || 'SPAREPART UMUM'}
                                onChange={e => updateItem(idx, { category: e.target.value })}
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white"
                              >
                                {PRODUCT_CATEGORIES.map(c => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-2 relative">
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nama Sparepart *</label>
                              <input
                                type="text"
                                value={item.name}
                                onFocus={() => setActiveSuggestId(item.id)}
                                onBlur={() => setTimeout(() => setActiveSuggestId(curr => curr === item.id ? null : curr), 160)}
                                onKeyDown={e => { if (e.key === 'Escape') setActiveSuggestId(null); }}
                                onChange={e => {
                                  updateItem(idx, {
                                    name: e.target.value.toUpperCase(),
                                    ...(prevSynced ? {} : { inventoryId: '' }),
                                  });
                                  setActiveSuggestId(item.id);
                                }}
                                placeholder="Ketik nama sparepart, contoh: FILTER OLI AVANZA"
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white uppercase font-bold"
                              />

                              {suggestions.length > 0 && (
                                <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded shadow-sm max-h-48 overflow-y-auto">
                                  <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 bg-slate-50 border-b border-slate-100">
                                    Saran dari Katalog (opsional — klik untuk isi otomatis):
                                  </div>
                                  {suggestions.map(inv => (
                                    <button
                                      key={inv.id}
                                      type="button"
                                      onMouseDown={e => {
                                        e.preventDefault();
                                        linkCatalogItem(idx, inv);
                                      }}
                                      className="w-full text-left px-2.5 py-2 hover:bg-blue-50 flex items-center justify-between gap-2 text-xs border-b border-slate-50 last:border-b-0 cursor-pointer"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-bold text-slate-800 truncate">{inv.name}</p>
                                        <p className="text-[10px] text-slate-500">
                                          <span className="font-mono font-bold">[{inv.skuCode || '-'}]</span> · {inv.category} · Stok: {formatQty(inv.stock)} {partUnit(inv.unit)}
                                        </p>
                                      </div>
                                      <span className="font-mono font-bold text-slate-700 text-[11px] whitespace-nowrap">
                                        HPP {formatRp(inv.buyPrice)}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Row 2: Qty, Satuan, HPP / Harga Beli, Harga Jual */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                Jumlah (Qty PO) *
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.qty === 0 ? '' : item.qty}
                                onChange={e => updateItem(idx, { qty: e.target.value === '' ? 0 : Number(e.target.value) })}
                                placeholder="0"
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-bold font-mono"
                              />
                              {prevSynced > 0 && (
                                <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                                  Sudah masuk stok: {formatQty(prevSynced)} {partUnit(item.unit)}
                                </p>
                              )}
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Satuan *</label>
                              <select
                                value={partUnit(item.unit)}
                                onChange={e => updateItem(idx, { unit: e.target.value })}
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-medium"
                              >
                                {partUnitOptions(item.unit).map(u => (
                                  <option key={u} value={u}>{u}</option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">HPP / Harga Beli (Rp) *</label>
                              <input
                                type="number"
                                min="0"
                                value={item.buyPrice === 0 ? '' : item.buyPrice}
                                onChange={e => updateItem(idx, { buyPrice: e.target.value === '' ? 0 : Number(e.target.value) })}
                                placeholder="0"
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-mono"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Harga Jual (Rp)</label>
                              <input
                                type="number"
                                min="0"
                                value={(item.sellPrice ?? 0) === 0 ? '' : item.sellPrice}
                                onChange={e => updateItem(idx, { sellPrice: e.target.value === '' ? 0 : Number(e.target.value) })}
                                placeholder="0"
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-mono font-bold"
                              />
                            </div>
                          </div>

                          {/* Row 3: Min. Stok, Garansi, Catatan Item, Subtotal */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Min. Stok</label>
                              <input
                                type="number"
                                min="0"
                                value={item.minStock ?? prefs.minStock}
                                onChange={e => updateItem(idx, { minStock: e.target.value === '' ? 0 : Number(e.target.value) })}
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-mono"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Garansi (Hari)</label>
                              <input
                                type="number"
                                min="0"
                                value={item.warrantyDays ?? 30}
                                onChange={e => updateItem(idx, { warrantyDays: e.target.value === '' ? 0 : Number(e.target.value) })}
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white font-mono"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">Catatan Item</label>
                              <input
                                type="text"
                                value={item.notes || ''}
                                onChange={e => updateItem(idx, { notes: e.target.value })}
                                placeholder="Opsional..."
                                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 bg-white"
                              />
                            </div>

                            <div className="px-3 py-2 rounded bg-emerald-50 border border-emerald-200 text-right">
                              <span className="block text-[10px] font-bold text-emerald-700 uppercase">Subtotal PO</span>
                              <span className="text-xs font-black font-mono text-emerald-800">{formatRp(item.totalPrice)}</span>
                            </div>
                          </div>

                          {/* HPP Warning */}
                          {isHppWarning && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-orange-50 border border-orange-200 rounded text-[11px] font-bold text-orange-700">
                              <AlertTriangle size={13} className="shrink-0" />
                              Perhatian: HPP lebih besar dari Harga Jual. Anda akan rugi!
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {form.items.length > 0 && (
                    <div className="flex items-center justify-between flex-wrap gap-3 mt-3 pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={addItem}
                        className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                      >
                        <Plus size={12} /> Tambah Item Lain
                      </button>
                      <div className="text-right">
                        <p className="text-[11px] font-semibold text-slate-500">
                          {form.items.length} jenis item · Total Qty: <strong className="text-slate-800">{formatQty(modalTotalQty)}</strong>
                        </p>
                        <p className="text-sm font-black text-slate-900 font-mono">
                          Total PO: {formatRp(form.totalAmount)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Catatan PO</label>
                  <textarea
                    value={form.notes || ''}
                    onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                    rows={2}
                    placeholder="Nomor nota supplier, jatuh tempo, catatan pengiriman..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-400 resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-200 bg-white shrink-0">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-bold rounded border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-5 py-2 text-xs font-black rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
                >
                  {syncToStock && form.status !== 'cancelled' && <PackageCheck size={14} />}
                  {saving
                    ? 'Menyimpan...'
                    : editingPO
                      ? (syncToStock && form.status !== 'cancelled' ? 'Simpan & Update Stok' : 'Simpan Perubahan')
                      : (syncToStock && form.status !== 'cancelled' ? 'Buat PO & Masuk Stok' : 'Buat PO')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
