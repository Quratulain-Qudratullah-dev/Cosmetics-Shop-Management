import { useEffect, useId, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';

export function CameraScannerModal({ onScan, onClose, title = 'Scan Barcode with Camera' }) {
  const regionId = useId().replace(/:/g, '');
  const [error, setError] = useState('');

  useEffect(() => {
    let scanner = null;
    let mounted = true;

    const startScanner = async () => {
      try {
        scanner = new Html5Qrcode(regionId);
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 140 } },
          (decodedText) => {
            if (!mounted) return;
            onScan(decodedText);
            onClose();
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
      } catch (err) {
        if (mounted) {
          setError(
            err?.message ||
              'Camera access denied or unavailable. Please allow camera permissions.'
          );
        }
      }
    };

    startScanner();

    return () => {
      mounted = false;
      if (scanner && scanner.isScanning) {
        scanner.stop().catch(() => {});
      }
    };
  }, [regionId, onScan, onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Camera className="h-4 w-4 text-pink-600" />
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {error ? (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          ) : (
            <div id={regionId} className="w-full rounded-lg overflow-hidden bg-black min-h-[220px]" />
          )}
          <p className="text-xs text-center text-slate-500">
            Point your phone camera at the product or receipt barcode.
          </p>
        </div>
      </div>
    </div>
  );
}
