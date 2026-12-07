import { useEffect, useRef } from 'react';

/**
 * Global HID Keyboard-Wedge barcode scanner listener.
 * Detects rapid keystrokes (< 65ms apart) ending in Enter without requiring input focus.
 */
export function useHidBarcodeScanner({ onScan, enabled = true }) {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (e) => {
      // Skip if user is typing inside an input/textarea/select unless it's very fast scanner input
      const tag = e.target?.tagName?.toLowerCase();
      const isFormField = tag === 'input' || tag === 'textarea' || tag === 'select';

      const now = Date.now();
      const elapsed = now - lastKeyTimeRef.current;

      if (e.key === 'Enter') {
        const scanned = bufferRef.current.trim();
        bufferRef.current = '';
        if (scanned.length >= 4 && !isFormField) {
          e.preventDefault();
          onScanRef.current?.(scanned);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (elapsed > 80) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
