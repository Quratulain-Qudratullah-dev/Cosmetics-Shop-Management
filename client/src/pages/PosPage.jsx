import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  PlusCircle,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { CameraScannerModal } from '../components/CameraScannerModal.jsx';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal.jsx';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner.js';
import { db } from '../offline/db.js';
import { enqueueOfflineOperation } from '../offline/syncService.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { usePosStore } from '../store/usePosStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const CATEGORIES = ['All', 'Skincare', 'Makeup', 'Fragrances', 'Haircare', 'Accessories'];

export function PosPage() {
  const { user } = useAuthStore();
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol || 'Rs.';

  const {
    items: cart,
    billDiscount,
    note,
    addProduct,
    addExternalItem,
    updateQty,
    updateItemDiscount,
    removeItem,
    setBillDiscount,
    setNote,
    clearCart,
    getTotals,
  } = usePosStore();

  const [products, setProducts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [scanToast, setScanToast] = useState('');
  const [error, setError] = useState('');

  // Payment State
  const [paymentMode, setPaymentMode] = useState('cash'); // cash | online | split
  const [selectedOnlineAccountId, setSelectedOnlineAccountId] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [splitPayments, setSplitPayments] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // External Item Modal
  const [extOpen, setExtOpen] = useState(false);
  const [extForm, setExtForm] = useState({
    name: '',
    purchaseCost: '',
    sellingPrice: '',
    qty: '1',
    externalAccountId: '',
  });

  // Receipt & Camera Modals
  const [completedSale, setCompletedSale] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const loadCatalogAndAccounts = useCallback(async () => {
    setLoading(true);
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

      const onlineAcc = accs.find((a) => a.type !== 'cash') || accs[0];
      const cashAcc = accs.find((a) => a.type === 'cash') || accs[0];
      if (onlineAcc) setSelectedOnlineAccountId((prev) => prev || onlineAcc._id);
      if (cashAcc) {
        setExtForm((prev) => ({ ...prev, externalAccountId: prev.externalAccountId || cashAcc._id }));
      }
      if (accs.length > 0) {
        setSplitPayments((prev) =>
          prev.length > 0
            ? prev
            : [
                { accountId: cashAcc?._id || accs[0]._id, amount: '' },
                { accountId: onlineAcc?._id || accs[0]._id, amount: '' },
              ]
        );
      }
    } catch (err) {
      if (!err.response) {
        const [prods, accs] = await Promise.all([db.products.toArray(), db.accounts.toArray()]);
        setProducts(prods);
        setAccounts(accs.filter((a) => a.isActive !== false));
      } else {
        setError(err.response?.data?.message || 'Failed to load POS catalog.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogAndAccounts();
  }, [loadCatalogAndAccounts]);

  const handleBarcodeMatch = useCallback(
    async (code) => {
      const trimmed = String(code || '').trim();
      if (!trimmed) return;
      const localMatch = products.find((p) => p.barcode === trimmed);
      if (localMatch) {
        addProduct(localMatch);
        setScanToast(`Scanned: ${localMatch.name}`);
        setTimeout(() => setScanToast(''), 2000);
        return;
      }
      try {
        const { data } = await api.get(`/products/barcode/${encodeURIComponent(trimmed)}`);
        if (data.product) {
          addProduct(data.product);
          setScanToast(`Scanned: ${data.product.name}`);
          setTimeout(() => setScanToast(''), 2000);
        }
      } catch {
        setError(`No product found for barcode "${trimmed}".`);
        setTimeout(() => setError(''), 3000);
      }
    },
    [products, addProduct]
  );

  // Global USB/Bluetooth HID Barcode Listener
  useHidBarcodeScanner({
    onScan: handleBarcodeMatch,
    enabled: !extOpen && !completedSale,
  });

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && search.trim()) {
      const exactBarcode = products.find((p) => p.barcode === search.trim());
      if (exactBarcode) {
        e.preventDefault();
        addProduct(exactBarcode);
        setSearch('');
      }
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.variant || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, category]);

  const totals = getTotals();
  const cashAccount = accounts.find((a) => a.type === 'cash') || accounts[0];

  const cashTenderedNum =
    cashTendered === '' ? totals.grandTotal : Math.max(0, Number(cashTendered || 0));
  const cashChange = Math.max(0, Number((cashTenderedNum - totals.grandTotal).toFixed(2)));

  const handleAddExternalSubmit = (e) => {
    e.preventDefault();
    addExternalItem({
      name: extForm.name,
      purchaseCost: Number(extForm.purchaseCost),
      sellingPrice: Number(extForm.sellingPrice),
      qty: Number(extForm.qty || 1),
      externalAccountId: extForm.externalAccountId,
    });
    setExtForm((prev) => ({ ...prev, name: '', purchaseCost: '', sellingPrice: '', qty: '1' }));
    setExtOpen(false);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setError('');

    let payments = [];
    if (paymentMode === 'cash') {
      if (!cashAccount) {
        setError('No active Cash account configured.');
        return;
      }
      if (cashTenderedNum + 0.01 < totals.grandTotal) {
        setError('Cash received is less than Grand Total.');
        return;
      }
      payments = [{ accountId: cashAccount._id, amount: cashTenderedNum }];
    } else if (paymentMode === 'online') {
      if (!selectedOnlineAccountId) {
        setError('Select an online bank/wallet account.');
        return;
      }
      payments = [{ accountId: selectedOnlineAccountId, amount: totals.grandTotal }];
    } else {
      payments = splitPayments
        .filter((sp) => sp.accountId && Number(sp.amount) > 0)
        .map((sp) => ({ accountId: sp.accountId, amount: Number(sp.amount) }));
      const sum = payments.reduce((s, p) => s + p.amount, 0);
      if (sum + 0.01 < totals.grandTotal) {
        setError(`Split payments total (${formatPKR(sum, sym)}) is less than Grand Total.`);
        return;
      }
    }

    setSubmitting(true);
    const payload = {
      items: cart.map((it) =>
        it.isExternal
          ? {
              isExternal: true,
              name: it.name,
              qty: it.qty,
              purchaseCost: it.purchaseCost,
              sellingPrice: it.sellingPrice,
              itemDiscount: it.itemDiscount,
              externalAccountId: it.externalAccountId,
            }
          : {
              isExternal: false,
              productId: it.productId,
              qty: it.qty,
              sellingPrice: it.sellingPrice,
              itemDiscount: it.itemDiscount,
            }
      ),
      discount: totals.discount,
      payments,
      note,
    };

    const queueOfflineSale = async () => {
      const nowIso = new Date().toISOString();
      const offlineId = await enqueueOfflineOperation({
        type: 'sale',
        payload,
        createdAt: nowIso,
      });

      // Optimistically decrement local Dexie product stock
      for (const it of cart) {
        if (!it.isExternal && it.productId) {
          const cached = await db.products.get(it.productId);
          if (cached) {
            await db.products.update(it.productId, {
              stockQty: Math.max(0, Number(cached.stockQty || 0) - Number(it.qty)),
            });
          }
        }
      }

      const offlineReceipt = {
        invoiceNo: `OFF-${offlineId.slice(0, 8).toUpperCase()}`,
        createdAt: nowIso,
        cashierId: { name: user?.name || 'Cashier' },
        items: cart.map((it) => ({
          ...it,
          lineTotal: Math.max(0, it.qty * it.sellingPrice - (it.itemDiscount || 0)),
        })),
        subtotal: totals.subtotal,
        discount: totals.discount,
        grandTotal: totals.grandTotal,
        payments: payments.map((p) => {
          const acc = accounts.find((a) => a._id === p.accountId);
          return {
            accountId: p.accountId,
            accountName: acc?.name || 'Account',
            accountType: acc?.type || 'cash',
            amount: p.amount,
          };
        }),
        paidAmount: paymentMode === 'cash' ? cashTenderedNum : totals.grandTotal,
        changeAmount: paymentMode === 'cash' ? cashChange : 0,
      };

      clearCart();
      setCashTendered('');
      setCompletedSale(offlineReceipt);
      await loadCatalogAndAccounts();
    };

    try {
      if (!navigator.onLine) {
        await queueOfflineSale();
        return;
      }

      const { data } = await api.post('/sales', payload);
      clearCart();
      setCashTendered('');
      setCompletedSale(data.sale);
      await loadCatalogAndAccounts();
    } catch (err) {
      if (!err.response) {
        await queueOfflineSale();
      } else {
        setError(err.response?.data?.message || 'Failed to complete sale.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
      {/* Left: Search, Categories & Product Grid */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Scan barcode anywhere or search product name, brand, shade..."
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              title="Scan Barcode with Phone Camera"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Camera className="h-4 w-4 text-pink-600" />
              <span className="sm:hidden">Scan</span>
            </button>
            <button
              type="button"
              onClick={() => setExtOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="h-4 w-4" />
              Add External Item
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-pink-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {scanToast && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {scanToast}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {loading ? (
            <p className="col-span-full text-center text-slate-500 py-8 text-sm">
              Loading products...
            </p>
          ) : filteredProducts.length === 0 ? (
            <p className="col-span-full text-center text-slate-500 py-8 text-sm">
              No matching products found.
            </p>
          ) : (
            filteredProducts.map((p) => (
              <button
                key={p._id}
                type="button"
                onClick={() => addProduct(p)}
                className="text-left bg-white rounded-xl border border-slate-200 p-3.5 hover:border-pink-400 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {p.category}
                  </span>
                  <p className="font-semibold text-sm text-slate-900 line-clamp-2 mt-0.5">
                    {p.name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {[p.brand, p.variant].filter(Boolean).join(' · ') || p.barcode}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="font-bold text-sm text-pink-700">
                    {formatPKR(p.sellingPrice, sym)}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                      p.stockQty <= p.minStockAlert
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Qty: {p.stockQty}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Cart & Payment Checkout */}
      <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 flex flex-col h-fit sticky top-4 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-pink-600" />
            Current Bill ({cart.length})
          </h2>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
            >
              Clear Cart
            </button>
          )}
        </div>

        {/* Cart Items */}
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {cart.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-8">
              Scan a barcode or click a product to start billing.
            </p>
          ) : (
            cart.map((it) => {
              const lineTotal = Math.max(0, it.qty * it.sellingPrice - (it.itemDiscount || 0));
              return (
                <div key={it.cartKey} className="py-2.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {it.name}{' '}
                        {it.isExternal && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                            External
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatPKR(it.sellingPrice, sym)} each
                        {it.variant && !it.isExternal ? ` · ${it.variant}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(it.cartKey)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center border border-slate-300 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateQty(it.cartKey, it.qty - 1)}
                        className="p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={it.qty}
                        onChange={(e) => updateQty(it.cartKey, e.target.value)}
                        className="w-11 text-center text-xs font-semibold focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(it.cartKey, it.qty + 1)}
                        className="p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Disc:</span>
                      <input
                        type="number"
                        min="0"
                        value={it.itemDiscount || ''}
                        onChange={(e) => updateItemDiscount(it.cartKey, e.target.value)}
                        placeholder="0"
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-xs text-right"
                      />
                    </div>

                    <span className="text-sm font-bold text-slate-900">
                      {formatPKR(lineTotal, sym)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bill Summary */}
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatPKR(totals.subtotal, sym)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Bill Discount ({sym})</span>
            <input
              type="number"
              min="0"
              value={billDiscount || ''}
              onChange={(e) => setBillDiscount(e.target.value)}
              placeholder="0"
              className="w-24 px-2 py-1 rounded border border-slate-300 text-xs text-right bg-white"
            />
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 text-lg font-bold text-slate-900">
            <span>Grand Total</span>
            <span className="text-pink-700">{formatPKR(totals.grandTotal, sym)}</span>
          </div>
        </div>

        {/* Payment Modes */}
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'cash', label: 'Cash' },
              { id: 'online', label: 'Online' },
              { id: 'split', label: 'Split' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMode(m.id)}
                className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                  paymentMode === m.id
                    ? 'bg-pink-600 border-pink-600 text-white'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {paymentMode === 'cash' && (
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cash Received ({sym})
                </label>
                <input
                  type="number"
                  min="0"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={String(totals.grandTotal)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-sm bg-white"
                />
              </div>
              <div className="flex flex-col justify-center text-right">
                <span className="text-[11px] text-slate-500">Change Return</span>
                <span className="text-base font-bold text-emerald-700">
                  {formatPKR(cashChange, sym)}
                </span>
              </div>
            </div>
          )}

          {paymentMode === 'online' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Bank / Wallet Account
              </label>
              <select
                value={selectedOnlineAccountId}
                onChange={(e) => setSelectedOnlineAccountId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} ({a.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {paymentMode === 'split' && (
            <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
              {splitPayments.map((sp, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <select
                    value={sp.accountId}
                    onChange={(e) =>
                      setSplitPayments((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, accountId: e.target.value } : row
                        )
                      )
                    }
                    className="col-span-7 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={sp.amount}
                    onChange={(e) =>
                      setSplitPayments((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row))
                      )
                    }
                    placeholder="Amount"
                    className="col-span-5 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
              ))}
            </div>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional bill note..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={handleCheckout}
            className="w-full py-3 rounded-xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            {submitting ? 'Processing Bill...' : `Complete Sale & Print (${formatPKR(totals.grandTotal, sym)})`}
          </button>
        </div>
      </div>

      {/* Add External / Ad-Hoc Item Modal */}
      {extOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Add External / Ad-Hoc Item</h2>
                <p className="text-xs text-slate-500">
                  Purchased from outside for customer. Deducts cost from account without changing inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExtOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddExternalSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={extForm.name}
                  onChange={(e) => setExtForm({ ...extForm, name: e.target.value })}
                  placeholder="e.g. Special Imported Serum"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Qty *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={extForm.qty}
                    onChange={(e) => setExtForm({ ...extForm, qty: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Purchase Cost *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={extForm.purchaseCost}
                    onChange={(e) => setExtForm({ ...extForm, purchaseCost: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={extForm.sellingPrice}
                    onChange={(e) => setExtForm({ ...extForm, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cost Payment Source *
                </label>
                <select
                  required
                  value={extForm.externalAccountId}
                  onChange={(e) => setExtForm({ ...extForm, externalAccountId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExtOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Add to Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* Thermal Receipt Modal */}
      {completedSale && (
        <ThermalReceiptModal sale={completedSale} onClose={() => setCompletedSale(null)} />
      )}

      {/* Mobile Camera Barcode Scanner */}
      {cameraOpen && (
        <CameraScannerModal
          onScan={handleBarcodeMatch}
          onClose={() => setCameraOpen(false)}
          title="Scan Product Barcode"
        />
      )}
    </>
  );
}
