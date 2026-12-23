import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Clock,
  Edit2,
  History,
  Minus,
  Package,
  Plus,
  Search,
  Smartphone,
  TrendingUp,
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

const toDateKeyLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
    2,
    '0'
  )}`;

const formatDayLabel = (dateKey) => {
  const now = new Date();
  const todayKey = toDateKeyLocal(now);
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = toDateKeyLocal(yest);
  if (dateKey === todayKey) return 'Today (Aaj)';
  if (dateKey === yestKey) return 'Yesterday (Kal)';
  const [y, m, day] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export function AccountsShiftsPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol;

  const [tab, setTab] = useState('ledger');
  const [accounts, setAccounts] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Overall Admin Ledger State
  const [ledgerTransactions, setLedgerTransactions] = useState([]);
  const [dailySummary, setDailySummary] = useState([]);
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [ledgerSummary, setLedgerSummary] = useState({
    totalIn: 0,
    totalOut: 0,
    netFlow: 0,
    totalAccountBalance: 0,
    transactionCount: 0,
  });
  const [inventoryValuation, setInventoryValuation] = useState({
    totalProducts: 0,
    totalStockUnits: 0,
    totalPurchaseValue: 0,
    totalSaleValue: 0,
    expectedProfitValue: 0,
  });
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerFilters, setLedgerFilters] = useState({
    accountId: 'all',
    type: '',
    category: 'all',
    startDate: '',
    endDate: '',
    search: '',
  });
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [ledgerForm, setLedgerForm] = useState({
    accountId: '',
    type: 'IN',
    amount: '',
    note: '',
    date: '',
  });
  const [ledgerSaving, setLedgerSaving] = useState(false);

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

  const loadLedger = useCallback(async (filtersOverride) => {
    const f = filtersOverride || ledgerFilters;
    setLedgerLoading(true);
    try {
      const params = {};
      if (f.accountId && f.accountId !== 'all') params.accountId = f.accountId;
      if (f.type) params.type = f.type;
      if (f.category && f.category !== 'all') params.category = f.category;
      if (f.startDate) params.startDate = f.startDate;
      if (f.endDate) params.endDate = f.endDate;
      if (f.search && f.search.trim()) params.search = f.search.trim();

      const { data } = await api.get('/accounts/ledger', { params });
      setLedgerTransactions(data.transactions || []);
      setDailySummary(data.dailySummary || []);
      setLedgerSummary(
        data.summary || {
          totalIn: 0,
          totalOut: 0,
          netFlow: 0,
          totalAccountBalance: 0,
          transactionCount: 0,
        }
      );
      setInventoryValuation(
        data.inventoryValuation || {
          totalProducts: 0,
          totalStockUnits: 0,
          totalPurchaseValue: 0,
          totalSaleValue: 0,
          expectedProfitValue: 0,
        }
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load overall ledger.');
    } finally {
      setLedgerLoading(false);
    }
  }, [ledgerFilters]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accRes, curShiftRes, shiftHistRes] = await Promise.all([
        api.get('/accounts'),
        api.get('/shifts/current'),
        api.get('/shifts'),
      ]);
      const loadedAccounts = accRes.data.accounts || [];
      setAccounts(loadedAccounts);
      setCurrentShift(curShiftRes.data.shift || null);
      setShifts(shiftHistRes.data.shifts || []);
      if (loadedAccounts.length > 0) {
        const defaultAcc = loadedAccounts.find((a) => a.isActive && a.type === 'cash') || loadedAccounts[0];
        setLedgerForm((prev) => ({
          ...prev,
          accountId: prev.accountId || defaultAcc._id,
        }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load accounts & shifts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const openLedgerEntryModal = (defaultType = 'IN') => {
    const activeAcc = accounts.find((a) => a.isActive && a.type === 'cash') || accounts.find((a) => a.isActive) || accounts[0];
    setLedgerForm({
      accountId: activeAcc?._id || '',
      type: defaultType,
      amount: '',
      note: '',
      date: '',
    });
    setLedgerModalOpen(true);
  };

  const handleSaveLedgerEntry = async (e) => {
    e.preventDefault();
    setLedgerSaving(true);
    setError('');
    try {
      await api.post('/accounts/ledger/entry', {
        accountId: ledgerForm.accountId,
        type: ledgerForm.type,
        amount: Number(ledgerForm.amount),
        note: ledgerForm.note,
        date: ledgerForm.date || undefined,
      });
      setLedgerModalOpen(false);
      await Promise.all([loadData(), loadLedger()]);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save ledger entry.');
    } finally {
      setLedgerSaving(false);
    }
  };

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
      await Promise.all([loadData(), loadLedger()]);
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
            Overall Ledger, Accounts &amp; Shifts
          </h1>
          <p className="text-sm text-slate-500">
            View all shop transactions, add/deduct ledger entries with description, and monitor stock purchase &amp; sale values.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'ledger' && (
            <>
              <button
                type="button"
                onClick={() => openLedgerEntryModal('IN')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add (+) Amount
              </button>
              <button
                type="button"
                onClick={() => openLedgerEntryModal('OUT')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Minus className="h-4 w-4" />
                Deduct (-) Amount
              </button>
            </>
          )}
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
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
            tab === 'ledger'
              ? 'border-pink-600 text-pink-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Overall Ledger ({ledgerSummary.transactionCount})
        </button>
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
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
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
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

      {tab === 'ledger' ? (
        <div className="space-y-5">
          {/* Inventory Purchase & Sale Value + Cashflow Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-500">
                <span>Accounts Bal</span>
                <Wallet className="h-4 w-4 text-slate-500 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-slate-900 mt-1 truncate">
                {formatPKR(ledgerSummary.totalAccountBalance, sym)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">All active accounts</p>
            </div>

            <div className="bg-white rounded-xl border border-emerald-200 p-3 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-emerald-700">
                <span>Total IN (+)</span>
                <ArrowDownLeft className="h-4 w-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-emerald-700 mt-1 truncate">
                +{formatPKR(ledgerSummary.totalIn, sym)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Ledger credits</p>
            </div>

            <div className="bg-white rounded-xl border border-rose-200 p-3 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-rose-700">
                <span>Total OUT (-)</span>
                <ArrowUpRight className="h-4 w-4 text-rose-600 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-rose-600 mt-1 truncate">
                -{formatPKR(ledgerSummary.totalOut, sym)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Ledger debits</p>
            </div>

            <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-3 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-amber-800">
                <span>Purchase Value</span>
                <Package className="h-4 w-4 text-amber-700 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-amber-900 mt-1 truncate">
                {formatPKR(inventoryValuation.totalPurchaseValue, sym)}
              </p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                {inventoryValuation.totalProducts} SKUs · {inventoryValuation.totalStockUnits} pcs
              </p>
            </div>

            <div className="col-span-2 lg:col-span-1 bg-pink-50/70 rounded-xl border border-pink-200 p-3 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-pink-800">
                <span>Sale Value</span>
                <TrendingUp className="h-4 w-4 text-pink-700 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-pink-800 mt-1 truncate">
                {formatPKR(inventoryValuation.totalSaleValue, sym)}
              </p>
              <p className="text-[11px] text-pink-700 mt-0.5">
                Est. Profit: {formatPKR(inventoryValuation.expectedProfitValue, sym)}
              </p>
            </div>
          </div>

          {/* Day-Wise Summary (Today / Yesterday / Daily Breakdown) */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Day-Wise Summary (Aaj / Kal / Daily Sales &amp; Cashflow)
                </h2>
                <p className="text-xs text-slate-500">
                  Tap any day to filter detailed transactions for that date.
                </p>
              </div>
              {selectedDayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDayKey('')}
                  className="px-3 py-1.5 rounded-lg bg-pink-50 border border-pink-200 text-pink-700 text-xs font-semibold cursor-pointer"
                >
                  Showing {formatDayLabel(selectedDayKey)} · Show All Days
                </button>
              )}
            </div>

            {dailySummary.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                No day-wise transactions recorded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto pr-0.5">
                {dailySummary.map((day) => {
                  const isSelected = selectedDayKey === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedDayKey((prev) => (prev === day.date ? '' : day.date))}
                      className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-pink-50 border-pink-400 ring-2 ring-pink-200'
                          : 'bg-slate-50/70 border-slate-200 hover:border-pink-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900">
                          {formatDayLabel(day.date)}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {day.txCount} tx
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-[11px] font-semibold text-pink-700">Day Sales</span>
                        <span className="text-sm font-extrabold text-pink-700">
                          {formatPKR(day.salesTotal, sym)}
                        </span>
                      </div>
                      <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 grid grid-cols-2 gap-1 text-[11px]">
                        <span className="text-emerald-700 font-semibold">
                          +{formatPKR(day.totalIn, sym)}
                        </span>
                        <span className="text-rose-600 font-semibold text-right">
                          -{formatPKR(day.totalOut, sym)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ledger Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerFilters.search}
                onChange={(e) =>
                  setLedgerFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search description / invoice note..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <select
              value={ledgerFilters.accountId}
              onChange={(e) =>
                setLedgerFilters((prev) => ({ ...prev, accountId: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Accounts</option>
              {accounts.map((acc) => (
                <option key={acc._id} value={acc._id}>
                  {acc.name}
                </option>
              ))}
            </select>

            <select
              value={ledgerFilters.type}
              onChange={(e) =>
                setLedgerFilters((prev) => ({ ...prev, type: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Types (+ / -)</option>
              <option value="IN">IN (+ Credit)</option>
              <option value="OUT">OUT (- Debit)</option>
            </select>

            <select
              value={ledgerFilters.category}
              onChange={(e) =>
                setLedgerFilters((prev) => ({ ...prev, category: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              <option value="sale">Sale</option>
              <option value="manual_adjustment">Manual Ledger Entry</option>
              <option value="expense">Expense</option>
              <option value="supplier_payment">Supplier Payment</option>
              <option value="return_refund">Return Refund</option>
              <option value="external_purchase">External Purchase</option>
            </select>

            <div className="flex gap-1.5">
              <input
                type="date"
                value={ledgerFilters.startDate}
                onChange={(e) =>
                  setLedgerFilters((prev) => ({ ...prev, startDate: e.target.value }))
                }
                title="From Date"
                className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <input
                type="date"
                value={ledgerFilters.endDate}
                onChange={(e) =>
                  setLedgerFilters((prev) => ({ ...prev, endDate: e.target.value }))
                }
                title="To Date"
                className="w-1/2 px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
          </div>

          {/* Overall Ledger: Mobile Card List + Desktop Table */}
          {(() => {
            const visibleLedgerTx = selectedDayKey
              ? ledgerTransactions.filter((tx) => tx.dateKey === selectedDayKey)
              : ledgerTransactions;

            return (
              <>
                {/* Mobile Card View */}
                <div className="md:hidden space-y-2.5">
                  {ledgerLoading ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                      Loading overall ledger...
                    </div>
                  ) : visibleLedgerTx.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                      No ledger transactions found.
                    </div>
                  ) : (
                    visibleLedgerTx.map((tx) => (
                      <div
                        key={tx._id}
                        className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 break-words">
                              {tx.note || '—'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {new Date(tx.date).toLocaleString()}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-extrabold whitespace-nowrap shrink-0 ${
                              tx.type === 'IN' ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {tx.type === 'IN' ? '+' : '-'}
                            {formatPKR(tx.amount, sym)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                              {tx.accountId?.name || 'Account'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 capitalize font-medium">
                              {String(tx.category || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <span className="font-bold text-slate-800 whitespace-nowrap">
                            Bal: {formatPKR(tx.runningBalance, sym)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                          <th className="px-4 py-3 font-semibold">Account</th>
                          <th className="px-4 py-3 font-semibold">Category</th>
                          <th className="px-4 py-3 font-semibold">Description / Note</th>
                          <th className="px-4 py-3 font-semibold">By</th>
                          <th className="px-4 py-3 font-semibold text-right">IN (+)</th>
                          <th className="px-4 py-3 font-semibold text-right">OUT (-)</th>
                          <th className="px-4 py-3 font-semibold text-right">Running Bal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {ledgerLoading ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                              Loading overall ledger...
                            </td>
                          </tr>
                        ) : visibleLedgerTx.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                              No ledger transactions found. Record a sale or click <strong>Add (+) / Deduct (-) Amount</strong> above.
                            </td>
                          </tr>
                        ) : (
                          visibleLedgerTx.map((tx) => (
                            <tr key={tx._id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                                {new Date(tx.date).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                                {tx.accountId?.name || 'Account'}
                                <span className="ml-1 text-[10px] uppercase text-slate-400">
                                  ({tx.accountId?.type || ''})
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 capitalize whitespace-nowrap">
                                  {String(tx.category || '').replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-800 max-w-xs">
                                {tx.note || '—'}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                                {tx.createdBy?.name || '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                                {tx.type === 'IN' ? `+${formatPKR(tx.amount, sym)}` : '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-rose-600 whitespace-nowrap">
                                {tx.type === 'OUT' ? `-${formatPKR(tx.amount, sym)}` : '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                {formatPKR(tx.runningBalance, sym)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      ) : tab === 'accounts' ? (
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
      {/* Manual Overall Ledger Entry Modal (+ Add / - Deduct with Description) */}
      {ledgerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                {ledgerForm.type === 'IN'
                  ? 'Add (+) Amount to Ledger'
                  : 'Deduct (-) Amount from Ledger'}
              </h2>
              <button
                type="button"
                onClick={() => setLedgerModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLedgerEntry} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLedgerForm((prev) => ({ ...prev, type: 'IN' }))}
                  className={`py-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    ledgerForm.type === 'IN'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  + Add Amount (IN)
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerForm((prev) => ({ ...prev, type: 'OUT' }))}
                  className={`py-2.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    ledgerForm.type === 'OUT'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  - Deduct Amount (OUT)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Account *
                </label>
                <select
                  required
                  value={ledgerForm.accountId}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, accountId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="">Choose account...</option>
                  {accounts
                    .filter((a) => a.isActive)
                    .map((acc) => (
                      <option key={acc._id} value={acc._id}>
                        {acc.name} ({acc.type}) — Bal: {formatPKR(acc.currentBalance, sym)}
                      </option>
                    ))}
                </select>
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
                    value={ledgerForm.amount}
                    onChange={(e) => setLedgerForm({ ...ledgerForm, amount: e.target.value })}
                    placeholder="e.g. 5000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={ledgerForm.date}
                    onChange={(e) => setLedgerForm({ ...ledgerForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Note *
                </label>
                <textarea
                  rows={2}
                  required
                  value={ledgerForm.note}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, note: e.target.value })}
                  placeholder="e.g. Owner cash added / Cash taken for personal use / Extra shop capital..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLedgerModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={ledgerSaving}
                  className={`px-4 py-2 rounded-lg text-white text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                    ledgerForm.type === 'IN'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {ledgerSaving
                    ? 'Saving...'
                    : ledgerForm.type === 'IN'
                    ? 'Save Credit (+)'
                    : 'Save Debit (-)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
