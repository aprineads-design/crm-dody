import { usePreferences } from './CRMPreferences';
﻿import React from 'react';
import { Plus, Trash2, Calendar } from 'lucide-react';
import type { ServiceReminder, SPKJasa, SPKSparepart } from '../../types';

const money = (n:number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const distance = (v:string) => v ? Number(v.replace(/\D/g,'')).toLocaleString('id-ID') + ' km' : '';
const dateText = (v:string) => v ? new Date(v+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}) : '';
const presets = ['Ganti oli mesin','Ganti filter oli','Servis AC','Ganti oli transmisi','Cek rem','Servis berkala'];

export function ReminderPanel({items,change,locked}:{items:ServiceReminder[];change:(items:ServiceReminder[])=>void;locked:boolean}) {
  const listId = React.useId();
  const update = (i:number, patch:Partial<ServiceReminder>) => change(items.map((r,index)=>index===i ? {...r,...patch} : r));
  const input = 'mt-1 w-full min-w-0 rounded border border-slate-200 bg-white p-2 text-xs text-slate-900 focus:border-blue-500';
  return <fieldset disabled={locked} className="min-w-0 rounded border border-slate-200 bg-white p-4 text-xs space-y-3 print:hidden">
    <h3 className="flex items-center gap-2 font-bold text-slate-900"><Calendar size={16} className="text-blue-600"/>Pengingat di nota</h3>
    <p className="text-slate-500 leading-relaxed">Isi target odometer atau tanggal servis berikutnya. Pratinjau nota langsung diperbarui.</p>
    {items.map((r,i)=><div key={i} className="border-t border-slate-200 pt-3 space-y-2 text-slate-600">
      <div className="flex items-center justify-between"><strong>Layanan {i+1}</strong>
        {!locked && <button type="button" aria-label={'Hapus pengingat '+(i+1)} onClick={()=>change(items.filter((_,n)=>n!==i))} className="p-1.5 hover:bg-red-50 hover:text-red-600"><Trash2 size={14}/></button>}
      </div>
      <input aria-label={'Nama layanan '+(i+1)} list={listId} className={input} value={r.label} placeholder="Nama layanan" maxLength={90} onChange={e=>update(i,{label:e.target.value})}/>
      <label className="block">Target odometer (km)<input className={input} inputMode="numeric" placeholder="Contoh 50000" maxLength={10} value={r.km} onChange={e=>update(i,{km:e.target.value.replace(/\D/g,'')})}/></label>
      <label className="block">Tanggal servis<input type="date" className={input} value={r.date} onChange={e=>update(i,{date:e.target.value})}/></label>
      {!r.label.trim() && <p className="text-amber-700">Isi nama layanan agar muncul di nota.</p>}
    </div>)}
    <datalist id={listId}>{presets.map(v=><option key={v} value={v}/>)}</datalist>
    {!locked && <button type="button" onClick={()=>change([...items,{label:items.length?'':presets[0],km:'',date:''}])}
      className="flex w-full items-center justify-center gap-1 rounded border border-blue-200 py-2 font-semibold text-blue-700 hover:bg-blue-50"><Plus size={14}/>Tambah pengingat</button>}
  </fieldset>;
}

interface Invoice {
  spkNumber:string; customerName:string; phone:string; address:string;
  carBrand:string; carModel:string; carYear:string; licensePlate:string; transmission:string;
  carColor:string; kilometer:string; noRangka:string; noMesin:string; fuelType:string; keluhan:string;
  saName:string; faName:string; mekanikName:string; kasirName:string;
  spareparts:SPKSparepart[]; jasaList:SPKJasa[]; diskon:number; pajak:number; metodeBayar:string; dibayar:number;
  subParts:number; subJasa:number; subtotal:number; discAmt:number; taxAmt:number; grand:number;
  serviceReminders:ServiceReminder[];
}

export function NotaCorporatePrint({spkData:d}:{spkData:Invoice}) {
  const reminders = d.serviceReminders.filter(r=>r.label.trim());
  const prefs = usePreferences();
  const paid = d.metodeBayar === 'cash' ? d.dibayar || 0 : 0;
  const line = (title:string,value:number) => <div className="sum"><span>{title}</span><b>{money(value)}</b></div>;
  const info = (title:string, rows:string[][]) => <section className="identity">
    <h3>{title}</h3>
    <div>{rows.map(([key,value])=><div key={key} className="field"><span>{key}</span><b>:</b><span>{value || '—'}</span></div>)}</div>
  </section>;
  const printDate = new Date();
  const time = printDate.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'});
  const day = printDate.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'});
  return <div id="nota-print-area" style={{maxWidth:794,minWidth:650,margin:'auto'}}>
    <style>{`
      .dk-classic{font:11px/1.45 "Segoe UI",Arial,sans-serif;color:#0f172a;background:white;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
      .dk-classic *{box-sizing:border-box;margin:0;padding:0}
      .dk-classic .mast,.dk-classic .sum,.dk-classic h3,.dk-classic .band{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .dk-classic .mast{border-bottom:3px solid #0f172a;padding-bottom:12px;gap:14px}
      .dk-classic .mast img{width:24%;height:66px;object-fit:contain;object-position:left center;flex:0 0 24%}
      .dk-classic .company{font-size:21px;line-height:1.05;font-weight:900;letter-spacing:-.6px}
      .dk-classic .tagline{font-size:9px;color:#dc2626;letter-spacing:.7px;font-weight:bold;margin:4px 0}
      .dk-classic .muted{font-size:10px;color:#475569}
      .dk-classic .stamp,.dk-classic .bill,.dk-classic .staff{background:#f8fafc;border:1px solid #dce3ee;border-radius:7px;padding:10px 12px}
      .dk-classic .stamp{flex:0 0 25%;text-align:right;font-size:10px;line-height:1.7}
      .dk-classic .stamp b{display:block;color:#dc2626;font:700 13px monospace;margin:4px 0 6px}
      .dk-classic small{display:block;font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.4px}
      .dk-classic .band,.dk-classic h3{background:#1e293b;color:white;font-size:10px;font-weight:800;padding:5px 10px;text-align:left}
      .dk-classic .band{background:#0f172a;border-radius:5px;margin-top:12px}
      .dk-classic .band span{background:#dc2626;padding:1px 9px;border-radius:4px;letter-spacing:.7px}
      .dk-classic .pair,.dk-classic .staff,.dk-classic .sign,.dk-classic .bottom{display:grid;gap:10px;margin-top:11px;break-inside:avoid}
      .dk-classic .pair{grid-template-columns:1fr 1fr}
      .dk-classic .identity{border:1px solid #dce3ee;border-radius:7px;overflow:hidden}
      .dk-classic .identity>div{padding:8px 10px}
      .dk-classic .field{display:grid;grid-template-columns:92px 8px 1fr;padding:2px 0;font-weight:600;white-space:pre-wrap}
      .dk-classic .field span:first-child{font-weight:400;color:#475569}
      .dk-classic .identity:last-child .field:first-child span:last-child{color:#dc2626;font-family:monospace}
      .dk-classic .staff,.dk-classic .sign{grid-template-columns:repeat(4,1fr)}
      .dk-classic table{width:100%;border-collapse:collapse;margin-top:11px;font-size:10.5px;text-align:left}
      .dk-classic th,.dk-classic td{padding:6px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
      .dk-classic tr{break-inside:avoid}
      .dk-classic th{background:#f1f5f9;color:#475569;font-weight:700;font-size:9px;white-space:nowrap}
      .dk-classic th:first-child:not([colspan]),.dk-classic td:first-child:not([colspan]){width:5%;text-align:center}
      .dk-classic .amount,.dk-classic .subtotal td{text-align:right;white-space:nowrap;font-weight:700}
      .dk-classic .subtotal{background:#f1f5f9}
      .dk-classic .table-title{background:#1e293b;color:white;padding:0;border-radius:6px 6px 0 0;overflow:hidden}
      .dk-classic .table-title span{font-weight:400;color:#e2e8f0}
      .dk-classic .empty{text-align:center!important;font-style:italic;color:#64748b}
      .dk-classic .bottom{grid-template-columns:minmax(0,1fr) 29%;align-items:end}
      .dk-classic .next strong{text-transform:uppercase;font-size:10px}.dk-classic .next{background:#fffbeb;border:1px solid #fcd34d;padding:9px 12px;border-radius:7px;color:#92400e}
      .dk-classic .next .sum{padding:5px 0;break-inside:avoid}
      .dk-classic .next b{color:#b91c1c;text-align:right}
      .dk-classic .bill{font-size:10px}
      .dk-classic .bill .sum{padding:3px 0}
      .dk-classic .total{font-size:14px;font-weight:900;border-block:1px dashed #cbd5e1;margin:4px 0;padding:6px 0!important}
      .dk-classic .total b{color:#dc2626}
      .dk-classic .sign{border-top:2px solid #0f172a;padding-top:13px;text-align:center}
      .dk-classic .sign b{display:block;border-top:1px solid #94a3b8;margin:52px 12px 0;padding-top:4px}
      .dk-classic footer{font-size:9px;color:#64748b;text-align:center;margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1}
    `}</style>
    <article className="dk-classic">
      <div className="mast">
        {prefs.logo && <img src="/logo.png" alt={prefs.workshop}/>}
        <div style={{flex:1}}>
          <div className="company">{prefs.workshop.toUpperCase()}</div>
          <div className="tagline">{prefs.tagline}</div>
          <div className="muted">{[prefs.address,prefs.hotline,prefs.website].filter(Boolean).join(' \u00b7 ')}</div>
        </div>
        <div className="stamp"><small>Faktur / Nota Servis</small><b>{d.spkNumber}</b>Tanggal: {day}<br/>Pukul: {time} WIB</div>
      </div>
      <div className="band">SURAT PERINTAH KERJA (SPK) &amp; NOTA RESMI BENGKEL <span>ORIGINAL</span></div>
      <div className="pair">
        {info('DATA PELANGGAN',[['Nama Pemilik',d.customerName],['No. HP / WA',d.phone],['Alamat',d.address],['Keluhan Awal',d.keluhan]])}
        {info('SPESIFIKASI KENDARAAN',[['No. Polisi',d.licensePlate],['Merk & Model',[d.carBrand,d.carModel].filter(Boolean).join(' ')],['Tahun / Trans.',[d.carYear,d.transmission].filter(Boolean).join(' / ')],['Warna / BBM',(d.carColor || '—')+' / '+(d.fuelType || '—')],['Odometer',distance(String(d.kilometer || ''))],['No. Rangka',d.noRangka],...(d.noMesin?[['No. Mesin',d.noMesin]]:[])])}
      </div>
      <div className="staff">{[['Service Advisor (SA)',d.saName],['FA / Foreman',d.faName],['Mekanik Pelaksana',d.mekanikName],['Kasir / Keuangan',d.kasirName]].map(([label,name])=><div key={label}><small>{label}</small><b>{name || '—'}</b></div>)}</div>
      <table>
        <thead><tr><th colSpan={6} className="table-title"><h3>A. SUKU CADANG &amp; MATERIAL <span>{d.spareparts.length} item</span></h3></th></tr>
          <tr><th>NO.</th><th style={{width:'43%'}}>NAMA PART / KODE BARANG</th><th>QTY</th><th>SATUAN</th><th className="amount">HARGA SATUAN</th><th className="amount">SUBTOTAL</th></tr></thead>
        <tbody>
          {d.spareparts.map((p,i)=><tr key={i}><td>{i+1}</td><td><b>{p.nama}</b></td><td>{p.qty}</td><td>{p.satuan}</td><td className="amount">{money(p.hargaSatuan)}</td><td className="amount">{money(p.qty*p.hargaSatuan)}</td></tr>)}
          {!d.spareparts.length && <tr><td className="empty" colSpan={6}>Tidak ada penggunaan suku cadang</td></tr>}
          <tr className="subtotal"><td colSpan={5}>Subtotal Suku Cadang:</td><td>{money(d.subParts)}</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th className="table-title" colSpan={4}><h3>B. ONGKOS JASA &amp; PEKERJAAN SERVIS <span>{d.jasaList.length} item</span></h3></th></tr>
          <tr><th>NO.</th><th style={{width:'62%'}}>DESKRIPSI PEKERJAAN</th><th>TEKNISI</th><th className="amount">BIAYA JASA</th></tr></thead>
        <tbody>
          {d.jasaList.map((j,i)=><tr key={i}><td>{i+1}</td><td><b>{j.nama}</b>{j.materialDesc && <div className="muted">{j.materialDesc}</div>}</td><td>{d.mekanikName || '—'}</td><td className="amount">{money(j.harga)}</td></tr>)}
          {!d.jasaList.length && <tr><td className="empty" colSpan={4}>Tidak ada pekerjaan jasa</td></tr>}
          <tr className="subtotal"><td colSpan={3}>Subtotal Jasa:</td><td>{money(d.subJasa)}</td></tr>
        </tbody>
      </table>
      <div className="bottom">
        <div>{reminders.length>0 && <div className="next">
          <strong>Pengingat servis berikutnya</strong>
          {reminders.map((r,i)=><div key={i} className="sum"><span>{r.label}</span><b>{[distance(r.km),dateText(r.date)].filter(Boolean).join(' atau ')}</b></div>)}
        </div>}</div>
        <div className="bill">
          <strong>RINCIAN TAGIHAN</strong>
          {line('Total Sparepart',d.subParts)}{line('Total Jasa Servis',d.subJasa)}{line('Jumlah Kotor',d.subtotal)}
          {d.diskon>0 && line('Diskon '+d.diskon+'%',-d.discAmt)}
          {d.pajak>0 && line('PPN '+d.pajak+'%',d.taxAmt)}
          <div className="sum total">TOTAL<b>{money(d.grand)}</b></div>
          <div className="sum">Metode Bayar:<b>{d.metodeBayar === 'cash' ? 'TUNAI' : d.metodeBayar === 'kredit' ? 'DEBIT / KREDIT' : 'TRANSFER'}</b></div>
          {paid>0 && line('Dibayar',paid)}
          {paid>d.grand && line('Kembalian',paid-d.grand)}
          {paid<d.grand && paid>0 && line('Sisa tagihan',d.grand-paid)}
        </div>
      </div>
      {prefs.signatures && <div className="sign">{[['Pelanggan / Pemilik',d.customerName],['Service Advisor (SA)',d.saName],['Mekanik Pelaksana',d.mekanikName],['Kasir / Keuangan',d.kasirName]].map(([label,name])=><div key={label}><small>{label}</small><b>{name || '........................'}</b></div>)}</div>}
      <footer>{prefs.footer && <div>{prefs.footer}</div>}{[prefs.workshop,prefs.website].filter(Boolean).join(" | ")} &nbsp; | &nbsp; Dicetak {day} {time} WIB</footer>
    </article>
  </div>;
}

