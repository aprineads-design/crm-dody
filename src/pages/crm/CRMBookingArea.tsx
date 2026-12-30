import { usePreferences } from './CRMPreferences';
import { supabase } from '../../lib/supabase';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon, Clock, Plus, Search, Filter,
  Phone, MapPin, Car, CheckCircle, AlertCircle, X, ChevronLeft, ChevronRight,
  Download, ArrowRight, User, Wrench, MessageSquare, Edit3, Trash2
} from 'lucide-react';
import { CRMOrder, CustomerItem, PageType } from '../../types';
import { addOrder, deleteBooking, matchingCustomer, linkBookingCustomer, bookingPhone, saveVisitStatus, bookingStage } from '../../lib/firestoreService';

interface CRMBookingAreaProps {
  orders: CRMOrder[];
  customers: CustomerItem[];
  onNavigate: (page: PageType) => void;
  onBuatSPK?: (order?: CRMOrder) => void;
}

const dateWIB = (date = new Date()) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });

const INDO_DAYS = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN'];
const INDO_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const HOLIDAYS_2026: Record<string, string> = {
  '2026-08-17': 'Hari Kemerdekaan RI',
  '2026-08-25': 'Maulid Nabi',
  '2026-01-01': 'Tahun Baru Masehi',
  '2026-03-20': 'Hari Raya Idul Fitri',
  '2026-03-21': 'Hari Raya Idul Fitri',
  '2026-05-01': 'Hari Buruh',
  '2026-12-25': 'Hari Raya Natal',
};

export function CRMBookingArea({ orders: sourceOrders, customers, onNavigate, onBuatSPK }: CRMBookingAreaProps) {
  const prefs = usePreferences();
  const [readNotice, setReadNotice] = useState('');
  useEffect(() => {
    if (sourceOrders.length) {
      setReadNotice('');
      return;
    }
    let active = true;
    async function checkVisibility() {
      const { count, error } = await supabase.from('orders').select('id', { count: 'exact', head: true });
      if (!active) return;
      if (error) setReadNotice(`Gagal membaca reservasi dari Supabase (${error.code || 'koneksi'}). Periksa koneksi dan izin akun.`);
      else if (count === 0) setReadNotice('Supabase tidak menampilkan reservasi untuk akun ini. Jika tiket sudah terbit, periksa akses admin di dody_private.admins.');
      else if (count) setReadNotice('Ada reservasi di Supabase. Muat ulang halaman untuk memperbarui daftar.');
    }
    checkVisibility().catch(() => { if (active) setReadNotice('Koneksi ke Supabase gagal. Muat ulang halaman.'); });
    return () => { active = false; };
  }, [sourceOrders.length]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(dateWIB());
  const [activeTab, setActiveTab] = useState<'today' | 'tomorrow' | '7days' | 'detail' | 'all'>('today');
  const [clockString, setClockString] = useState('');
  
  // Table Filters
  const [periodFilter, setPeriodFilter] = useState('month');
  const [tableStartDate, setTableStartDate] = useState('');
  const [tableEndDate, setTableEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [modalForm, setModalForm] = useState({
    customerName: '',
    phone: '',
    serviceType: 'Tune Up & Servis Rutin',
    carBrand: 'Toyota',
    carModel: 'Avanza',
    carYear: '2021',
    licensePlate: '',
    locationAddress: prefs.address,
    serviceDate: dateWIB(),
    serviceTime: '09:00 WIB',
    isEmergency: false,
    notes: 'Booking dari CRM Booking Area',
  });
  const [toast, setToast] = useState<string | null>(null);

  const [detailId, setDetailId] = useState('');
  const [saving, setSaving] = useState('');
  const orders = useMemo(() => sourceOrders.filter(o => !o.removedFromBookingArea).map(o => {
    if (o.customerId || o.status !== 'pending') return o;
    try {
      const match = matchingCustomer(o, customers);
      return match ? { ...o, customerId: match.id } : o;
    } catch {
      return { ...o, ambiguous: true };
    }
  }), [sourceOrders, customers]);

  async function ensureLinked(o: CRMOrder) {
    const source = sourceOrders.find(item => item.id === o.id);
    if (!source || !o.customerId) throw new Error('Muat ulang booking terlebih dahulu.');
    return source.customerId ? source : linkBookingCustomer(source, customers, o.customerId);
  }

  async function openSPK(o: CRMOrder) {
    if (saving) return;
    setSaving(o.id);
    try {
      onBuatSPK?.(await ensureLinked(o));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Gagal membuka SPK.');
    } finally {
      setSaving('');
    }
  }

  const detail = orders.find(o => o.id === detailId);
  const byId = useMemo(() => new Map(customers.map(c => [c.id, c])), [customers]);

  async function addToCustomers(o: CRMOrder) {
    if (saving) return;
    setSaving(o.id);
    try {
      await linkBookingCustomer(o, customers);
      showToast('Booking terhubung ke data pelanggan. SPK siap dibuat.');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Gagal menyimpan pelanggan.');
    } finally {
      setSaving('');
    }
  }

  async function changeVisit(o: CRMOrder, value: string) {
    if (saving || (value !== 'Visit' && value !== 'Non Visit')) return;
    setSaving(o.id);
    try {
      await saveVisitStatus(await ensureLinked(o), value);
      showToast('Status kunjungan disimpan: ' + value);
    } catch {
      window.alert('Status belum tersimpan. Muat ulang booking dan coba lagi.');
    } finally {
      setSaving('');
    }
  }

  function visitControl(o: CRMOrder) {
    const stage = bookingStage(o);
    const color = {
      Pending: 'bg-slate-50 border-slate-200 text-slate-600',
      Proses: 'bg-blue-50 border-blue-200 text-blue-700',
      Visit: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      'Non Visit': 'bg-slate-100 border-slate-200 text-slate-600',
      Dibatalkan: 'bg-slate-50 border-slate-200 text-slate-600',
    }[stage];
    const style = 'shrink-0 rounded border px-2 py-1 text-[11px] font-bold ' + color;
    if (!o.customerId || stage === 'Dibatalkan') return <span className={style}>{stage}</span>;
    return (
      <select className={style + ' cursor-pointer disabled:opacity-60'}
        aria-label={'Status kunjungan ' + o.customerName} value={stage}
        disabled={!!saving} onChange={e => changeVisit(o, e.target.value)}>
        <option disabled value="Proses">Proses</option>
        <option>Visit</option>
        <option>Non Visit</option>
      </select>
    );
  }

  const [deleting, setDeleting] = useState('');
  async function removeBooking(o: CRMOrder) {
    if (saving) return;
    const ticket = o.spkNumber || o.id;
    const notice = o.status === 'pending'
      ? 'Booking akan dihapus permanen. Data pelanggan tetap tersimpan.'
      : 'Hanya dihapus dari Booking Area. SPK, riwayat servis, dan data pelanggan tetap tersimpan.';
    if (!window.confirm(`Hapus booking ${ticket} atas nama ${o.customerName}?\n\n${notice}`)) return;
    setSaving(o.id);
    setDeleting(o.id);
    try {
      await deleteBooking(o);
      showToast(`Booking ${ticket} berhasil dihapus.`);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Gagal menghapus booking. Periksa koneksi Anda.');
    } finally {
      setDeleting('');
      setSaving('');
    }
  }

  function bookingActions(o: CRMOrder, inDialog = false) {
    const linked = o.customerId && byId.has(o.customerId);
    const btn = 'rounded px-3 py-2 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50';
    return (
      <div className={inDialog
        ? 'booking-actions flex items-center flex-wrap justify-end gap-1.5'
        : 'booking-row-actions flex items-center flex-nowrap justify-end gap-1.5'}>
        {!inDialog && <button className={btn + ' bg-white border border-slate-200 hover:bg-slate-100'} onClick={() => setDetailId(o.id)}>Detail</button>}
        {!inDialog && ['pending', 'process', 'completed'].includes(o.status) && (
          <button type="button" disabled={!!saving} onClick={() => removeBooking(o)}
            aria-label={`Hapus booking ${o.spkNumber || o.id}`}
            className={btn + ' inline-flex items-center gap-1 border border-red-200 bg-white text-red-700 hover:bg-red-50'}>
            <Trash2 size={13} aria-hidden="true" />
            {deleting === o.id ? 'Menghapus…' : 'Hapus'}
          </button>
        )}
        {o.status === 'pending' && !linked && ('ambiguous' in o || o.customerId) && <span className="whitespace-nowrap text-[11px] text-amber-700 font-semibold">Periksa data pelanggan</span>}
        {o.status === 'pending' && !o.customerId && !('ambiguous' in o) && (
          <button disabled={!!saving} onClick={() => addToCustomers(o)} className={btn + ' bg-blue-600 hover:bg-blue-700 text-white'}>
            {saving === o.id && !deleting ? 'Menyimpan...' : '+ Tambah ke Pelanggan'}
          </button>
        )}
        {linked && o.status === 'pending' && (
          <button className={btn + ' bg-blue-600 hover:bg-blue-700 text-white'} disabled={!!saving} onClick={() => openSPK(o)}>Buka SPK</button>
        )}
        {(o.status === 'process' || o.status === 'completed') && (
          <button className={btn + ' text-blue-700 bg-blue-50 border border-blue-200'} onClick={() => onBuatSPK?.(o)}>Buka SPK</button>
        )}
      </div>
    );
  }

  // Live ticking clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const dayName = days[now.getDay()];
      const date = now.getDate();
      const monthName = INDO_MONTHS[now.getMonth()];
      const year = now.getFullYear();
      const time = now.toTimeString().split(' ')[0];
      setClockString(`${dayName}, ${date} ${monthName} ${year} — ${time}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Metrics Calculation
  const totalBookings = orders.length;
  
  const { baruCount, lamaCount } = useMemo(() => {
    let baru = 0;
    let lama = 0;
    orders.forEach(o => {
      const isExisting = !!o.customerId && byId.has(o.customerId);
      if (isExisting) lama++;
      else baru++;
    });
    return { baruCount: baru, lamaCount: lama };
  }, [orders, byId]);

  const pendingBookings = orders.filter(o => bookingStage(o) === 'Pending').length;
  const visitBookings = orders.filter(o => bookingStage(o) === 'Visit').length;

  // Calendar calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  const calendarDays = useMemo(() => {
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    
    const days = [];
    for (let i = 0; i < firstDayIndex; i++) {
      days.push(null);
    }
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, dateStr, holiday: HOLIDAYS_2026[dateStr] || null });
    }
    return days;
  }, [year, month]);

  // Tab filtering
  const todayStr = dateWIB();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = dateWIB(tomorrow);

  const sevenDaysAhead = new Date();
  sevenDaysAhead.setDate(sevenDaysAhead.getDate() + 7);
  const sevenDaysStr = dateWIB(sevenDaysAhead);

  const tabCounts = useMemo(() => {
    return {
      today: orders.filter(o => (o.serviceDate || o.createdAt?.split('T')[0]) === todayStr).length,
      tomorrow: orders.filter(o => (o.serviceDate || o.createdAt?.split('T')[0]) === tomorrowStr).length,
      sevenDays: orders.filter(o => {
        const d = o.serviceDate || o.createdAt?.split('T')[0];
        return d && d >= todayStr && d <= sevenDaysStr;
      }).length,
      detail: orders.filter(o => (o.serviceDate || o.createdAt?.split('T')[0]) === selectedCalendarDate).length,
      all: orders.length,
    };
  }, [orders, todayStr, tomorrowStr, sevenDaysStr, selectedCalendarDate]);

  const displayedTabOrders = useMemo(() => {
    return orders.filter(o => {
      const d = o.serviceDate || o.createdAt?.split('T')[0];
      if (activeTab === 'today') return d === todayStr;
      if (activeTab === 'tomorrow') return d === tomorrowStr;
      if (activeTab === '7days') return d && d >= todayStr && d <= sevenDaysStr;
      if (activeTab === 'detail') return d === selectedCalendarDate;
      return true;
    });
  }, [orders, activeTab, todayStr, tomorrowStr, sevenDaysStr, selectedCalendarDate]);

  // Table filtering
  const filteredTableOrders = useMemo(() => {
    return orders.filter(o => {
      const d = o.serviceDate || o.createdAt?.split('T')[0] || '';
      if (tableStartDate && d < tableStartDate) return false;
      if (tableEndDate && d > tableEndDate) return false;
      if (searchQuery) {
        const q = searchQuery.trim().replace(/^#/, '').toLowerCase();
        const match = o.spkNumber?.toLowerCase().includes(q) || (o.customerName && o.customerName.toLowerCase().includes(q)) ||
          (o.phone && o.phone.includes(q)) ||
          (o.licensePlate && o.licensePlate.toLowerCase().includes(q)) ||
          (o.carModel && o.carModel.toLowerCase().includes(q)) ||
          (o.id && o.id.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [orders, tableStartDate, tableEndDate, searchQuery]);

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalForm.customerName || !modalForm.phone) {
      alert('Nama dan No. WhatsApp wajib diisi!');
      return;
    }
    const spkNum = `FHR-${Math.floor(100000 + Math.random() * 900000)}`;
    await addOrder({
      ...modalForm,
      status: 'pending',
      spkNumber: spkNum,
    });
    setShowModal(false);
    showToast('Booking baru berhasil ditambahkan!');
  };

  return (
    <div className="crm-booking w-full min-w-0 px-4 sm:px-6 py-5 font-sans bg-[#f4f6fb] min-h-screen space-y-5 [&_button]:rounded [&_button]:shadow-none [&_button]:cursor-pointer [&_button:disabled]:cursor-wait [&_button:focus-visible]:outline-blue-600 [&_select]:rounded [&_input]:rounded">
      {detail && (
        <dialog ref={node => { if (node && !node.open) node.showModal(); }}
          onCancel={() => setDetailId('')} aria-label="Detail booking"
          className="m-auto w-[94%] max-w-xl rounded p-0 text-slate-900 backdrop:bg-slate-950/40">
          <div className="flex justify-between items-center border-b border-slate-200 px-5 py-4">
            <h2 className="font-bold">Detail booking</h2>
            <button aria-label="Tutup" onClick={() => setDetailId('')}><X size={18}/></button>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-5 py-4 max-h-[60vh] overflow-y-auto">
            {[
              ['Nomor tiket', detail.spkNumber], ['Status kunjungan', bookingStage(detail)],
              ['Nama pelanggan', detail.customerName], ['WhatsApp', detail.phone],
              ['Tanggal kunjungan', detail.serviceDate], ['Jam kedatangan', detail.isEmergency ? 'Secepatnya' : detail.serviceTime],
              ['Merek', detail.carBrand], ['Model', detail.carModel], ['Tahun', detail.carYear], ['Nomor polisi', detail.licensePlate],
              ['Jenis kunjungan', detail.isEmergency ? 'Prioritas / Home Check' : 'Datang ke workshop'],
              ['Dibuat', new Date(detail.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'],
              ['Layanan', detail.serviceType], ['Lokasi', detail.locationAddress], ['Keluhan / catatan', detail.notes],
              ['ID booking', detail.id], ['ID pelanggan', detail.customerId || 'Belum tertaut']
            ].map(([label,value]) => (
              <div key={label} className={['Layanan','Lokasi','Keluhan / catatan','ID booking','ID pelanggan'].includes(label!) ? 'sm:col-span-2' : ''}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 text-sm font-semibold whitespace-pre-wrap break-words">{value || '-'}</dd>
              </div>
            ))}
          </dl>
          <div className="p-4 border-t border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <button className="text-xs font-bold text-slate-600" onClick={() => setDetailId('')}>Tutup</button>
            {bookingActions(detail, true)}
          </div>
        </dialog>
      )}
      {/* Toast */}
      {toast && (
        <div className="fixed top-5 right-5 z-[9999] flex items-center gap-3 bg-emerald-600 text-white px-5 py-3 rounded shadow-xl text-xs font-bold animate-fade-in">
          <CheckCircle size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* ─── Top Header with Live Info ─── */}
      {readNotice && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{readNotice}</p>}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Booking Area</h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
            <Clock size={14} className="text-blue-600" />{clockString}
          </p>
        </div>
        <button onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 h-10 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
          <Plus size={16}/> Tambah Booking
        </button>
      </header>

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded border border-slate-200 overflow-hidden bg-slate-200">
        {[
          ['Total booking', totalBookings, 'text-slate-900'],
          ['Pelanggan baru / lama', baruCount + ' / ' + lamaCount, 'text-slate-900'],
          ['Pending', pendingBookings, 'text-blue-700'],
          ['Sudah visit', visitBookings, 'text-emerald-700'],
        ].map(([title, count, color]) => (
          <div key={title} className="bg-white px-4 py-3 sm:px-5">
            <dt className="text-xs font-semibold text-slate-500">{title}</dt>
            <dd className={'mt-1 text-2xl font-bold tabular-nums ' + color}>{count}</dd>
          </div>
        ))}
      </dl>

      {/* ─── Main Section: Calendar (Left) + Schedules (Right) ─── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        
        {/* Left: Kalender Booking */}
        <div className="xl:col-span-7 min-w-0 bg-white rounded border border-slate-200 p-3 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap gap-2 items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CalendarIcon size={16} className="text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Kalender booking</h2>
              </div>
              <div className="flex items-center gap-1 border border-slate-200 rounded px-1.5 py-1 bg-slate-50">
                <button aria-label="Bulan sebelumnya" onClick={prevMonth} className="p-1 text-slate-500 hover:text-slate-900"><ChevronLeft size={14} /></button>
                <span className="text-xs font-bold text-slate-800 px-2">{INDO_MONTHS[month]} {year}</span>
                <button aria-label="Bulan berikutnya" onClick={nextMonth} className="p-1 text-slate-500 hover:text-slate-900"><ChevronRight size={14} /></button>
              </div>
            </div>

            {/* Calendar Grid */}
            <div className="mt-4">
              <div className="grid grid-cols-7 text-center pb-2 text-[11px] font-bold text-slate-500 border-b border-slate-100">
                {INDO_DAYS.map((d, i) => (
                  <span key={d} className={i === 6 ? 'text-blue-600' : ''}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 mt-2">
                {calendarDays.map((item, idx) => {
                  if (!item) {
                    return <div key={`empty-${idx}`} className="h-12 sm:h-16 rounded border border-transparent bg-slate-50/40" />;
                  }

                  const isSelected = item.dateStr === selectedCalendarDate;
                  const isToday = item.dateStr === todayStr;
                  const countForDay = orders.filter(o => (o.serviceDate || o.createdAt?.split('T')[0]) === item.dateStr).length;

                  return (
                    <button type="button" aria-pressed={isSelected}
                      aria-label={item.dateStr + ', ' + countForDay + ' reservasi'}
                      key={item.dateStr}
                      onClick={() => {
                        setSelectedCalendarDate(item.dateStr);
                        setActiveTab('detail');
                      }}
                      className={`h-12 sm:h-16 p-1 sm:p-2 rounded border text-left cursor-pointer transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50 ring-1 ring-inset ring-blue-600'
                          : isToday
                          ? 'border-blue-300 bg-white'
                          : 'border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${item.holiday || (idx % 7 === 6) ? 'text-blue-600 font-bold' : 'text-slate-700'}`}>
                          {item.day}
                        </span>
                        {countForDay > 0 && (
                          <span className="min-w-4 h-4 px-0.5 rounded bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                            {countForDay}
                          </span>
                        )}
                      </div>

                      {item.holiday && (
                        <p className="hidden sm:block text-[10px] font-semibold text-blue-700 line-clamp-1 leading-tight">{item.holiday}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Daftar Reservasi & Jadwal */}
        <div className="xl:col-span-5 min-w-0 bg-white rounded border border-slate-200 p-3 sm:p-5 flex flex-col">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Clock size={16} className="text-blue-600" /> Jadwal kedatangan
            </h2>

            {/* Sub-Tabs */}
            <div className="booking-tabs flex flex-wrap items-center gap-1.5 mt-3 text-[11px] font-bold">
              <button
                onClick={() => setActiveTab('today')}
                className={`px-3 py-1.5 rounded transition-all whitespace-nowrap ${activeTab === 'today' ? 'bg-blue-600 text-white font-bold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Hari Ini <span className="text-[10px] opacity-80 font-bold">{tabCounts.today}</span>
              </button>
              <button
                onClick={() => setActiveTab('tomorrow')}
                className={`px-3 py-1.5 rounded transition-all whitespace-nowrap ${activeTab === 'tomorrow' ? 'bg-blue-600 text-white font-bold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Besok <span className="text-[10px] opacity-80 font-bold">{tabCounts.tomorrow}</span>
              </button>
              <button
                onClick={() => setActiveTab('7days')}
                className={`px-3 py-1.5 rounded transition-all whitespace-nowrap ${activeTab === '7days' ? 'bg-blue-600 text-white font-bold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                7 Hari <span className="text-[10px] opacity-80 font-bold">{tabCounts.sevenDays}</span>
              </button>
              <button
                onClick={() => setActiveTab('detail')}
                className={`px-3 py-1.5 rounded transition-all whitespace-nowrap ${activeTab === 'detail' ? 'bg-blue-600 text-white font-bold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Detail: {selectedCalendarDate.slice(8, 10)} {INDO_MONTHS[parseInt(selectedCalendarDate.slice(5, 7)) - 1]?.slice(0, 3)} <span className="text-[10px] opacity-80 font-bold">{tabCounts.detail}</span>
              </button>
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded transition-all whitespace-nowrap ${activeTab === 'all' ? 'bg-blue-600 text-white font-bold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                Semua <span className="text-[10px] opacity-80 font-bold">{tabCounts.all}</span>
              </button>
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[360px]">
            {displayedTabOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center text-slate-500">
                <CalendarIcon size={36} className="text-slate-300 mb-2" />
                <p className="font-bold text-slate-600 text-xs">Tidak ada jadwal booking.</p>
                <p className="text-[11px] text-slate-500">Tidak ada reservasi yang dijadwalkan untuk pilihan ini.</p>
              </div>
            ) : (
              displayedTabOrders.map(o => (
                <div key={o.id} className="p-3 rounded border border-slate-200 bg-white hover:border-blue-300 transition-all space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-slate-900 text-xs">{o.customerName}</p>
                      <p className="text-[11px] text-slate-500 font-medium">{o.carBrand} {o.carModel} • <span className="font-mono font-bold text-slate-700">{o.licensePlate}</span></p>
                    </div>
                    {visitControl(o)}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1 font-bold text-slate-700">
                      <Clock size={11} className="text-blue-600" />
                      {o.serviceTime || '09:00 WIB'}
                    </span>
                    <span className="min-w-0 line-clamp-2 text-slate-600">{o.serviceType}</span>
                  </div>

                  <div className="booking-contact flex flex-wrap gap-2 items-center justify-between pt-1 border-t border-slate-200/60">
                    <a
                      href={`https://wa.me/${bookingPhone(o.phone).replace(/^0/, '62')}?text=Halo%20${encodeURIComponent(o.customerName)}%2C%20kami%20dari%20Dody%20Kemrenyes%20mengonfirmasi%20jadwal%20booking%20Anda.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-1"
                    >
                      <Phone size={11} /> Hubungi WhatsApp
                    </a>
                    
                    {bookingActions(o)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ─── Bottom Section: Daftar Reservasi Table ─── */}
      <div className="bg-white rounded border border-slate-200 overflow-hidden">
        {/* Table Filter Bar */}
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon size={16} className="text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">Daftar reservasi</h2>
          </div>

          <div className="booking-filters flex flex-wrap items-center gap-2">
            <select
              value={periodFilter}
              onChange={e => setPeriodFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold border border-slate-200 rounded bg-white text-slate-700 outline-none"
            >
              <option value="month">Periode Aktif Bulan Ini</option>
              <option value="all">Semua Waktu</option>
            </select>

            <div className="flex items-center gap-1">
              <input
                type="date"
                value={tableStartDate}
                onChange={e => setTableStartDate(e.target.value)}
                className="px-2 py-1 text-xs border border-slate-200 rounded bg-white text-slate-700 outline-none"
              />
              <span className="text-xs text-slate-500">s/d</span>
              <input
                type="date"
                value={tableEndDate}
                onChange={e => setTableEndDate(e.target.value)}
                className="px-2 py-1 text-xs border border-slate-200 rounded bg-white text-slate-700 outline-none"
              />
            </div>

            {(tableStartDate || tableEndDate) && (
              <button
                onClick={() => { setTableStartDate(''); setTableEndDate(''); }}
                className="px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 rounded border border-blue-200 hover:bg-blue-100"
              >
                RESET
              </button>
            )}

            <div className="relative min-w-[200px]">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari tiket, nama, HP, plat..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded bg-white outline-none focus:border-blue-500"
              />
            </div>

            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors">
              <Download size={13} />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Full Table */}
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel data, geser ke samping">
          <table className="crm-records booking-list min-w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[10px]">
                <th className="px-4 py-3 whitespace-nowrap">ID</th>
                <th className="px-3 py-3 whitespace-nowrap">NAMA</th>
                <th className="px-3 py-3 whitespace-nowrap">WHATSAPP</th>
                <th className="px-3 py-3 whitespace-nowrap">LOKASI</th>
                <th className="px-3 py-3 whitespace-nowrap">CABANG</th>
                <th className="px-3 py-3 whitespace-nowrap">KENDARAAN</th>
                <th className="px-3 py-3 whitespace-nowrap">SUMBER</th>
                <th className="px-3 py-3 whitespace-nowrap">RENCANA DATANG</th>
                <th className="px-3 py-3 whitespace-nowrap">TANGGAL</th>
                <th className="px-3 py-3 whitespace-nowrap">KUNJUNGAN</th>
                <th className="px-3 py-3 text-right pr-4 whitespace-nowrap">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTableOrders.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-12 text-slate-500 italic">
                    <div>Tidak ditemukan data reservasi.</div>
                  </td>
                </tr>
              ) : (
                filteredTableOrders.map(o => (
                  <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap font-mono font-bold text-slate-600 text-[11px]">
                      #{o.id?.slice(0, 6)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-bold text-slate-900">
                      {o.customerName}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-mono text-slate-600">
                      {o.phone || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600 max-w-[140px] truncate" title={o.locationAddress}>
                      {o.locationAddress || prefs.address}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                      {prefs.branch}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-semibold text-slate-800">
                      {o.carBrand} {o.carModel} <span className="font-mono text-[10px] text-slate-500">({o.licensePlate})</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                        {o.isEmergency ? 'Emergency PWA' : 'Web Online'}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-bold text-blue-700">
                      {o.serviceTime || '09:00 WIB'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                      {o.serviceDate || o.createdAt?.split('T')[0]}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{visitControl(o)}</td>
                    <td data-field="Aksi" className="px-3 py-3 text-right pr-4 whitespace-nowrap">
                      {bookingActions(o)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500">
          Menampilkan {filteredTableOrders.length} dari {totalBookings} reservasi
        </div>
      </div>

      {/* ─── Modal Tambah Booking ─── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
              <h2 className="font-bold text-slate-900 text-base">Tambah booking</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Nama Pelanggan *</label>
                  <input
                    value={modalForm.customerName}
                    onChange={e => setModalForm(p => ({ ...p, customerName: e.target.value }))}
                    placeholder="Nama Lengkap"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">No. WhatsApp *</label>
                  <input
                    value={modalForm.phone}
                    onChange={e => setModalForm(p => ({ ...p, phone: e.target.value }))}
                    placeholder="08123456789"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Merek Mobil</label>
                  <input
                    value={modalForm.carBrand}
                    onChange={e => setModalForm(p => ({ ...p, carBrand: e.target.value }))}
                    placeholder="Toyota / Honda"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Model & Tahun</label>
                  <input
                    value={modalForm.carModel}
                    onChange={e => setModalForm(p => ({ ...p, carModel: e.target.value }))}
                    placeholder="Avanza 2021"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Plat Nomor</label>
                  <input
                    value={modalForm.licensePlate}
                    onChange={e => setModalForm(p => ({ ...p, licensePlate: e.target.value }))}
                    placeholder="R 1234 AB"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Pilihan Layanan</label>
                  <input
                    value={modalForm.serviceType}
                    onChange={e => setModalForm(p => ({ ...p, serviceType: e.target.value }))}
                    placeholder="Servis Berkala / Tune Up"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Tanggal Rencana Datang</label>
                  <input
                    type="date"
                    value={modalForm.serviceDate}
                    onChange={e => setModalForm(p => ({ ...p, serviceDate: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Waktu / Jam Kedatangan</label>
                  <input
                    value={modalForm.serviceTime}
                    onChange={e => setModalForm(p => ({ ...p, serviceTime: e.target.value }))}
                    placeholder="09:00 WIB"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Lokasi / Alamat</label>
                <input
                  value={modalForm.locationAddress}
                  onChange={e => setModalForm(p => ({ ...p, locationAddress: e.target.value }))}
                  placeholder={prefs.address}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-bold rounded border border-slate-200 text-slate-600">Batal</button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors">Simpan Booking</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
