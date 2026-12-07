import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';
import { BarcodeSvg } from './BarcodeSvg.jsx';

export function BarcodeLabelModal({ product, onClose }) {
  const { settings } = useSettingsStore();
  const [copies, setCopies] = useState(6);

  if (!product) return null;

  const count = Math.max(1, Math.min(100, Number(copies) || 1));

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      {/* Screen Modal */}
      <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-lg border border-slate-200">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Print Barcode Labels</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">{product.name}</p>
                <p className="text-xs text-slate-500">
                  {product.brand ? `${product.brand} · ` : ''}
                  {product.variant || product.category} · {formatPKR(product.sellingPrice, settings.currencySymbol)}
                </p>
              </div>
              <div className="w-28">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Copies</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={copies}
                  onChange={(e) => setCopies(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg border border-slate-200 p-4 flex justify-center">
              <div className="bg-white border border-dashed border-slate-400 px-3 py-2 text-center w-52">
                <p className="text-[10px] font-bold uppercase truncate">{settings.shopName}</p>
                <p className="text-[11px] font-semibold truncate">
                  {product.name} {product.variant ? `(${product.variant})` : ''}
                </p>
                <div className="flex justify-center my-0.5">
                  <BarcodeSvg value={product.barcode} height={36} width={1.3} fontSize={10} />
                </div>
                <p className="text-xs font-bold">
                  {formatPKR(product.sellingPrice, settings.currencySymbol)}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print {count} Label{count > 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Print Grid */}
      <div className="hidden print-only-area p-2">
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: count }).map((_, idx) => (
            <div
              key={idx}
              className="border border-slate-300 px-2 py-1.5 text-center break-inside-avoid"
            >
              <p className="text-[9px] font-bold uppercase truncate">{settings.shopName}</p>
              <p className="text-[10px] font-semibold truncate">
                {product.name} {product.variant ? `(${product.variant})` : ''}
              </p>
              <div className="flex justify-center">
                <BarcodeSvg value={product.barcode} height={30} width={1.2} fontSize={9} />
              </div>
              <p className="text-[11px] font-bold">
                {formatPKR(product.sellingPrice, settings.currencySymbol)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
