import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  Edit2,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  TrendingDown,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { BarcodeLabelModal } from '../components/BarcodeLabelModal.jsx';
import { useAuthStore } from '../store/useAuthStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const CATEGORIES = ['Skincare', 'Makeup', 'Fragrances', 'Haircare', 'Accessories'];

const EMPTY_PRODUCT_FORM = {
  name: '',
  brand: '',
  category: 'Skincare',
  variant: '',
  barcode: '',
  productCode: '',
  purchaseRate: '',
  sellingPrice: '',
  stockQty: '0',
  minStockAlert: '5',
  expiryDate: '',
  defaultSupplierId: '',
};

export function ProductsPage() {
  const { user } = useAuthStore();
  const { settings } = useSettingsStore();
  const isAdmin = user?.role === 'admin';

  const [activeTab, setActiveTab] = useState('catalog');
  const [products, setProducts] = useState([]);
  const [alerts, setAlerts] = useState({ lowStock: [], slowMoving: [], expiringSoon: [] });
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [slowDays, setSlowDays] = useState(30);
  const [expiryDays, setExpiryDays] = useState(60);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);

  const [labelProduct, setLabelProduct] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (categoryFilter !== 'all') params.category = categoryFilter;

      const requests = [
        api.get('/products', { params }),
        api.get('/products/alerts', {
          params: isAdmin ? { slowDays, expiryDays } : {},
        }),
      ];

      if (isAdmin) {
        requests.push(api.get('/suppliers'));
      }

      const [prodRes, alertRes, supRes] = await Promise.all(requests);
      setProducts(prodRes.data.products || []);
      setAlerts({
        lowStock: alertRes.data.lowStock || [],
        slowMoving: alertRes.data.slowMoving || [],
        expiringSoon: alertRes.data.expiringSoon || [],
      });
      if (supRes) {
        setSuppliers(supRes.data.suppliers || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, isAdmin, slowDays, expiryDays]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_PRODUCT_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name || '',
      brand: product.brand || '',
      category: product.category || 'Skincare',
      variant: product.variant || '',
      barcode: product.barcode || '',
      productCode: product.productCode || '',
      purchaseRate: String(product.purchaseRate ?? ''),
      sellingPrice: String(product.sellingPrice ?? ''),
      stockQty: String(product.stockQty ?? 0),
      minStockAlert: String(product.minStockAlert ?? 5),
      expiryDate: product.expiryDate ? String(product.expiryDate).slice(0, 10) : '',
      defaultSupplierId: product.defaultSupplierId?._id || product.defaultSupplierId || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleGenerateBarcode = async () => {
    setGeneratingCode(true);
    try {
      const { data } = await api.post('/products/generate-barcode');
      setForm((prev) => ({ ...prev, barcode: data.barcode }));
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not generate barcode.');
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');

    const numPurchase = Number(form.purchaseRate);
    const numSelling = Number(form.sellingPrice);
    const numStock = Number(form.stockQty || 0);
    if (numSelling < numPurchase) {
      setFormError('Selling price cannot be less than purchase rate.');
      return;
    }
    if (numStock < 0) {
      setFormError('Stock quantity cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        brand: form.brand,
        category: form.category,
        variant: form.variant,
        barcode: form.barcode,
        productCode: form.productCode.trim(),
        autoGenerateBarcode: !form.barcode.trim(),
        purchaseRate: numPurchase,
        sellingPrice: numSelling,
        stockQty: numStock,
        minStockAlert: Number(form.minStockAlert || 5),
        expiryDate: form.expiryDate || null,
        defaultSupplierId: form.defaultSupplierId || null,
      };

      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (product) => {
    if (!window.confirm(`Archive "${product.name}" from active catalog?`)) return;
    try {
      await api.delete(`/products/${product._id}`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not archive product.');
    }
  };

  const displayedList =
    activeTab === 'lowStock'
      ? alerts.lowStock
      : activeTab === 'slowMoving'
      ? alerts.slowMoving
      : activeTab === 'expiringSoon'
      ? alerts.expiringSoon
      : products;

  return (
    <>
      <div className="max-w-6xl mx-auto space-y-5 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isAdmin ? 'Inventory & Cosmetics Catalog' : 'Shelf Stock & Restock Alerts'}
          </h1>
          <p className="text-sm text-slate-500">
            {isAdmin
              ? 'Manage products, variants, barcodes, stock levels, and inventory health alerts.'
              : 'Look up retail prices and monitor low-stock items for shelf restocking.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        )}
      </div>

      {/* Alert Summary Strip */}
      <div className={`grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-4' : 'sm:grid-cols-2'} gap-3`}>
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'catalog'
              ? 'bg-pink-50 border-pink-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Active SKUs</span>
            <Package className="h-4 w-4 text-pink-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{products.length}</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('lowStock')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'lowStock'
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 uppercase">Low Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-1">{alerts.lowStock.length}</p>
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('slowMoving')}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                activeTab === 'slowMoving'
                  ? 'bg-sky-50 border-sky-300'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-700 uppercase">
                  Slow Moving ({slowDays}d)
                </span>
                <TrendingDown className="h-4 w-4 text-sky-600" />
              </div>
              <p className="text-2xl font-bold text-sky-700 mt-1">{alerts.slowMoving.length}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('expiringSoon')}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                activeTab === 'expiringSoon'
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-700 uppercase">
                  Expiring ({expiryDays}d)
                </span>
                <CalendarClock className="h-4 w-4 text-rose-600" />
              </div>
              <p className="text-2xl font-bold text-rose-700 mt-1">{alerts.expiringSoon.length}</p>
            </button>
          </>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        {activeTab === 'catalog' && (
          <>
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, brand, custom code, shade/variant, or barcode..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </>
        )}

        {activeTab === 'lowStock' && (
          <p className="text-sm text-amber-800 font-medium">
            Showing items where current stock quantity is at or below minimum alert level.
          </p>
        )}

        {isAdmin && activeTab === 'slowMoving' && (
          <div className="flex items-center gap-3 w-full justify-between">
            <p className="text-sm text-slate-600">
              Items in stock with no sales in the selected window:
            </p>
            <select
              value={slowDays}
              onChange={(e) => setSlowDays(Number(e.target.value))}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value={30}>Last 30 Days</option>
              <option value={60}>Last 60 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>
          </div>
        )}

        {isAdmin && activeTab === 'expiringSoon' && (
          <div className="flex items-center gap-3 w-full justify-between">
            <p className="text-sm text-slate-600">
              Products with optional expiry date within the selected window (or already expired):
            </p>
            <select
              value={expiryDays}
              onChange={(e) => setExpiryDays(Number(e.target.value))}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value={30}>Next 30 Days</option>
              <option value={60}>Next 60 Days</option>
            </select>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Products Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Barcode / Code</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-right">Purchase Rate</th>}
                <th className="px-4 py-3 font-semibold text-right">Selling Price</th>
                <th className="px-4 py-3 font-semibold text-center">Stock / Alert</th>
                {isAdmin && <th className="px-4 py-3 font-semibold">Expiry</th>}
                {isAdmin && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 5} className="px-4 py-8 text-center text-slate-500">
                    Loading products...
                  </td>
                </tr>
              ) : displayedList.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 5} className="px-4 py-8 text-center text-slate-500">
                    No matching products found.
                  </td>
                </tr>
              ) : (
                displayedList.map((p) => {
                  const isLow = Number(p.stockQty) <= Number(p.minStockAlert);
                  const daysLeft = p.daysUntilExpiry;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {[p.brand, p.variant].filter(Boolean).join(' · ') || 'Standard'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                          {p.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        <div>{p.barcode}</div>
                        {p.productCode && (
                          <span className="mt-0.5 inline-block rounded bg-pink-50 px-1.5 py-0.5 text-[11px] font-semibold text-pink-700 border border-pink-200">
                            Code: {p.productCode}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right font-medium text-slate-700">
                          {formatPKR(p.purchaseRate, settings.currencySymbol)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatPKR(p.sellingPrice, settings.currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isLow
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {p.stockQty} / {p.minStockAlert}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-xs">
                          {p.expiryDate ? (
                            <span
                              className={
                                daysLeft !== undefined && daysLeft <= 0
                                  ? 'text-rose-700 font-bold'
                                  : daysLeft !== undefined && daysLeft <= 60
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-600'
                              }
                            >
                              {new Date(p.expiryDate).toLocaleDateString()}
                              {daysLeft !== undefined &&
                                (daysLeft <= 0 ? ' (Expired)' : ` (${daysLeft}d)`)}
                            </span>
                          ) : (
                            <span className="text-slate-400">N/A</span>
                          )}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setLabelProduct(p)}
                            title="Print Barcode Labels"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Label
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(p)}
                            title="Archive Product"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal (Admin Only) */}
      {isAdmin && modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="font-bold text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add New Cosmetics Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Velvet Matte Lipstick"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="e.g. Maybelline / Rivaj"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Variant / Shade / Size (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.variant}
                    onChange={(e) => setForm({ ...form, variant: e.target.value })}
                    placeholder="e.g. Shade 120 / 50ml"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Product Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.productCode}
                    onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                    placeholder="e.g. LIP-01, C105 (Optional)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Barcode / SKU (Scan existing or Auto-Generate)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.barcode}
                      onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                      placeholder="Auto-generate on save"
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                    />
                    <button
                      type="button"
                      disabled={generatingCode}
                      onClick={handleGenerateBarcode}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${generatingCode ? 'animate-spin' : ''}`} />
                      Auto
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Purchase Rate ({settings.currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.purchaseRate}
                    onChange={(e) => setForm({ ...form, purchaseRate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price ({settings.currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stock Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.stockQty}
                    onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Min Stock Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.minStockAlert}
                    onChange={(e) => setForm({ ...form, minStockAlert: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Supplier (Optional)
                  </label>
                  <select
                    value={form.defaultSupplierId}
                    onChange={(e) => setForm({ ...form, defaultSupplierId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">None</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} {s.companyName ? `(${s.companyName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* Printable Barcode Sticker Modal */}
      {labelProduct && (
        <BarcodeLabelModal product={labelProduct} onClose={() => setLabelProduct(null)} />
      )}
    </>
  );
}
