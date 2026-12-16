import React from 'react';

interface Props {
  title: string;
  icon: React.ReactNode;
  actions: React.ReactNode;
  tabs: { id: string; label: string }[];
  active: string;
  select: (id: string) => void;
}

export function OperationsHeader({ title, icon, actions, tabs, active, select }: Props) {
  return <header className="crm-operations bg-white border-b border-slate-200 sm:sticky sm:top-0 z-20">
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
      <h1 className="flex items-center gap-2 text-base font-bold text-slate-900">
        <span className="text-blue-600">{icon}</span>{title}
      </h1>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
    <nav aria-label={title} className="flex overflow-x-auto border-t border-slate-100 sm:px-6">
      {tabs.map(({id,label},index) => <button type="button" key={id}
        onClick={event => {
          select(id);
          event.currentTarget.closest('main')?.scrollTo({top:0});
        }}
        aria-pressed={active === id}
        className={`flex flex-1 items-center justify-center gap-2 px-3 py-3 text-xs font-bold whitespace-nowrap border-b-2 hover:bg-blue-50 ${active === id ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-transparent text-slate-500'}`}>
        <span className={`grid size-6 shrink-0 place-items-center rounded ${active === id ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}>{index+1}</span>
        {label}
      </button>)}
    </nav>
  </header>;
}
