import '../../mobile-operations.css';
import { InstallCRM } from './InstallCRM';
import { CRMSettings } from './CRMSettings';
import { Preferences, readPreferences, defaults } from './CRMPreferences';
import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard, Wrench, Package, ShoppingCart, Users, BarChart2,
  UserSquare2, MessageSquare, HelpCircle, ChevronDown,
  ChevronRight, LogOut, Menu, X, Bell, Settings, Search, ChevronLeft,
  UserCircle, Building2, FileText, BarChart3, TrendingDown, Star, GitMerge, BookOpen,
  Receipt, CalendarDays, ClipboardList
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { PageType } from '../../types';

interface CRMLayoutProps {
  activePage: PageType;
  onNavigate: (page: PageType) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
  children?: { id: PageType; label: string }[];
  page?: PageType;
}

const navItems: NavItem[] = [
  {
    id: 'service-order',
    label: 'Service Order',
    icon: Wrench,
    children: [
      { id: 'crm-booking', label: 'Booking Area' },
      { id: 'crm-spk-create', label: '+ Buat SPK Baru' },
      { id: 'crm-orders', label: 'Daftar SPK' },
    ]
  },
  {
    id: 'customers-group',
    label: 'Pelanggan',
    icon: Users,
    children: [
      { id: 'crm-customers', label: 'Database Pelanggan' },
      { id: 'crm-customer-create', label: '+ Tambah Pelanggan' },
      { id: 'crm-customer-analysis', label: 'Analisis Pelanggan' },
      { id: 'crm-customer-rfm', label: 'Segmentasi RFM' },
    ]
  },
  { id: 'employees',   label: 'Staf & HRD',                icon: UserSquare2,   page: 'crm-employees' },
  { id: 'inventory',   label: 'Kelola Produk & Jasa',      icon: Package,       page: 'crm-inventory' },
  { id: 'purchasing',  label: 'Pembelian & PO',            icon: ShoppingCart,  page: 'crm-purchasing' },
  {
    id: 'jurnal-group',
    label: 'Jurnal Keuangan',
    icon: Receipt,
    children: [
      { id: 'crm-jurnal-toko', label: 'Jurnal Toko (Sparepart)' },
      { id: 'crm-jurnal-bengkel', label: 'Jurnal Bengkel (Jasa)' },
    ]
  },
  { id: 'monitoring',  label: 'Monitoring & Laporan',      icon: BarChart2,     page: 'crm-monitoring' },
  { id: 'lpa',     label: 'Lembar Pemeriksaan (LPA)',  icon: FileText,      page: 'crm-lpa' },
  { id: 'articles',label: 'Kelola Tips & Artikel',     icon: BookOpen,      page: 'crm-articles' },
  { id: 'diskusi', label: 'Diskusi Tim',               icon: MessageSquare, badge: 0, page: 'crm-discussion' },
  { id: 'settings', label: 'Pengaturan', icon: Settings, page: 'crm-settings' },
  { id: 'bantuan', label: 'Bantuan',                   icon: HelpCircle,    page: 'crm-dashboard' },
];

export function CRMLayout({ activePage, onNavigate, onLogout, children }: CRMLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const contentRef = useRef<HTMLElement>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [prefs, setPrefs] = useState(defaults);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const {data} = supabase.auth.onAuthStateChange((_event, session) => {
      const account = session?.user ?? null;
      setCurrentUser(account);
      setPrefs(readPreferences(account));
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const operationsPage = [
    'crm-customers', 'crm-customer-create', 'crm-customer-analysis', 'crm-customer-rfm',
    'crm-employees', 'crm-inventory', 'crm-purchasing', 'crm-jurnal-toko',
    'crm-jurnal-bengkel', 'crm-monitoring', 'crm-lpa',
  ].includes(activePage) || activePage.startsWith('crm-settings');
  const settingsPage = activePage.startsWith('crm-settings');

  // Only manual expansion resets on navigation. The route owns its parent group.
  useEffect(() => {
    setOpenGroup(null);
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      contentRef.current?.scrollTo({ top: 0, left: 0 });
    }
  }, [activePage]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggleGroup = (id: string) => {
    setOpenGroup(prev => (prev === id ? null : id));
  };

  const handleNavClick = (page: PageType) => {
    onNavigate(page);
    setSidebarOpen(false);
  };

  const sidebarW = collapsed ? 'w-16' : 'w-60';

  return (
    <div className="crm-shell h-screen overflow-hidden bg-[#f4f6fb] flex font-sans print:h-auto print:overflow-visible print:bg-white">

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden print:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar - Pinned Fixed Height */}
      <aside className={`
        [&_button]:shadow-none fixed inset-y-0 left-0 z-50 ${sidebarW} bg-[#1a2035] flex flex-col h-full
        transition-all duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0 lg:static lg:flex flex-shrink-0
        print:hidden
      `}>

        {/* Logo area */}
        <div className={`flex items-center h-16 border-b border-white/5 flex-shrink-0 ${collapsed ? 'justify-center px-1' : 'px-4 gap-2'}`}>
          <img
            src="/logo-admin.png"
            alt="Dody Kemrenyes AC Mobil dan Variasi"
            className={`object-contain flex-shrink-0 ${collapsed ? 'w-10 h-auto' : 'h-8 w-auto max-w-[132px]'}`}
          />
          {!collapsed && (
            <button
              className="ml-auto text-white/30 hover:text-white/70 transition-colors hidden lg:block"
              onClick={() => setCollapsed(true)}
            >
              <ChevronLeft size={16} />
            </button>
          )}
          {collapsed && (
            <button
              className="absolute right-[-12px] top-[26px] w-6 h-6 rounded-full bg-[#1a2035] border border-white/10 flex items-center justify-center text-white/50 hover:text-white hidden lg:flex"
              onClick={() => setCollapsed(false)}
            >
              <ChevronRight size={12} />
            </button>
          )}
          <button aria-label="Tutup menu" className="lg:hidden ml-auto text-white/50" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {/* Branch info - flat, no bubble */}
        {!collapsed && (
          <div className="px-4 py-2 border-b border-white/5 flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0"></span>
              <div className="min-w-0">
                <p className="text-[10px] text-white/35 uppercase tracking-wider font-semibold">Cabang Aktif</p>
                <p className="text-xs text-white/80 font-semibold truncate">{prefs.branch}</p>
              </div>
            </div>
          </div>
        )}

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-2 space-y-0.5 px-2">
          {/* Dashboard */}
          <button
            onClick={() => handleNavClick('crm-dashboard')}
            title="Dashboard"
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-xs font-semibold transition-all
              ${activePage === 'crm-dashboard'
                ? 'bg-blue-600 text-white'
                : 'text-white/50 hover:bg-white/8 hover:text-white'}
              ${collapsed ? 'justify-center' : ''}`}
          >
            <LayoutDashboard size={17} className="flex-shrink-0" />
            {!collapsed && <span>Dashboard</span>}
          </button>

          {/* Divider */}
          {!collapsed && (
            <p className="px-3 pt-3 pb-1 text-[10px] font-bold text-white/25 uppercase tracking-widest">
              Operasional
            </p>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isGroupActive = item.children?.some(c => c.id === activePage);
            const pinned = !!isGroupActive;
            const isOpen = pinned || openGroup === item.id;

            if (item.page) {
              const isPageActive = item.id === 'settings' ? settingsPage : item.id !== 'bantuan' && item.page === activePage;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.page!)}
                  title={item.label}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-xs font-semibold transition-all
                    ${isPageActive ? 'bg-blue-600 text-white' : 'text-white/50 hover:bg-white/8 hover:text-white'} relative
                    ${collapsed ? 'justify-center' : ''}`}
                >
                  <Icon size={17} className="flex-shrink-0" />
                  {!collapsed && <span className="flex-1 text-left">{item.label}</span>}
                  {!collapsed && item.badge && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500 text-white">
                      {item.badge}
                    </span>
                  )}
                  {collapsed && item.badge && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500"></span>
                  )}
                </button>
              );
            }

            return (
              <div key={item.id}>
                <button
                  aria-expanded={!collapsed && isOpen}
                  aria-disabled={pinned}
                  onClick={() => !collapsed && !pinned && toggleGroup(item.id)}
                  title={item.label}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-xs font-semibold transition-all relative
                    ${isGroupActive ? 'bg-white/10 text-white' : 'text-white/50 hover:bg-white/8 hover:text-white'}
                    ${collapsed ? 'justify-center' : ''}`}
                >
                  <Icon size={17} className="flex-shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500 text-white">
                          {item.badge}
                        </span>
                      )}
                      {isOpen
                        ? <ChevronDown size={13} className="text-white/30" />
                        : <ChevronRight size={13} className="text-white/30" />}
                    </>
                  )}
                  {collapsed && item.badge && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500"></span>
                  )}
                </button>
                {!collapsed && isOpen && item.children && (
                  <div className="ml-4 mt-0.5 pl-4 border-l border-white/8 space-y-0.5">
                    {item.children.map((child) => (
                      <button
                        key={child.id + child.label}
                        onClick={() => handleNavClick(child.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs transition-all
                          ${activePage === child.id
                            ? 'bg-blue-600 text-white font-semibold'
                            : 'text-white/40 hover:text-white hover:bg-white/5 font-medium'}`}
                      >
                        <span className={`w-1 h-1 rounded-full flex-shrink-0 ${activePage === child.id ? 'bg-white' : 'bg-white/30'}`}></span>
                        {child.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!collapsed && <InstallCRM sidebar />}
        </nav>

        {/* User + Logout */}
        <div className={`border-t border-white/5 p-3 flex-shrink-0 ${collapsed ? 'flex justify-center' : ''}`}>
          {!collapsed ? (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                <span className="text-white font-bold text-xs">{prefs.name[0]?.toUpperCase()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{prefs.name}</p>
                <p className="text-[10px] text-white/40 truncate">{currentUser?.email || 'Mode lokal'}</p>
              </div>
              <button onClick={onLogout} title="Keluar" className="text-white/30 hover:text-blue-400 transition-colors">
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <button onClick={onLogout} title="Keluar" className="text-white/30 hover:text-blue-400 transition-colors">
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden print:h-auto print:overflow-visible">

        {/* Topbar */}
        <header className="bg-white border-b border-slate-200/80 h-14 flex items-center px-4 sm:px-6 gap-4 flex-shrink-0 sticky top-0 z-30 print:hidden">
          <button aria-label="Buka menu" aria-expanded={sidebarOpen} className="lg:hidden text-slate-500 hover:text-slate-900" onClick={() => { setCollapsed(false); setSidebarOpen(true); }}>
            <Menu size={20} />
          </button>

          {/* Search */}
          <span className="sm:hidden text-sm font-bold text-slate-900 truncate">Dody Kemrenyes</span>
          <div className="relative hidden sm:flex items-center">
            <Search size={15} className="absolute left-3 text-slate-400" />
            <input
              type="text"
              placeholder="Cari SPK, pelanggan, plat nomor..."
              className="pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl w-64 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-400 transition-all placeholder-slate-400"
            />
          </div>

          <div className="flex-1" />

          {/* Right actions */}
          <div className="flex items-center gap-1.5">
            <button aria-label="Notifikasi" className="relative w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors">
              <Bell size={18} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white"></span>
            </button>
            <button onClick={() => { setDropdownOpen(false); handleNavClick('crm-settings'); }} aria-label="Pengaturan" title="Pengaturan" className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors">
              <Settings size={18} />
            </button>
            <div className="w-px h-6 bg-slate-200 mx-1"></div>
            {/* User dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                aria-label="Menu akun" className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold text-xs uppercase">
                    {(prefs.name || 'A')[0].toUpperCase()}
                  </span>
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-slate-800 leading-tight truncate max-w-40">
                    {prefs.name}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-tight truncate max-w-40">{prefs.position}</p>
                </div>
                <ChevronDown size={13} className={`text-slate-400 hidden sm:block transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Dropdown Menu */}
              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded border border-slate-200 overflow-hidden z-50">
                  {/* User info header */}
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
                        <span className="text-white font-bold text-sm uppercase">
                          {(prefs.name || 'A')[0].toUpperCase()}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {prefs.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{currentUser?.email}</p>
                      </div>
                    </div>
                  </div>

                  {/* Menu items */}
                  <div className="py-1">
                    <button onClick={() => { setDropdownOpen(false); handleNavClick('crm-settings'); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <UserCircle size={15} className="text-slate-400" />
                      Profil Akun
                    </button>
                    <button onClick={() => { setDropdownOpen(false); handleNavClick('crm-settings-workshop'); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <Building2 size={15} className="text-slate-400" />
                      Pengaturan Bengkel
                    </button>
                    <button onClick={() => { setDropdownOpen(false); handleNavClick('crm-settings-security'); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <Settings size={15} className="text-slate-400" />
                      Keamanan Akun
                    </button>
                  </div>

                  {/* Logout */}
                  <div className="border-t border-slate-100 py-1">
                    <button
                      onClick={() => { setDropdownOpen(false); onLogout(); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut size={15} />
                      Log Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Area - Independent Scroll Container */}
        <main ref={contentRef} data-page={activePage} data-operations={operationsPage || undefined} className="flex-1 overflow-y-auto print:overflow-visible print:h-auto print:p-0">
          <Preferences.Provider value={prefs}>
            {!ready ? <p className="p-5 text-sm">Memuat akun...</p> : settingsPage
              ? <React.Fragment key={activePage + currentUser?.id}><CRMSettings page={activePage} navigate={handleNavClick} user={currentUser} saved={setPrefs}/></React.Fragment>
              : children}
          </Preferences.Provider>
        </main>
        <nav aria-label="Navigasi cepat" className="crm-dock hidden print:hidden">
          {([
            ['crm-dashboard', 'Beranda', LayoutDashboard],
            ['crm-booking', 'Booking', CalendarDays],
            ['crm-orders', 'Daftar SPK', ClipboardList],
            ['crm-customers', 'Pelanggan', Users],
          ] as const).map(([page, label, Icon]) => (
            <button key={page} type="button" aria-current={activePage === page ? 'page' : undefined}
              onClick={() => { setDropdownOpen(false); handleNavClick(page); }}>
              <Icon size={20} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
