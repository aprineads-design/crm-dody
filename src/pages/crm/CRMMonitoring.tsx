import { OperationsHeader } from './OperationsHeader';
import React, { useState, useMemo } from 'react';
import {
  BarChart3, TrendingUp, TrendingDown, DollarSign, Wrench,
  Users, CheckCircle, Clock, Calendar, Filter
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { CRMOrder, CustomerItem } from '../../types';

interface CRMMonitoringProps {
  orders: CRMOrder[];
  customers: CustomerItem[];
}

const COLORS = ['#1E3A8A', '#3B82F6', '#059669', '#D97706', '#7C3AED'];
const formatRp = (n: number) => {
  if (n >= 1000000) return 'Rp ' + (n / 1000000).toFixed(1) + 'jt';
  if (n >= 1000) return 'Rp ' + (n / 1000).toFixed(0) + 'rb';
  return 'Rp ' + n.toLocaleString('id-ID');
};
const formatRpFull = (n: number) => 'Rp ' + n.toLocaleString('id-ID');

const wib = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
function dateKey(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return wib.format(new Date(value));
}

export function CRMMonitoring({orders: history}: CRMMonitoringProps) {
  const [period,setPeriod] = useState('7d');
  const today = dateKey(new Date().toISOString());
  const periods = useMemo(()=>{
    const monthly = period === '6m';
    const count = monthly ? 6 : period === '30d' ? 30 : 7;
    return Array.from({length:count},(_,i)=>{
      const d = new Date(today+'T00:00:00Z');
      if (monthly) d.setUTCMonth(d.getUTCMonth()+i-count+1,1);
      else d.setUTCDate(d.getUTCDate()+i-count+1);
      return {
        key:d.toISOString().slice(0,monthly ? 7 : 10),
        label:d.toLocaleDateString('id-ID',{timeZone:'UTC',day:monthly ? undefined : 'numeric',month:'short',year:monthly ? '2-digit' : undefined})
      };
    });
  },[period,today]);
  const orders = useMemo(()=>history.filter(o=>{
    const day=dateKey(o.createdAt || o.serviceDate);
    return day>=periods[0].key && day<=today;
  }),[history,periods,today]);

  // ── KPI Stats ──
  const totalRevenue = orders.filter(o => o.status === 'completed').reduce((s, o) => s + (o.totalPrice || 0), 0);
  const completedOrders = orders.filter(o => o.status === 'completed').length;
  const processOrders = orders.filter(o => o.status === 'process').length;
  const pendingOrders = orders.filter(o => o.status === 'pending').length;
  const avgTicket = completedOrders > 0 ? totalRevenue / completedOrders : 0;

  // ── Revenue Chart Data ──
  const revenueData = useMemo(()=>periods.map(({key,label})=>{
    const completed=orders.filter(o=>o.status==='completed' && dateKey(o.createdAt || o.serviceDate).startsWith(key));
    return {label,revenue:completed.reduce((sum,o)=>sum+(o.totalPrice || 0),0),spk:completed.length};
  }),[orders,periods]);

  // ── Status Pie ──
  const statusData = [
    { name: 'Selesai', value: completedOrders, color: '#059669' },
    { name: 'Proses', value: processOrders, color: '#2563EB' },
    { name: 'Menunggu', value: pendingOrders, color: '#D97706' },
    { name: 'Dibatal', value: orders.filter(o => o.status === 'cancelled').length, color: '#94A3B8' },
  ].filter(d => d.value > 0);

  // ── Top Mekanik ──
  const mekanikStats = useMemo(() => {
    const map: Record<string, number> = {};
    orders.filter(o => o.status === 'completed' && o.mekanikName).forEach(o => {
      map[o.mekanikName!] = (map[o.mekanikName!] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
  }, [orders]);

  // ── Service Type Chart ──
  const serviceTypeData = useMemo(() => {
    const map: Record<string, number> = {};
    orders.forEach(o => {
      const svc = o.serviceType || 'Lainnya';
      map[svc] = (map[svc] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, value]) => ({ name, value }));
  }, [orders]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-slate-200 rounded px-3.5 py-2.5 text-xs">
          <p className="text-slate-500 mb-1 font-bold">{label}</p>
          <p>SPK selesai: {payload[0].payload.spk}</p>
          {payload.map((p: any, i: number) => (
            <div key={i} className="flex justify-between gap-4">
              <span className="text-slate-600">{p.name}:</span>
              <span className="font-bold text-slate-900">
                {p.name === 'Revenue' || p.name === 'Pendapatan' ? formatRpFull(p.value) : p.value}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full min-w-0 font-sans bg-[#f4f6fb] min-h-screen pb-8">
      <OperationsHeader title="Monitoring & Laporan" icon={<BarChart3 size={19}/>}
        tabs={[{id:'7d',label:'7 Hari'},{id:'30d',label:'30 Hari'},{id:'6m',label:'6 Bulan'}]}
        active={period} select={setPeriod}
        actions={<span className="flex items-center gap-2 text-xs text-slate-600"><Calendar size={15} className="text-blue-600"/>
          {periods[0].label} &ndash; {new Date(today).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})} WIB
        </span>}/>
      <div className="w-full min-w-0 px-4 sm:px-6 py-5 space-y-4">

      {/* KPI Cards */}
      <div className="metric-strip grid grid-cols-2 xl:grid-cols-5 gap-4">
        {[
          { label: 'Pendapatan', value: formatRp(totalRevenue), sub: 'Dari SPK selesai', icon: DollarSign, color: 'text-emerald-700', bg: 'bg-emerald-100' },
          { label: 'SPK Selesai', value: completedOrders, sub: 'Pekerjaan selesai', icon: CheckCircle, color: 'text-blue-700', bg: 'bg-blue-100' },
          { label: 'Sedang Proses', value: processOrders, sub: 'SPK aktif dikerjakan', icon: Wrench, color: 'text-amber-700', bg: 'bg-amber-100' },
          { label: 'Menunggu', value: pendingOrders, sub: 'Belum diproses', icon: Clock, color: 'text-purple-700', bg: 'bg-purple-100' },
          { label: 'Rata-rata / SPK', value: formatRp(avgTicket), sub: 'Per SPK selesai', icon: TrendingUp, color: 'text-blue-700', bg: 'bg-blue-100' },
        ].map(k => (
          <div key={k.label} className="bg-white rounded border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{k.label}</p>
              <div className={`w-7 h-7 rounded ${k.bg} flex items-center justify-center`}>
                <k.icon size={14} className={k.color} />
              </div>
            </div>
            <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Revenue Chart */}
      <div className="bg-white rounded border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-4">Pendapatan dari SPK selesai</h2>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={revenueData}>
            <defs>
              <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563EB" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
            <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v) => formatRp(v)} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="revenue" name="Pendapatan" stroke="#2563EB" strokeWidth={2} fill="url(#colorRevenue)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Status Pie */}
        <div className="bg-white rounded border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Status SPK</h2>
          {statusData.length === 0 ? (
            <p className="text-slate-500 text-xs text-center py-10">Belum ada data</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={statusData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value" paddingAngle={3}>
                  {statusData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [v + ' SPK', n]} />
                <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top Mekanik */}
        <div className="bg-white rounded border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">5 mekanik dengan SPK selesai terbanyak</h2>
          {mekanikStats.length === 0 ? (
            <p className="text-slate-500 text-xs text-center py-10">Belum ada data</p>
          ) : (
            <div className="space-y-3">
              {mekanikStats.map((m, i) => (
                <div key={m.name} className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded flex items-center justify-center text-[11px] font-bold text-white ${i === 0 ? 'bg-amber-500' : i === 1 ? 'bg-slate-400' : 'bg-blue-600'}`}>{i + 1}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-slate-800">{m.name}</span>
                      <span className="text-xs font-bold text-blue-600">{m.count} SPK</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded h-1.5">
                      <div className="bg-blue-500 h-1.5 rounded transition-all" style={{ width: `${(m.count / (mekanikStats[0]?.count || 1)) * 100}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Service Type */}
        <div className="bg-white rounded border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Jenis Layanan Terbanyak</h2>
          {serviceTypeData.length === 0 ? (
            <p className="text-slate-500 text-xs text-center py-10">Belum ada data</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={serviceTypeData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: '#64748b' }} width={100} />
                <Tooltip />
                <Bar dataKey="value" name="SPK" radius={[0, 4, 4, 0]}>
                  {serviceTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
