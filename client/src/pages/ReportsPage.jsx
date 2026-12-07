import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { api } from '../api/client.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

const REPORT_TABS = [
  { id: 'profit-loss', label: 'Sales & P&L' },
  { id: 'cash-flow', label: 'Account Cash Flow' },
  { id: 'products', label: 'Product & Category Sales' },
  { id: 'employees', label: 'Employee Sales' },
  { id: 'inventory', label: 'Inventory Health' },
  { id: 'returns', label: 'Returns & Suppliers' },
];

export function ReportsPage() {
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol || 'Rs.';

  const [activeTab, setActiveTab] = useState('profit-loss');
  const [preset, setPreset] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [includeFixedExpenses, setIncludeFixedExpenses] = useState(true);
  const [slowDays, setSlowDays] = useState(30);
  const [expiryDays, setExpiryDays] = useState(60);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        preset,
        includeFixedExpenses: String(includeFixedExpenses),
        slowDays,
        expiryDays,
      };
      if (preset === 'custom') {
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
      }
      const { data } = await api.get('/reports/profit-loss', { params });
      setReport(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load financial reports.');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate, includeFixedExpenses, slowDays, expiryDays]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleCsvDownload = async (reportKey) => {
    setExporting(true);
    try {
      const params = {
        report: reportKey,
        format: 'csv',
        preset,
        includeFixedExpenses: String(includeFixedExpenses),
        slowDays,
        expiryDays,
      };
      if (preset === 'custom') {
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
      }

      const response = await api.get('/reports/export', {
        params,
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cosmetics-shop-${reportKey}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handlePdfDownload = () => {
    if (!report) return;
    const doc = new jsPDF();
    const s = report.summary;
    const rangeLabel = `${new Date(report.range.start).toLocaleDateString()} to ${new Date(
      report.range.end
    ).toLocaleDateString()}`;

    doc.setFontSize(16);
    doc.text(`${settings.shopName} — Financial Report`, 14, 16);
    doc.setFontSize(10);
    doc.text(`Period: ${rangeLabel} | Fixed Expenses Included: ${includeFixedExpenses ? 'Yes' : 'No'}`, 14, 23);

    if (activeTab === 'profit-loss') {
      autoTable(doc, {
        startY: 29,
        head: [['P&L Metric', 'Amount']],
        body: [
          ['Bills Count / Returns Count', `${s.billCount} / ${s.returnCount}`],
          ['Gross Sales', formatPKR(s.grossSales, sym)],
          ['Returns Deducted', formatPKR(s.returnedAmount, sym)],
          ['Exchange Replacement Sales', formatPKR(s.exchangeSalesAmount, sym)],
          ['Net Sales', formatPKR(s.netSales, sym)],
          ['Cash Sales (Net)', formatPKR(s.cashSales, sym)],
          ['Online Sales (Net)', formatPKR(s.onlineSales, sym)],
          ['Cost of Goods Sold (COGS)', formatPKR(s.cogs, sym)],
          ['Gross Profit', formatPKR(s.grossProfit, sym)],
          ['Daily Variable Expenses', formatPKR(s.variableExpenses, sym)],
          ['Fixed Monthly Expenses', formatPKR(s.fixedExpenses, sym)],
          ['Expenses Deducted', formatPKR(s.totalExpenses, sym)],
          ['NET PROFIT', formatPKR(s.netProfit, sym)],
        ],
      });
    } else if (activeTab === 'cash-flow') {
      autoTable(doc, {
        startY: 29,
        head: [['Account', 'Type', 'Opening', 'IN', 'OUT', 'Closing']],
        body: report.accountCashFlow.map((a) => [
          a.name,
          a.type,
          formatPKR(a.openingBalance, sym),
          formatPKR(a.totalIn, sym),
          formatPKR(a.totalOut, sym),
          formatPKR(a.closingBalance, sym),
        ]),
      });
    } else if (activeTab === 'products') {
      autoTable(doc, {
        startY: 29,
        head: [['Product', 'Category', 'Qty Sold', 'Revenue', 'COGS', 'Profit']],
        body: report.productSales.map((p) => [
          p.name,
          p.category,
          p.qtySold,
          formatPKR(p.revenue, sym),
          formatPKR(p.cogs, sym),
          formatPKR(p.profit, sym),
        ]),
      });
    } else if (activeTab === 'employees') {
      autoTable(doc, {
        startY: 29,
        head: [['Employee', 'Bills', 'Total Sales', 'Average Bill']],
        body: report.employeeSales.map((e) => [
          e.name,
          e.billCount,
          formatPKR(e.totalSales, sym),
          formatPKR(e.averageBill, sym),
        ]),
      });
    } else if (activeTab === 'inventory') {
      autoTable(doc, {
        startY: 29,
        head: [['Low-Stock Product', 'Barcode', 'Stock', 'Min Alert', 'Purchase Rate']],
        body: report.inventoryHealth.lowStock.map((p) => [
          p.name,
          p.barcode,
          p.stockQty,
          p.minStockAlert,
          formatPKR(p.purchaseRate, sym),
        ]),
      });
    } else {
      autoTable(doc, {
        startY: 29,
        head: [['Supplier', 'Company', 'Phone', 'Payable Balance']],
        body: report.supplierPayables.map((sup) => [
          sup.name,
          sup.companyName || '-',
          sup.phone || '-',
          formatPKR(sup.currentBalance, sym),
        ]),
      });
    }

    doc.save(`cosmetics-shop-${activeTab}-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const s = report?.summary;

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Financial Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-500">
            Sales, Profit &amp; Loss, Account Cash Flow, Employee &amp; Product performance, and Inventory Health.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!report || exporting}
            onClick={() =>
              handleCsvDownload(
                activeTab === 'inventory'
                  ? 'low-stock'
                  : activeTab === 'returns'
                  ? 'returns'
                  : activeTab
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export CSV / Excel
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={handlePdfDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Period Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today', label: 'Daily (Today)' },
            { id: 'weekly', label: 'Weekly (7 Days)' },
            { id: 'monthly', label: 'Monthly (This Month)' },
            { id: 'custom', label: 'Custom Range' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                preset === p.id
                  ? 'bg-pink-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}

          {preset === 'custom' && (
            <div className="flex items-center gap-2 ml-1">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={includeFixedExpenses}
            onChange={(e) => setIncludeFixedExpenses(e.target.checked)}
          />
          Include Monthly Fixed Expenses (Rent, Bills, WiFi, Salaries)
        </label>
      </div>

      {/* Report Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'border-pink-600 text-pink-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          Generating financial report...
        </div>
      ) : (
        <>
          {/* TAB 1: Sales & P&L */}
          {activeTab === 'profit-loss' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Net Sales</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {formatPKR(s.netSales, sym)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Cash: {formatPKR(s.cashSales, sym)} &middot; Online: {formatPKR(s.onlineSales, sym)}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">COGS</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {formatPKR(s.cogs, sym)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    External Profit: {formatPKR(s.externalProfit, sym)}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Gross Profit</p>
                  <p className="text-2xl font-bold text-emerald-700 mt-1">
                    {formatPKR(s.grossProfit, sym)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Expenses: {formatPKR(s.totalExpenses, sym)}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-pink-200 bg-pink-50/30 p-4">
                  <p className="text-xs font-semibold uppercase text-pink-700">Net Profit</p>
                  <p
                    className={`text-2xl font-bold mt-1 ${
                      s.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatPKR(s.netProfit, sym)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {s.includeFixedExpenses ? 'Includes Fixed Expenses' : 'Excludes Fixed Expenses'}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Profit &amp; Loss Line Item</th>
                      <th className="px-4 py-3 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="px-4 py-2.5">Gross Sales ({s.billCount} active invoices)</td>
                      <td className="px-4 py-2.5 text-right font-medium">{formatPKR(s.grossSales, sym)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-rose-600">Less: Returns &amp; Refunds ({s.returnCount})</td>
                      <td className="px-4 py-2.5 text-right text-rose-600">-{formatPKR(s.returnedAmount, sym)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-emerald-700">Add: Exchange Replacement Sales</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700">+{formatPKR(s.exchangeSalesAmount, sym)}</td>
                    </tr>
                    <tr className="bg-slate-50 font-bold">
                      <td className="px-4 py-2.5">Net Sales Revenue</td>
                      <td className="px-4 py-2.5 text-right">{formatPKR(s.netSales, sym)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-rose-600">Less: Cost of Goods Sold (Historical Snapshot)</td>
                      <td className="px-4 py-2.5 text-right text-rose-600">-{formatPKR(s.cogs, sym)}</td>
                    </tr>
                    <tr className="bg-emerald-50/40 font-bold">
                      <td className="px-4 py-2.5 text-emerald-800">Gross Profit</td>
                      <td className="px-4 py-2.5 text-right text-emerald-800">{formatPKR(s.grossProfit, sym)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5">Daily Variable Expenses</td>
                      <td className="px-4 py-2.5 text-right text-rose-600">-{formatPKR(s.variableExpenses, sym)}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5">
                        Fixed Monthly Expenses {!s.includeFixedExpenses && '(Excluded by toggle)'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        {s.includeFixedExpenses ? `-${formatPKR(s.fixedExpenses, sym)}` : formatPKR(0, sym)}
                      </td>
                    </tr>
                    <tr className="bg-pink-50/60 font-bold text-base">
                      <td className="px-4 py-3 text-slate-900">Net Profit</td>
                      <td
                        className={`px-4 py-3 text-right ${
                          s.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatPKR(s.netProfit, sym)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: Account Cash Flow */}
          {activeTab === 'cash-flow' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Account</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold text-right">Opening Balance</th>
                      <th className="px-4 py-3 font-semibold text-right">Total IN</th>
                      <th className="px-4 py-3 font-semibold text-right">Total OUT</th>
                      <th className="px-4 py-3 font-semibold text-right">Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.accountCashFlow.map((a) => (
                      <tr key={a.accountId}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{a.name}</td>
                        <td className="px-4 py-3 uppercase text-xs text-slate-500">{a.type}</td>
                        <td className="px-4 py-3 text-right">{formatPKR(a.openingBalance, sym)}</td>
                        <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                          +{formatPKR(a.totalIn, sym)}
                        </td>
                        <td className="px-4 py-3 text-right text-rose-600 font-medium">
                          -{formatPKR(a.totalOut, sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatPKR(a.closingBalance, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Product & Category Sales */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-bold text-sm text-slate-900">Category-wise Sales</h2>
                  <button
                    type="button"
                    onClick={() => handleCsvDownload('categories')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:underline cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5 text-right">Qty Sold</th>
                      <th className="px-4 py-2.5 text-right">Revenue</th>
                      <th className="px-4 py-2.5 text-right">COGS</th>
                      <th className="px-4 py-2.5 text-right">Gross Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.categorySales.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                          No sales in this period.
                        </td>
                      </tr>
                    ) : (
                      report.categorySales.map((c) => (
                        <tr key={c.category}>
                          <td className="px-4 py-2.5 font-semibold">{c.category}</td>
                          <td className="px-4 py-2.5 text-right">{c.qtySold}</td>
                          <td className="px-4 py-2.5 text-right">{formatPKR(c.revenue, sym)}</td>
                          <td className="px-4 py-2.5 text-right">{formatPKR(c.cogs, sym)}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {formatPKR(c.profit, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200">
                  <h2 className="font-bold text-sm text-slate-900">Product-wise Sales</h2>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5 text-right">Qty Sold</th>
                      <th className="px-4 py-2.5 text-right">Revenue</th>
                      <th className="px-4 py-2.5 text-right">COGS</th>
                      <th className="px-4 py-2.5 text-right">Gross Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.productSales.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          No product sales in this period.
                        </td>
                      </tr>
                    ) : (
                      report.productSales.map((p) => (
                        <tr key={p.key}>
                          <td className="px-4 py-2.5 font-semibold">{p.name}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">{p.category}</td>
                          <td className="px-4 py-2.5 text-right">{p.qtySold}</td>
                          <td className="px-4 py-2.5 text-right">{formatPKR(p.revenue, sym)}</td>
                          <td className="px-4 py-2.5 text-right">{formatPKR(p.cogs, sym)}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {formatPKR(p.profit, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Employee Sales */}
          {activeTab === 'employees' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Cashier / Staff</th>
                    <th className="px-4 py-3 font-semibold text-right">Bills Processed</th>
                    <th className="px-4 py-3 font-semibold text-right">Total Sales</th>
                    <th className="px-4 py-3 font-semibold text-right">Average Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.employeeSales.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                        No sales processed in this date range.
                      </td>
                    </tr>
                  ) : (
                    report.employeeSales.map((e) => (
                      <tr key={e.employeeId}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{e.name}</td>
                        <td className="px-4 py-3 text-right">{e.billCount}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatPKR(e.totalSales, sym)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {formatPKR(e.averageBill, sym)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 5: Inventory Health */}
          {activeTab === 'inventory' && (
            <div className="space-y-5">
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-4 items-center justify-between">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-600">Slow-Moving Window:</span>
                  <select
                    value={slowDays}
                    onChange={(e) => setSlowDays(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                  >
                    <option value={30}>30 Days</option>
                    <option value={60}>60 Days</option>
                    <option value={90}>90 Days</option>
                  </select>
                  <span className="font-semibold text-slate-600 ml-2">Expiry Window:</span>
                  <select
                    value={expiryDays}
                    onChange={(e) => setExpiryDays(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                  >
                    <option value={30}>30 Days</option>
                    <option value={60}>60 Days</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCsvDownload('slow-moving')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    CSV Slow-Moving
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCsvDownload('expiring-soon')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    CSV Expiring
                  </button>
                </div>
              </div>

              {[
                {
                  title: `Low Stock (${report.inventoryHealth.lowStock.length})`,
                  rows: report.inventoryHealth.lowStock,
                  extraLabel: 'Min Alert',
                  getExtra: (p) => p.minStockAlert,
                },
                {
                  title: `Slow-Moving / Dead Stock (${slowDays}d: ${report.inventoryHealth.slowMoving.length})`,
                  rows: report.inventoryHealth.slowMoving,
                  extraLabel: 'Last Sold',
                  getExtra: (p) =>
                    p.lastSoldAt ? new Date(p.lastSoldAt).toLocaleDateString() : 'Never',
                },
                {
                  title: `Expiring Soon (${expiryDays}d: ${report.inventoryHealth.expiringSoon.length})`,
                  rows: report.inventoryHealth.expiringSoon,
                  extraLabel: 'Days Left',
                  getExtra: (p) => (p.daysUntilExpiry <= 0 ? 'Expired' : `${p.daysUntilExpiry}d`),
                },
              ].map((section) => (
                <div
                  key={section.title}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
                    {section.title}
                  </div>
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Product</th>
                        <th className="px-4 py-2">Barcode</th>
                        <th className="px-4 py-2 text-right">Stock Qty</th>
                        <th className="px-4 py-2 text-right">{section.extraLabel}</th>
                        <th className="px-4 py-2 text-right">Purchase Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {section.rows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-4 text-center text-slate-400 text-xs">
                            None flagged.
                          </td>
                        </tr>
                      ) : (
                        section.rows.map((p) => (
                          <tr key={p._id}>
                            <td className="px-4 py-2 font-medium">{p.name}</td>
                            <td className="px-4 py-2 font-mono text-xs">{p.barcode}</td>
                            <td className="px-4 py-2 text-right font-bold">{p.stockQty}</td>
                            <td className="px-4 py-2 text-right text-xs">{section.getExtra(p)}</td>
                            <td className="px-4 py-2 text-right">{formatPKR(p.purchaseRate, sym)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {/* TAB 6: Returns & Supplier Payables */}
          {activeTab === 'returns' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-bold text-sm text-slate-900">
                    Supplier Payable Summary ({report.supplierPayables.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleCsvDownload('suppliers')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:underline cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Supplier</th>
                      <th className="px-4 py-2.5">Company</th>
                      <th className="px-4 py-2.5">Phone</th>
                      <th className="px-4 py-2.5 text-right">Current Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.supplierPayables.map((sup) => (
                      <tr key={sup._id}>
                        <td className="px-4 py-2.5 font-semibold">{sup.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">{sup.companyName || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-600">{sup.phone || '—'}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-rose-600">
                          {formatPKR(sup.currentBalance, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-bold text-sm text-slate-900">
                    Returns &amp; Exchanges Log ({report.returnsLog.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleCsvDownload('returns')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:underline cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Return #</th>
                      <th className="px-4 py-2.5">Invoice #</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5 text-right">Net Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.returnsLog.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                          No returns in this date range.
                        </td>
                      </tr>
                    ) : (
                      report.returnsLog.map((r) => (
                        <tr key={r._id}>
                          <td className="px-4 py-2.5 font-mono text-xs">{r.returnNo}</td>
                          <td className="px-4 py-2.5 font-mono text-xs">{r.originalInvoiceNo}</td>
                          <td className="px-4 py-2.5 uppercase text-xs font-semibold">{r.type}</td>
                          <td className="px-4 py-2.5 text-xs">{r.reason}</td>
                          <td className="px-4 py-2.5 text-right font-bold">
                            {r.netRefundAmount > 0
                              ? `-${formatPKR(r.netRefundAmount, sym)}`
                              : r.netPayableAmount > 0
                              ? `+${formatPKR(r.netPayableAmount, sym)}`
                              : 'Even'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
