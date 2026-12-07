import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Receipt, Trash2, X } from 'lucide-react';
import { api } from '../api/client.js';
import { db } from '../offline/db.js';
import { enqueueOfflineOperation } from '../offline/syncService.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const CATEGORY_LABELS = {
  daily_misc: 'Daily Petty / Misc',
  rent: 'Shop Rent',
  electricity: 'Electricity Bill',
  wifi: 'WiFi / Internet Bill',
  salary: 'Staff Salaries',
  maintenance: 'Maintenance',
};

const QUICK_PETTY_PRESETS = ['Tea & Refreshments', 'Shopping Bags', 'Cleaning Supplies', 'Delivery Rider'];

export function ExpensesPage() {
  const { user } = useAuthStore();
  const { settings } = useSettingsStore();
  const isAdmin = user?.role === 'admin';
  const sym = settings.currencySymbol;

  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ totalAmount: 0, fixedTotal: 0, variableTotal: 0 });
  const [accounts, setAccounts] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Admin filters
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    category: 'all',
    isFixed: 'all',
    accountId: 'all',
    addedBy: 'all',
  });

  // Form state (inline quick form for employee, modal for admin)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [form, setForm] = useState({
    title: '',
    category: 'daily_misc',
    amount: '',
    accountId: '',
    note: '',
    date: new Date().toISOString().slice(0, 10),
  });
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState({ type: '', text: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (isAdmin) {
        if (filters.startDate) params.startDate = filters.startDate;
        if (filters.endDate) params.endDate = filters.endDate;
        if (filters.category !== 'all') params.category = filters.category;
        if (filters.isFixed !== 'all') params.isFixed = filters.isFixed;
        if (filters.accountId !== 'all') params.accountId = filters.accountId;
        if (filters.addedBy !== 'all') params.addedBy = filters.addedBy;
      }

      const reqs = [api.get('/expenses', { params }), api.get('/accounts')];
      if (isAdmin) {
        reqs.push(api.get('/users'));
      }

      const [expRes, accRes, userRes] = await Promise.all(reqs);
      setExpenses(expRes.data.expenses || []);
      if (expRes.data.summary) setSummary(expRes.data.summary);
      const activeAccs = (accRes.data.accounts || []).filter((a) => a.isActive !== false);
      setAccounts(activeAccs);
      setForm((prev) => ({
        ...prev,
        accountId: prev.accountId || activeAccs[0]?._id || '',
      }));
      if (userRes) setUsers(userRes.data.users || []);
    } catch (err) {
      if (!err.response) {
        const accs = (await db.accounts.toArray()).filter((a) => a.isActive !== false);
        setAccounts(accs);
        setForm((prev) => ({ ...prev, accountId: prev.accountId || accs[0]?._id || '' }));
      } else {
        setError(err.response?.data?.message || 'Failed to load expenses.');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingExpense(null);
    setForm({
      title: '',
      category: 'daily_misc',
      amount: '',
      accountId: accounts[0]?._id || '',
      note: '',
      date: new Date().toISOString().slice(0, 10),
    });
    setFormMsg({ type: '', text: '' });
    setModalOpen(true);
  };

  const openEditModal = (exp) => {
    setEditingExpense(exp);
    setForm({
      title: exp.title,
      category: exp.category,
      amount: String(exp.amount),
      accountId: exp.accountId?._id || exp.accountId || '',
      note: exp.note || '',
      date: new Date(exp.date).toISOString().slice(0, 10),
    });
    setFormMsg({ type: '', text: '' });
    setModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormMsg({ type: '', text: '' });
    try {
      const payload = {
        title: form.title,
        category: isAdmin ? form.category : 'daily_misc',
        amount: Number(form.amount),
        accountId: form.accountId,
        note: form.note,
        date: form.date,
      };

      if (isAdmin && editingExpense) {
        await api.put(`/expenses/${editingExpense._id}`, payload);
        setModalOpen(false);
      } else if (!navigator.onLine) {
        await enqueueOfflineOperation({ type: 'expense', payload });
        if (isAdmin) {
          setModalOpen(false);
        } else {
          setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
          setFormMsg({
            type: 'success',
            text: 'Offline Mode: Daily petty expense queued locally and will auto-sync.',
          });
        }
        return;
      } else {
        await api.post('/expenses', payload);
        if (isAdmin) {
          setModalOpen(false);
        } else {
          setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
          setFormMsg({ type: 'success', text: 'Daily petty expense recorded.' });
        }
      }
      await loadData();
    } catch (err) {
      if (!err.response && !(isAdmin && editingExpense)) {
        await enqueueOfflineOperation({
          type: 'expense',
          payload: {
            title: form.title,
            category: isAdmin ? form.category : 'daily_misc',
            amount: Number(form.amount),
            accountId: form.accountId,
            note: form.note,
            date: form.date,
          },
        });
        setModalOpen(false);
        setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
        setFormMsg({
          type: 'success',
          text: 'Offline Mode: Expense queued locally and will auto-sync.',
        });
      } else {
        setFormMsg({
          type: 'error',
          text: err.response?.data?.message || 'Failed to save expense.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exp) => {
    if (!window.confirm(`Delete expense "${exp.title}" and restore ${formatPKR(exp.amount, sym)} to account?`)) {
      return;
    }
    try {
      await api.delete(`/expenses/${exp._id}`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete expense.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isAdmin ? 'Expense Management' : 'Daily Petty Expenses'}
          </h1>
          <p className="text-sm text-slate-500">
            {isAdmin
              ? 'Track daily petty costs and fixed monthly expenses (Rent, Electricity, WiFi, Salaries, Maintenance).'
              : 'Record day-to-day shop petty expenses (tea, bags, cleaning, delivery). Entries are logged for Owner review.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        )}
      </div>

      {/* Employee Quick Add Form */}
      {!isAdmin && (
        <form
          onSubmit={handleSaveExpense}
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Quick Presets:</span>
            {QUICK_PETTY_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, title: preset }))}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-pink-50 hover:text-pink-700 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          {formMsg.text && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                formMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {formMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Staff tea / carry bags"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount ({sym}) *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paid From *
              </label>
              <select
                required
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Note (Optional)
              </label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Details..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Adding...' : 'Add Petty Expense'}
            </button>
          </div>
        </form>
      )}

      {/* Admin Summary & Filters */}
      {isAdmin && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Total Expenses</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {formatPKR(summary.totalAmount, sym)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Daily Variable</p>
              <p className="text-2xl font-bold text-amber-700 mt-1">
                {formatPKR(summary.variableTotal, sym)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Fixed Monthly</p>
              <p className="text-2xl font-bold text-purple-700 mt-1">
                {formatPKR(summary.fixedTotal, sym)}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={filters.isFixed}
              onChange={(e) => setFilters({ ...filters, isFixed: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">Daily &amp; Fixed</option>
              <option value="false">Daily Variable Only</option>
              <option value="true">Fixed Monthly Only</option>
            </select>
            <select
              value={filters.accountId}
              onChange={(e) => setFilters({ ...filters, accountId: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Accounts</option>
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={filters.addedBy}
              onChange={(e) => setFilters({ ...filters, addedBy: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Expenses List */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <Receipt className="h-4 w-4 text-pink-600" />
          <h2 className="text-sm font-bold text-slate-900">
            {isAdmin ? 'Expense Ledger' : 'Your Submitted Petty Expenses'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Title &amp; Note</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Account</th>
                {isAdmin && <th className="px-4 py-3 font-semibold">Added By</th>}
                <th className="px-4 py-3 font-semibold text-right">Amount</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 5} className="px-4 py-8 text-center text-slate-500">
                    Loading expenses...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 5} className="px-4 py-8 text-center text-slate-500">
                    No expenses recorded.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(exp.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{exp.title}</p>
                      {exp.note && <p className="text-xs text-slate-500">{exp.note}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                          exp.isFixed
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {CATEGORY_LABELS[exp.category] || exp.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {exp.accountId?.name || '—'}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {exp.addedBy?.name || '—'}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-bold text-rose-600">
                      {formatPKR(exp.amount, sym)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Add / Edit Expense Modal */}
      {isAdmin && modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                {editingExpense ? 'Edit Expense' : 'Add Shop Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-5 space-y-4">
              {formMsg.text && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formMsg.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Monthly Shop Rent / Tea"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount ({sym}) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Account *
                  </label>
                  <select
                    required
                    value={form.accountId}
                    onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name} ({formatPKR(a.currentBalance, sym)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
