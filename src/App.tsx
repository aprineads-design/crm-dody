import { withServiceHistory } from './lib/spkCustomerType';
import { customersWithKm } from './lib/odometer';
import React, { useState, useEffect, Component, ReactNode, ErrorInfo } from 'react';
import { supabase } from './lib/supabase';
import {
  subscribeToOrders,
  subscribeToCustomers,
  subscribeToEmployees,
  subscribeToInventory,
  updateOrderStatus,
  deleteOrder,
} from './lib/firestoreService';

import { PageType, CRMOrder, CustomerItem, EmployeeItem, InventoryItem } from './types';

// CRM Pages
import { LoginPage } from './pages/crm/LoginPage';
import { CRMLayout } from './pages/crm/CRMLayout';
import { CRMDashboard } from './pages/crm/CRMDashboard';
import { CRMBookingArea } from './pages/crm/CRMBookingArea';
import { CRMOrders } from './pages/crm/CRMOrders';
import { CRMCustomers } from './pages/crm/CRMCustomers';
import { CRMCustomerDetail } from './pages/crm/CRMCustomerDetail';
import { CRMCustomerForm } from './pages/crm/CRMCustomerForm';
import { CRMKaryawan } from './pages/crm/CRMKaryawan';
import { CRMLembarPemeriksaan } from './pages/crm/CRMLembarPemeriksaan';
import { CRMSPKCreate } from './pages/crm/CRMSPKCreate';
import { CRMInventory } from './pages/crm/CRMInventory';
import { CRMPurchasing } from './pages/crm/CRMPurchasing';
import { CRMMonitoring } from './pages/crm/CRMMonitoring';
import { CRMDiskusi } from './pages/crm/CRMDiskusi';
import { CRMCustomerAnalysis } from './pages/crm/CRMCustomerAnalysis';
import { CRMCustomerRFM } from './pages/crm/CRMCustomerRFM';
import { CRMCustomerMutation } from './pages/crm/CRMCustomerMutation';
import { CRMArticles } from './pages/crm/CRMArticles';
import { CRMJurnal } from './pages/crm/CRMJurnal';

const WEBSITE_URL = import.meta.env.VITE_WEBSITE_URL || 'http://localhost:2000';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('CRM Error Caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm my-6 mx-auto max-w-2xl">
          <div className="w-16 h-16 rounded-3xl bg-red-50 text-red-600 flex items-center justify-center mb-4 border border-red-200 shadow-sm">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-lg font-black text-slate-800 mb-2">Terjadi Gangguan Pada Komponen Ini</h2>
          <p className="text-xs text-slate-500 mb-4 max-w-md">
            Sistem mendeteksi kendala pada halaman ini. Anda dapat me-reset tampilan atau kembali ke menu utama.
          </p>
          <p className="text-[11px] text-red-600 max-w-md mb-6 font-mono bg-red-50 p-2.5 rounded-xl border border-red-100 break-all">
            {this.state.error?.message || 'Unknown render error'}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition-all shadow-md shadow-red-600/20"
            >
              Coba Tampilkan Kembali
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-900 transition-all"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<PageType>('crm-dashboard');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(
    () => (localStorage.getItem('fhrcar_local_auth') === 'true' ? true : null)
  );
  const [crmOrders, setCrmOrders] = useState<CRMOrder[]>([]);
  const [profiles, setCrmCustomers] = useState<CustomerItem[]>([]);
  const crmCustomers = React.useMemo(() => withServiceHistory(customersWithKm(profiles, crmOrders), crmOrders), [profiles, crmOrders]);
  const [spkCustomer, setSpkCustomer] = useState<CustomerItem | null>(null);
  const [crmEmployees, setCrmEmployees] = useState<EmployeeItem[]>([]);
  const [crmInventory, setCrmInventory] = useState<InventoryItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null);
  const [resumeId, setResumeId] = useState(() => new URLSearchParams(location.search).get('draft'));
  const resumeOrder = resumeId ? crmOrders.find(order => order.id === resumeId) : null;
  const [editingSPKOrder, setEditingSPKOrder] = useState<CRMOrder | null>(null);

  useEffect(() => {
    const localAuth = localStorage.getItem('fhrcar_local_auth') === 'true';
    if (localAuth) {
      setIsAuthenticated(true);
    }

    let authRes: any;
    try {
      supabase.auth.getSession().then((res) => {
        const session = res?.data?.session;
        if (session) {
          setIsAuthenticated(true);
        } else if (!localAuth) {
          setIsAuthenticated(false);
        }
      }).catch(() => {
        if (!localAuth) setIsAuthenticated(false);
      });

      authRes = supabase.auth.onAuthStateChange((_event, session) => {
        const isLocal = localStorage.getItem('fhrcar_local_auth') === 'true';
        setIsAuthenticated(!!session || isLocal);
      });

      return () => {
        authRes?.data?.subscription?.unsubscribe?.();
      };
    } catch {
      if (!localAuth) setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;

    const unsubOrders = subscribeToOrders((orders) => {
      setCrmOrders(orders);
    });
    const unsubCustomers = subscribeToCustomers((customers) => {
      setCrmCustomers(customers);
    });
    const unsubEmployees = subscribeToEmployees((employees) => {
      setCrmEmployees(employees);
    });
    const unsubInventory = subscribeToInventory((items) => {
      setCrmInventory(items);
    });

    return () => {
      unsubOrders();
      unsubCustomers();
      unsubEmployees();
      unsubInventory();
    };
  }, [isAuthenticated]);

  const pathToPage = (path: string): PageType | null => {
    const cleanPath = path.endsWith('/') && path.length > 1 ? path.slice(0, -1) : path;
    if (!cleanPath || cleanPath === '/' || cleanPath === '/crm') return 'crm-dashboard';
    if (cleanPath === '/crm/settings') return 'crm-settings';
    if (cleanPath === '/crm/settings/bengkel') return 'crm-settings-workshop';
    if (cleanPath === '/crm/settings/nota') return 'crm-settings-invoice';
    if (cleanPath === '/crm/settings/preferensi') return 'crm-settings-preferences';
    if (cleanPath === '/crm/settings/keamanan') return 'crm-settings-security';
    if (cleanPath === '/login') return 'crm-login';
    if (cleanPath === '/crm/booking' || cleanPath === '/crm/reservasi') return 'crm-booking';
    if (cleanPath === '/crm/orders') return 'crm-orders';
    if (cleanPath === '/crm/articles' || cleanPath === '/crm/artikel') return 'crm-articles';
    if (cleanPath === '/crm/inventory') return 'crm-inventory';
    if (cleanPath === '/crm/purchasing') return 'crm-purchasing';
    if (cleanPath === '/crm/jurnal/bengkel' || cleanPath === '/crm/jurnal-bengkel') return 'crm-jurnal-bengkel';
    if (cleanPath === '/crm/jurnal' || cleanPath === '/crm/jurnal/toko' || cleanPath === '/crm/jurnal-toko' || cleanPath === '/crm/journal') return 'crm-jurnal-toko';
    if (cleanPath === '/crm/monitoring') return 'crm-monitoring';
    if (cleanPath === '/crm/diskusi' || cleanPath === '/crm/discussion') return 'crm-discussion';
    if (cleanPath === '/crm/customers') return 'crm-customers';
    if (cleanPath === '/crm/customers/create' || cleanPath === '/crm/customers/tambah') return 'crm-customer-create';
    if (cleanPath.endsWith('/edit')) return 'crm-customer-edit';
    if (cleanPath === '/crm/customers/mutasi') return 'crm-customer-mutation';
    if (cleanPath === '/crm/customers/analisa') return 'crm-customer-analysis';
    if (cleanPath === '/crm/customers/rfm') return 'crm-customer-rfm';
    if (cleanPath.startsWith('/crm/customers/')) return 'crm-customer-detail';
    if (cleanPath === '/crm/lpa') return 'crm-lpa';
    if (cleanPath === '/crm/spk' || cleanPath === '/crm/spk-create' || cleanPath === '/crm/spk/create') return 'crm-spk-create';
    if (cleanPath === '/crm/employees') return 'crm-employees';
    return 'crm-dashboard';
  };

  const pageToPath = (page: PageType): string => {
    if (page === 'crm-settings') return '/crm/settings';
    if (page === 'crm-settings-workshop') return '/crm/settings/bengkel';
    if (page === 'crm-settings-invoice') return '/crm/settings/nota';
    if (page === 'crm-settings-preferences') return '/crm/settings/preferensi';
    if (page === 'crm-settings-security') return '/crm/settings/keamanan';
    if (page === 'crm-login') return '/login';
    if (page === 'crm-dashboard') return '/crm';
    if (page === 'crm-booking') return '/crm/booking';
    if (page === 'crm-orders') return '/crm/orders';
    if (page === 'crm-articles') return '/crm/articles';
    if (page === 'crm-inventory') return '/crm/inventory';
    if (page === 'crm-purchasing') return '/crm/purchasing';
    if (page === 'crm-jurnal' || page === 'crm-jurnal-toko') return '/crm/jurnal/toko';
    if (page === 'crm-jurnal-bengkel') return '/crm/jurnal/bengkel';
    if (page === 'crm-monitoring') return '/crm/monitoring';
    if (page === 'crm-discussion') return '/crm/diskusi';
    if (page === 'crm-customers') return '/crm/customers';
    if (page === 'crm-customer-create' || page === 'crm-customer-register') return '/crm/customers/tambah';
    if (page === 'crm-customer-edit') return selectedCustomer ? `/crm/customers/${selectedCustomer.id}/edit` : '/crm/customers/tambah';
    if (page === 'crm-customer-detail') return selectedCustomer ? `/crm/customers/${selectedCustomer.id}` : '/crm/customers';
    if (page === 'crm-customer-mutation') return '/crm/customers/mutasi';
    if (page === 'crm-customer-analysis') return '/crm/customers/analisa';
    if (page === 'crm-customer-rfm') return '/crm/customers/rfm';
    if (page === 'crm-lpa') return '/crm/lpa';
    if (page === 'crm-spk-create') return '/crm/spk';
    if (page === 'crm-employees') return '/crm/employees';
    return '/crm';
  };

  useEffect(() => {
    const page = pathToPage(window.location.pathname);
    if (page) setActivePage(page);

    const handlePopState = () => {
      setResumeId(new URLSearchParams(location.search).get('draft'));
      setEditingSPKOrder(null);
      setSpkCustomer(null);
      const p = pathToPage(window.location.pathname);
      if (p) setActivePage(p);
      else setActivePage('crm-dashboard');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const startCustomerSPK = (customer: CustomerItem) => {
    setEditingSPKOrder(null);
    setSpkCustomer(customer);
    handleNavigate('crm-spk-create');
  };

  const handleNavigate = (page: PageType) => {
    setResumeId(null);
    if (page !== 'crm-spk-create') {
      setSpkCustomer(null);
      setEditingSPKOrder(null);
    }
    if (!page.startsWith('crm-')) {
      window.location.href = WEBSITE_URL;
      return;
    }
    setActivePage(page);
    const newPath = pageToPath(page);
    if (window.location.pathname !== newPath) {
      window.history.pushState({}, '', newPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    handleNavigate('crm-dashboard');
  };

  const handleLogout = async () => {
    localStorage.removeItem('fhrcar_local_auth');
    try {
      await supabase.auth.signOut();
    } catch {}
    setIsAuthenticated(false);
    handleNavigate('crm-login');
  };

  if (activePage === 'crm-login') {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <img src="/logo-admin.png" alt="Dody Kemrenyes" className="h-12 w-auto object-contain opacity-90" />
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <svg className="animate-spin h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            Memuat sistem CRM...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <CRMLayout
      activePage={activePage}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
    >
      <ErrorBoundary>
        {activePage === 'crm-dashboard' && (
          <CRMDashboard
            orders={crmOrders}
            customers={crmCustomers}
            onUpdateStatus={(id, status) => updateOrderStatus(id, status)}
            onNavigate={handleNavigate}
            onBuatSPK={() => {
              setEditingSPKOrder(null);
              handleNavigate('crm-spk-create');
            }}
          />
        )}
        {activePage === 'crm-booking' && (
          <CRMBookingArea
            orders={crmOrders}
            customers={crmCustomers}
            onNavigate={handleNavigate}
            onBuatSPK={(order) => {
              setEditingSPKOrder(order || null);
              handleNavigate('crm-spk-create');
            }}
          />
        )}
        {activePage === 'crm-orders' && (
          <CRMOrders
            orders={crmOrders}
            customers={crmCustomers}
            onUpdateStatus={(id, status) => updateOrderStatus(id, status)}
            onDeleteOrder={(id) => deleteOrder(id)}
            onNavigate={handleNavigate}
            onEditSPK={(order) => {
              setEditingSPKOrder(order);
              handleNavigate('crm-spk-create');
            }}
          />
        )}
        {(activePage === 'crm-customers' || activePage === 'crm-customer-profile') && (
          <CRMCustomers
            customers={crmCustomers}
            orders={crmOrders}
            activePage={activePage}
            onNavigate={handleNavigate}
            onBuatSPK={startCustomerSPK}
            onViewCustomer={(customer) => {
              setSelectedCustomer(customer);
              handleNavigate('crm-customer-detail');
            }}
            onTambahCustomer={() => handleNavigate('crm-customer-create')}
            onEditCustomer={(customer) => {
              setSelectedCustomer(customer);
              handleNavigate('crm-customer-edit');
            }}
          />
        )}
        {activePage === 'crm-customer-mutation' && (
          <CRMCustomerMutation customers={crmCustomers} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-customer-detail' && selectedCustomer && (
          <CRMCustomerDetail
            customer={crmCustomers.find(c => c.id === selectedCustomer.id) || selectedCustomer}
            orders={crmOrders}
            onBack={() => handleNavigate('crm-customers')}
            onNavigate={handleNavigate}
            onBuatSPK={() => startCustomerSPK(crmCustomers.find(c => c.id === selectedCustomer.id) || selectedCustomer)}
            onEdit={(customer) => {
              setSelectedCustomer(customer);
              handleNavigate('crm-customer-edit');
            }}
            onEditSPK={(order) => {
              setEditingSPKOrder(order);
              handleNavigate('crm-spk-create');
            }}
          />
        )}
        {(activePage === 'crm-customer-create' || activePage === 'crm-customer-register') && (
          <CRMCustomerForm
            customer={null}
            onCreateSPK={startCustomerSPK}
            onBack={() => handleNavigate('crm-customers')}
            onNavigate={handleNavigate}
            onSaveSuccess={(newCust) => {
              setSelectedCustomer(newCust);
              handleNavigate('crm-customer-detail');
            }}
          />
        )}
        {activePage === 'crm-customer-edit' && (
          <CRMCustomerForm
            customer={selectedCustomer}
            onBack={() => handleNavigate(selectedCustomer ? 'crm-customer-detail' : 'crm-customers')}
            onNavigate={handleNavigate}
            onSaveSuccess={(updatedCust) => {
              setSelectedCustomer(updatedCust);
              handleNavigate('crm-customer-detail');
            }}
          />
        )}
        {activePage === 'crm-lpa' && <CRMLembarPemeriksaan />}
        {activePage === 'crm-employees' && (
          <CRMKaryawan employees={crmEmployees} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-articles' && (
          <CRMArticles
            onNavigate={handleNavigate}
            onPreviewArticle={(art) => {
              window.open(`${WEBSITE_URL}/tips-artikel/${art.id}`, '_blank');
            }}
          />
        )}
        {activePage === 'crm-inventory' && <CRMInventory />}
        {activePage === 'crm-purchasing' && <CRMPurchasing />}
        {(activePage === 'crm-jurnal' || activePage === 'crm-jurnal-toko') && (
          <CRMJurnal activeTab="toko" orders={crmOrders} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-jurnal-bengkel' && (
          <CRMJurnal activeTab="bengkel" orders={crmOrders} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-monitoring' && (
          <CRMMonitoring orders={crmOrders} customers={crmCustomers} />
        )}
        {activePage === 'crm-discussion' && <CRMDiskusi />}
        {activePage === 'crm-customer-analysis' && (
          <CRMCustomerAnalysis customers={crmCustomers} orders={crmOrders} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-customer-rfm' && (
          <CRMCustomerRFM customers={crmCustomers} orders={crmOrders} onNavigate={handleNavigate} />
        )}
        {activePage === 'crm-spk-create' && resumeId && !resumeOrder && (
          <div className="p-6 text-sm">Draf belum tersedia. Periksa koneksi atau
            <button className="ml-1 text-blue-700 underline" onClick={() => handleNavigate('crm-orders')}>buka Daftar SPK</button>.
          </div>
        )}
        {activePage === 'crm-spk-create' && (!resumeId || resumeOrder) && (
          <CRMSPKCreate orders={crmOrders}
            customers={crmCustomers}
            employees={crmEmployees}
            inventory={crmInventory}
            editingOrder={resumeOrder || editingSPKOrder}
            initialCustomer={spkCustomer}
            onNavigate={(page) => {
              if (page !== 'crm-spk-create') setEditingSPKOrder(null);
              handleNavigate(page);
            }}
            onSaveSuccess={() => {
              setEditingSPKOrder(null);
              handleNavigate('crm-orders');
            }}
          />
        )}
      </ErrorBoundary>
    </CRMLayout>
  );
}
