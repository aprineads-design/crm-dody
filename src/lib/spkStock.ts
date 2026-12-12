import { partUnit, type InventoryItem, type SPKSparepart } from '../types';

export function checkPartStock(parts: SPKSparepart[], catalog: InventoryItem[], usage: Record<string, number> = {}) {
  const key = (value = '') => value.trim().replace(/\s+/g, ' ').toUpperCase();
  const totals = new Map<string,number>();
  const matches = parts.map(part => {
    const name = key(part.nama);
    const candidates = catalog.filter(item => part.inventoryId
      ? item.id === part.inventoryId
      : name && (key(item.name) === name || key(item.skuCode) === name));
    const item = candidates.length === 1 ? candidates[0] : undefined;
    if (item) totals.set(item.id, (totals.get(item.id) || 0) + Math.max(0, Number(part.qty) || 0));
    return {item, ambiguous: candidates.length > 1};
  });
  return matches.map(({item,ambiguous},index) => {
    const part = parts[index];
    if (!item) return {item, summary: '', error: ambiguous
      ? 'Beberapa produk cocok. Pilih barang dari katalog.'
      : part.inventoryId ? 'Barang tidak tersedia. Periksa inventaris.' : ''};
    const unit = partUnit(item.unit);
    const stock = Number(item.stock ?? 0);
    const booked = Number(usage[item.id] || 0);
    const requested = totals.get(item.id) || 0;
    const balance = Number((stock + booked - requested).toFixed(6));
    const fmt = (n:number) => n.toLocaleString('id-ID',{maximumFractionDigits:6}) + ' ' + unit;
    const summary = 'Stok tersedia ' + fmt(stock)
      + (booked ? ' | Sudah dipakai SPK ini ' + fmt(booked) : '')
      + ' | Total diminta ' + fmt(requested)
      + (balance >= 0 ? (part.inventoryId ? ' | Sisa setelah disimpan ' : ' | Sisa jika ditautkan ') + fmt(balance) : '');
    const error = balance < 0
      ? 'Stok kurang ' + fmt(-balance) + '. Tambahkan stok di Inventaris atau kurangi jumlah.'
      : !Number.isFinite(part.qty) || part.qty <= 0 ? 'Jumlah harus lebih dari nol.' : '';
    return {item, summary, error};
  });
}
