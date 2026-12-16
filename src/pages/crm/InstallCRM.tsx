import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Capture the single-use browser prompt even before the sidebar mounts.
let pending: InstallPrompt | undefined;
let installed = false;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pending = event as InstallPrompt;
  installed = false;
});
window.addEventListener('appinstalled', () => {
  installed = true;
  pending = undefined;
});

export function InstallCRM({ sidebar = false }: { sidebar?: boolean }) {
  const [hidden, setHidden] = useState(() => installed ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const hide = () => setHidden(true);
    window.addEventListener('appinstalled', hide);
    return () => window.removeEventListener('appinstalled', hide);
  }, []);

  if (hidden) return null;
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function install() {
    const prompt = pending;
    if (!prompt) return setHelp(value => !value);
    pending = undefined;
    setHelp(false);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') setHidden(true);
    } catch {
      setHelp(true);
    }
  }
  return (
    <div className={sidebar ? 'my-3 text-blue-100' : 'mt-3 text-blue-700'}>
      <button type="button" onClick={install} aria-expanded={help}
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border text-sm font-semibold ${sidebar ? 'border-white/20 hover:bg-white/10' : 'border-blue-200 bg-blue-50 hover:bg-blue-100'}`}>
        <Download size={16} aria-hidden="true" /> Pasang CRM
      </button>
      {help && <p role="status" className="mt-2 px-2 text-xs leading-5">
        {!window.isSecureContext ? 'Buka CRM melalui HTTPS untuk memasang aplikasi.'
          : apple ? 'Buka CRM di Safari. Ketuk Bagikan, pilih Tambahkan ke Layar Utama, lalu ketuk Tambah.'
          : 'Buka menu Chrome atau Edge dan pilih Instal aplikasi atau Tambahkan ke layar utama. Jika opsi belum muncul, gunakan jendela biasa di luar mode samaran.'}
      </p>}
    </div>
  );
}
