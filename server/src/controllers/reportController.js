import { Account } from '../models/Account.js';
import { AccountTransaction } from '../models/AccountTransaction.js';
import { DailyShift } from '../models/DailyShift.js';
import { Expense } from '../models/Expense.js';
import { Product } from '../models/Product.js';
import { ReturnRecord } from '../models/Return.js';
import { Sale } from '../models/Sale.js';
import { Supplier } from '../models/Supplier.js';
import { getDaysUntilExpiry, isSlowMovingProduct } from '../utils/productHelpers.js';
import {
  computeAccountCashFlow,
  computeEmployeeSales,
  computeProductAndCategorySales,
  computeProfitLossSummary,
  resolveDateRange,
  toCsvString,
} from '../utils/reportHelpers.js';

const buildFullReportPayload = async ({
  preset = 'today',
  startDate,
  endDate,
  includeFixedExpenses = true,
  slowDays = 30,
  expiryDays = 60,
}) => {
  const now = new Date();
  const { start, end } = resolveDateRange({ preset, startDate, endDate, now });

  const [
    sales,
    returns,
    expenses,
    accounts,
    txInRange,
    txAfterEnd,
    products,
    suppliers,
  ] = await Promise.all([
    Sale.find({ createdAt: { $gte: start, $lte: end } })
      .populate('cashierId', 'name username')
      .sort({ createdAt: -1 })
      .lean(),
    ReturnRecord.find({ createdAt: { $gte: start, $lte: end } })
      .populate('accountId', 'name type')
      .populate('processedBy', 'name username')
      .sort({ createdAt: -1 })
      .lean(),
    Expense.find({ date: { $gte: start, $lte: end } })
      .populate('accountId', 'name type')
      .populate('addedBy', 'name')
      .lean(),
    Account.find().sort({ type: 1, name: 1 }).lean(),
    AccountTransaction.find({ date: { $gte: start, $lte: end } }).lean(),
    AccountTransaction.find({ date: { $gt: end } }).lean(),
    Product.find({ isActive: true }).lean(),
    Supplier.find().sort({ currentBalance: -1, name: 1 }).lean(),
  ]);

  const productCategoryMap = new Map(products.map((p) => [String(p._id), p.category]));

  const summary = computeProfitLossSummary({
    sales,
    returns,
    expenses,
    includeFixedExpenses,
  });

  const accountCashFlow = computeAccountCashFlow({
    accounts,
    transactionsInRange: txInRange,
    transactionsAfterEnd: txAfterEnd,
  });

  const { productSales, categorySales } = computeProductAndCategorySales({
    sales,
    productCategoryMap,
  });

  const employeeSales = computeEmployeeSales(sales);

  const lowStock = products
    .filter((p) => Number(p.stockQty) <= Number(p.minStockAlert))
    .sort((a, b) => a.stockQty - b.stockQty);

  const slowMoving = products
    .filter((p) => isSlowMovingProduct(p, slowDays, now))
    .sort((a, b) => b.stockQty - a.stockQty);

  const expiringSoon = products
    .filter((p) => {
      const d = getDaysUntilExpiry(p.expiryDate, now);
      return d !== null && d <= expiryDays;
    })
    .map((p) => ({ ...p, daysUntilExpiry: getDaysUntilExpiry(p.expiryDate, now) }))
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  return {
    range: { start, end },
    summary,
    accountCashFlow,
    productSales,
    categorySales,
    employeeSales,
    inventoryHealth: {
      lowStock,
      slowMoving,
      expiringSoon,
      meta: { slowDays, expiryDays },
    },
    returnsLog: returns,
    supplierPayables: suppliers,
  };
};

export const getDashboardOverview = async (req, res, next) => {
  try {
    const now = new Date();
    const { start, end } = resolveDateRange({ preset: 'today', now });

    const [todaySales, todayReturns, todayExpenses, accounts, suppliers, products, openShift] =
      await Promise.all([
        Sale.find({ createdAt: { $gte: start, $lte: end } }).lean(),
        ReturnRecord.find({ createdAt: { $gte: start, $lte: end } })
          .populate('accountId', 'name type')
          .lean(),
        Expense.find({ date: { $gte: start, $lte: end } }).lean(),
        Account.find({ isActive: true }).sort({ type: 1, name: 1 }).lean(),
        Supplier.find().lean(),
        Product.find({ isActive: true }).lean(),
        DailyShift.findOne({ status: 'open' }).populate('openedBy', 'name').lean(),
      ]);

    const today = computeProfitLossSummary({
      sales: todaySales,
      returns: todayReturns,
      expenses: todayExpenses,
      includeFixedExpenses: true,
    });

    const cashInDrawer = accounts
      .filter((a) => a.type === 'cash')
      .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0);

    const onlineAccounts = accounts.filter((a) => a.type !== 'cash');
    const totalOnlineBalance = onlineAccounts.reduce(
      (sum, a) => sum + Number(a.currentBalance || 0),
      0
    );

    const totalSupplierPayables = suppliers.reduce(
      (sum, s) => sum + Number(s.currentBalance || 0),
      0
    );

    const lowStock = products.filter((p) => Number(p.stockQty) <= Number(p.minStockAlert));
    const slowMoving = products.filter((p) => isSlowMovingProduct(p, 30, now));
    const expiringSoon = products.filter((p) => {
      const d = getDaysUntilExpiry(p.expiryDate, now);
      return d !== null && d <= 60;
    });

    return res.json({
      today,
      balances: {
        cashInDrawer: Number(cashInDrawer.toFixed(2)),
        totalOnlineBalance: Number(totalOnlineBalance.toFixed(2)),
        accounts,
        totalSupplierPayables: Number(totalSupplierPayables.toFixed(2)),
      },
      alerts: {
        lowStockCount: lowStock.length,
        slowMovingCount: slowMoving.length,
        expiringSoonCount: expiringSoon.length,
      },
      openShift: openShift || null,
    });
  } catch (error) {
    return next(error);
  }
};

export const getProfitLossReport = async (req, res, next) => {
  try {
    const {
      preset = 'monthly',
      startDate,
      endDate,
      includeFixedExpenses = 'true',
      slowDays = '30',
      expiryDays = '60',
    } = req.query;

    const data = await buildFullReportPayload({
      preset,
      startDate,
      endDate,
      includeFixedExpenses: includeFixedExpenses !== 'false',
      slowDays: [30, 60, 90].includes(Number(slowDays)) ? Number(slowDays) : 30,
      expiryDays: [30, 60].includes(Number(expiryDays)) ? Number(expiryDays) : 60,
    });

    return res.json(data);
  } catch (error) {
    return next(error);
  }
};

export const exportReport = async (req, res, next) => {
  try {
    const {
      report = 'profit-loss',
      format = 'csv',
      preset = 'monthly',
      startDate,
      endDate,
      includeFixedExpenses = 'true',
      slowDays = '30',
      expiryDays = '60',
    } = req.query;

    const data = await buildFullReportPayload({
      preset,
      startDate,
      endDate,
      includeFixedExpenses: includeFixedExpenses !== 'false',
      slowDays: [30, 60, 90].includes(Number(slowDays)) ? Number(slowDays) : 30,
      expiryDays: [30, 60].includes(Number(expiryDays)) ? Number(expiryDays) : 60,
    });

    if (format === 'json') {
      return res.json(data);
    }

    let headers = [];
    let rows = [];

    switch (report) {
      case 'cash-flow':
        headers = ['Account', 'Type', 'Opening Balance', 'Total IN', 'Total OUT', 'Closing Balance'];
        rows = data.accountCashFlow.map((a) => [
          a.name,
          a.type,
          a.openingBalance,
          a.totalIn,
          a.totalOut,
          a.closingBalance,
        ]);
        break;
      case 'products':
        headers = ['Product', 'Category', 'Qty Sold', 'Revenue (Rs.)', 'COGS (Rs.)', 'Gross Profit (Rs.)'];
        rows = data.productSales.map((p) => [
          p.name,
          p.category,
          p.qtySold,
          p.revenue,
          p.cogs,
          p.profit,
        ]);
        break;
      case 'categories':
        headers = ['Category', 'Qty Sold', 'Revenue (Rs.)', 'COGS (Rs.)', 'Gross Profit (Rs.)'];
        rows = data.categorySales.map((c) => [
          c.category,
          c.qtySold,
          c.revenue,
          c.cogs,
          c.profit,
        ]);
        break;
      case 'employees':
        headers = ['Employee', 'Bills Count', 'Total Sales (Rs.)', 'Average Bill (Rs.)'];
        rows = data.employeeSales.map((e) => [
          e.name,
          e.billCount,
          e.totalSales,
          e.averageBill,
        ]);
        break;
      case 'low-stock':
        headers = ['Product', 'Brand', 'Category', 'Barcode', 'Stock Qty', 'Min Alert', 'Purchase Rate', 'Selling Price'];
        rows = data.inventoryHealth.lowStock.map((p) => [
          p.variant ? `${p.name} (${p.variant})` : p.name,
          p.brand,
          p.category,
          p.barcode,
          p.stockQty,
          p.minStockAlert,
          p.purchaseRate,
          p.sellingPrice,
        ]);
        break;
      case 'slow-moving':
        headers = ['Product', 'Category', 'Barcode', 'Stock Qty', 'Last Sold At', 'Purchase Rate'];
        rows = data.inventoryHealth.slowMoving.map((p) => [
          p.variant ? `${p.name} (${p.variant})` : p.name,
          p.category,
          p.barcode,
          p.stockQty,
          p.lastSoldAt ? new Date(p.lastSoldAt).toISOString().slice(0, 10) : 'Never',
          p.purchaseRate,
        ]);
        break;
      case 'expiring-soon':
        headers = ['Product', 'Category', 'Barcode', 'Stock Qty', 'Expiry Date', 'Days Left'];
        rows = data.inventoryHealth.expiringSoon.map((p) => [
          p.variant ? `${p.name} (${p.variant})` : p.name,
          p.category,
          p.barcode,
          p.stockQty,
          p.expiryDate ? new Date(p.expiryDate).toISOString().slice(0, 10) : '',
          p.daysUntilExpiry,
        ]);
        break;
      case 'returns':
        headers = ['Return #', 'Invoice #', 'Type', 'Reason', 'Processed By', 'Refund (Rs.)', 'Customer Paid (Rs.)', 'Date'];
        rows = data.returnsLog.map((r) => [
          r.returnNo,
          r.originalInvoiceNo,
          r.type,
          r.reason,
          r.processedBy?.name || '',
          r.netRefundAmount,
          r.netPayableAmount,
          new Date(r.createdAt).toISOString(),
        ]);
        break;
      case 'suppliers':
        headers = ['Supplier', 'Company', 'Phone', 'Opening Balance (Rs.)', 'Current Payable (Rs.)'];
        rows = data.supplierPayables.map((s) => [
          s.name,
          s.companyName,
          s.phone,
          s.openingBalance,
          s.currentBalance,
        ]);
        break;
      case 'profit-loss':
      default: {
        const s = data.summary;
        headers = ['Metric', 'Amount (Rs.)'];
        rows = [
          ['Bills Count', s.billCount],
          ['Returns / Exchanges Count', s.returnCount],
          ['Gross Sales', s.grossSales],
          ['Returns Deducted', s.returnedAmount],
          ['Exchange Replacement Sales', s.exchangeSalesAmount],
          ['Net Sales', s.netSales],
          ['Cash Sales (Net)', s.cashSales],
          ['Online Sales (Net)', s.onlineSales],
          ['Cost of Goods Sold (COGS)', s.cogs],
          ['Gross Profit', s.grossProfit],
          ['Daily Variable Expenses', s.variableExpenses],
          ['Fixed Monthly Expenses', s.fixedExpenses],
          ['Expenses Included in Net Profit', s.totalExpenses],
          ['Net Profit', s.netProfit],
        ];
        break;
      }
    }

    const csv = toCsvString(headers, rows);
    const filename = `cosmetics-shop-${report}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  } catch (error) {
    return next(error);
  }
};
