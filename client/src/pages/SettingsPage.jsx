import { useEffect, useState } from 'react';
import { CheckCircle2, Printer, Save, Upload } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

export function SettingsPage() {
  const { settings, updateSettings } = useSettingsStore();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setStatus({ type: 'error', message: 'Logo file should be under 1MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, logoUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus({ type: '', message: '' });
    try {
      await updateSettings({
        shopName: form.shopName,
        logoUrl: form.logoUrl,
        address: form.address,
        phone: form.phone,
        receiptFooter: form.receiptFooter,
        printerWidth: form.printerWidth,
      });
      setStatus({ type: 'success', message: 'Shop & thermal receipt settings saved.' });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Form */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
        <h1 className="text-xl font-bold text-slate-900">Shop &amp; Thermal Receipt Settings</h1>
        <p className="text-sm text-slate-500 mt-1 mb-5">
          Configure your shop identity, monochrome receipt logo, and 58mm/80mm thermal paper width.
        </p>

        {status.message && (
          <div
            className={`mb-4 p-3 rounded-lg border text-sm flex items-center gap-2 ${
              status.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {status.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{status.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name *</label>
              <input
                type="text"
                required
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0300-1234567"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Shop #, Plaza, Main Market, City"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Shop Logo (URL or Upload high-contrast monochrome image)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://... or upload an image"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-4 w-4" />
                Upload
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Thermal Printer Paper Width
              </label>
              <select
                value={form.printerWidth}
                onChange={(e) => setForm({ ...form, printerWidth: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
              >
                <option value="80mm">80mm (Standard Wide Thermal)</option>
                <option value="58mm">58mm (Compact Portable Thermal)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Currency Display
              </label>
              <input
                type="text"
                disabled
                value={`${form.currencyCode || 'PKR'} (${form.currencySymbol || 'Rs.'})`}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Receipt Footer (Return / Exchange Policy)
            </label>
            <textarea
              rows={3}
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-pink-600 hover:bg-pink-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* Live Thermal Receipt Preview */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Printer className="h-4 w-4" />
            Live Receipt Preview ({form.printerWidth})
          </span>
        </div>

        <div
          className={`bg-white border border-dashed border-slate-400 p-4 font-mono text-[11px] leading-relaxed text-black shadow-inner ${
            form.printerWidth === '58mm' ? 'w-[220px]' : 'w-[290px]'
          }`}
        >
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            {form.logoUrl && (
              <img
                src={form.logoUrl}
                alt="Logo"
                className="h-12 mx-auto mb-1.5 object-contain grayscale contrast-200"
              />
            )}
            <p className="font-bold text-sm uppercase">{form.shopName || 'Shop Name'}</p>
            {form.address && <p>{form.address}</p>}
            {form.phone && <p>Tel: {form.phone}</p>}
          </div>

          <div className="flex justify-between text-[10px] mb-2">
            <span>Inv: #INV-0001</span>
            <span>Cashier: Staff</span>
          </div>

          <div className="border-y border-dashed border-black py-1.5 space-y-1">
            <div className="flex justify-between">
              <span>Matte Lipstick #120 x1</span>
              <span>{formatPKR(850, form.currencySymbol)}</span>
            </div>
            <div className="flex justify-between">
              <span>Vitamin C Serum x1</span>
              <span>{formatPKR(1650, form.currencySymbol)}</span>
            </div>
          </div>

          <div className="pt-1.5 space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
            <div className="flex justify-between font-bold text-xs">
              <span>GRAND TOTAL</span>
              <span>{formatPKR(2500, form.currencySymbol)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span>Payment: Cash</span>
              <span>Change: {formatPKR(0, form.currencySymbol)}</span>
            </div>
          </div>

          <p className="text-center text-[10px] whitespace-pre-wrap">
            {form.receiptFooter || 'Thank you for shopping with us!'}
          </p>
        </div>
      </div>
    </div>
  );
}
