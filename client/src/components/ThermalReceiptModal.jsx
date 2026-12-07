import { Printer, X } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';
import { BarcodeSvg } from './BarcodeSvg.jsx';

export function ThermalReceiptModal({ sale, onClose }) {
  const { settings } = useSettingsStore();
  if (!sale) return null;

  const sym = settings.currencySymbol || 'Rs.';
  const is58 = settings.printerWidth === '58mm';

  const handlePrint = () => {
    window.print();
  };

  const ReceiptBody = ({ forPrint = false }) => (
    <div
      className={`bg-white text-black font-mono leading-snug ${
        forPrint
          ? is58
            ? 'w-[58mm] px-[2mm] py-[2mm] text-[10px]'
            : 'w-[80mm] px-[3mm] py-[3mm] text-[11px]'
          : is58
          ? 'w-[220px] p-3 text-[10px] border border-dashed border-slate-400'
          : 'w-[300px] p-4 text-[11px] border border-dashed border-slate-400'
      }`}
    >
      {/* Header */}
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        {settings.logoUrl && (
          <img
            src={settings.logoUrl}
            alt="Shop Logo"
            className="h-12 mx-auto mb-1 object-contain grayscale contrast-200"
          />
        )}
        <p className="font-bold text-sm uppercase">{settings.shopName}</p>
        {settings.address && <p>{settings.address}</p>}
        {settings.phone && <p>Tel: {settings.phone}</p>}
      </div>

      {/* Invoice Metadata */}
      <div className="space-y-0.5 border-b border-dashed border-black pb-2 mb-2 text-[10px]">
        <div className="flex justify-between">
          <span>Inv: {sale.invoiceNo}</span>
          <span>{new Date(sale.createdAt).toLocaleDateString()}</span>
        </div>
        <div className="flex justify-between">
          <span>Cashier: {sale.cashierId?.name || 'Staff'}</span>
          <span>{new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>

      {/* Items */}
      <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
        <div className="flex justify-between font-bold text-[10px] border-b border-dotted border-black pb-0.5">
          <span>Item</span>
          <span>Total</span>
        </div>
        {sale.items.map((it, idx) => (
          <div key={idx} className="space-y-0.5">
            <div className="flex justify-between gap-2">
              <span className="font-medium break-words">
                {it.name}
                {it.variant && it.variant !== 'External Item' ? ` (${it.variant})` : ''}
              </span>
              <span className="shrink-0">{formatPKR(it.lineTotal, sym)}</span>
            </div>
            <div className="text-[9px] text-slate-700 flex justify-between">
              <span>
                {it.qty} x {formatPKR(it.sellingPrice, sym)}
              </span>
              {Number(it.itemDiscount) > 0 && (
                <span>Disc: -{formatPKR(it.itemDiscount, sym)}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatPKR(sale.subtotal, sym)}</span>
        </div>
        {Number(sale.discount) > 0 && (
          <div className="flex justify-between">
            <span>Bill Discount</span>
            <span>-{formatPKR(sale.discount, sym)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-xs pt-0.5">
          <span>GRAND TOTAL</span>
          <span>{formatPKR(sale.grandTotal, sym)}</span>
        </div>
        <div className="flex justify-between text-[10px] pt-1">
          <span>Paid ({sale.payments?.map((p) => p.accountName || p.accountType).join(' + ')})</span>
          <span>{formatPKR(sale.paidAmount ?? sale.grandTotal, sym)}</span>
        </div>
        {Number(sale.changeAmount) > 0 && (
          <div className="flex justify-between text-[10px] font-semibold">
            <span>Change</span>
            <span>{formatPKR(sale.changeAmount, sym)}</span>
          </div>
        )}
      </div>

      {/* Scannable Invoice Barcode for Returns */}
      <div className="flex flex-col items-center my-1.5">
        <BarcodeSvg value={sale.invoiceNo} height={28} width={1.1} fontSize={9} />
      </div>

      {/* Footer */}
      <p className="text-center text-[10px] whitespace-pre-wrap mt-1">
        {settings.receiptFooter || 'Thank you for shopping with us!'}
      </p>
    </div>
  );

  return (
    <>
      {/* On-screen Modal */}
      <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200 max-h-[92vh] flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">
              Receipt — {sale.invoiceNo} ({settings.printerWidth})
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 bg-slate-100 flex justify-center">
            <ReceiptBody />
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 flex justify-between items-center gap-2">
            <p className="text-[11px] text-slate-500">
              Tip: Use Chrome <code>--kiosk-printing</code> for 1-click silent printing.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Print Output */}
      <div className="hidden print-only-area">
        <ReceiptBody forPrint />
      </div>
    </>
  );
}
