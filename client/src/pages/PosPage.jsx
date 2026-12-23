import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { CosmeticsProductIcon } from '../components/CosmeticsProductIcon.jsx';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal.jsx';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner.js';
import { db } from '../offline/db.js';
import { enqueueOfflineOperation } from '../offline/syncService.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { usePosStore } from '../store/usePosStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const DEFAULT_CATEGORIES = [
  'All',
  'Skincare',
  'Makeup',
  'Lips',
  'Eyes',
  'Face',
  'Nails',
  'Fragrances',
  'Haircare',
  'Bath & Body',
  'Tools & Brushes',
  'Accessories',
  'Bridal & Sets',
];

/**
 * Matches products by 1+ alphabet, first/last word, multi-word tokens in any order,
 * initials, brand, shade/variant, barcode, or optional custom productCode.
 * Prioritizes in-stock items and strongest matches first.
 */
function scoreProductMatch(product, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return (product.stockQty > 0 ? 1000 : 0) + Math.min(Number(product.stockQty || 0), 500);
  }

  const name = (product.name || '').toLowerCase();
  const brand = (product.brand || '').toLowerCase();
  const variant = (product.variant || '').toLowerCase();
  const barcode = (product.barcode || '').toLowerCase();
  const code = (product.productCode || '').toLowerCase();
  const category = (product.category || '').toLowerCase();
  const extraCats = Array.isArray(product.categories)
    ? product.categories.join(' ').toLowerCase()
    : '';
  const combined = `${name} ${brand} ${variant} ${code} ${barcode} ${category} ${extraCats}`;
  const words = `${name} ${brand} ${variant}`.split(/\s+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('');

  // Exact barcode or custom product code match
  if (code && code === q) return (product.stockQty > 0 ? 5000 : 2500);
  if (barcode && barcode === q) return (product.stockQty > 0 ? 4900 : 2400);

  const tokens = q.split(/\s+/).filter(Boolean);
  const allTokensMatch = tokens.every(
    (tok) => combined.includes(tok) || (tok.length >= 2 && initials.includes(tok))
  );
  if (!allTokensMatch) return -1;

  let score = product.stockQty > 0 ? 1000 : 0;

  if (code && code.startsWith(q)) score += 900;
  else if (barcode && barcode.startsWith(q)) score += 850;
  else if (name.startsWith(q)) score += 800;
  else if (words.some((w) => w.startsWith(q))) score += 700;
  else if (tokens.every((tok) => words.some((w) => w.startsWith(tok)))) score += 650;
  else if (initials.startsWith(q)) score += 550;
  else score += 300;

  score += Math.min(Number(product.stockQty || 0), 250);
  return score;
}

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
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);

  // Current Bill Drawer State (closed by default so user sees clean button first)
  const [billOpen, setBillOpen] = useState(false);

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

  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);

  const flashError = useCallback((msg) => {
    setError(msg);
    setTimeout(() => setError((prev) => (prev === msg ? '' : prev)), 3500);
  }, []);

  const flashToast = useCallback((msg) => {
    setScanToast(msg);
    setTimeout(() => setScanToast((prev) => (prev === msg ? '' : prev)), 2200);
  }, []);

  const handleAddProductSafe = useCallback(
    (product) => {
      const res = addProduct(product);
      if (!res?.ok) {
        flashError(res?.message || 'Cannot add product.');
        return false;
      }
      flashToast(`Added: ${product.name}`);
      return true;
    },
    [addProduct, flashError, flashToast]
  );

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
        setExtForm((prev) => ({
          ...prev,
          externalAccountId: prev.externalAccountId || cashAcc._id,
        }));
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

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Auto-type into POS search bar whenever user starts typing anywhere on the page
  useEffect(() => {
    const handleGlobalType = (e) => {
      if (billOpen || extOpen || completedSale || cameraOpen) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeTag = document.activeElement?.tagName?.toLowerCase();
      const isEditingField =
        activeTag === 'input' ||
        activeTag === 'textarea' ||
        activeTag === 'select' ||
        document.activeElement?.isContentEditable;
      if (isEditingField) return;

      if (e.key === 'Backspace' && search.length > 0) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearch((prev) => prev.slice(0, -1));
        setShowSuggestions(true);
        return;
      }

      if (e.key.length === 1) {
        if (e.key === ' ' && !search) return;
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearch((prev) => prev + e.key);
        setShowSuggestions(true);
        setActiveSuggestionIdx(0);
      }
    };

    window.addEventListener('keydown', handleGlobalType);
    return () => window.removeEventListener('keydown', handleGlobalType);
  }, [billOpen, extOpen, completedSale, cameraOpen, search]);

  const handleBarcodeMatch = useCallback(
    async (code) => {
      const trimmed = String(code || '').trim();
      if (!trimmed) return;
      const lower = trimmed.toLowerCase();
      const localMatch = products.find(
        (p) => p.barcode === trimmed || (p.productCode && p.productCode.toLowerCase() === lower)
      );
      if (localMatch) {
        handleAddProductSafe(localMatch);
        return;
      }
      try {
        const { data } = await api.get(`/products/barcode/${encodeURIComponent(trimmed)}`);
        if (data.product) {
          handleAddProductSafe(data.product);
        }
      } catch {
        flashError(`No product found for barcode/code "${trimmed}".`);
      }
    },
    [products, handleAddProductSafe, flashError]
  );

  // Global USB/Bluetooth HID Barcode Listener
  useHidBarcodeScanner({
    onScan: handleBarcodeMatch,
    enabled: !extOpen && !completedSale && !billOpen,
  });

  const availableCategories = useMemo(() => {
    const dynamic = products.flatMap((p) => [
      p.category,
      ...(Array.isArray(p.categories) ? p.categories : []),
    ]);
    return [...new Set([...DEFAULT_CATEGORIES, ...dynamic].filter(Boolean))];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const scored = [];
    for (const p of products) {
      if (category !== 'All') {
        const pCats = [p.category, ...(Array.isArray(p.categories) ? p.categories : [])];
        if (!pCats.includes(category)) continue;
      }
      const score = scoreProductMatch(p, search);
      if (score >= 0) {
        scored.push({ product: p, score });
      }
    }
    scored.sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name));
    return scored.map((entry) => entry.product);
  }, [products, search, category]);

  const suggestions = useMemo(() => {
    if (!search.trim()) return [];
    return filteredProducts.slice(0, 8);
  }, [filteredProducts, search]);

  const cartQtyByProductId = useMemo(() => {
    const map = new Map();
    for (const it of cart) {
      if (!it.isExternal && it.productId) {
        map.set(it.productId, (map.get(it.productId) || 0) + Number(it.qty || 0));
      }
    }
    return map;
  }, [cart]);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      setShowSuggestions(false);
      return;
    }

    if (showSuggestions && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestionIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
    }

    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const trimmed = search.trim();
      const lower = trimmed.toLowerCase();
      const exactMatch = products.find(
        (p) => p.barcode === trimmed || (p.productCode && p.productCode.toLowerCase() === lower)
      );
      if (exactMatch) {
        handleAddProductSafe(exactMatch);
        setSearch('');
        setShowSuggestions(false);
        return;
      }

      const candidate = suggestions[activeSuggestionIdx] || suggestions[0];
      if (candidate) {
        if (handleAddProductSafe(candidate)) {
          setSearch('');
          setShowSuggestions(false);
          setActiveSuggestionIdx(0);
        }
      }
    }
  };

  const totals = getTotals();
  const cashAccount = accounts.find((a) => a.type === 'cash') || accounts[0];

  const cashTenderedNum =
    cashTendered === '' ? totals.grandTotal : Math.max(0, Number(cashTendered || 0));
  const cashChange = Math.max(0, Number((cashTenderedNum - totals.grandTotal).toFixed(2)));

  const handleAddExternalSubmit = (e) => {
    e.preventDefault();
    const res = addExternalItem({
      name: extForm.name,
      purchaseCost: Number(extForm.purchaseCost),
      sellingPrice: Number(extForm.sellingPrice),
      qty: Number(extForm.qty || 1),
      externalAccountId: extForm.externalAccountId,
    });
    if (!res?.ok) {
      flashError(res?.message || 'Cannot add external item.');
      return;
    }
    setExtForm((prev) => ({ ...prev, name: '', purchaseCost: '', sellingPrice: '', qty: '1' }));
    setExtOpen(false);
    flashToast('External item added to bill');
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setError('');

    // Pre-validate stock limits locally before sending
    for (const it of cart) {
      if (!it.isExternal && it.stockQty !== undefined && Number(it.qty) > Number(it.stockQty)) {
        setError(`Insufficient stock for "${it.name}". Available: ${it.stockQty}.`);
        return;
      }
    }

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
      setBillOpen(false);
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
      setBillOpen(false);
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
      <div className="max-w-7xl mx-auto space-y-4 no-print pb-20">
        {/* Sticky Search, Categories & Current Bill Trigger Bar */}
        <div
          ref={searchBoxRef}
          className="sticky top-0 z-30 bg-white/95 backdrop-blur rounded-xl border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setShowSuggestions(true);
                  setActiveSuggestionIdx(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Start typing anywhere to search by name, shade/variant, code, brand, or barcode..."
                className="w-full pl-9 pr-8 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500 bg-white"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setShowSuggestions(false);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              {/* Live Stock-Aware Autocomplete Suggestions */}
              {showSuggestions && search.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-80 overflow-y-auto">
                  {suggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-500">
                      No matching products found for "{search}".
                    </div>
                  ) : (
                    suggestions.map((p, idx) => {
                      const outOfStock = Number(p.stockQty || 0) <= 0;
                      const inCart = cartQtyByProductId.get(p._id) || 0;
                      const isActive = idx === activeSuggestionIdx;
                      return (
                        <button
                          key={p._id}
                          type="button"
                          disabled={outOfStock}
                          onMouseEnter={() => setActiveSuggestionIdx(idx)}
                          onClick={() => {
                            if (handleAddProductSafe(p)) {
                              setSearch('');
                              setShowSuggestions(false);
                              setActiveSuggestionIdx(0);
                            }
                          }}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 border-b border-slate-100 last:border-b-0 transition ${
                            outOfStock
                              ? 'bg-slate-50 opacity-60 cursor-not-allowed'
                              : isActive
                              ? 'bg-pink-50 cursor-pointer'
                              : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <CosmeticsProductIcon product={p} className="h-10 w-10 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-semibold text-slate-900 truncate">
                                  {p.name}
                                </span>
                                {p.variant && (
                                  <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                                    {p.variant}
                                  </span>
                                )}
                                {p.productCode && (
                                  <span className="px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 text-[10px] font-mono font-bold">
                                    {p.productCode}
                                  </span>
                                )}
                                {inCart > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    In Bill: {inCart}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 truncate">
                                {[p.brand, p.category].filter(Boolean).join(' · ')}
                                {p.barcode ? ` · ${p.barcode}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-pink-700">
                              {formatPKR(p.sellingPrice, sym)}
                            </div>
                            <span
                              className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                outOfStock
                                  ? 'bg-rose-100 text-rose-700'
                                  : p.stockQty <= p.minStockAlert
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {outOfStock ? 'Out of Stock' : `Stock: ${p.stockQty}`}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="h-4 w-4" />
                External
              </button>

              {/* Compact Current Bill Button (stays cleanly inside search bar card) */}
              <button
                type="button"
                onClick={() => setBillOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap transition-colors"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Current Bill</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
                  {totals.totalItems}
                </span>
                {totals.grandTotal > 0 && (
                  <span className="hidden xl:inline text-xs font-semibold text-pink-100">
                    · {formatPKR(totals.grandTotal, sym)}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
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
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {scanToast}
          </div>
        )}

        {error && !billOpen && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Full-Width Product Grid (Sorted by Stock Availability) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {loading ? (
            <p className="col-span-full text-center text-slate-500 py-8 text-sm">
              Loading products...
            </p>
          ) : filteredProducts.length === 0 ? (
            <p className="col-span-full text-center text-slate-500 py-8 text-sm">
              No matching products found.
            </p>
          ) : (
            filteredProducts.map((p) => {
              const outOfStock = Number(p.stockQty || 0) <= 0;
              const inCartQty = cartQtyByProductId.get(p._id) || 0;
              return (
                <button
                  key={p._id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleAddProductSafe(p)}
                  className={`text-left bg-white rounded-xl border p-3.5 transition-all flex flex-col justify-between ${
                    outOfStock
                      ? 'border-slate-200 opacity-55 cursor-not-allowed'
                      : inCartQty > 0
                      ? 'border-pink-400 ring-1 ring-pink-200 hover:shadow-sm cursor-pointer'
                      : 'border-slate-200 hover:border-pink-400 hover:shadow-sm cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <CosmeticsProductIcon product={p} className="h-12 w-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                          {p.category}
                        </span>
                        {p.productCode && (
                          <span className="px-1.5 py-0.5 rounded bg-pink-50 text-pink-700 border border-pink-200 text-[10px] font-mono font-bold shrink-0">
                            {p.productCode}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-sm text-slate-900 line-clamp-2 mt-0.5 leading-snug">
                        {p.name}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                        {p.variant && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-bold truncate max-w-full">
                            {p.variant}
                          </span>
                        )}
                        {p.brand && (
                          <span className="text-[11px] text-slate-500 truncate">{p.brand}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                    <span className="font-bold text-sm text-pink-700">
                      {formatPKR(p.sellingPrice, sym)}
                    </span>
                    <div className="flex items-center gap-1">
                      {inCartQty > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-pink-600 text-white">
                          ×{inCartQty}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                          outOfStock
                            ? 'bg-rose-100 text-rose-700'
                            : p.stockQty <= p.minStockAlert
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {outOfStock ? 'Out' : `Qty: ${p.stockQty}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Floating Bottom-Center Current Bill Action Button (clear of mobile bottom nav & corner badges) */}
      {!billOpen && cart.length > 0 && (
        <div className="fixed bottom-[4.75rem] lg:bottom-5 left-1/2 -translate-x-1/2 z-30 no-print">
          <button
            type="button"
            onClick={() => setBillOpen(true)}
            className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-pink-600 hover:bg-pink-700 text-white font-bold text-sm shadow-xl ring-4 ring-pink-600/20 cursor-pointer transition-transform hover:scale-[1.02] whitespace-nowrap"
          >
            <ShoppingBag className="h-5 w-5" />
            <span>Open Current Bill ({totals.totalItems})</span>
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-xs">
              {formatPKR(totals.grandTotal, sym)}
            </span>
          </button>
        </div>
      )}

      {/* Current Bill Slide-Over Drawer (Only Shown When User Clicks Current Bill Button) */}
      {billOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 no-print">
          <div className="flex-1" onClick={() => setBillOpen(false)} />
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-pink-600" />
                Current Bill ({totals.totalItems})
              </h2>
              <div className="flex items-center gap-3">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear Cart
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBillOpen(false)}
                  aria-label="Close Current Bill"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              {/* Cart Items */}
              <div className="divide-y divide-slate-100">
                {cart.length === 0 ? (
                  <p className="text-center text-slate-400 text-sm py-10">
                    Your bill is empty. Close this drawer and click or search products to add items.
                  </p>
                ) : (
                  cart.map((it) => {
                    const lineTotal = Math.max(0, it.qty * it.sellingPrice - (it.itemDiscount || 0));
                    const atStockLimit =
                      !it.isExternal &&
                      it.stockQty !== undefined &&
                      Number(it.qty) >= Number(it.stockQty);
                    return (
                      <div key={it.cartKey} className="py-3 space-y-2">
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
                              {!it.isExternal && it.stockQty !== undefined
                                ? ` · Stock: ${it.stockQty}`
                                : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(it.cartKey)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-slate-300 rounded-lg">
                            <button
                              type="button"
                              onClick={() => updateQty(it.cartKey, it.qty - 1)}
                              className="p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min="1"
                              max={!it.isExternal ? it.stockQty : undefined}
                              value={it.qty}
                              onChange={(e) => {
                                const res = updateQty(it.cartKey, e.target.value);
                                if (!res?.ok && res?.message) flashError(res.message);
                              }}
                              className="w-11 text-center text-xs font-semibold focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={atStockLimit}
                              onClick={() => {
                                const res = updateQty(it.cartKey, it.qty + 1);
                                if (!res?.ok && res?.message) flashError(res.message);
                              }}
                              className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">Disc:</span>
                            <input
                              type="number"
                              min="0"
                              value={it.itemDiscount || ''}
                              onChange={(e) => {
                                const res = updateItemDiscount(it.cartKey, e.target.value);
                                if (!res?.ok && res?.message) flashError(res.message);
                              }}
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
                    max={totals.maxBillDiscount}
                    value={billDiscount || ''}
                    onChange={(e) => {
                      const res = setBillDiscount(e.target.value);
                      if (!res?.ok && res?.message) flashError(res.message);
                    }}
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
                              prev.map((row, i) =>
                                i === idx ? { ...row, amount: e.target.value } : row
                              )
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
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-white">
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={handleCheckout}
                className="w-full py-3 rounded-xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Processing Bill...'
                  : `Complete Sale & Print (${formatPKR(totals.grandTotal, sym)})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add External / Ad-Hoc Item Modal */}
      {extOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Add External / Ad-Hoc Item</h2>
                <p className="text-xs text-slate-500">
                  Item bought from nearby shop. Cost is auto-deducted from selected account.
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

            <form onSubmit={handleAddExternalSubmit} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={extForm.name}
                  onChange={(e) => setExtForm({ ...extForm, name: e.target.value })}
                  placeholder="e.g. Special Imported Eyeliner"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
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
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    min={extForm.purchaseCost || '0'}
                    step="0.01"
                    required
                    value={extForm.sellingPrice}
                    onChange={(e) => setExtForm({ ...extForm, sellingPrice: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Qty *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={extForm.qty}
                    onChange={(e) => setExtForm({ ...extForm, qty: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Purchase Paid From Account *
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
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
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

      {/* Thermal Receipt Modal */}
      {completedSale && (
        <ThermalReceiptModal sale={completedSale} onClose={() => setCompletedSale(null)} />
      )}

      {/* Camera Barcode Scanner Modal */}
      {cameraOpen && (
        <CameraScannerModal
          onDetected={(code) => {
            setCameraOpen(false);
            handleBarcodeMatch(code);
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </>
  );
}
