import React from 'react';
import { X, Edit, Trash2 } from 'lucide-react';
import type { CRMOrder, CustomerItem, OrderStatus, SACheckItem } from '../../types';
import { kmDisplay } from '../../lib/odometer';

const money = (v: number) => 'Rp ' + Math.round(v).toLocaleString('id-ID');
const date = (value?: string) => value ? new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB' : '';
const statuses: Record<OrderStatus, string> = {pending:'Tahap inspeksi',process:'Dalam pengerjaan',completed:'Selesai',cancelled:'Dibatalkan'};

function Fields({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
    {items.map(([key, value]) => <div key={key} className="min-w-0">
      <dt className="text-xs text-slate-500">{key}</dt>
      <dd className="mt-1 font-semibold whitespace-pre-wrap break-words">{value || '—'}</dd>
    </div>)}
  </dl>;
}

function Checks({label, items = []}: { label: string; items?: SACheckItem[] }) {
  const done = items.filter(i => i.result).length;
  return <details className="border-b border-slate-100">
    <summary className="py-3 cursor-pointer font-semibold">{label}
      <span className="float-right text-slate-500">{items.length ? done + ' / ' + items.length : 'Belum ada data'}</span>
    </summary>
    {items.map((item,i) => <div key={i} className="grid grid-cols-[1fr_auto] gap-2 py-2 px-3 even:bg-slate-50">
      <span>{item.label}</span>
      <strong className={item.result === 'ok' ? 'text-emerald-700' : 'text-blue-700'}>
        {item.result === 'segera' ? 'Ganti' : item.result === 'perhatian' ? 'Perhatian' : item.result === 'ok' ? 'OK' : 'Belum dicek'}
      </strong>
      {item.catatan && <p className="col-span-2 whitespace-pre-wrap break-words text-slate-600">{item.catatan}</p>}
    </div>)}
  </details>;
}

interface Props {
  order: CRMOrder;
  customer?: CustomerItem;
  close: () => void;
  edit: () => void;
  remove?: () => void;
  changeStatus: (status: OrderStatus) => void;
  busy: boolean;
}

export function SPKDetail({order:o, customer:c, close, edit, remove, changeStatus, busy}: Props) {
  const parts = o.spareparts ?? [];
  const jobs = o.jasaList ?? [];
  const subtotal = parts.reduce((n,i)=>n+Number(i.qty)*Number(i.hargaSatuan),0) + jobs.reduce((n,i)=>n+Number(i.harga),0);
  const discount = subtotal * Number(o.diskon || 0) / 100;
  const tax = (subtotal-discount) * Number(o.pajakPersen || 0) / 100;
  const total = o.totalPrice ?? Math.round(subtotal-discount+tax);
  const paid = Number(o.dibayar || 0);
  const customerInfo = o as CRMOrder & Pick<CustomerItem, 'carColor'|'transmission'>;
  return <dialog aria-labelledby="spk-detail-title" onCancel={close}
    ref={node => {if(node && !node.open) node.showModal()}}
    className="m-auto max-w-4xl w-[96vw] rounded bg-white text-slate-900 backdrop:bg-slate-950/40">
    <div className="flex flex-col max-h-[92dvh] text-sm">
      <header className="flex gap-3 items-center justify-between px-5 py-4 border-b border-slate-200">
        <div className="min-w-0">
          <h2 id="spk-detail-title" className="font-bold text-base break-all">Detail SPK · {o.spkNumber || o.id}</h2>
          <p className="text-xs text-slate-500 mt-1">Dibuat {date(o.createdAt)} {o.draftStep && o.status === 'process' ? ' · Draf tahap ' + o.draftStep + '/5' : ''}</p>
        </div>
        <button onClick={close} aria-label="Tutup detail" className="p-2 hover:bg-slate-100"><X size={18}/></button>
      </header>
      <div className="overflow-y-auto divide-y divide-slate-200 text-[13px] [&_section]:p-5 [&_h3]:mb-3 [&_h3]:font-bold [&_h3]:text-blue-700">
        <section className="bg-slate-50">
          <h3>Pelanggan dan kendaraan</h3>
          <Fields items={[
            ['Nama',o.customerName],['WhatsApp',o.phone],['Tipe pelanggan',o.customerType || c?.customerType],
            ['Kendaraan',[o.carBrand,o.carModel,o.carYear].filter(Boolean).join(' ')],['Nomor polisi',o.licensePlate],['Odometer masuk',kmDisplay(o.kilometer)],
            ['Warna',customerInfo.carColor || c?.carColor],['Transmisi',customerInfo.transmission || c?.transmission],['Bahan bakar',o.fuelType],
            ['Nomor rangka',o.noRangka || c?.vinNumber],['Nomor mesin',o.noMesin || c?.engineNumber],['Alamat pelanggan',c?.address]
          ]}/>
        </section>
        <section>
          <h3>Jadwal dan penugasan</h3>
          <Fields items={[
            ['Jadwal booking',[o.serviceDate,o.serviceTime].filter(Boolean).join(' ')],['Lokasi pengerjaan',o.locationAddress],['Kunjungan',o.visitStatus || (o.isEmergency ? 'Prioritas' : '')],
            ['Service Advisor',o.saName],['FA / Foreman',o.faName],['Mekanik',o.mekanikName],['Kasir',o.kasirName],['Layanan',o.serviceType]
          ]}/>
          <p className="mt-4 text-xs text-slate-500">Keluhan / permintaan pelanggan</p>
          <p className="whitespace-pre-wrap break-words mt-1">{o.keluhan ?? o.notes ?? '—'}</p>
        </section>
        <section>
          <h3>Inspeksi SA dan pemeriksaan akhir</h3>
          <Checks label="Eksterior" items={o.saCheckEksterior}/>
          <Checks label="Interior" items={o.saCheckInterior}/>
          <Checks label="Mesin dan kelistrikan" items={o.saCheckMesin}/>
          <Checks label="Kaki-kaki dan rem" items={o.saCheckKakiKaki}/>
          <Checks label="LPA akhir" items={o.lpaChecklist}/>
          <div className="mt-3"><Fields items={[
            ['Catatan SA',o.saCatatanUmum],['Catatan LPA',o.lpaCatatan],
            ['Uji jalan',o.lpaTestDriveOk == null || (o.draftStep && o.draftStep < 4) ? 'Belum tercatat' : o.lpaTestDriveOk ? 'OK' : 'Tidak OK']
          ]}/></div>
        </section>
        <section>
          <h3>Sparepart dan jasa</h3>
          {parts.map((p,i)=><div key={i} className="flex justify-between gap-3 border-b border-slate-100 py-2">
            <div>{p.nama}<div className="text-xs text-slate-500">{p.qty} {p.satuan} × {money(p.hargaSatuan)}</div></div>
            <span>{money(p.qty*p.hargaSatuan)}</span>
          </div>)}
          {jobs.map((j,i)=><div key={i} className="flex justify-between gap-3 border-b border-slate-100 py-2">
            <div>{j.nama}<div className="text-xs text-slate-500">{j.materialDesc || 'Jasa'}</div></div><span>{money(j.harga)}</span>
          </div>)}
          {parts.length + jobs.length ? <div className="space-y-2 mt-3 text-slate-600">
            <p>Subtotal <span className="float-right">{money(subtotal)}</span></p>
            <p>Diskon ({o.diskon || 0}%) <span className="float-right">− {money(discount)}</span></p>
            <p>Pajak ({o.pajakPersen || 0}%) <span className="float-right">{money(tax)}</span></p>
          </div> : <p>Belum ada rincian biaya.</p>}
          <p className="my-4 font-bold bg-blue-50 text-blue-800 p-3">Total SPK <span className="float-right">{money(total)}</span></p>
          <Fields items={[['Metode pembayaran',o.metodePembayaran?.toUpperCase()],['Dibayar',money(paid)],
            [paid < total ? 'Sisa tagihan' : 'Kembalian',money(Math.abs(total-paid))]]}/>
        </section>
      </div>
      <footer className="p-4 border-t border-slate-200 flex items-center flex-wrap gap-2 text-xs font-semibold">
        <select aria-label="Status SPK" value={o.status} disabled={busy} className="p-2 border border-slate-300 rounded"
          onChange={e=>changeStatus(e.target.value as OrderStatus)}>
          {Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
        {remove && <button disabled={busy} onClick={remove} className="inline-flex items-center gap-1 p-2 text-slate-600 hover:bg-slate-100"><Trash2 size={14}/> Hapus</button>}
        <button onClick={close} className="ml-auto p-2">Tutup</button>
        <button onClick={edit} disabled={busy} className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 hover:bg-blue-700"><Edit size={14}/> {o.draftStep && o.status==='process' ? 'Lanjutkan draf' : 'Edit SPK'}</button>
      </footer>
    </div>
  </dialog>;
}
