import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Camera, CheckCircle2, RotateCcw, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { CameraScannerModal } from '../components/CameraScannerModal.jsx';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner.js';
import { db } from '../offline/db.js';
import { enqueueOfflineOperation } from '../offline/syncService.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

export function ReturnsPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol || 'Rs.';

  const [tab, setTab] = useState('process');
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [sale, setSale] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const [operationType, setOperationType] = useState('return');
  const [returnSelections, setReturnSelections] = useState([]);
  const [exchangeItems, setExchangeItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const [auditLogs, setAuditLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      let prods = [];
      let accs = [];
      if (navigator.onLine) {
        const [prodRes, accRes] = await Promise.all([api.get('/products'), api.get('/accounts')]);
        prods = prodRes.data.products || [];
        accs = (accRes.data.accounts || []).filter((a) => a.isActive !== false);
      } else {
        prods = await db.products.toArray();
        accs = (await db.accounts.toArray()).filter((a) => a.isActive !== false);
      }
      setProducts(prods);
      setAccounts(accs);
      if (accs.length > 0) setAccountId((prev) => prev || accs[0]._id);
    } catch {
      const [prods, accs] = await Promise.all([db.products.toArray(), db.accounts.toArray()]);
      setProducts(prods);
      setAccounts(accs.filter((a) => a.isActive !== false));
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const { data } = await api.get('/returns');
      setAuditLogs(data.returns || []);
    } catch {
      // Ignore
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
    loadAuditLogs();
  }, [loadMeta, loadAuditLogs]);

  const lookupInvoice = useCallback(async (invNo) => {
    const code = String(invNo || '').trim();
    if (!code) return;
    setLookupLoading(true);
    setLookupError('');
    setSuccessMsg('');
    try {
      let found = null;
      if (navigator.onLine) {
        const { data } = await api.get(`/sales/invoice/${encodeURIComponent(code)}`);
        found = data.sale;
      } else {
        found = await db.sales.get(code);
      }
      if (!found) {
        setSale(null);
        setLookupError(`Invoice "${code}" not found.`);
        return;
      }
      setSale(found);

      const scale = found.subtotal > 0 ? found.grandTotal / found.subtotal : 1;
      setReturnSelections(
        (found.items || []).map((it) => ({
          productId: it.productId || null,
          name: it.name,
          variant: it.variant || '',
          maxQty: it.qty,
          returnQty: 0,
          refundUnitPrice: Number(((it.lineTotal / it.qty) * scale).toFixed(2)),
          restock: !it.isExternal,
          isExternal: Boolean(it.isExternal),
        }))
      );
      setExchangeItems([]);
    } catch (err) {
      setSale(null);
      setLookupError(err.response?.data?.message || `Invoice "${code}" not found.`);
    } finally {
      setLookupLoading(false);
    }
  }, []);

  // Support scanning the barcode printed on the thermal receipt!
  useHidBarcodeScanner({
    onScan: (code) => {
      setInvoiceQuery(code);
      lookupInvoice(code);
    },
    enabled: tab === 'process',
  });

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    lookupInvoice(invoiceQuery);
  };

  const handleSelectFullReturn = () => {
    setReturnSelections((prev) => prev.map((it) => ({ ...it, returnQty: it.maxQty })));
  };

  const addExchangeProduct = (productId) => {
    const prod = products.find((p) => p._id === productId);
    if (!prod) return;
    setExchangeItems((prev) => {
      const existing = prev.find((e) => e.productId === prod._id);
      if (existing) {
        return prev.map((e) => (e.productId === prod._id ? { ...e, qty: e.qty + 1 } : e));
      }
      return [
        ...prev,
        {
          productId: prod._id,
          name: prod.variant ? `${prod.name} (${prod.variant})` : prod.name,
          qty: 1,
          sellingPrice: Number(prod.sellingPrice),
        },
      ];
    });
  };

  const activeReturned = returnSelections.filter((it) => Number(it.returnQty) > 0);
  const returnedTotal = activeReturned.reduce(
    (sum, it) => sum + Number(it.returnQty) * Number(it.refundUnitPrice),
    0
  );
  const exchangeTotal =
    operationType === 'exchange'
      ? exchangeItems.reduce((sum, it) => sum + Number(it.qty) * Number(it.sellingPrice), 0)
      : 0;
  const netDiff = Number((returnedTotal - exchangeTotal).toFixed(2));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!sale || activeReturned.length === 0) {
      setLookupError('Select at least one item quantity to return.');
      return;
    }
    setSubmitting(true);
    setLookupError('');
    setSuccessMsg('');
    const returnPayload = {
      originalSaleId: sale._id,
      originalInvoiceNo: sale.invoiceNo,
      type: operationType,
      returnedItems: activeReturned.map((it) => ({
        productId: it.productId,
        name: it.name,
        qty: Number(it.returnQty),
        refundUnitPrice: it.refundUnitPrice,
        restock: it.restock,
      })),
      exchangeItems:
        operationType === 'exchange'
          ? exchangeItems.map((it) => ({
              productId: it.productId,
              qty: Number(it.qty),
              sellingPrice: Number(it.sellingPrice),
            }))
          : [],
      accountId,
      reason,
    };

    try {
      if (!navigator.onLine) {
        await enqueueOfflineOperation({ type: 'return', payload: returnPayload });
        setSuccessMsg('Offline Mode: Return/Exchange queued locally and will auto-sync.');
        setSale(null);
        setInvoiceQuery('');
        setReason('');
        setExchangeItems([]);
        return;
      }

      const { data } = await api.post('/returns', returnPayload);

      setSuccessMsg(
        `Processed ${data.returnRecord.returnNo} (${
          data.returnRecord.netRefundAmount > 0
            ? `Refunded ${formatPKR(data.returnRecord.netRefundAmount, sym)}`
            : data.returnRecord.netPayableAmount > 0
            ? `Collected ${formatPKR(data.returnRecord.netPayableAmount, sym)}`
            : 'Even Exchange'
        }).`
      );
      setSale(null);
      setInvoiceQuery('');
      setReason('');
      setExchangeItems([]);
      await loadAuditLogs();
    } catch (err) {
      setLookupError(err.response?.data?.message || 'Failed to process return/exchange.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Returns &amp; Exchanges</h1>
        <p className="text-sm text-slate-500">
          Look up an invoice by number or scan the receipt barcode to process full/partial returns or direct exchanges.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('process')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'process'
              ? 'border-pink-600 text-pink-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Process Return / Exchange
        </button>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'logs'
              ? 'border-pink-600 text-pink-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Audit Log ({auditLogs.length})
        </button>
      </div>

      {tab === 'process' ? (
        <div className="space-y-5">
          {/* Invoice Lookup */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={invoiceQuery}
                onChange={(e) => setInvoiceQuery(e.target.value)}
                placeholder="Enter Invoice # (e.g. INV-261203-XXXX) or scan receipt barcode..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              title="Scan Receipt Barcode with Camera"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Camera className="h-4 w-4 text-pink-600" />
            </button>
            <button
              type="submit"
              disabled={lookupLoading}
              className="px-5 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
            >
              {lookupLoading ? 'Searching...' : 'Find Invoice'}
            </button>
          </form>

          {successMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {lookupError && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {lookupError}
            </div>
          )}

          {sale && (
            <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Invoice {sale.invoiceNo} · Status:{' '}
                    <span className="uppercase text-pink-700">{sale.status}</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Date: {new Date(sale.createdAt).toLocaleString()} · Grand Total:{' '}
                    {formatPKR(sale.grandTotal, sym)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOperationType('return')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      operationType === 'return'
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'border-slate-300 text-slate-600'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Return / Refund
                  </button>
                  <button
                    type="button"
                    onClick={() => setOperationType('exchange')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      operationType === 'exchange'
                        ? 'bg-sky-50 border-sky-300 text-sky-700'
                        : 'border-slate-300 text-slate-600'
                    }`}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Direct Exchange
                  </button>
                </div>
              </div>

              {/* Returned Items Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase text-slate-600">
                    1. Select Items to Return
                  </h3>
                  <button
                    type="button"
                    onClick={handleSelectFullReturn}
                    className="text-xs font-semibold text-pink-600 hover:underline cursor-pointer"
                  >
                    Select Full Invoice
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Item</th>
                        <th className="px-3 py-2 font-semibold text-center">Sold Qty</th>
                        <th className="px-3 py-2 font-semibold text-center">Return Qty</th>
                        <th className="px-3 py-2 font-semibold text-right">Refund / Unit</th>
                        <th className="px-3 py-2 font-semibold">Inventory Handling</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {returnSelections.map((it, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900">{it.name}</p>
                            {it.variant && <p className="text-xs text-slate-500">{it.variant}</p>}
                          </td>
                          <td className="px-3 py-2.5 text-center">{it.maxQty}</td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min="0"
                              max={it.maxQty}
                              value={it.returnQty}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(it.maxQty, Number(e.target.value || 0)));
                                setReturnSelections((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, returnQty: val } : row))
                                );
                              }}
                              className="w-16 px-2 py-1 rounded border border-slate-300 text-center text-sm"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatPKR(it.refundUnitPrice, sym)}
                          </td>
                          <td className="px-3 py-2.5">
                            {it.isExternal ? (
                              <span className="text-xs text-slate-400">External (No Stock)</span>
                            ) : (
                              <select
                                value={it.restock ? 'restock' : 'damaged'}
                                onChange={(e) =>
                                  setReturnSelections((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, restock: e.target.value === 'restock' }
                                        : row
                                    )
                                  )
                                }
                                className="px-2.5 py-1 rounded border border-slate-300 text-xs bg-white"
                              >
                                <option value="restock">Restock (Return to Sellable)</option>
                                <option value="damaged">Damaged / Opened (Write-off)</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Replacement Exchange Items */}
              {operationType === 'exchange' && (
                <div className="space-y-3 bg-sky-50/60 border border-sky-200 rounded-xl p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase text-sky-800">
                      2. Add Replacement Exchange Items
                    </h3>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          addExchangeProduct(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-sky-300 text-xs bg-white"
                    >
                      <option value="">+ Select replacement product...</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} {p.variant ? `(${p.variant})` : ''} — {formatPKR(p.sellingPrice, sym)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {exchangeItems.length > 0 && (
                    <div className="space-y-1.5">
                      {exchangeItems.map((ex, idx) => (
                        <div
                          key={ex.productId}
                          className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-sky-200 text-sm"
                        >
                          <span className="font-medium text-slate-900">{ex.name}</span>
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              min="1"
                              value={ex.qty}
                              onChange={(e) => {
                                const q = Math.max(1, Number(e.target.value || 1));
                                setExchangeItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, qty: q } : row))
                                );
                              }}
                              className="w-14 px-2 py-1 rounded border border-slate-300 text-xs text-center"
                            />
                            <span className="font-semibold">
                              {formatPKR(ex.qty * ex.sellingPrice, sym)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExchangeItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-500 p-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Financial Summary, Account & Reason */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">Returned Value: {formatPKR(returnedTotal, sym)}</p>
                  {operationType === 'exchange' && (
                    <p className="text-xs text-slate-500">
                      Replacement Value: {formatPKR(exchangeTotal, sym)}
                    </p>
                  )}
                  <p
                    className={`text-base font-bold mt-1 ${
                      netDiff > 0
                        ? 'text-rose-600'
                        : netDiff < 0
                        ? 'text-emerald-700'
                        : 'text-slate-800'
                    }`}
                  >
                    {netDiff > 0
                      ? `Refund Customer: ${formatPKR(netDiff, sym)}`
                      : netDiff < 0
                      ? `Customer Pays Extra: ${formatPKR(Math.abs(netDiff), sym)}`
                      : 'Even Balance (Rs. 0)'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {netDiff < 0 ? 'Collect Into Account *' : 'Refund From Account *'}
                  </label>
                  <select
                    required
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason (Required for Audit) *
                  </label>
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Wrong shade / allergic reaction"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || activeReturned.length === 0}
                  className="px-6 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting
                    ? 'Processing...'
                    : operationType === 'exchange'
                    ? 'Confirm Direct Exchange'
                    : 'Confirm Return & Refund'}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Return # / Date</th>
                  <th className="px-4 py-3 font-semibold">Original Invoice</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Items &amp; Restock</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                  <th className="px-4 py-3 font-semibold">Cashier</th>
                  <th className="px-4 py-3 font-semibold text-right">Net Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logsLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading return logs...
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No returns or exchanges recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((r) => (
                    <tr key={r._id}>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-bold text-slate-900">{r.returnNo}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(r.createdAt).toLocaleString()}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {r.originalInvoiceNo}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold uppercase ${
                            r.type === 'exchange'
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {r.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.returnedItems.map((it, idx) => (
                          <div key={idx}>
                            {it.name} x{it.qty}{' '}
                            <span
                              className={it.restock ? 'text-emerald-700' : 'text-amber-700'}
                            >
                              ({it.restock ? 'Restocked' : 'Damaged'})
                            </span>
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{r.reason}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.processedBy?.name || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {r.netRefundAmount > 0 ? (
                          <span className="text-rose-600">
                            -{formatPKR(r.netRefundAmount, sym)}
                          </span>
                        ) : r.netPayableAmount > 0 ? (
                          <span className="text-emerald-600">
                            +{formatPKR(r.netPayableAmount, sym)}
                          </span>
                        ) : (
                          <span className="text-slate-600">Even</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {cameraOpen && (
        <CameraScannerModal
          onScan={(code) => {
            setInvoiceQuery(code);
            lookupInvoice(code);
          }}
          onClose={() => setCameraOpen(false)}
          title="Scan Receipt Barcode"
        />
      )}
    </div>
  );
}
