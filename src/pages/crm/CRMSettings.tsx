import React, { useState } from 'react';
import { Settings, Save, UserCircle, Store, Receipt, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { OperationsHeader } from './OperationsHeader';
import type { PageType } from '../../types';

export const tabs = [
  {id:'crm-settings', label:'Profil'},
  {id:'crm-settings-workshop', label:'Bengkel'},
  {id:'crm-settings-invoice', label:'SPK & Nota'},
  {id:'crm-settings-preferences', label:'Preferensi'},
  {id:'crm-settings-security', label:'Keamanan'},
] as const;

import { usePreferences, localKey, type Values } from './CRMPreferences';
const input='w-full min-w-0 rounded border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-50';
const primary='inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50';
type Props={page:PageType; navigate:(page:PageType)=>void; user:User|null; saved:(v:Values)=>void};
export function CRMSettings({page,navigate,user,saved}:Props) {
  const current=usePreferences();
  const [v,set]=useState(current);
  const [busy,working]=useState(false);
  const [notice,notify]=useState('');
  const [error,fail]=useState('');
  const security=page==='crm-settings-security';
  const index=Math.max(0,tabs.findIndex(t=>t.id===page));
  const Icon=[UserCircle,Store,Receipt,SlidersHorizontal,ShieldCheck][index];
  const change=(patch:Partial<Values>)=>{set(prev=>({...prev,...patch}));notify('');fail('')};
  const field=(key:keyof Values,label:string,required=true,type='text')=>
    <label className="grid gap-1.5 min-w-0">{label}
      <input className={input} value={String(v[key])} type={type} required={required}
        pattern={type==='text' && required ? '.*\\S.*' : undefined}
        min={0} max={key==='tax'?100:undefined} step={key==='tax'?0.01:1}
        maxLength={key==='address'||key==='footer'?160:65}
        onChange={e=>change({[key]:e.target.value})}/>
    </label>;
  const toggle=(key:'logo'|'signatures'|'showCosts'|'summary',label:string)=>
    <label className="flex items-center gap-3 py-3 border-b border-slate-100">
      <input type="checkbox" checked={v[key]} className="size-4 accent-blue-600" onChange={e=>change({[key]:e.target.checked})}/>{label}
    </label>;
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(busy)return;
    const form=e.currentTarget;
    working(true);notify('');fail('');
    try {
      if(security) {
        if(!user) return;
        const data=new FormData(form);
        const password=String(data.get('next'));
        const old=String(data.get('old'));
        if(password!==data.get('confirm'))throw Error('Konfirmasi kata sandi belum sama.');
        if(old===password)throw Error('Gunakan kata sandi yang berbeda.');
        const result=await supabase.auth.updateUser({password,current_password:old});
        if(result.error)throw result.error;
        form.reset();notify('Kata sandi akun Supabase berhasil diubah.');
        return;
      }
      const values={...v,tax:Number(v.tax),minStock:Number(v.minStock)};
      for(const k of Object.keys(values) as (keyof Values)[]){
        const val=values[k];
        if(typeof val==='string')Object.assign(values,{[k]:val.trim()});
      }
      if(user){
        const result=await supabase.auth.updateUser({data:{name:values.name,crmPreferences:values}});
        if(result.error)throw result.error;
      }else localStorage.setItem(localKey,JSON.stringify(values));
      set(values);saved(values);notify(user?'Perubahan tersimpan di akun Supabase.':'Perubahan tersimpan di browser ini.');
    }catch(err){fail(err instanceof Error ? err.message : 'Gagal menyimpan. Silakan coba lagi.')}
    finally{working(false)}
  }
  const canSave=!security || !!user;
  return <div className="w-full min-w-0 min-h-full bg-[#f4f6fb] pb-8">
    <OperationsHeader title="Pengaturan CRM" icon={<Settings size={19}/>} tabs={[...tabs]} active={page}
      select={id=>{if(!busy && id!==page && (JSON.stringify(v)===JSON.stringify(current) || window.confirm('Pindah tab dan abaikan perubahan yang belum disimpan?')))navigate(id as PageType)}}
      actions={canSave && <button form="settings-form" type="submit" disabled={busy} className={primary}><Save size={15}/>{busy?'Menyimpan...':security?'Ubah kata sandi':'Simpan perubahan'}</button>}/>
    <div className="p-4 sm:px-6 sm:py-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
      <form id="settings-form" onSubmit={submit} className="min-w-0 bg-white rounded border border-slate-200">
        <div className="flex gap-3 p-5 border-b border-slate-100 items-center">
          <Icon className="text-blue-600" size={21}/>
          <div><h2 className="font-bold text-slate-900">{['Profil akun','Identitas bengkel','SPK dan nota servis','Preferensi operasional','Ganti kata sandi'][index]}</h2>
            <p className="text-xs text-slate-500 mt-1">{['Nama dan jabatan tampil di menu akun.','Informasi untuk cabang aktif dan nota yang dicetak dari akun ini.','Atur nilai awal SPK baru dan isi nota cetak.','Pengaturan awal saat membuka jurnal dan menambah sparepart.','Perubahan berlaku untuk akun Supabase yang sedang masuk.'][index]}</p></div>
        </div>
        <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-5 p-5 text-xs font-semibold text-slate-700 min-w-0">
          {index===0 && <>
            {field('name','Nama tampilan')}{field('position','Jabatan')}
            <label className="grid gap-1.5">Email login<input disabled value={user?.email || 'Mode lokal'} className={input}/></label>
            {field('phone','Nomor WhatsApp pribadi',false,'tel')}
            <p className="col-span-full font-normal text-slate-500">Jabatan hanya untuk tampilan dan tidak mengubah hak akses.</p>
          </>}
          {index===1 && <>
            {field('workshop','Nama bengkel')}{field('branch','Nama cabang')}
            {field('hotline','Telepon bengkel',true,'tel')}{field('website','Website untuk nota',false)}
            {field('address','Alamat bengkel')}{field('tagline','Slogan di nota',false)}
          </>}
          {index===2 && <>
            {field('tax','PPN awal (%)',true,'number')}
            <label className="grid gap-1.5">Metode pembayaran awal<select className={input} value={v.payment} onChange={e=>change({payment:e.target.value as Values['payment']})}>
              <option value="cash">Tunai</option><option value="transfer">Transfer bank</option><option value="kredit">Debit / Kredit</option>
            </select></label>
            <div className="col-span-full">{field('footer','Catatan kaki nota (opsional)',false)}</div>
            {toggle('logo','Tampilkan logo bengkel')}{toggle('signatures','Tampilkan kolom tanda tangan')}
          </>}
          {index===3 && <>
            {field('minStock','Stok minimum sparepart baru',true,'number')}
            <div>{toggle('summary','Tampilkan ringkasan jurnal')}{toggle('showCosts','Tampilkan HPP di Jurnal Toko')}</div>
          </>}
          {security && (user ? <>
            <input type="text" autoComplete="username" hidden readOnly value={user.email || ''}/>
            {['Kata sandi saat ini','Kata sandi baru (minimal 8 karakter)','Ulangi kata sandi baru'].map((label,i)=>
              <label className={i?'grid gap-1.5':'col-span-full grid gap-1.5'} key={label}>{label}
                <input className={input} name={['old','next','confirm'][i]} type="password" required minLength={i?8:1} autoComplete={i?'new-password':'current-password'}/>
              </label>)}
          </> : <p className="col-span-full">Keluar dari sesi lokal dan masuk menggunakan akun Supabase untuk mengganti kata sandi.</p>)}
        </fieldset>
        {error && <p role="alert" className="mx-5 mb-4 p-3 text-xs rounded bg-red-50 text-red-700">{error}</p>}
        {notice && <p role="status" className="mx-5 mb-4 p-3 text-xs rounded bg-emerald-50 text-emerald-800">{notice}</p>}
        {canSave && <div className="flex justify-end items-center gap-3 px-5 py-4 border-t border-slate-100">
          <button type="button" disabled={busy} className="border border-slate-200 px-4 py-2 rounded text-xs font-semibold" onClick={e=>{e.currentTarget.form?.reset();set(current);fail('');notify('')}}>Batal</button>
          <button className={primary} disabled={busy}>{security?'Ubah kata sandi':'Simpan perubahan'}</button>
        </div>}
      </form>
      <aside className="bg-white border border-slate-200 rounded p-5 text-xs text-slate-600 space-y-4 break-words">
        <div className="flex items-center gap-3"><span className="size-10 grid place-items-center rounded bg-blue-600 text-white font-bold text-lg">{v.name[0]?.toUpperCase()}</span>
          <div className="min-w-0"><strong className="block text-sm text-slate-900">{v.name}</strong>{v.position}</div></div>
        <div className="border-t border-slate-100 pt-4 leading-5">
          <strong className="block text-slate-900">{v.workshop}</strong>{v.branch}<br/>{v.address}<br/>{v.hotline}
        </div>
        <p className="rounded bg-blue-50 p-3 text-blue-800 leading-5">{user?'Tersimpan per akun Supabase. Pengaturan tidak mengubah akun staf lain atau website publik.':'Mode lokal. Pengaturan hanya berlaku di browser ini.'}</p>
      </aside>
    </div>
  </div>;
}

