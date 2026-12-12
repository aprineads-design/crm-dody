import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Lock, Mail, Eye, EyeOff, ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: () => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const websiteUrl = import.meta.env.VITE_WEBSITE_URL || 'http://localhost:2000';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    // 1. Direct Master Admin bypass
    if (
      (cleanEmail === 'admin@dodykemrenyes.com' ||
        cleanEmail === 'admin@fhrcar.xyz' ||
        cleanEmail === 'admin' ||
        cleanEmail === 'admin@fhr.com') &&
      (cleanPass === 'fhr12345' || cleanPass === 'admin123' || cleanPass === 'admin')
    ) {
      localStorage.setItem('fhrcar_local_auth', 'true');
      setLoading(false);
      onLoginSuccess();
      return;
    }

    // 2. Try Supabase Auth for custom registered users
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPass,
      });

      if (authError) {
        setError(authError.message || 'Email atau password tidak valid. Silakan periksa kembali.');
        return;
      }

      if (data?.user) {
        localStorage.setItem('fhrcar_local_auth', 'true');
        onLoginSuccess();
      }
    } catch {
      setError('Terjadi kesalahan saat masuk. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] px-4 py-8 font-sans select-none">
      <div className="w-full max-w-[430px] space-y-5">

        {/* Main Clean Centered Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-900/5 overflow-hidden">

          <div className="p-7 sm:p-9 space-y-6">
            {/* Brand Logo & Heading */}
            <div className="text-center space-y-3">
              <img
                src="/logo.png"
                alt="Dody Kemrenyes AC Mobil dan Variasi"
                className="h-12 sm:h-14 w-auto mx-auto object-contain"
              />
              <div className="pt-1">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Portal Admin &amp; CRM
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Masuk untuk mengelola booking, SPK &amp; operasional bengkel
                </p>
              </div>
            </div>

            {/* Login Form */}
            <form className="space-y-4" onSubmit={handleLogin}>
              {error && (
                <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs p-3.5 rounded-xl">
                  <AlertCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="font-semibold leading-relaxed">{error}</p>
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Email Akun Admin
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail size={16} />
                  </div>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="block w-full pl-10 pr-4 py-3 text-xs sm:text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 focus:bg-white transition-all font-medium"
                    placeholder="admin@dodykemrenyes.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-10 pr-11 py-3 text-xs sm:text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 focus:bg-white transition-all font-medium"
                    placeholder="Masukkan password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors"
                    aria-label="Tampilkan atau sembunyikan password"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label htmlFor="remember" className="flex items-center gap-2 cursor-pointer">
                  <input
                    id="remember"
                    type="checkbox"
                    defaultChecked
                    className="w-4 h-4 rounded border-slate-300 text-red-600 accent-red-600 focus:ring-0"
                  />
                  <span className="text-xs text-slate-600 font-medium">Ingat saya</span>
                </label>

                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Cloud Aktif
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs sm:text-sm font-bold text-white transition-all shadow-none ${
                  loading
                    ? 'bg-slate-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 active:scale-[0.98]'
                }`}
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>Memverifikasi Akun...</span>
                  </>
                ) : (
                  <span>Masuk ke Dashboard</span>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Clean Footer Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-2 text-xs text-slate-500">
          <a
            href={websiteUrl}
            className="inline-flex items-center gap-1.5 font-bold text-slate-600 hover:text-red-600 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Website Utama</span>
          </a>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <ShieldCheck size={13} className="text-emerald-600" />
            <span>Dody Kemrenyes © 2026</span>
          </span>
        </div>

      </div>
    </div>
  );
}
