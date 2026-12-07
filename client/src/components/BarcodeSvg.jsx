import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function BarcodeSvg({ value, height = 40, width = 1.5, fontSize = 11, className = '' }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    const text = String(value).trim();
    const isEan13 = /^\d{13}$/.test(text);
    try {
      JsBarcode(svgRef.current, text, {
        format: isEan13 ? 'EAN13' : 'CODE128',
        lineColor: '#000000',
        width,
        height,
        displayValue: true,
        fontSize,
        margin: 2,
      });
    } catch {
      // Fallback to CODE128 if check digit in manual 13-digit barcode doesn't match EAN13
      try {
        JsBarcode(svgRef.current, text, {
          format: 'CODE128',
          lineColor: '#000000',
          width,
          height,
          displayValue: true,
          fontSize,
          margin: 2,
        });
      } catch {
        // Ignore unrenderable strings
      }
    }
  }, [value, height, width, fontSize]);

  if (!value) return null;
  return <svg ref={svgRef} className={className} />;
}
