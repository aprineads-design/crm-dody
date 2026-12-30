import { supabase } from './supabase';
import {
  CRMOrder,
  OrderStatus,
  CustomerItem,
  EmployeeItem,
  InventoryItem,
  PurchaseOrder,
  POItem,
  DiscussionMessage,
  ArticleItem,
  partUnit
} from '../types';


// Keep legacy browser data separate from each Supabase project.
const cachePrefix = new URL(import.meta.env.VITE_SUPABASE_URL).origin + ':';
const LOCAL_CUSTOMERS_KEY = cachePrefix + 'fhrcar_customers_store';
const LOCAL_ORDERS_KEY = cachePrefix + 'fhrcar_orders_store';
const LOCAL_EMPLOYEES_KEY = cachePrefix + 'fhrcar_employees_store';
const LOCAL_INVENTORY_KEY = cachePrefix + 'fhrcar_inventory_store';
const LOCAL_PO_KEY = cachePrefix + 'fhrcar_po_store';
const LOCAL_ACTIVITY_KEY = cachePrefix + 'fhrcar_activity_store';


// Helper to remove undefined fields
function sanitizeData<T extends object>(data: T): any {
  const clean: any = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

// ═══════════════════════════════════════════════════════════════════
// 1. ORDERS / SPK SERVICE
// ═══════════════════════════════════════════════════════════════════

function getLocalOrders(): CRMOrder[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalOrders(orders: CRMOrder[]) {
  try {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders));
    window.dispatchEvent(new CustomEvent('fhrcar_orders_updated', { detail: orders }));
  } catch (e) {
    console.error('Failed to save orders locally:', e);
  }
}

// Map Supabase DB row to CRMOrder model
function mapOrderFromRow(row: any): CRMOrder {
  const raw = row.raw_data || {};
  return {
    ...raw,
    id: row.id || raw.id,
    createdAt: row.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || raw.updatedAt,
    status: (row.status || raw.status || 'pending') as OrderStatus,
    totalPrice: Number(row.total_price ?? raw.totalPrice ?? 0),
    customerName: row.customer_name || raw.customerName || '',
    phone: row.phone || raw.phone || '',
    serviceType: row.service_type || raw.serviceType || '',
    carBrand: row.car_brand || raw.carBrand || '',
    carModel: row.car_model || raw.carModel || '',
    carYear: row.car_year || raw.carYear || '',
    licensePlate: row.license_plate || raw.licensePlate || '',
    locationAddress: row.location_address || raw.locationAddress || '',
    isEmergency: Boolean(row.is_emergency ?? raw.isEmergency),
    notes: row.notes || raw.notes || '',
    serviceDate: row.service_date || raw.serviceDate,
    serviceTime: row.service_time || raw.serviceTime,
    serviceLocation: row.service_location || raw.serviceLocation,
    saName: row.sa_name || raw.saName,
    saId: row.sa_id || raw.saId,
    faName: row.fa_name || raw.faName,
    faId: row.fa_id || raw.faId,
    mekanikName: row.mekanik_name || raw.mekanikName,
    mekanikId: row.mekanik_id || raw.mekanikId,
    kasirName: row.kasir_name || raw.kasirName,
    kasirId: row.kasir_id || raw.kasirId,
    kilometer: row.kilometer || raw.kilometer,
    noRangka: row.no_rangka || raw.noRangka,
    noMesin: row.no_mesin || raw.noMesin,
    fuelType: row.fuel_type || raw.fuelType || 'Bensin',
    stockUsage: row.stock_usage ?? {},
    spareparts: row.spareparts || raw.spareparts || [],
    jasaList: row.jasa_list || raw.jasaList || [],
    saCheckEksterior: row.sa_check_eksterior || raw.saCheckEksterior || [],
    saCheckInterior: row.sa_check_interior || raw.saCheckInterior || [],
    saCheckMesin: row.sa_check_mesin || raw.saCheckMesin || [],
    saCheckKakiKaki: row.sa_check_kaki_kaki || raw.saCheckKakiKaki || [],
    lpaChecklist: row.lpa_checklist || raw.lpaChecklist || [],
    saCatatanUmum: row.sa_catatan_umum || raw.saCatatanUmum || '',
    lpaCatatan: row.lpa_catatan || raw.lpaCatatan || '',
    diskon: Number(row.diskon ?? raw.diskon ?? 0),
    pajakPersen: Number(row.pajak_persen ?? raw.pajakPersen ?? 0),
    metodePembayaran: row.metode_pembayaran || raw.metodePembayaran || 'cash',
    dibayar: Number(row.dibayar ?? raw.dibayar ?? 0),
    kembalian: Number(row.kembalian ?? raw.kembalian ?? 0),
    customerType: row.customer_type || raw.customerType || 'BARU',
    customerId: row.customer_id || raw.customerId,
    spkNumber: row.spk_number || raw.spkNumber || row.id,
  };
}

// Map CRMOrder model to Supabase DB row
function mapOrderToRow(order: Partial<CRMOrder>) {
  return {
    id: order.id,
    spk_number: order.spkNumber || order.id,
    status: order.status,
    total_price: order.totalPrice,
    customer_name: order.customerName,
    phone: order.phone,
    service_type: order.serviceType,
    car_brand: order.carBrand,
    car_model: order.carModel,
    car_year: order.carYear,
    license_plate: order.licensePlate,
    location_address: order.locationAddress,
    is_emergency: order.isEmergency,
    notes: order.notes,
    service_date: order.serviceDate,
    service_time: order.serviceTime,
    service_location: order.serviceLocation,
    sa_name: order.saName,
    sa_id: order.saId,
    fa_name: order.faName,
    fa_id: order.faId,
    mekanik_name: order.mekanikName,
    mekanik_id: order.mekanikId,
    kasir_name: order.kasirName,
    kasir_id: order.kasirId,
    kilometer: order.kilometer,
    no_rangka: order.noRangka,
    no_mesin: order.noMesin,
    fuel_type: order.fuelType,
    spareparts: order.spareparts || [],
    jasa_list: order.jasaList || [],
    sa_check_eksterior: order.saCheckEksterior || [],
    sa_check_interior: order.saCheckInterior || [],
    sa_check_mesin: order.saCheckMesin || [],
    sa_check_kaki_kaki: order.saCheckKakiKaki || [],
    lpa_checklist: order.lpaChecklist || [],
    sa_catatan_umum: order.saCatatanUmum,
    lpa_catatan: order.lpaCatatan,
    diskon: order.diskon,
    pajak_persen: order.pajakPersen,
    metode_pembayaran: order.metodePembayaran,
    dibayar: order.dibayar,
    kembalian: order.kembalian,
    customer_type: order.customerType,
    customer_id: order.customerId,
    raw_data: order,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToOrders(callback: (orders: CRMOrder[]) => void): () => void {
  const initialLocal = getLocalOrders();
  if (initialLocal.length > 0) {
    callback(initialLocal);
  }

  const handleLocalUpdate = (e: any) => {
    if (e.detail) callback(e.detail);
  };
  window.addEventListener('fhrcar_orders_updated', handleLocalUpdate);

  // Initial fetch from Supabase
  const fetchOrders = async () => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mapped = (data ?? []).map(mapOrderFromRow);
      saveLocalOrders(mapped);
      callback(mapped);
    } catch (err) {
      console.warn('[Supabase] Orders fetch fallback to local:', err);
      callback(getLocalOrders());
    }
  };

  fetchOrders();

  // Use unique channel name to avoid duplicate-channel crash when called from multiple components
  let channel: any = null;
  try {
    channel = supabase
      .channel(`orders-${Date.now()}-${Math.random().toString(36).slice(2,7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        fetchOrders();
      })
      .subscribe();
  } catch (e) { console.warn('orders channel error:', e); }

  return () => {
    window.removeEventListener('fhrcar_orders_updated', handleLocalUpdate);
    if (channel) try { supabase.removeChannel(channel); } catch {}
  };
}

export async function addOrder(order: Omit<CRMOrder, 'id' | 'createdAt'>): Promise<string> {
  const cleanOrder = sanitizeData(order);
  const tempId = 'ORD-' + Math.random().toString(36).substring(2, 9).toUpperCase();
  const now = new Date().toISOString();
  const newOrder: CRMOrder = {
    id: tempId,
    ...cleanOrder,
    createdAt: now,
  };

  const list = getLocalOrders();
  list.unshift(newOrder);
  saveLocalOrders(list);

  try {
    const row = mapOrderToRow({ ...newOrder, id: tempId });
    const { data, error } = await supabase
      .from('orders')
      .insert([{ ...row, created_at: now }])
      .select()
      .single();

    if (error) throw error;
    if (data?.id) {
      const updated = list.map(o => o.id === tempId ? { ...o, id: data.id } : o);
      saveLocalOrders(updated);
      return data.id;
    }
  } catch (error) {
    console.warn('[Supabase] addOrder cloud sync failed, saved locally:', error);
  }
  return tempId;
}

export async function updateOrderStatus(orderId: string, newStatus: OrderStatus): Promise<void> {
  const {data,error} = await supabase.from('orders')
    .update({status: newStatus, updated_at: new Date().toISOString()})
    .eq('id',orderId).select('*').single();
  if (error || !data) throw error || new Error('Status tidak tersimpan.');
  publishBooking(mapOrderFromRow(data));
  notifyStockChange();
}

export async function updateOrder(orderId: string, fields: Partial<CRMOrder>): Promise<void> {
  const cleanFields = sanitizeData(fields);
  const now = new Date().toISOString();

  const list = getLocalOrders();
  const existing = list.find(o => o.id === orderId) || {} as CRMOrder;
  const merged = { ...existing, ...cleanFields, updatedAt: now };
  const updated = list.map(o => o.id === orderId ? merged : o);
  saveLocalOrders(updated);

  try {
    const row = mapOrderToRow(merged);
    const { error } = await supabase
      .from('orders')
      .update(row)
      .eq('id', orderId);
    if (error) throw error;
  } catch (error) {
    console.warn('[Supabase] updateOrder cloud fallback:', error);
  }
}

export async function deleteBooking(order: CRMOrder): Promise<void> {
  const orderId = order.id;
  // A converted booking shares its row with the SPK. Keep the service record intact.
  if (order.status === 'process' || order.status === 'completed') {
    const { data: row, error } = await supabase.from('orders').select('raw_data,updated_at')
      .eq('id', orderId).eq('status', order.status).single();
    if (error || !row) throw new Error('SPK tidak ditemukan atau statusnya berubah. Muat ulang halaman.');
    const update = supabase.from('orders').update({
      raw_data: { ...row.raw_data, removedFromBookingArea: true },
      updated_at: new Date().toISOString(),
    }).eq('id', orderId).eq('status', order.status);
    const saved = await (row.updated_at == null ? update.is('updated_at', null)
      : update.eq('updated_at', row.updated_at)).select('*').single();
    if (saved.error || !saved.data) throw new Error('Booking berubah atau gagal dihapus. Muat ulang halaman.');
    publishBooking(mapOrderFromRow(saved.data));
    return;
  }
  if (order.status !== 'pending') throw new Error('Status booking tidak sesuai.');
  const { data, error } = await supabase.from('orders').delete()
    .eq('id', orderId).eq('status', 'pending').select('id').single();
  if (error || data?.id !== orderId) {
    throw new Error('Penghapusan belum terkonfirmasi. Muat ulang dan periksa status booking serta akses admin.');
  }
  saveLocalOrders(getLocalOrders().filter(o => o.id !== orderId));
}

export async function deleteOrder(orderId: string): Promise<void> {
  const {data,error} = await supabase.from('orders').delete().eq('id',orderId).select('id').single();
  if (error || !data) throw error || new Error('SPK tidak terhapus.');
  saveLocalOrders(getLocalOrders().filter(o => o.id !== orderId));
  notifyStockChange();
}

// Fail closed if this project has not installed the atomic stock triggers.
async function checkStockSetup(parts: CRMOrder['spareparts']) {
  if (!parts?.some(p => p.inventoryId)) return;
  const {error} = await supabase.from('orders').select('stock_usage').limit(0);
  if (error) throw new Error(error.code === '42703' || error.message.includes('stock_usage')
    ? 'Stok: jalankan supabase-spk-stock.sql di Supabase SQL Editor sebelum menyimpan SPK katalog.'
    : 'Stok: gagal memeriksa inventaris. Periksa koneksi dan akses admin.');
}

function notifyStockChange() {
  window.dispatchEvent(new Event('crm-stock-refresh'));
}

export async function addSPK(spkData: any): Promise<string> {
  const clean = sanitizeData(spkData);
  await checkStockSetup(spkData.spareparts);
  const tempId = spkData.spkNumber || ('SPK-' + Math.random().toString(36).substring(2, 9).toUpperCase());
  const now = new Date().toISOString();

  const newOrder: CRMOrder = {
    id: tempId,
    customerId: spkData.customerId,
    serviceDate: spkData.serviceDate || '',
    serviceTime: spkData.serviceTime || '',
    createdAt: spkData.createdAt || now,
    status: spkData.status === 'draft' ? 'process' : (spkData.status === 'selesai' ? 'completed' : 'process'),
    totalPrice: spkData.grandTotal || spkData.totalPrice || 0,
    customerName: spkData.customerName || 'Pelanggan',
    phone: spkData.phone || '',
    serviceType: spkData.jasaList?.[0]?.nama || 'Servis & Perbaikan SPK',
    carBrand: spkData.carBrand || 'Toyota',
    carModel: spkData.carModel || '',
    carYear: spkData.carYear || '2022',
    licensePlate: spkData.licensePlate || '',
    locationAddress: spkData.address || '',
    isEmergency: false,
    notes: spkData.keluhan || spkData.saCatatanUmum || '',
    saName: spkData.saName || '',
    saId: spkData.saId || '',
    faName: spkData.faName || '',
    faId: spkData.faId || '',
    mekanikName: spkData.mekanikName || '',
    mekanikId: spkData.mekanikId || '',
    kasirName: spkData.kasirName || '',
    kasirId: spkData.kasirId || '',
    kilometer: spkData.kilometer || '',
    noRangka: spkData.noRangka || '',
    noMesin: spkData.noMesin || '',
    fuelType: spkData.fuelType || 'Bensin',
    spareparts: spkData.spareparts || [],
    jasaList: spkData.jasaList || [],
    saCheckEksterior: spkData.saCheckEksterior || [],
    saCheckInterior: spkData.saCheckInterior || [],
    saCheckMesin: spkData.saCheckMesin || [],
    saCheckKakiKaki: spkData.saCheckKakiKaki || [],
    lpaChecklist: spkData.lpaChecklist || [],
    saCatatanUmum: spkData.saCatatanUmum || '',
    lpaCatatan: spkData.lpaCatatan || '',
    diskon: spkData.diskon || 0,
    pajakPersen: spkData.pajakPersen || 0,
    metodePembayaran: spkData.metodePembayaran || 'cash',
    dibayar: spkData.dibayar || 0,
    kembalian: spkData.kembalian || 0,
    customerType: spkData.customerType || 'BARU',
    spkNumber: spkData.spkNumber || tempId,
  };

  const row = mapOrderToRow({ ...clean, ...newOrder });
  const { data, error } = await supabase.from('orders')
    .insert([{ ...row, created_at: now }]).select('*').single();
  if (error || !data) throw new Error(error?.message || 'SPK belum tersimpan.');
  publishBooking(mapOrderFromRow(data));
  notifyStockChange();
  return data.id;
}

export async function updateSPK(spkId: string, spkData: any): Promise<void> {
  const clean = sanitizeData(spkData);
  const now = new Date().toISOString();

  const list = getLocalOrders();
  const updated = list.map(o => {
    if (o.id === spkId) {
      return {
        ...o,
        ...clean,
        status: spkData.status === 'draft' ? 'process' : (spkData.status === 'selesai' ? 'completed' : o.status),
        totalPrice: spkData.grandTotal || spkData.totalPrice || o.totalPrice,
        customerName: spkData.customerName || o.customerName,
        phone: spkData.phone || o.phone,
        carBrand: spkData.carBrand || o.carBrand,
        carModel: spkData.carModel || o.carModel,
        carYear: spkData.carYear || o.carYear,
        licensePlate: spkData.licensePlate || o.licensePlate,
        locationAddress: spkData.address || o.locationAddress,
        notes: spkData.keluhan || spkData.saCatatanUmum || o.notes,
        saName: spkData.saName || o.saName,
        saId: spkData.saId || o.saId,
        faName: spkData.faName || o.faName,
        faId: spkData.faId || o.faId,
        mekanikName: spkData.mekanikName || o.mekanikName,
        mekanikId: spkData.mekanikId || o.mekanikId,
        kasirName: spkData.kasirName || o.kasirName,
        kasirId: spkData.kasirId || o.kasirId,
        kilometer: spkData.kilometer !== undefined ? spkData.kilometer : o.kilometer,
        noRangka: spkData.noRangka !== undefined ? spkData.noRangka : o.noRangka,
        noMesin: spkData.noMesin !== undefined ? spkData.noMesin : o.noMesin,
        fuelType: spkData.fuelType || o.fuelType,
        spareparts: spkData.spareparts || o.spareparts,
        jasaList: spkData.jasaList || o.jasaList,
        saCheckEksterior: spkData.saCheckEksterior || o.saCheckEksterior,
        saCheckInterior: spkData.saCheckInterior || o.saCheckInterior,
        saCheckMesin: spkData.saCheckMesin || o.saCheckMesin,
        saCheckKakiKaki: spkData.saCheckKakiKaki || o.saCheckKakiKaki,
        lpaChecklist: spkData.lpaChecklist || o.lpaChecklist,
        saCatatanUmum: spkData.saCatatanUmum || o.saCatatanUmum,
        lpaCatatan: spkData.lpaCatatan || o.lpaCatatan,
        diskon: spkData.diskon !== undefined ? spkData.diskon : o.diskon,
        pajakPersen: spkData.pajakPersen !== undefined ? spkData.pajakPersen : o.pajakPersen,
        metodePembayaran: spkData.metodePembayaran || o.metodePembayaran,
        dibayar: spkData.dibayar !== undefined ? spkData.dibayar : o.dibayar,
        kembalian: spkData.kembalian !== undefined ? spkData.kembalian : o.kembalian,
        updatedAt: now,
      };
    }
    return o;
  });
  saveLocalOrders(updated);

  try {
    const row = mapOrderToRow({ ...clean, id: spkId, updatedAt: now });
    const { error } = await supabase
      .from('orders')
      .update(row)
      .eq('id', spkId);
    if (error) throw error;
  } catch (error) {
    console.warn('[Supabase] updateSPK cloud update fallback:', error);
  }
}

export async function deleteSPK(spkId: string): Promise<void> {
  await deleteOrder(spkId);
}

export async function seedInitialOrders(orders: Omit<CRMOrder, 'id'>[]): Promise<void> {
  for (const order of orders) {
    await addOrder(order);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 2. CUSTOMERS SERVICE
// ═══════════════════════════════════════════════════════════════════

function getLocalCustomers(): CustomerItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_CUSTOMERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalCustomers(customers: CustomerItem[]) {
  try {
    localStorage.setItem(LOCAL_CUSTOMERS_KEY, JSON.stringify(customers));
    window.dispatchEvent(new CustomEvent('fhrcar-customers-updated'));
  } catch (e) {
    console.warn('[Storage] Could not save customers to localStorage:', e);
  }
}

function mapCustomerFromRow(row: any): CustomerItem {
  const raw = row.raw_data || {};
  return {
    ...raw,
    id: row.id || raw.id,
    name: row.name || raw.name || '',
    phone: row.phone || raw.phone || '',
    email: row.email || raw.email || '',
    address: row.address || raw.address || '',
    carBrand: row.car_brand || raw.carBrand || '',
    carModel: row.car_model || raw.carModel || '',
    carYear: row.car_year || raw.carYear || '',
    licensePlate: row.license_plate || raw.licensePlate || '',
    vinNumber: row.vin_number || raw.vinNumber || '',
    engineNumber: row.engine_number || raw.engineNumber || '',
    fuelType: row.fuel_type || raw.fuelType || 'Bensin',
    transmission: row.transmission || raw.transmission || 'Matic',
    customerType: row.customer_type || raw.customerType || 'BARU',
    notes: row.notes || raw.notes || '',
    createdAt: row.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || raw.updatedAt,
  };
}

function mapCustomerToRow(customer: Partial<CustomerItem>) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    address: customer.address,
    car_brand: customer.carBrand,
    car_model: customer.carModel,
    car_year: customer.carYear,
    license_plate: customer.licensePlate,
    vin_number: customer.vinNumber,
    engine_number: customer.engineNumber,
    fuel_type: customer.fuelType,
    transmission: customer.transmission,
    customer_type: customer.customerType || 'BARU',
    notes: customer.notes,
    raw_data: customer,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToCustomers(callback: (customers: CustomerItem[]) => void): () => void {
  const localList = getLocalCustomers();
  if (localList.length > 0) {
    callback(localList);
  }

  const handleLocalUpdate = () => {
    callback(getLocalCustomers());
  };
  window.addEventListener('fhrcar-customers-updated', handleLocalUpdate);

  const fetchCustomers = async () => {
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mapped = (data ?? []).map(mapCustomerFromRow);
      saveLocalCustomers(mapped);
      callback(mapped);
    } catch (err) {
      console.warn('[Supabase] Customers fetch fallback:', err);
      callback(getLocalCustomers());
    }
  };

  fetchCustomers();

  let channel: any = null;
  try {
    channel = supabase
      .channel(`customers-${Date.now()}-${Math.random().toString(36).slice(2,7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, () => {
        fetchCustomers();
      })
      .subscribe();
  } catch (e) { console.warn('customers channel error:', e); }

  return () => {
    window.removeEventListener('fhrcar-customers-updated', handleLocalUpdate);
    if (channel) try { supabase.removeChannel(channel); } catch {}
  };
}

export async function addCustomer(customer: Omit<CustomerItem, 'id' | 'createdAt'>): Promise<string> {
  const cleanCustomer = sanitizeData(customer);
  const tempId = 'CUST-' + Math.random().toString(36).substring(2, 9).toUpperCase();
  const now = new Date().toISOString();
  const newCustomerObj: CustomerItem = {
    id: tempId,
    ...cleanCustomer,
    createdAt: now,
    updatedAt: now,
  };

  const row = mapCustomerToRow(newCustomerObj);
  const { data, error } = await supabase.from('customers')
    .insert([{ ...row, created_at: now }]).select('*').single();
  if (error || !data) throw error || new Error('Pelanggan belum tersimpan.');
  saveLocalCustomers([mapCustomerFromRow(data), ...getLocalCustomers().filter(c => c.id !== data.id)]);
  return data.id;
}

export async function updateCustomer(customerId: string, fields: Partial<CustomerItem>): Promise<void> {
  const current = await supabase.from('customers').select('*').eq('id', customerId).single();
  if (current.error || !current.data) throw current.error || new Error('Pelanggan tidak ditemukan.');
  const row = mapCustomerToRow({ ...mapCustomerFromRow(current.data), ...sanitizeData(fields), id: customerId });
  const { data, error } = await supabase.from('customers').update(row).eq('id', customerId).select('*').single();
  if (error || !data) throw error || new Error('Perubahan belum tersimpan.');
  saveLocalCustomers([mapCustomerFromRow(data), ...getLocalCustomers().filter(c => c.id !== customerId)]);
}

export async function deleteCustomer(customerId: string): Promise<void> {
  const currentList = getLocalCustomers();
  const updatedList = currentList.filter(c => c.id !== customerId);
  saveLocalCustomers(updatedList);

  try {
    const { error } = await supabase
      .from('customers')
      .delete()
      .eq('id', customerId);
    if (error) throw error;
  } catch (error) {
    console.warn('[Supabase] deleteCustomer cloud delete fallback:', error);
  }
}

export async function seedInitialCustomers(customers: Omit<CustomerItem, 'id'>[]): Promise<void> {
  for (const c of customers) {
    await addCustomer(c);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 3. EMPLOYEES / KARYAWAN SERVICE (100% Real from Database)
// ═══════════════════════════════════════════════════════════════════

export const DEFAULT_EMPLOYEES: EmployeeItem[] = [];

function getLocalEmployees(): EmployeeItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_EMPLOYEES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    // If old cached dummy data exists (emp-1 to emp-9), discard it
    if (Array.isArray(parsed) && parsed.some(e => e.id === 'emp-1' && e.name === 'Budi Santoso')) {
      localStorage.removeItem(LOCAL_EMPLOYEES_KEY);
      return [];
    }
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalEmployees(employees: EmployeeItem[]) {
  try {
    localStorage.setItem(LOCAL_EMPLOYEES_KEY, JSON.stringify(employees));
    window.dispatchEvent(new CustomEvent('fhrcar_employees_updated', { detail: employees }));
  } catch (e) {
    console.error('Failed to save employees locally:', e);
  }
}

function mapEmployeeFromRow(row: any): EmployeeItem {
  const raw = row.raw_data || {};
  return {
    ...raw,
    id: row.id || raw.id,
    name: row.name || raw.name || '',
    nik: row.nik || raw.nik || '',
    role: row.role || raw.role || 'Mekanik',
    phone: row.phone || raw.phone || '',
    email: row.email || raw.email || '',
    status: row.status || raw.status || 'active',
    createdAt: row.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || raw.updatedAt,
  };
}

function mapEmployeeToRow(emp: Partial<EmployeeItem>) {
  return {
    id: emp.id,
    name: emp.name,
    nik: emp.nik,
    role: emp.role,
    phone: emp.phone,
    email: emp.email,
    status: emp.status || 'active',
    raw_data: emp,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToEmployees(
  onUpdate: (employees: EmployeeItem[]) => void,
  onError?: (error: Error) => void
): () => void {
  const initialLocal = getLocalEmployees();
  onUpdate(initialLocal);

  const handleLocalUpdate = (e: any) => {
    if (e.detail) onUpdate(e.detail);
  };
  window.addEventListener('fhrcar_employees_updated', handleLocalUpdate);

  const fetchEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;

      if (data && data.length > 0) {
        const mapped = data.map(mapEmployeeFromRow);
        saveLocalEmployees(mapped);
        onUpdate(mapped);
      } else {
        saveLocalEmployees([]);
        onUpdate([]);
      }
    } catch (err: any) {
      console.warn('[Supabase] Employees fetch fallback:', err);
      onUpdate(getLocalEmployees());
      if (onError) onError(err);
    }
  };

  fetchEmployees();

  let channel: any = null;
  try {
    channel = supabase
      .channel(`employees-${Date.now()}-${Math.random().toString(36).slice(2,7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, () => {
        fetchEmployees();
      })
      .subscribe();
  } catch (e) { console.warn('employees channel error:', e); }

  return () => {
    window.removeEventListener('fhrcar_employees_updated', handleLocalUpdate);
    if (channel) try { supabase.removeChannel(channel); } catch {}
  };
}

export async function addEmployee(employee: Omit<EmployeeItem, 'id' | 'createdAt'>): Promise<string> {
  const cleanEmp = sanitizeData(employee);
  const now = new Date().toISOString();
  const tempId = 'emp_' + Math.random().toString(36).substring(2, 9);
  const newEmp: EmployeeItem = {
    id: tempId,
    ...cleanEmp,
    createdAt: now,
    updatedAt: now,
  };

  const localList = getLocalEmployees();
  localList.unshift(newEmp);
  saveLocalEmployees(localList);

  try {
    const row = mapEmployeeToRow(newEmp);
    const { data, error } = await supabase
      .from('employees')
      .insert([{ ...row, created_at: now }])
      .select()
      .single();

    if (error) throw error;
    if (data?.id) {
      const updated = localList.map(e => e.id === tempId ? { ...e, id: data.id } : e);
      saveLocalEmployees(updated);
      return data.id;
    }
  } catch (error) {
    console.warn('[Supabase] Employee cloud add failed, saved locally:', error);
  }
  return tempId;
}

export async function updateEmployee(employeeId: string, data: Partial<EmployeeItem>): Promise<void> {
  const cleanData = sanitizeData(data);
  const now = new Date().toISOString();

  const localList = getLocalEmployees();
  const existing = localList.find(e => e.id === employeeId) || {} as EmployeeItem;
  const merged = { ...existing, ...cleanData, updatedAt: now };
  const updated = localList.map(e => e.id === employeeId ? merged : e);
  saveLocalEmployees(updated);

  try {
    const row = mapEmployeeToRow(merged);
    const { error } = await supabase
      .from('employees')
      .update(row)
      .eq('id', employeeId);
    if (error) throw error;
  } catch (error) {
    console.warn('[Supabase] Employee cloud update failed, updated locally:', error);
  }
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  const localList = getLocalEmployees();
  const filtered = localList.filter(e => e.id !== employeeId);
  saveLocalEmployees(filtered);

  try {
    const { error } = await supabase
      .from('employees')
      .delete()
      .eq('id', employeeId);
    if (error) throw error;
  } catch (error) {
    console.warn('[Supabase] Employee cloud delete failed, deleted locally:', error);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 4. INVENTORY / KELOLA PRODUK & JASA (100% Real from Database)
// ═══════════════════════════════════════════════════════════════════

function getLocalInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_INVENTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalInventory(items: InventoryItem[]) {
  try {
    localStorage.setItem(LOCAL_INVENTORY_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('fhrcar_inventory_updated', { detail: items }));
  } catch (e) {
    console.warn('Failed to save inventory:', e);
  }
}

function mapInventoryFromRow(row: any): InventoryItem {
  const raw = row.raw_data || {};
  const isPaketPromo = Boolean(
    row.is_paket_promo ??
    raw.isPaketPromo ??
    (raw.porsiJasa != null || raw.porsiMaterial != null) ??
    false
  );
  return {
    ...raw,
    id: row.id || raw.id,
    skuCode: row.sku_code || raw.skuCode || '',
    name: row.name || raw.name || '',
    category: row.category || raw.category || '',
    type: (row.type || raw.type || 'sparepart') as any,
    unit: row.unit || raw.unit || 'pcs',
    stock: Number(row.stock ?? raw.stock ?? 0),
    minStock: Number(row.min_stock ?? raw.minStock ?? 0),
    buyPrice: Number(row.buy_price ?? raw.buyPrice ?? 0),
    sellPrice: Number(row.sell_price ?? raw.sellPrice ?? 0),
    durationMinutes: row.duration_minutes ? Number(row.duration_minutes) : raw.durationMinutes,
    warrantyDays: row.warranty_days ? Number(row.warranty_days) : raw.warrantyDays,
    notes: row.notes || raw.notes || '',
    isActive: Boolean(row.is_active ?? raw.isActive ?? true),
    createdAt: row.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || raw.updatedAt,
    isPaketPromo,
    porsiJasa: row.porsi_jasa != null ? Number(row.porsi_jasa) : (raw.porsiJasa != null ? Number(raw.porsiJasa) : undefined),
    porsiMaterial: row.porsi_material != null ? Number(row.porsi_material) : (raw.porsiMaterial != null ? Number(raw.porsiMaterial) : undefined),
    materialDesc: row.material_desc || raw.materialDesc || '',
  };
}

function mapInventoryToRow(item: Partial<InventoryItem>) {
  // Hanya kolom-kolom fisik valid di tabel Supabase public.inventory
  // Data pembagian (isPaketPromo, porsiJasa, porsiMaterial, materialDesc) disimpan secara aman di raw_data JSONB
  const rawData = {
    ...((item as any).raw_data || {}),
    ...item,
    isPaketPromo: Boolean(item.isPaketPromo),
    porsiJasa: item.porsiJasa != null ? Number(item.porsiJasa) : undefined,
    porsiMaterial: item.porsiMaterial != null ? Number(item.porsiMaterial) : undefined,
    materialDesc: item.materialDesc || '',
  };

  return {
    id: item.id,
    sku_code: item.skuCode,
    name: item.name,
    category: item.category,
    type: item.type,
    unit: item.unit,
    stock: item.stock,
    min_stock: item.minStock,
    buy_price: item.buyPrice,
    sell_price: item.sellPrice,
    duration_minutes: item.durationMinutes,
    warranty_days: item.warrantyDays,
    notes: item.notes,
    is_active: item.isActive ?? true,
    raw_data: rawData,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToInventory(callback: (items: InventoryItem[]) => void): () => void {
  const local = getLocalInventory();
  if (local.length > 0) callback(local);

  const handleLocal = (e: any) => { if (e.detail) callback(e.detail); };
  window.addEventListener('fhrcar_inventory_updated', handleLocal);

  const fetchInventory = async () => {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mapped = (data ?? []).map(mapInventoryFromRow);
      saveLocalInventory(mapped);
      callback(mapped);
    } catch (error) {
      console.warn('[Supabase] Inventory fetch failed:', error);
      callback(getLocalInventory());
    }
  };

  window.addEventListener("crm-stock-refresh", fetchInventory);
  fetchInventory();

  // Use unique channel name to avoid "cannot add callbacks after subscribe()" crash
  // when subscribeToInventory is called from multiple components simultaneously
  const channelName = `inventory-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let channel: any = null;
  try {
    channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
        fetchInventory();
      })
      .subscribe();
  } catch (e) {
    console.warn('Inventory realtime channel error (non-fatal):', e);
  }

  return () => {
    window.removeEventListener("crm-stock-refresh", fetchInventory);
    window.removeEventListener('fhrcar_inventory_updated', handleLocal);
    if (channel) {
      try { supabase.removeChannel(channel); } catch {}
    }
  };
}

export async function addInventoryItem(item: Omit<InventoryItem, 'id' | 'createdAt'>): Promise<string> {
  const tempId = 'INV-' + Math.random().toString(36).substring(2, 9).toUpperCase();
  const now = new Date().toISOString();
  const newItem: InventoryItem = { ...item, id: tempId, createdAt: now };
  const list = getLocalInventory();
  list.unshift(newItem);
  saveLocalInventory(list);

  try {
    const row = mapInventoryToRow(newItem);
    const { data, error } = await supabase
      .from('inventory')
      .insert([{ ...row, created_at: now }])
      .select()
      .single();

    if (error) throw error;
    if (data?.id) {
      const updated = list.map(i => i.id === tempId ? { ...i, id: data.id } : i);
      saveLocalInventory(updated);
      return data.id;
    }
  } catch (e) {
    console.warn('[Supabase] addInventoryItem cloud error:', e);
  }
  return tempId;
}

export async function updateInventoryItem(id: string, updates: Partial<InventoryItem>): Promise<void> {
  const list = getLocalInventory();
  const existing = list.find(i => i.id === id) || {} as InventoryItem;
  const merged = { ...existing, ...updates, updatedAt: new Date().toISOString() };
  const updated = list.map(i => i.id === id ? merged : i);
  saveLocalInventory(updated);

  try {
    const row = mapInventoryToRow(merged);
    await supabase.from('inventory').update(row).eq('id', id);
  } catch (e) {
    console.warn('updateInventoryItem cloud error:', e);
  }
}

export async function deleteInventoryItem(id: string): Promise<void> {
  const list = getLocalInventory();
  saveLocalInventory(list.filter(i => i.id !== id));
  try {
    await supabase.from('inventory').delete().eq('id', id);
  } catch (e) {
    console.warn('deleteInventoryItem:', e);
  }
}

export async function deleteInventoryItems(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  const list = getLocalInventory();
  const idSet = new Set(ids);
  saveLocalInventory(list.filter(i => !idSet.has(i.id)));
  try {
    await supabase.from('inventory').delete().in('id', ids);
  } catch (e) {
    console.warn('deleteInventoryItems error:', e);
  }
}

export async function deleteAllServices(): Promise<number> {
  const list = getLocalInventory();
  const jasaItems = list.filter(i => i.type === 'jasa' || (i as any).type === 'service');
  const count = jasaItems.length;
  const remaining = list.filter(i => i.type !== 'jasa' && (i as any).type !== 'service');
  localStorage.setItem('fhrcar_inventory_initialized', 'true');
  saveLocalInventory(remaining);
  try {
    await supabase.from('inventory').delete().eq('type', 'jasa');
  } catch (e) {
    console.warn('deleteAllServices error:', e);
  }
  return count;
}

// ═══════════════════════════════════════════════════════════════════
// 5. PURCHASE ORDERS
// ═══════════════════════════════════════════════════════════════════

function getLocalPO(): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(LOCAL_PO_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalPO(list: PurchaseOrder[]) {
  try {
    localStorage.setItem(LOCAL_PO_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('fhrcar_po_updated', { detail: list }));
  } catch (e) {
    console.warn('Failed to save PO:', e);
  }
}

function mapPOFromRow(row: any): PurchaseOrder {
  const raw = row.raw_data || {};
  return {
    ...raw,
    id: row.id || raw.id,
    poNumber: row.po_number || raw.poNumber || '',
    supplier: row.supplier || raw.supplier || '',
    supplierPhone: row.supplier_phone || raw.supplierPhone,
    status: row.status || raw.status || 'draft',
    items: row.items || raw.items || [],
    totalAmount: Number(row.total_amount ?? raw.totalAmount ?? 0),
    notes: row.notes || raw.notes,
    orderedAt: row.ordered_at || raw.orderedAt,
    receivedAt: row.received_at || raw.receivedAt,
    createdAt: row.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || raw.updatedAt,
  };
}

function mapPOToRow(po: Partial<PurchaseOrder>) {
  return {
    id: po.id,
    po_number: po.poNumber,
    supplier: po.supplier,
    supplier_phone: po.supplierPhone,
    status: po.status,
    items: po.items || [],
    total_amount: po.totalAmount,
    notes: po.notes,
    ordered_at: po.orderedAt,
    received_at: po.receivedAt,
    raw_data: po,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToPurchaseOrders(callback: (pos: PurchaseOrder[]) => void): () => void {
  const local = getLocalPO();
  if (local.length > 0) callback(local);

  const handleLocal = (e: any) => { if (e.detail) callback(e.detail); };
  window.addEventListener('fhrcar_po_updated', handleLocal);

  const fetchPO = async () => {
    try {
      const { data, error } = await supabase
        .from('purchase_orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const mapped = (data ?? []).map(mapPOFromRow);
      saveLocalPO(mapped);
      callback(mapped);
    } catch {
      callback(getLocalPO());
    }
  };

  fetchPO();

  let channel: any = null;
  try {
    channel = supabase
      .channel(`po-${Date.now()}-${Math.random().toString(36).slice(2,7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_orders' }, () => {
        fetchPO();
      })
      .subscribe();
  } catch (e) { console.warn('PO channel error:', e); }

  return () => {
    window.removeEventListener('fhrcar_po_updated', handleLocal);
    if (channel) try { supabase.removeChannel(channel); } catch {}
  };
}

export function findMatchingSparepart(
  item: Pick<POItem, 'inventoryId' | 'skuCode' | 'name'>,
  catalog: InventoryItem[]
): { item?: InventoryItem; ambiguous: boolean; matchedBy?: 'id' | 'sku' | 'name' } {
  const norm = (v = '') => v.trim().replace(/\s+/g, ' ').toUpperCase();
  const spareparts = catalog.filter(c => c && c.type === 'sparepart');

  if (item.inventoryId) {
    const byId = spareparts.find(c => c.id === item.inventoryId);
    if (byId) return { item: byId, ambiguous: false, matchedBy: 'id' };
  }

  const skuKey = norm(item.skuCode);
  if (skuKey) {
    const bySku = spareparts.filter(c => norm(c.skuCode) === skuKey);
    if (bySku.length === 1) return { item: bySku[0], ambiguous: false, matchedBy: 'sku' };
    if (bySku.length > 1) return { ambiguous: true };
  }

  const nameKey = norm(item.name);
  if (nameKey) {
    const byName = spareparts.filter(c => norm(c.name) === nameKey);
    if (byName.length === 1) return { item: byName[0], ambiguous: false, matchedBy: 'name' };
    if (byName.length > 1) return { ambiguous: true };
  }

  return { ambiguous: false };
}

export interface POSyncResult {
  items: POItem[];
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  stockSyncedAt: string;
}

export async function syncPOItemsToInventory(
  items: POItem[],
  options: { defaultMinStock?: number } = {}
): Promise<POSyncResult> {
  const defaultMinStock = Number.isFinite(options.defaultMinStock) ? Number(options.defaultMinStock) : 5;
  const now = new Date().toISOString();

  // Fetch latest inventory from Supabase so stock increments stay accurate across sessions
  const { data: freshRows, error: fetchError } = await supabase
    .from('inventory')
    .select('*')
    .order('created_at', { ascending: false });

  if (fetchError) {
    throw new Error('Gagal memuat katalog sparepart dari database: ' + fetchError.message);
  }

  const workingCatalog: InventoryItem[] = (freshRows ?? []).map(mapInventoryFromRow);
  const updatedItems: POItem[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const rawItem = items[idx];
    const qty = Number(rawItem.qty) || 0;
    const prevSynced = Number(rawItem.syncedQty) || 0;
    const delta = Number((qty - prevSynced).toFixed(3));
    const skuCode = (rawItem.skuCode || '').toUpperCase().trim();
    const name = (rawItem.name || '').toUpperCase().trim();
    const category = (rawItem.category || 'SPAREPART UMUM').toUpperCase().trim();
    const unit = partUnit(rawItem.unit);
    const buyPrice = Math.max(0, Number(rawItem.buyPrice) || 0);
    const sellPrice = Math.max(0, Number(rawItem.sellPrice) || 0);

    if (!name) {
      throw new Error(`Item #${idx + 1}: Nama sparepart wajib diisi sebelum sinkron stok.`);
    }
    if (qty <= 0) {
      throw new Error(`Item #${idx + 1} (${name}): Jumlah harus lebih dari 0.`);
    }

    const match = findMatchingSparepart({ inventoryId: rawItem.inventoryId, skuCode, name }, workingCatalog);
    if (match.ambiguous) {
      throw new Error(`Item #${idx + 1} (${skuCode || name}): Ditemukan lebih dari satu sparepart yang cocok di katalog. Rapikan duplikat SKU/nama terlebih dahulu.`);
    }

    if (match.item) {
      const existing = match.item;
      const nextStock = Math.max(0, Number((Number(existing.stock || 0) + delta).toFixed(3)));
      const nextBuyPrice = buyPrice > 0 ? buyPrice : Number(existing.buyPrice || 0);
      const nextSellPrice = sellPrice > 0 ? sellPrice : Number(existing.sellPrice || 0);
      const nextMinStock = rawItem.minStock != null && Number.isFinite(Number(rawItem.minStock)) && Number(rawItem.minStock) >= 0
        ? Number(rawItem.minStock)
        : Number(existing.minStock ?? defaultMinStock);
      const nextWarranty = rawItem.warrantyDays != null && Number.isFinite(Number(rawItem.warrantyDays)) && Number(rawItem.warrantyDays) >= 0
        ? Number(rawItem.warrantyDays)
        : existing.warrantyDays;
      const nextNotes = rawItem.notes?.trim() ? rawItem.notes.trim() : existing.notes;
      const nextSku = existing.skuCode?.trim() ? existing.skuCode : skuCode;
      const nextUnit = existing.unit?.trim() ? partUnit(existing.unit) : unit;
      const nextCategory = existing.category?.trim() ? existing.category : category;

      const needsDbUpdate =
        delta !== 0 ||
        nextBuyPrice !== Number(existing.buyPrice || 0) ||
        nextSellPrice !== Number(existing.sellPrice || 0) ||
        nextSku !== (existing.skuCode || '') ||
        nextMinStock !== Number(existing.minStock ?? 0) ||
        nextWarranty !== existing.warrantyDays ||
        nextNotes !== existing.notes;

      if (needsDbUpdate) {
        const mergedInv: InventoryItem = {
          ...existing,
          skuCode: nextSku,
          category: nextCategory,
          unit: nextUnit,
          stock: nextStock,
          minStock: nextMinStock,
          buyPrice: nextBuyPrice,
          sellPrice: nextSellPrice,
          warrantyDays: nextWarranty,
          notes: nextNotes,
          updatedAt: now,
        };
        const row = mapInventoryToRow(mergedInv);
        const { data: savedRow, error: updError } = await supabase
          .from('inventory')
          .update(row)
          .eq('id', existing.id)
          .select('*')
          .single();
        if (updError || !savedRow) {
          throw new Error(`Gagal memperbarui stok "${existing.name}": ${updError?.message || 'Tidak terkonfirmasi.'}`);
        }
        const savedInv = mapInventoryFromRow(savedRow);
        const cIdx = workingCatalog.findIndex(c => c.id === existing.id);
        if (cIdx >= 0) workingCatalog[cIdx] = savedInv;
        if (delta !== 0) updatedCount++;
        else unchangedCount++;
      } else {
        unchangedCount++;
      }

      updatedItems.push({
        ...rawItem,
        inventoryId: existing.id,
        skuCode: nextSku,
        name: name || existing.name,
        category: nextCategory,
        unit: nextUnit,
        qty,
        buyPrice: nextBuyPrice,
        sellPrice: nextSellPrice,
        minStock: nextMinStock,
        warrantyDays: nextWarranty,
        notes: rawItem.notes?.trim() || '',
        totalPrice: qty * buyPrice,
        syncedQty: qty,
      });
    } else {
      if (!skuCode) {
        throw new Error(`Item #${idx + 1} (${name}): Kode SKU wajib diisi untuk sparepart baru.`);
      }
      const newId = 'INV-' + Date.now().toString(36).toUpperCase() + '-' + idx + Math.random().toString(36).substring(2, 5).toUpperCase();
      const newInv: InventoryItem = {
        id: newId,
        skuCode,
        name,
        category,
        type: 'sparepart',
        unit,
        stock: qty,
        minStock: rawItem.minStock != null && Number.isFinite(Number(rawItem.minStock)) && Number(rawItem.minStock) >= 0
          ? Number(rawItem.minStock)
          : defaultMinStock,
        buyPrice,
        sellPrice,
        durationMinutes: 0,
        warrantyDays: rawItem.warrantyDays != null && Number.isFinite(Number(rawItem.warrantyDays)) && Number(rawItem.warrantyDays) >= 0
          ? Number(rawItem.warrantyDays)
          : 30,
        notes: rawItem.notes?.trim() || '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      const row = mapInventoryToRow(newInv);
      const { data: savedRow, error: insError } = await supabase
        .from('inventory')
        .insert([{ ...row, created_at: now }])
        .select('*')
        .single();
      if (insError || !savedRow) {
        throw new Error(`Gagal menambahkan sparepart baru "${name}": ${insError?.message || 'Tidak terkonfirmasi.'}`);
      }
      const savedInv = mapInventoryFromRow(savedRow);
      workingCatalog.unshift(savedInv);
      createdCount++;

      updatedItems.push({
        ...rawItem,
        inventoryId: savedInv.id,
        skuCode,
        name,
        category,
        unit,
        qty,
        buyPrice,
        sellPrice,
        minStock: newInv.minStock,
        warrantyDays: newInv.warrantyDays,
        notes: newInv.notes || '',
        totalPrice: qty * buyPrice,
        syncedQty: qty,
      });
    }
  }

  saveLocalInventory(workingCatalog);
  notifyStockChange();

  return {
    items: updatedItems,
    createdCount,
    updatedCount,
    unchangedCount,
    stockSyncedAt: now,
  };
}

export async function addPurchaseOrder(po: Omit<PurchaseOrder, 'id' | 'createdAt'>): Promise<string> {
  const tempId = 'PO-' + Math.random().toString(36).substring(2, 9).toUpperCase();
  const now = new Date().toISOString();
  const newPO: PurchaseOrder = { ...po, id: tempId, createdAt: now };
  const row = mapPOToRow(newPO);
  const { data, error } = await supabase
    .from('purchase_orders')
    .insert([{ ...row, created_at: now }])
    .select('*')
    .single();

  if (error || !data) {
    throw new Error('PO gagal disimpan ke database: ' + (error?.message || 'Tidak terkonfirmasi.'));
  }

  const saved = mapPOFromRow(data);
  const list = getLocalPO();
  saveLocalPO([saved, ...list.filter(p => p.id !== saved.id)]);
  return saved.id;
}

export async function updatePurchaseOrder(id: string, updates: Partial<PurchaseOrder>): Promise<void> {
  const list = getLocalPO();
  let existing = list.find(p => p.id === id);
  if (!existing) {
    const { data: fetched } = await supabase.from('purchase_orders').select('*').eq('id', id).single();
    if (fetched) existing = mapPOFromRow(fetched);
  }
  const merged: PurchaseOrder = {
    ...(existing || {} as PurchaseOrder),
    ...updates,
    id,
    updatedAt: new Date().toISOString(),
  };
  const row = mapPOToRow(merged);
  const { data, error } = await supabase
    .from('purchase_orders')
    .update(row)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error('Perubahan PO gagal disimpan ke database: ' + (error?.message || 'Tidak terkonfirmasi.'));
  }

  const saved = mapPOFromRow(data);
  const currentList = getLocalPO();
  saveLocalPO(currentList.some(p => p.id === id)
    ? currentList.map(p => p.id === id ? saved : p)
    : [saved, ...currentList]);
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  saveLocalPO(getLocalPO().filter(p => p.id !== id));
  try {
    await supabase.from('purchase_orders').delete().eq('id', id);
  } catch (e) {
    console.warn('deletePO:', e);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 7. DISCUSSION / CHAT INTERNAL
// ═══════════════════════════════════════════════════════════════════

export function subscribeToDiscussion(callback: (msgs: DiscussionMessage[]) => void): () => void {
  const fetchDiscussions = async () => {
    try {
      const { data, error } = await supabase
        .from('discussions')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) throw error;
      if (data) {
        const msgs: DiscussionMessage[] = data.map(d => ({
          id: d.id,
          senderId: d.sender_id,
          senderName: d.sender_name,
          senderRole: d.sender_role,
          senderAvatar: d.sender_avatar,
          message: d.message,
          category: d.category,
          attachments: d.attachments || [],
          createdAt: d.created_at,
          ...d.raw_data,
        }));
        callback(msgs);
      }
    } catch (e) {
      console.warn('subscribeToDiscussion fetch:', e);
    }
  };

  fetchDiscussions();

  let channel: any = null;
  try {
    channel = supabase
      .channel(`discussions-${Date.now()}-${Math.random().toString(36).slice(2,7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'discussions' }, () => {
        fetchDiscussions();
      })
      .subscribe();
  } catch (e) { console.warn('discussions channel error:', e); }

  return () => {
    if (channel) try { supabase.removeChannel(channel); } catch {}
  };
}

export async function sendDiscussionMessage(msg: Omit<DiscussionMessage, 'id' | 'createdAt'>): Promise<void> {
  try {
    await supabase.from('discussions').insert([{
      sender_id: msg.senderId,
      sender_name: msg.senderName,
      sender_role: msg.senderRole,
      sender_avatar: msg.senderAvatar,
      message: msg.message,
      category: msg.category || 'umum',
      attachments: msg.attachments || [],
      raw_data: msg,
      created_at: new Date().toISOString(),
    }]);
  } catch (e) {
    console.warn('sendDiscussionMessage:', e);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 8. ARTICLES / CMS TIPS & ARTIKEL
// ═══════════════════════════════════════════════════════════════════

function mapArticleFromRow(row: any): ArticleItem {
  const raw = row.raw_data || {};
  let content = row.content || raw.content || '';
  if (typeof content === 'string' && content.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) content = parsed;
    } catch { /* ordinary text */ }
  }
  return {
    id: row.id,
    title: row.title,
    category: row.category || raw.category || 'Tips Otomotif',
    date: row.date || raw.date || '',
    readTime: row.read_time || raw.readTime || '3 menit',
    image: row.cover_image || raw.image || raw.coverImage || '/logo.png',
    snippet: row.excerpt || raw.snippet || raw.excerpt || '',
    content: Array.isArray(content) ? content.filter(p => typeof p === 'string')
      : String(content).split(/\r?\n\s*\r?\n/).filter(Boolean),
    tips: Array.isArray(raw.tips) ? raw.tips.filter((t: unknown) => typeof t === 'string') : [],
  };
}

export function subscribeToArticles(callback: (items: ArticleItem[]) => void, onError?: () => void) {
  let version = 0;
  const refresh = async () => {
    const request = ++version;
    const { data, error } = await supabase.from('articles').select('*')
      .eq('status', 'published').order('created_at', { ascending: false });
    if (request !== version) return;
    if (error) {
      console.warn('Gagal memuat artikel', error.message);
      onError?.();
      return;
    }
    callback((data ?? []).map(mapArticleFromRow));
  };
  refresh();
  window.addEventListener('focus', refresh);
  window.addEventListener('articles-changed', refresh);
  const timer = window.setInterval(() => {
    if (!document.hidden) refresh();
  }, 60000);
  const channel = supabase.channel('articles-' + Math.random())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'articles' }, refresh)
    .subscribe();
  return () => {
    version++;
    window.clearInterval(timer);
    window.removeEventListener('focus', refresh);
    window.removeEventListener('articles-changed', refresh);
    supabase.removeChannel(channel);
  };
}


function articleRow(article: ArticleItem) {
  return {
    title: article.title.trim(), slug: article.id, category: article.category,
    date: article.date, read_time: article.readTime, cover_image: article.image,
    excerpt: article.snippet, content: article.content.join('\n\n'),
    raw_data: { tips: article.tips }, status: 'published', updated_at: new Date().toISOString(),
  };
}

export async function addArticle(article: ArticleItem) {
  const { error } = await supabase.from('articles').insert({ id: article.id, ...articleRow(article) }).select('id').single();
  if (error) throw error;
  window.dispatchEvent(new Event('articles-changed'));
}

export async function updateArticle(id: string, article: Omit<ArticleItem, 'id'>) {
  const { error } = await supabase.from('articles').update(articleRow({ ...article, id })).eq('id', id).select('id').single();
  if (error) throw error;
  window.dispatchEvent(new Event('articles-changed'));
}

export async function deleteArticle(id: string) {
  const { error } = await supabase.from('articles').delete().eq('id', id).select('id').single();
  if (error) throw error;
  window.dispatchEvent(new Event('articles-changed'));
}

// 10. JOURNAL ENTRIES SERVICE
// ═══════════════════════════════════════════════════════════════════
const LOCAL_JOURNAL_KEY = cachePrefix + 'fhrcar_jurnal_manual';

export interface JournalEntryModel {
  id: string;
  tanggal: string;
  ref: string;
  keterangan: string;
  noAkunDebet: string;
  namaAkunDebet: string;
  debet: number;
  noAkunKredit: string;
  namaAkunKredit: string;
  kredit: number;
  type: string;
  sumberDana?: 'kas_tangan' | 'bank_mandiri1' | 'bank_mandiri2';
  kategoriJurnal?: 'toko' | 'bengkel';
  spkId?: string;
  spkNumber?: string;
  isManual?: boolean;
  isHPP?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export function getLocalJournalEntries(): JournalEntryModel[] {
  try {
    const raw = localStorage.getItem(LOCAL_JOURNAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalJournalEntries(items: JournalEntryModel[]) {
  try {
    localStorage.setItem(LOCAL_JOURNAL_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('fhrcar_journal_updated', { detail: items }));
  } catch (e) {
    console.warn('saveLocalJournalEntries:', e);
  }
}

function mapJournalFromRow(row: any): JournalEntryModel {
  const raw = row.raw_data || {};
  return {
    ...raw,
    id: row.id || raw.id,
    tanggal: row.tanggal || raw.tanggal || new Date().toISOString().split('T')[0],
    ref: row.ref || raw.ref || '',
    keterangan: row.keterangan || raw.keterangan || '',
    noAkunDebet: row.no_akun_debet || raw.noAkunDebet || '',
    namaAkunDebet: row.nama_akun_debet || raw.namaAkunDebet || '',
    debet: Number(row.debet ?? raw.debet ?? 0),
    noAkunKredit: row.no_akun_kredit || raw.noAkunKredit || '',
    namaAkunKredit: row.nama_akun_kredit || raw.namaAkunKredit || '',
    kredit: Number(row.kredit ?? raw.kredit ?? 0),
    type: row.type || raw.type || 'manual_pengeluaran',
    sumberDana: row.sumber_dana || raw.sumberDana || 'kas_tangan',
    kategoriJurnal: row.kategori_jurnal || raw.kategoriJurnal || 'toko',
    spkId: row.spk_id || raw.spkId,
    spkNumber: row.spk_number || raw.spkNumber,
    isManual: Boolean(row.is_manual ?? raw.isManual ?? true),
    isHPP: Boolean(row.is_hpp ?? raw.isHPP ?? false),
    createdAt: row.created_at || raw.createdAt,
    updatedAt: row.updated_at || raw.updatedAt,
  };
}

function mapJournalToRow(entry: Partial<JournalEntryModel>) {
  return {
    id: entry.id,
    tanggal: entry.tanggal,
    ref: entry.ref,
    keterangan: entry.keterangan,
    no_akun_debet: entry.noAkunDebet,
    nama_akun_debet: entry.namaAkunDebet,
    debet: entry.debet,
    no_akun_kredit: entry.noAkunKredit,
    nama_akun_kredit: entry.namaAkunKredit,
    kredit: entry.kredit,
    type: entry.type,
    sumber_dana: entry.sumberDana,
    kategori_jurnal: entry.kategoriJurnal || 'toko',
    spk_id: entry.spkId,
    spk_number: entry.spkNumber,
    is_manual: entry.isManual,
    is_hpp: entry.isHPP,
    raw_data: entry,
    updated_at: new Date().toISOString(),
  };
}

export function subscribeToJournalEntries(callback: (entries: JournalEntryModel[]) => void): () => void {
  const local = getLocalJournalEntries();
  callback(local);

  const handleLocal = (e: any) => { if (e.detail) callback(e.detail); };
  window.addEventListener('fhrcar_journal_updated', handleLocal);

  const fetchJournal = async () => {
    try {
      const { data, error } = await supabase
        .from('journal_entries')
        .select('*')
        .order('tanggal', { ascending: false });

      if (error) throw error;
      const mapped = (data ?? []).map(mapJournalFromRow);
      saveLocalJournalEntries(mapped);
      callback(mapped);
    } catch (err) {
      console.warn('[Supabase] Journal fetch fallback to local:', err);
      callback(getLocalJournalEntries());
    }
  };

  fetchJournal();

  return () => {
    window.removeEventListener('fhrcar_journal_updated', handleLocal);
  };
}

export async function addJournalEntry(entry: Omit<JournalEntryModel, 'id'> & { id?: string }): Promise<string> {
  const clean = sanitizeData(entry);
  const entryId = entry.id || 'ju-' + Math.random().toString(36).substring(2, 9);
  const now = new Date().toISOString();
  const newEntry: JournalEntryModel = {
    ...clean,
    id: entryId,
    isManual: clean.isManual ?? true,
    isHPP: clean.isHPP ?? false,
    kategoriJurnal: clean.kategoriJurnal || 'toko',
    createdAt: now,
  } as JournalEntryModel;

  const row = mapJournalToRow(newEntry);
  const { data, error } = await supabase
    .from('journal_entries')
    .insert([{ ...row, created_at: now }])
    .select('*')
    .single();

  if (error || !data) {
    console.error('[Supabase] addJournalEntry failed:', error);
    throw error || new Error('Pengeluaran belum tersimpan di Supabase.');
  }

  const saved = mapJournalFromRow(data);
  const list = getLocalJournalEntries();
  saveLocalJournalEntries([saved, ...list.filter(e => e.id !== saved.id)]);
  return saved.id;
}

export async function updateJournalEntry(id: string, updates: Partial<JournalEntryModel>): Promise<void> {
  const list = getLocalJournalEntries();
  const existing = list.find(e => e.id === id) || {} as JournalEntryModel;
  const merged: JournalEntryModel = {
    ...existing,
    ...sanitizeData(updates),
    id,
    updatedAt: new Date().toISOString(),
  } as JournalEntryModel;

  const row = mapJournalToRow(merged);
  const { data, error } = await supabase
    .from('journal_entries')
    .update(row)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    console.error('[Supabase] updateJournalEntry failed:', error);
    throw error || new Error('Perubahan pengeluaran belum tersimpan di Supabase.');
  }

  const saved = mapJournalFromRow(data);
  saveLocalJournalEntries(list.some(e => e.id === id)
    ? list.map(e => e.id === id ? saved : e)
    : [saved, ...list]);
}

export async function deleteJournalEntry(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('journal_entries')
    .delete()
    .eq('id', id)
    .select('id')
    .single();

  if (error || data?.id !== id) {
    console.error('[Supabase] deleteJournalEntry failed:', error);
    throw error || new Error('Pengeluaran belum terhapus di Supabase.');
  }

  const list = getLocalJournalEntries();
  saveLocalJournalEntries(list.filter(e => e.id !== id));
}
export function bookingPhone(value = '') {
  return value.replace(/\D/g, '').replace(/^62/, '0');
}

export function matchingCustomer(booking: CRMOrder, customers: CustomerItem[]) {
  const key = (s = '') => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const phone = bookingPhone(booking.phone);
  const plate = key(booking.licensePlate);
  if (!phone) return;
  const matches = customers.filter(c => {
    if (bookingPhone(c.phone) !== phone) return false;
    if (plate && key(c.licensePlate)) return key(c.licensePlate) === plate;
    return !!key(booking.carModel) && key(c.name) === key(booking.customerName)
      && key(c.carBrand) === key(booking.carBrand) && key(c.carModel) === key(booking.carModel)
      && (!c.carYear || !booking.carYear || c.carYear === booking.carYear);
  });
  if (matches.length > 1) throw new Error('Ada beberapa pelanggan yang cocok. Periksa data pelanggan terlebih dahulu.');
  return matches[0];
}

function publishBooking(order: CRMOrder) {
  saveLocalOrders([order, ...getLocalOrders().filter(o => o.id !== order.id)]);
}

// Only expose a linked booking after both records are confirmed by Supabase.
export async function linkBookingCustomer(order: CRMOrder, customers: CustomerItem[], expectedId?: string) {
  if (!order.customerName.trim() || !bookingPhone(order.phone)) throw new Error('Nama dan nomor WhatsApp wajib diisi.');
  const { data: current, error } = await supabase.from('orders').select('*').eq('id', order.id).single();
  if (error || !current) throw new Error('Booking tidak ditemukan di Supabase. Periksa koneksi dan akses admin.');
  const booking = mapOrderFromRow(current);
  if (booking.status !== 'pending') throw new Error('Status booking berubah. Muat ulang halaman.');
  const existing = booking.customerId ? customers.find(c => c.id === booking.customerId) : matchingCustomer(booking, customers);
  if (expectedId && existing?.id !== expectedId) throw new Error('Data pelanggan berubah. Muat ulang booking.');
  const id = booking.customerId || existing?.id || 'CUST-' + booking.id;
  if (!existing && !booking.customerId) {
    const row = mapCustomerToRow({
      id, name: booking.customerName, phone: booking.phone, carBrand: booking.carBrand,
      carModel: booking.carModel, carYear: booking.carYear, licensePlate: booking.licensePlate,
      address: booking.isEmergency ? booking.locationAddress : '', source: 'Lainnya',
      customerType: 'BARU', createdAt: new Date().toISOString(),
    });
    const result = await supabase.from('customers').upsert(row, { onConflict: 'id', ignoreDuplicates: true });
    if (result.error) throw new Error('Pelanggan gagal disimpan di Supabase. Periksa akses admin dan coba lagi.');
  }
  const result = await supabase.from('customers').select('*').eq('id', id).single();
  if (result.error || !result.data) throw new Error('Data pelanggan belum terverifikasi di Supabase.');
  const customer = mapCustomerFromRow(result.data);
  if (!booking.customerId && (bookingPhone(customer.phone) !== bookingPhone(booking.phone)
    || (existing && !matchingCustomer(booking, [customer]))))
    throw new Error('Data pelanggan berubah. Periksa kembali booking.');
  const update = supabase.from('orders').update({
    customer_id: id, updated_at: new Date().toISOString(),
  }).eq('id', booking.id).eq('status','pending');
  const linked = await (current.customer_id == null
    ? update.is('customer_id', null)
    : update.eq('customer_id', current.customer_id)).select('*').single();
  if (linked.error || linked.data?.customer_id !== id)
    throw new Error('Pelanggan tersimpan, tetapi booking belum tertaut. Coba lagi.');
  saveLocalCustomers([customer, ...getLocalCustomers().filter(c => c.id !== id)]);
  const saved = mapOrderFromRow(linked.data);
  publishBooking(saved);
  return saved;
}

export async function saveBookingSPK(order: CRMOrder) {
  await checkStockSetup(order.spareparts);
  const { data, error } = await supabase.from('orders').update(mapOrderToRow(order))
    .eq('id', order.id).select('*').single();
  if (error || !data) throw new Error(error?.message || 'SPK gagal disimpan ke Supabase.');
  publishBooking(mapOrderFromRow(data));
  notifyStockChange();
}

export function bookingStage(order: CRMOrder) {
  if (order.status === 'cancelled') return 'Dibatalkan';
  if (!order.customerId) return 'Pending';
  return order.visitStatus ?? 'Proses';
}

export async function saveVisitStatus(order: CRMOrder, visitStatus: 'Visit' | 'Non Visit') {
  if (!order.customerId || order.status === 'cancelled') throw new Error('Booking belum siap.');
  const query = supabase.from('orders');
  const { data: row, error } = await query.select('raw_data,updated_at')
    .eq('id', order.id).eq('customer_id', order.customerId).single();
  if (error || !row) throw new Error('Booking tidak ditemukan.');
  const update = supabase.from('orders').update({
    raw_data: { ...row.raw_data, visitStatus },
    updated_at: new Date().toISOString(),
  }).eq('id', order.id).eq('customer_id', order.customerId).neq('status', 'cancelled');
  const saved = await (row.updated_at == null ? update.is('updated_at', null)
    : update.eq('updated_at', row.updated_at)).select('*').single();
  if (saved.error || !saved.data) throw new Error('Booking berubah atau gagal disimpan.');
  publishBooking(mapOrderFromRow(saved.data));
}
