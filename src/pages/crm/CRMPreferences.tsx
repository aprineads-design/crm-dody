import React from 'react';
import type { User } from '@supabase/supabase-js';
export const defaults = {
  name:'Admin', phone:'', position:'Admin',
  workshop:'Dody Kemrenyes', branch:'Cabang Utama', hotline:'0857-0185-4522',
  address:'Ajibarang, Banyumas, Jawa Tengah', website:'dodykemrenyes.com',
  tagline:'AC MOBIL DAN VARIASI · WORKSHOP & LAYANAN TERPERCAYA',
  logo:true, signatures:true, footer:'', tax:0, payment:'cash' as 'cash'|'transfer'|'kredit',
  minStock:5, showCosts:false, summary:true
};
export type Values = typeof defaults;
export const localKey = 'dody.crm.settings.local.v1';
export function readPreferences(user: User | null): Values {
  const meta=user?.user_metadata;
  const base={...defaults,name:meta?.name || meta?.full_name || user?.email?.split('@')[0] || 'Admin'};
  let stored=meta?.crmPreferences;
  if (!user) {
    try { stored=JSON.parse(localStorage.getItem(localKey) || '{}'); } catch { stored={}; }
  }
  for (const key of Object.keys(defaults) as (keyof Values)[]) {
    if (typeof stored?.[key] === typeof defaults[key]) Object.assign(base,{[key]:stored[key]});
  }
  return base;
}
export const Preferences = React.createContext<Values>(defaults);
export const usePreferences = () => React.useContext(Preferences);

