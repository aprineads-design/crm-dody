import React from 'react';
import { ArrowLeft } from 'lucide-react';

type Props = {
  title: string;
  back: () => void;
  actions: React.ReactNode;
  labels: string[];
  active: number;
  select: (index: number) => void;
};

export function CustomerHeader({ title, back, actions, labels, active, select }: Props) {
  return <header className="customer-header sticky top-0 z-20 border-b border-slate-200 bg-white">
    <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 py-3 text-xs">
      <button type="button" className="flex items-center gap-1.5 text-slate-500 hover:text-blue-700 font-semibold" onClick={back}>
        <ArrowLeft size={15}/> Pelanggan
      </button>
      <span className="text-slate-300">/</span>
      <h1 className="font-semibold text-slate-800">{title}</h1>
      <div className="ml-auto flex items-center gap-2">{actions}</div>
    </div>
    <nav aria-label="Bagian halaman" className="flex border-t border-slate-100 sm:px-6">
      {labels.map((label,i) => <button key={label} type="button" onClick={()=>select(i)}
        aria-current={active === i ? 'page' : undefined}
        className={`flex flex-1 items-center justify-center gap-2 py-3 border-b-2 text-xs font-semibold hover:bg-blue-50 ${active === i ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-transparent text-slate-500'}`}>
        <span className={`grid size-6 place-items-center rounded ${active === i ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}>{i+1}</span>
        {label}
      </button>)}
    </nav>
  </header>;
}

export function CustomerReportHeader({rfm, navigate}: {rfm: boolean; navigate: (page:any)=>void}) {
  return <CustomerHeader title={rfm ? 'Segmentasi RFM' : 'Analisa Pelanggan'}
    back={()=>navigate('crm-customers')} labels={['Analisa','Segmentasi RFM']} active={rfm ? 1 : 0}
    select={i=>navigate(i ? 'crm-customer-rfm' : 'crm-customer-analysis')}
    actions={<button onClick={()=>navigate('crm-customer-create')} className="rounded bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 font-bold">+ Tambah Pelanggan</button>}/>;
}
