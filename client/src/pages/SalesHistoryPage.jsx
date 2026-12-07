import { useCallback, useEffect, useState } from 'react';
import { Ban, Printer, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal.jsx';
import { useAuthStore } from '../store/useAuthStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

export function SalesHistoryPage() {
  const { user } = useAuthStore();
  const { settings } = useSettingsStore();
  const isAdmin = user?.role === 'admin';
  const sym = settings.currencySymbol || 'Rs.';

  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [externalOnly, setExternalOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiptSale, setReceiptSale] = useState(null);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') params.status = statusFilter;
      if (externalOnly) params.externalOnly = 'true';
      const { data } = await api.get('/sales', { params });
      setSales(data.sales || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bills.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, externalOnly]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleVoid = async (sale) => {
    if (
      !window.confirm(
        `Void invoice ${sale.invoiceNo}? This will restore inventory stock and reverse account payments.`
      )
    ) {
      return;
    }
    try {
      await api.post(`/sales/${sale._id}/void`, { note: 'Voided by Admin' });
      await loadSales();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not void invoice.');
    }
  };

  const handleDeleteVoided = async (sale) => {
    if (!window.confirm(`Permanently delete voided invoice ${sale.invoiceNo}?`)) return;
    try {
      await api.delete(`/sales/${sale._id}`);
      await loadSales();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete invoice.');
    }
  };

  return (
    <>
      <div className="max-w-6xl mx-auto space-y-5 no-print">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Bills &amp; Invoice History</h1>
        <p className="text-sm text-slate-500">
          {isAdmin
            ? 'Review completed bills, external ad-hoc purchases, reprint thermal receipts, or void/delete invoices.'
            : 'Look up recent bills to reprint thermal receipts.'}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice # or item name..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="partially_returned">Partially Returned</option>
          <option value="returned">Returned</option>
          <option value="voided">Voided</option>
        </select>
        {isAdmin && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 px-2">
            <input
              type="checkbox"
              checked={externalOnly}
              onChange={(e) => setExternalOnly(e.target.checked)}
            />
            External Items Only
          </label>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Date &amp; Cashier</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Payment</th>
                <th className="px-4 py-3 font-semibold text-right">Total</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading invoices...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                      {s.invoiceNo}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{new Date(s.createdAt).toLocaleString()}</p>
                      <p className="text-slate-400">{s.cashierId?.name || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {s.items.map((it, idx) => (
                        <span key={idx} className="inline-block mr-2">
                          {it.name} x{it.qty}
                          {it.isExternal && (
                            <span className="ml-1 text-[10px] px-1 rounded bg-amber-100 text-amber-800">
                              Ext
                            </span>
                          )}
                        </span>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.payments.map((p) => `${p.accountName}: ${formatPKR(p.amount, sym)}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatPKR(s.grandTotal, sym)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                          s.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : s.status === 'voided'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {s.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setReceiptSale(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Receipt
                      </button>
                      {isAdmin && s.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleVoid(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Void
                        </button>
                      )}
                      {isAdmin && s.status === 'voided' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteVoided(s)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      {receiptSale && (
        <ThermalReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />
      )}
    </>
  );
}
