import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, Unlock } from 'lucide-react';
import { api } from '../api/client.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

export function ShiftEntryPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol;

  const [shift, setShift] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  const loadCurrentShift = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/shifts/current');
      setShift(data.shift || null);
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load shift status.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCurrentShift();
  }, [loadCurrentShift]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg({ type: '', text: '' });
    try {
      await api.post('/shifts/open', {
        openingCash: Number(amount),
        note,
      });
      setAmount('');
      setNote('');
      setStatusMsg({ type: 'success', text: 'Shift opened successfully.' });
      await loadCurrentShift();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Could not open shift.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg({ type: '', text: '' });
    try {
      const { data } = await api.post('/shifts/close', {
        actualCash: Number(amount),
        note,
      });
      setAmount('');
      setNote('');
      setStatusMsg({
        type: 'success',
        text: data.message || 'Shift closed and counted cash submitted.',
      });
      await loadCurrentShift();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.response?.data?.message || 'Could not close shift.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Opening &amp; Closing Shift Cash</h1>
        <p className="text-sm text-slate-500">
          Enter the opening cash in the drawer at shift start, and submit your physical cash count when closing.
        </p>
      </div>

      {statusMsg.text && (
        <div
          className={`p-3 rounded-lg border text-sm flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {statusMsg.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        {loading ? (
          <p className="text-sm text-slate-500 text-center py-6">Checking active shift...</p>
        ) : shift ? (
          <form onSubmit={handleCloseShift} className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                <Clock className="h-4 w-4" />
                Active Shift Open ({shift.date})
              </div>
              <p className="text-xs text-emerald-700">
                Opened by {shift.openedBy?.name} at {new Date(shift.openedAt).toLocaleTimeString()} ·
                Opening Cash: <strong>{formatPKR(shift.openingCash, sym)}</strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Actual Counted Cash in Drawer ({sym}) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Count physical cash notes & coins"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closing Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Handover notes for owner"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Lock className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Close Shift & Submit Cash Count'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOpenShift} className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-sm font-semibold text-slate-800">No Shift Currently Open</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Start today&apos;s shift by entering the opening cash inside the drawer.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Opening Cash in Drawer ({sym}) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Opening Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Morning counter float"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Unlock className="h-4 w-4" />
              {submitting ? 'Opening Shift...' : 'Open Shift'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
