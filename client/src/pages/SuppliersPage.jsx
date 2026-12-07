import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Edit2,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const EMPTY_SUPPLIER_FORM = {
  name: '',
  companyName: '',
  phone: '',
  address: '',
  openingBalance: '0',
};

export function SuppliersPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol;

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create / Edit Supplier Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState(EMPTY_SUPPLIER_FORM);
  const [supplierSaving, setSupplierSaving] = useState(false);
  const [supplierFormError, setSupplierFormError] = useState('');

  // Stock-In Purchase Invoice Modal
  const [purchaseSupplier, setPurchaseSupplier] = useState(null);
  const [purchaseForm, setPurchaseForm] = useState({
    invoiceRef: '',
    paidAmount: '0',
    paymentAccountId: '',
    note: '',
    items: [{ productId: '', qty: '1', purchaseRate: '0' }],
  });
  const [purchaseError, setPurchaseError] = useState('');
  const [purchaseSaving, setPurchaseSaving] = useState(false);

  // Payment Modal
  const [paymentSupplier, setPaymentSupplier] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentAccountId: '',
    note: '',
  });
  const [paymentError, setPaymentError] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);

  // Ledger Statement Modal
  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [supRes, prodRes, accRes] = await Promise.all([
        api.get('/suppliers', { params: search.trim() ? { search: search.trim() } : {} }),
        api.get('/products'),
        api.get('/accounts'),
      ]);
      setSuppliers(supRes.data.suppliers || []);
      setProducts(prodRes.data.products || []);
      setAccounts(accRes.data.accounts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalPayables = suppliers.reduce((sum, s) => sum + Number(s.currentBalance || 0), 0);

  // --- Supplier Create/Edit ---
  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupplierForm(EMPTY_SUPPLIER_FORM);
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (s) => {
    setEditingSupplier(s);
    setSupplierForm({
      name: s.name || '',
      companyName: s.companyName || '',
      phone: s.phone || '',
      address: s.address || '',
      openingBalance: String(s.openingBalance ?? 0),
    });
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSupplierFormError('');
    setSupplierSaving(true);
    try {
      if (editingSupplier) {
        await api.put(`/suppliers/${editingSupplier._id}`, {
          name: supplierForm.name,
          companyName: supplierForm.companyName,
          phone: supplierForm.phone,
          address: supplierForm.address,
        });
      } else {
        await api.post('/suppliers', {
          ...supplierForm,
          openingBalance: Number(supplierForm.openingBalance || 0),
        });
      }
      setSupplierModalOpen(false);
      await loadData();
    } catch (err) {
      setSupplierFormError(err.response?.data?.message || 'Failed to save supplier.');
    } finally {
      setSupplierSaving(false);
    }
  };

  // --- Stock-In Purchase Invoice ---
  const openPurchaseModal = (supplier) => {
    const firstProd = products[0];
    setPurchaseSupplier(supplier);
    setPurchaseForm({
      invoiceRef: '',
      paidAmount: '0',
      paymentAccountId: accounts[0]?._id || '',
      note: '',
      items: [
        {
          productId: firstProd?._id || '',
          qty: '1',
          purchaseRate: String(firstProd?.purchaseRate ?? 0),
        },
      ],
    });
    setPurchaseError('');
  };

  const handlePurchaseItemChange = (index, field, value) => {
    setPurchaseForm((prev) => {
      const updated = prev.items.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'productId') {
          const prod = products.find((p) => p._id === value);
          return {
            ...item,
            productId: value,
            purchaseRate: prod ? String(prod.purchaseRate ?? 0) : item.purchaseRate,
          };
        }
        return { ...item, [field]: value };
      });
      return { ...prev, items: updated };
    });
  };

  const addPurchaseRow = () => {
    const firstProd = products[0];
    setPurchaseForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: firstProd?._id || '',
          qty: '1',
          purchaseRate: String(firstProd?.purchaseRate ?? 0),
        },
      ],
    }));
  };

  const removePurchaseRow = (index) => {
    setPurchaseForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  const purchaseTotal = purchaseForm.items.reduce(
    (sum, item) => sum + Number(item.qty || 0) * Number(item.purchaseRate || 0),
    0
  );
  const purchasePaid = Number(purchaseForm.paidAmount || 0);
  const purchaseCreditAdded = Math.max(0, purchaseTotal - purchasePaid);

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    setPurchaseError('');
    setPurchaseSaving(true);
    try {
      await api.post(`/suppliers/${purchaseSupplier._id}/purchase`, {
        invoiceRef: purchaseForm.invoiceRef,
        paidAmount: Number(purchaseForm.paidAmount || 0),
        paymentAccountId: Number(purchaseForm.paidAmount || 0) > 0 ? purchaseForm.paymentAccountId : null,
        note: purchaseForm.note,
        items: purchaseForm.items.map((it) => ({
          productId: it.productId,
          qty: Number(it.qty),
          purchaseRate: Number(it.purchaseRate),
        })),
      });
      setPurchaseSupplier(null);
      await loadData();
    } catch (err) {
      setPurchaseError(err.response?.data?.message || 'Failed to record stock-in purchase.');
    } finally {
      setPurchaseSaving(false);
    }
  };

  // --- Supplier Payment ---
  const openPaymentModal = (supplier) => {
    setPaymentSupplier(supplier);
    setPaymentForm({
      amount: supplier.currentBalance > 0 ? String(supplier.currentBalance) : '',
      paymentAccountId: accounts[0]?._id || '',
      note: '',
    });
    setPaymentError('');
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    setPaymentError('');
    setPaymentSaving(true);
    try {
      await api.post(`/suppliers/${paymentSupplier._id}/payment`, {
        amount: Number(paymentForm.amount),
        paymentAccountId: paymentForm.paymentAccountId,
        note: paymentForm.note,
      });
      setPaymentSupplier(null);
      await loadData();
    } catch (err) {
      setPaymentError(err.response?.data?.message || 'Failed to record payment.');
    } finally {
      setPaymentSaving(false);
    }
  };

  // --- Ledger Statement ---
  const openLedgerModal = async (supplier) => {
    setLedgerLoading(true);
    setLedgerData({ supplier, entries: [], openingBalance: 0, currentBalance: supplier.currentBalance });
    try {
      const { data } = await api.get(`/suppliers/${supplier._id}/ledger`);
      setLedgerData(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load supplier Khata.');
      setLedgerData(null);
    } finally {
      setLedgerLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Suppliers &amp; Wholesaler Khata</h1>
          <p className="text-sm text-slate-500">
            Manage wholesalers, record Stock-In purchase invoices, and track payable Udhaar balances.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateSupplier}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Supplier
        </button>
      </div>

      {/* Summary & Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Total Suppliers</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{suppliers.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">Total Payable (Udhaar)</p>
          <p className="text-2xl font-bold text-rose-600 mt-1">{formatPKR(totalPayables, sym)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center">
          <div className="relative w-full">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier, company, or phone..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Suppliers Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Address</th>
                <th className="px-4 py-3 font-semibold text-right">Payable Balance</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading suppliers...
                  </td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No suppliers found. Click &ldquo;Add Supplier&rdquo; to create your first wholesaler profile.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.name}</p>
                      {s.companyName && <p className="text-xs text-slate-500">{s.companyName}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.phone || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{s.address || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`font-bold ${
                          Number(s.currentBalance) > 0
                            ? 'text-rose-600'
                            : Number(s.currentBalance) < 0
                            ? 'text-emerald-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {formatPKR(s.currentBalance, sym)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openPurchaseModal(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-pink-50 border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-100 cursor-pointer"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        Stock-In
                      </button>
                      <button
                        type="button"
                        onClick={() => openPaymentModal(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => openLedgerModal(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Khata
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSupplier(s)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-5 space-y-4">
              {supplierFormError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {supplierFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supplier Name *
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shop / Company Name
                  </label>
                  <input
                    type="text"
                    value={supplierForm.companyName}
                    onChange={(e) => setSupplierForm({ ...supplierForm, companyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {!editingSupplier && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opening Payable Balance ({sym})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={supplierForm.openingBalance}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, openingBalance: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={supplierSaving}
                  className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {supplierSaving ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock-In Purchase Invoice Modal */}
      {purchaseSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h2 className="font-bold text-slate-900">
                  Stock-In Purchase Invoice — {purchaseSupplier.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Increments inventory stock, updates latest purchase rate, and adds unpaid credit to Khata.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPurchaseSupplier(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="p-5 space-y-4">
              {purchaseError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {purchaseError}
                </div>
              )}

              {products.length === 0 ? (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
                  Please add at least one product in Inventory before recording a Stock-In purchase invoice.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Supplier Invoice Ref #
                      </label>
                      <input
                        type="text"
                        value={purchaseForm.invoiceRef}
                        onChange={(e) =>
                          setPurchaseForm({ ...purchaseForm, invoiceRef: e.target.value })
                        }
                        placeholder="e.g. WH-2026-014"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                      <input
                        type="text"
                        value={purchaseForm.note}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, note: e.target.value })}
                        placeholder="Optional invoice notes"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  {/* Line items */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase text-slate-600">
                        Purchased Items
                      </label>
                      <button
                        type="button"
                        onClick={addPurchaseRow}
                        className="text-xs font-semibold text-pink-600 hover:text-pink-700 cursor-pointer"
                      >
                        + Add Item Row
                      </button>
                    </div>

                    {purchaseForm.items.map((item, idx) => {
                      const lineTotal = Number(item.qty || 0) * Number(item.purchaseRate || 0);
                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-lg border border-slate-200"
                        >
                          <div className="col-span-12 sm:col-span-5">
                            <select
                              required
                              value={item.productId}
                              onChange={(e) =>
                                handlePurchaseItemChange(idx, 'productId', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                            >
                              {products.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p.name} {p.variant ? `(${p.variant})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-4 sm:col-span-2">
                            <input
                              type="number"
                              min="1"
                              required
                              value={item.qty}
                              onChange={(e) => handlePurchaseItemChange(idx, 'qty', e.target.value)}
                              placeholder="Qty"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm"
                            />
                          </div>
                          <div className="col-span-4 sm:col-span-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              required
                              value={item.purchaseRate}
                              onChange={(e) =>
                                handlePurchaseItemChange(idx, 'purchaseRate', e.target.value)
                              }
                              placeholder="Rate"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-2 text-right text-xs font-semibold text-slate-800">
                            {formatPKR(lineTotal, sym)}
                          </div>
                          <div className="col-span-1 text-right">
                            {purchaseForm.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removePurchaseRow(idx)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Totals & Payment */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-slate-500">Total Bill Amount</p>
                      <p className="text-lg font-bold text-slate-900">
                        {formatPKR(purchaseTotal, sym)}
                      </p>
                      <p className="text-xs text-rose-600 mt-1">
                        Added to Khata: {formatPKR(purchaseCreditAdded, sym)}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Paid Now ({sym})
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={purchaseTotal}
                        step="0.01"
                        value={purchaseForm.paidAmount}
                        onChange={(e) =>
                          setPurchaseForm({ ...purchaseForm, paidAmount: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Account
                      </label>
                      <select
                        disabled={purchasePaid <= 0}
                        value={purchaseForm.paymentAccountId}
                        onChange={(e) =>
                          setPurchaseForm({ ...purchaseForm, paymentAccountId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
                      >
                        {accounts.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.name} ({formatPKR(a.currentBalance, sym)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPurchaseSupplier(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                {products.length > 0 && (
                  <button
                    type="submit"
                    disabled={purchaseSaving}
                    className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    {purchaseSaving ? 'Saving Invoice...' : 'Save Stock-In Invoice'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Payment Modal */}
      {paymentSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Pay Supplier — {paymentSupplier.name}</h2>
                <p className="text-xs text-slate-500">
                  Current Payable: {formatPKR(paymentSupplier.currentBalance, sym)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentSupplier(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 space-y-4">
              {paymentError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {paymentError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Amount ({sym}) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pay From Account *
                </label>
                <select
                  required
                  value={paymentForm.paymentAccountId}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentAccountId: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({formatPKR(a.currentBalance, sym)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={paymentForm.note}
                  onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })}
                  placeholder="e.g. Partial settlement via EasyPaisa"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentSupplier(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentSaving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {paymentSaving ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Khata Statement Modal */}
      {ledgerData && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900">
                  Supplier Khata Statement — {ledgerData.supplier?.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Remaining Payable Balance:{' '}
                  <strong className="text-rose-600">
                    {formatPKR(ledgerData.currentBalance, sym)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerData(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {ledgerLoading ? (
                <p className="text-center text-slate-500 py-8">Loading Khata statement...</p>
              ) : ledgerData.entries.length === 0 ? (
                <p className="text-center text-slate-500 py-8">
                  No purchases or payments recorded for this supplier yet.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Date</th>
                      <th className="px-3 py-2.5 font-semibold">Reference</th>
                      <th className="px-3 py-2.5 font-semibold">Details</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Purchase (+)</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Paid (-)</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ledgerData.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {new Date(entry.date).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                          {entry.reference}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-slate-800">{entry.description}</p>
                          {entry.note && <p className="text-xs text-slate-500">{entry.note}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-right text-rose-600 font-medium">
                          {entry.debit > 0 ? formatPKR(entry.debit, sym) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-600 font-medium">
                          {entry.credit > 0 ? formatPKR(entry.credit, sym) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                          {formatPKR(entry.runningBalance, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
