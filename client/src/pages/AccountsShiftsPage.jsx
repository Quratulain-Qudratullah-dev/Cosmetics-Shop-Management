import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Clock,
  Edit2,
  History,
  Plus,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const ACCOUNT_TYPE_ICON = {
  cash: Wallet,
  bank: Building2,
  wallet: Smartphone,
};

export function AccountsShiftsPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol;

  const [tab, setTab] = useState('accounts');
  const [accounts, setAccounts] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Account Create / Edit Modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [accountForm, setAccountForm] = useState({
    name: '',
    type: 'bank',
    accountNumber: '',
    initialBalance: '0',
    isActive: true,
  });
  const [accountSaving, setAccountSaving] = useState(false);

  // Manual Adjustment Modal
  const [adjustAccount, setAdjustAccount] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ type: 'IN', amount: '', note: '' });
  const [adjustSaving, setAdjustSaving] = useState(false);

  // Account Transactions History Modal
  const [txAccount, setTxAccount] = useState(null);
  const [txData, setTxData] = useState({ transactions: [], summary: { totalIn: 0, totalOut: 0 } });
  const [txLoading, setTxLoading] = useState(false);

  // Shift Open / Close forms
  const [openingCashInput, setOpeningCashInput] = useState('');
  const [actualCashInput, setActualCashInput] = useState('');
  const [shiftNoteInput, setShiftNoteInput] = useState('');
  const [shiftSubmitting, setShiftSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accRes, curShiftRes, shiftHistRes] = await Promise.all([
        api.get('/accounts'),
        api.get('/shifts/current'),
        api.get('/shifts'),
      ]);
      setAccounts(accRes.data.accounts || []);
      setCurrentShift(curShiftRes.data.shift || null);
      setShifts(shiftHistRes.data.shifts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load accounts & shifts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalLiquidity = accounts
    .filter((a) => a.isActive)
    .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0);

  // --- Account CRUD ---
  const openCreateAccount = () => {
    setEditingAccount(null);
    setAccountForm({
      name: '',
      type: 'bank',
      accountNumber: '',
      initialBalance: '0',
      isActive: true,
    });
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc) => {
    setEditingAccount(acc);
    setAccountForm({
      name: acc.name,
      type: acc.type,
      accountNumber: acc.accountNumber || '',
      initialBalance: '0',
      isActive: acc.isActive,
    });
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setAccountSaving(true);
    setError('');
    try {
      if (editingAccount) {
        await api.put(`/accounts/${editingAccount._id}`, {
          name: accountForm.name,
          type: accountForm.type,
          accountNumber: accountForm.accountNumber,
          isActive: accountForm.isActive,
        });
      } else {
        await api.post('/accounts', {
          name: accountForm.name,
          type: accountForm.type,
          accountNumber: accountForm.accountNumber,
          initialBalance: Number(accountForm.initialBalance || 0),
        });
      }
      setAccountModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save account.');
    } finally {
      setAccountSaving(false);
    }
  };

  // --- Manual Deposit / Withdrawal ---
  const openAdjustModal = (acc) => {
    setAdjustAccount(acc);
    setAdjustForm({ type: 'IN', amount: '', note: '' });
  };

  const handleSaveAdjustment = async (e) => {
    e.preventDefault();
    setAdjustSaving(true);
    setError('');
    try {
      await api.post(`/accounts/${adjustAccount._id}/adjustment`, {
        type: adjustForm.type,
        amount: Number(adjustForm.amount),
        note: adjustForm.note,
      });
      setAdjustAccount(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record adjustment.');
    } finally {
      setAdjustSaving(false);
    }
  };

  // --- Transactions History ---
  const openTxModal = async (acc) => {
    setTxAccount(acc);
    setTxLoading(true);
    try {
      const { data } = await api.get(`/accounts/${acc._id}/transactions`);
      setTxData({
        transactions: data.transactions || [],
        summary: data.summary || { totalIn: 0, totalOut: 0 },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load account transactions.');
      setTxAccount(null);
    } finally {
      setTxLoading(false);
    }
  };

  // --- Shift Open / Close ---
  const handleOpenShift = async (e) => {
    e.preventDefault();
    setShiftSubmitting(true);
    setError('');
    try {
      await api.post('/shifts/open', {
        openingCash: Number(openingCashInput || 0),
        note: shiftNoteInput,
      });
      setOpeningCashInput('');
      setShiftNoteInput('');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not open shift.');
    } finally {
      setShiftSubmitting(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    setShiftSubmitting(true);
    setError('');
    try {
      await api.post('/shifts/close', {
        actualCash: Number(actualCashInput),
        note: shiftNoteInput,
      });
      setActualCashInput('');
      setShiftNoteInput('');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not close shift.');
    } finally {
      setShiftSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Accounts, Wallets &amp; Shift Reconciliation
          </h1>
          <p className="text-sm text-slate-500">
            Track Shop Cash, Bank, EasyPaisa, and JazzCash balances alongside daily cash drawer shifts.
          </p>
        </div>
        {tab === 'accounts' && (
          <button
            type="button"
            onClick={openCreateAccount}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Account / Wallet
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            tab === 'accounts'
              ? 'border-pink-600 text-pink-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Shop Accounts &amp; Wallets ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('shifts')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            tab === 'shifts'
              ? 'border-pink-600 text-pink-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Daily Shifts &amp; Cash Drawer
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tab === 'accounts' ? (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">
                Total Expected Balance (All Active Accounts)
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {formatPKR(totalLiquidity, sym)}
              </p>
            </div>
          </div>

          {loading ? (
            <p className="text-center text-slate-500 py-8">Loading accounts...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((acc) => {
                const Icon = ACCOUNT_TYPE_ICON[acc.type] || Wallet;
                return (
                  <div
                    key={acc._id}
                    className={`bg-white rounded-xl border p-5 space-y-4 ${
                      acc.isActive ? 'border-slate-200' : 'border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-pink-50 text-pink-600 flex items-center justify-center">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="font-bold text-slate-900">
                            {acc.name}{' '}
                            {!acc.isActive && (
                              <span className="text-xs font-normal text-slate-500">(Inactive)</span>
                            )}
                          </h2>
                          <p className="text-xs text-slate-500 uppercase">
                            {acc.type}
                            {acc.accountNumber ? ` · ${acc.accountNumber}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditAccount(acc)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        title="Edit Account"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Current Expected Balance</p>
                      <p className="text-2xl font-bold text-slate-900">
                        {formatPKR(acc.currentBalance, sym)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-1.5 text-emerald-700">
                        <ArrowDownLeft className="h-4 w-4" />
                        <span>
                          Today IN: <strong>{formatPKR(acc.todayIn, sym)}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-rose-600">
                        <ArrowUpRight className="h-4 w-4" />
                        <span>
                          Today OUT: <strong>{formatPKR(acc.todayOut, sym)}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAdjustModal(acc)}
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Deposit / Withdraw
                      </button>
                      <button
                        type="button"
                        onClick={() => openTxModal(acc)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                        History
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Shift Panel */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            {currentShift ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                      <Clock className="h-3.5 w-3.5" />
                      Shift Open ({currentShift.date})
                    </span>
                    <span className="text-xs text-slate-500">
                      Opened by {currentShift.openedBy?.name} at{' '}
                      {new Date(currentShift.openedAt).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Opening Cash</span>
                      <span className="font-semibold">
                        {formatPKR(currentShift.openingCash, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>+ Cash Sales</span>
                      <span>{formatPKR(currentShift.liveBreakdown?.cashSales, sym)}</span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>- Cash Refunds</span>
                      <span>{formatPKR(currentShift.liveBreakdown?.cashRefunds, sym)}</span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>- Cash Expenses</span>
                      <span>{formatPKR(currentShift.liveBreakdown?.cashExpenses, sym)}</span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>- Cash External Purchases</span>
                      <span>
                        {formatPKR(currentShift.liveBreakdown?.cashExternalPurchases, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>- Cash Supplier Payments</span>
                      <span>
                        {formatPKR(currentShift.liveBreakdown?.cashSupplierPayments, sym)}
                      </span>
                    </div>
                    {Number(currentShift.liveBreakdown?.cashManualNet || 0) !== 0 && (
                      <div className="flex justify-between text-slate-700">
                        <span>Manual Cash Adjustments (Net)</span>
                        <span>{formatPKR(currentShift.liveBreakdown?.cashManualNet, sym)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold text-slate-900">
                      <span>Expected Cash in Drawer</span>
                      <span>{formatPKR(currentShift.liveExpectedCash, sym)}</span>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleCloseShift} className="space-y-4">
                  <h2 className="font-bold text-slate-900">Close Current Shift</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Actual Counted Cash in Drawer ({sym}) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={actualCashInput}
                      onChange={(e) => setActualCashInput(e.target.value)}
                      placeholder="Enter physical cash counted"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  {actualCashInput !== '' && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      {(() => {
                        const diff =
                          Number(actualCashInput) - Number(currentShift.liveExpectedCash || 0);
                        return (
                          <span
                            className={`font-semibold ${
                              diff === 0
                                ? 'text-emerald-700'
                                : diff < 0
                                ? 'text-rose-600'
                                : 'text-amber-700'
                            }`}
                          >
                            Variance Preview:{' '}
                            {diff === 0
                              ? 'Exact Match (Rs. 0)'
                              : diff < 0
                              ? `Short by ${formatPKR(Math.abs(diff), sym)}`
                              : `Excess by ${formatPKR(diff, sym)}`}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Closing Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={shiftNoteInput}
                      onChange={(e) => setShiftNoteInput(e.target.value)}
                      placeholder="Any remarks about cash variance..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={shiftSubmitting}
                    className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    {shiftSubmitting ? 'Closing Shift...' : 'Close & Reconcile Shift'}
                  </button>
                </form>
              </div>
            ) : (
              <form onSubmit={handleOpenShift} className="max-w-md space-y-4">
                <h2 className="font-bold text-slate-900">Open New Daily Shift</h2>
                <p className="text-xs text-slate-500">
                  No shift is currently open. Enter the opening cash placed in the drawer.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opening Cash ({sym}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={shiftNoteInput}
                    onChange={(e) => setShiftNoteInput(e.target.value)}
                    placeholder="Morning shift"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={shiftSubmitting}
                  className="px-5 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {shiftSubmitting ? 'Opening...' : 'Open Shift'}
                </button>
              </form>
            )}
          </div>

          {/* Shift History Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">Shift Reconciliation History</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Opened / Closed By</th>
                    <th className="px-4 py-3 font-semibold text-right">Opening</th>
                    <th className="px-4 py-3 font-semibold text-right">Expected</th>
                    <th className="px-4 py-3 font-semibold text-right">Actual</th>
                    <th className="px-4 py-3 font-semibold text-right">Variance</th>
                    <th className="px-4 py-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {shifts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No shifts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    shifts.map((s) => (
                      <tr key={s._id}>
                        <td className="px-4 py-3 font-medium text-slate-900">{s.date}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          Open: {s.openedBy?.name || '—'}
                          {s.closedBy ? ` · Close: ${s.closedBy.name}` : ''}
                        </td>
                        <td className="px-4 py-3 text-right">{formatPKR(s.openingCash, sym)}</td>
                        <td className="px-4 py-3 text-right">
                          {s.expectedCash !== null ? formatPKR(s.expectedCash, sym) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">
                          {s.actualCash !== null ? formatPKR(s.actualCash, sym) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {s.difference !== null ? (
                            <span
                              className={`font-bold ${
                                s.difference === 0
                                  ? 'text-emerald-600'
                                  : s.difference < 0
                                  ? 'text-rose-600'
                                  : 'text-amber-600'
                              }`}
                            >
                              {s.difference === 0
                                ? 'Exact'
                                : s.difference < 0
                                ? `Short ${formatPKR(Math.abs(s.difference), sym)}`
                                : `Excess ${formatPKR(s.difference, sym)}`}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              s.status === 'open'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Account Create/Edit Modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                {editingAccount ? 'Edit Account' : 'Add Shop Account / Wallet'}
              </h2>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  placeholder="e.g. Meezan Bank / SadaPay"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type *</label>
                  <select
                    value={accountForm.type}
                    onChange={(e) => setAccountForm({ ...accountForm, type: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank">Bank</option>
                    <option value="wallet">Mobile Wallet</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Account / Mobile #
                  </label>
                  <input
                    type="text"
                    value={accountForm.accountNumber}
                    onChange={(e) =>
                      setAccountForm({ ...accountForm, accountNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              {!editingAccount ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opening Balance ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={accountForm.initialBalance}
                    onChange={(e) =>
                      setAccountForm({ ...accountForm, initialBalance: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              ) : (
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={accountForm.isActive}
                    onChange={(e) => setAccountForm({ ...accountForm, isActive: e.target.checked })}
                  />
                  Active Account
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountSaving}
                  className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {accountSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Deposit / Withdrawal Modal */}
      {adjustAccount && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                Manual Adjustment — {adjustAccount.name}
              </h2>
              <button
                type="button"
                onClick={() => setAdjustAccount(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, type: 'IN' })}
                  className={`py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                    adjustForm.type === 'IN'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  Deposit (IN)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, type: 'OUT' })}
                  className={`py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                    adjustForm.type === 'OUT'
                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  Withdraw (OUT)
                </button>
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
                  value={adjustForm.amount}
                  onChange={(e) => setAdjustForm({ ...adjustForm, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={adjustForm.note}
                  onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
                  placeholder="Owner deposit / cash handover"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustAccount(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustSaving}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {adjustSaving ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Transactions History Modal */}
      {txAccount && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl border border-slate-200 max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900">
                  Transaction History — {txAccount.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Current Balance: <strong>{formatPKR(txAccount.currentBalance, sym)}</strong> ·
                  Total IN:{' '}
                  <strong className="text-emerald-700">
                    {formatPKR(txData.summary.totalIn, sym)}
                  </strong>{' '}
                  · Total OUT:{' '}
                  <strong className="text-rose-600">
                    {formatPKR(txData.summary.totalOut, sym)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxAccount(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {txLoading ? (
                <p className="text-center text-slate-500 py-8">Loading transactions...</p>
              ) : txData.transactions.length === 0 ? (
                <p className="text-center text-slate-500 py-8">No transactions recorded yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Date &amp; Time</th>
                      <th className="px-3 py-2 font-semibold">Category</th>
                      <th className="px-3 py-2 font-semibold">Note</th>
                      <th className="px-3 py-2 font-semibold">By</th>
                      <th className="px-3 py-2 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {txData.transactions.map((tx) => (
                      <tr key={tx._id}>
                        <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">
                          {new Date(tx.date).toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-xs capitalize text-slate-700">
                          {tx.category.replace('_', ' ')}
                        </td>
                        <td className="px-3 py-2 text-slate-800">{tx.note || '—'}</td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {tx.createdBy?.name || '—'}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            tx.type === 'IN' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {tx.type === 'IN' ? '+' : '-'}
                          {formatPKR(tx.amount, sym)}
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
