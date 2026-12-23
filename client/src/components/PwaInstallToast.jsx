import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_KEY = 'cosmetics_pos_pwa_toast_dismissed';

const isRunningStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const isIosSafari = () => {
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
};

export function PwaInstallToast() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showToast, setShowToast] = useState(false);
  const [isIosTip, setIsIosTip] = useState(false);
  const [installedToast, setInstalledToast] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (isRunningStandalone()) return;
    if (sessionStorage.getItem(DISMISS_KEY) === '1') return;

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
      setIsIosTip(false);
      setShowToast(true);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowToast(false);
      setInstalledToast(true);
      setTimeout(() => setInstalledToast(false), 4000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    let iosTimer;
    if (isIosSafari()) {
      iosTimer = setTimeout(() => {
        setIsIosTip(true);
        setShowToast(true);
      }, 1500);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowToast(false);
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setShowToast(false);
  };

  if (installedToast) {
    return (
      <div
        role="status"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-lg"
      >
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        <span>Cosmetics POS App successfully install ho gayi hai!</span>
      </div>
    );
  }

  if (!showToast) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Cosmetics POS App"
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 z-50 mx-auto max-w-sm rounded-2xl border border-pink-200 bg-white p-4 shadow-2xl ring-1 ring-black/5 sm:left-5 sm:right-auto sm:mx-0"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-700 text-white shadow-sm">
          <Smartphone className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Install Cosmetics POS App</h3>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install prompt"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {isIosTip ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              App install karne ke liye Safari mein{' '}
              <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                <Share className="h-3.5 w-3.5" /> Share
              </span>{' '}
              par tap karein aur <strong>Add to Home Screen</strong> select karein.
            </p>
          ) : (
            <>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Fast access aur offline POS mode ke liye is app ko apne device par download/install karein.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pink-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-pink-800 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {installing ? 'Installing...' : 'Download / Install App'}
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  Later
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
