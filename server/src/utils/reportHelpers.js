/**
 * Resolves start/end Date objects for daily, weekly, monthly, or custom date ranges.
 */
export const resolveDateRange = ({ preset = 'today', startDate, endDate, now = new Date() } = {}) => {
  const end = endDate ? new Date(endDate) : new Date(now);
  end.setHours(23, 59, 59, 999);

  let start;
  if (startDate) {
    start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'weekly') {
    start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  }

  return { start, end };
};

/**
 * Computes Sales, Cash vs Online breakdown, COGS (via purchaseRateSnapshot),
 * Gross Profit, Expenses (with includeFixedExpenses toggle), and Net Profit.
 */
export const computeProfitLossSummary = ({
  sales = [],
  returns = [],
  expenses = [],
  includeFixedExpenses = true,
}) => {
  const activeSales = sales.filter((s) => s.status !== 'voided');

  let grossSales = 0;
  let cashSales = 0;
  let onlineSales = 0;
  let grossCogs = 0;
  let totalDiscount = 0;
  let externalRevenue = 0;
  let externalCost = 0;

  for (const s of activeSales) {
    grossSales += Number(s.grandTotal || 0);
    totalDiscount += Number(s.discount || 0);

    for (const pay of s.payments || []) {
      const amt = Number(pay.amount || 0);
      if (pay.accountType === 'cash') {
        cashSales += amt;
      } else {
        onlineSales += amt;
      }
    }

    for (const it of s.items || []) {
      const qty = Number(it.qty || 0);
      const cost = Number(it.purchaseRateSnapshot || 0) * qty;
      grossCogs += cost;
      totalDiscount += Number(it.itemDiscount || 0);

      if (it.isExternal) {
        externalRevenue += Number(it.lineTotal || 0);
        externalCost += cost;
      }
    }
  }

  let returnedAmount = 0;
  let reversedCogs = 0;
  let damagedWriteOffCost = 0;
  let exchangeSalesAmount = 0;
  let exchangeCogs = 0;

  for (const r of returns) {
    for (const rItem of r.returnedItems || []) {
      const qty = Number(rItem.qty || 0);
      const refVal = Number(rItem.refundUnitPrice || 0) * qty;
      const costVal = Number(rItem.purchaseRateSnapshot || 0) * qty;
      returnedAmount += refVal;
      if (rItem.restock) {
        reversedCogs += costVal;
      } else {
        damagedWriteOffCost += costVal;
      }
    }

    for (const exItem of r.exchangeItems || []) {
      const qty = Number(exItem.qty || 0);
      exchangeSalesAmount += Number(exItem.sellingPrice || 0) * qty;
      exchangeCogs += Number(exItem.purchaseRateSnapshot || 0) * qty;
    }

    // Adjust Cash vs Online net movement from returns/exchanges
    const accType = r.accountId?.type || r.accountType;
    if (Number(r.netRefundAmount || 0) > 0) {
      if (accType === 'cash') cashSales -= Number(r.netRefundAmount);
      else if (accType) onlineSales -= Number(r.netRefundAmount);
    } else if (Number(r.netPayableAmount || 0) > 0) {
      if (accType === 'cash') cashSales += Number(r.netPayableAmount);
      else if (accType) onlineSales += Number(r.netPayableAmount);
    }
  }

  const netSales = Number((grossSales - returnedAmount + exchangeSalesAmount).toFixed(2));
  const netCogs = Number((grossCogs - reversedCogs + exchangeCogs).toFixed(2));
  const grossProfit = Number((netSales - netCogs).toFixed(2));

  let variableExpenses = 0;
  let fixedExpenses = 0;
  for (const exp of expenses) {
    const amt = Number(exp.amount || 0);
    if (exp.isFixed) fixedExpenses += amt;
    else variableExpenses += amt;
  }

  variableExpenses = Number(variableExpenses.toFixed(2));
  fixedExpenses = Number(fixedExpenses.toFixed(2));
  const totalExpenses = Number(
    (includeFixedExpenses ? variableExpenses + fixedExpenses : variableExpenses).toFixed(2)
  );
  const netProfit = Number((grossProfit - totalExpenses).toFixed(2));

  return {
    billCount: activeSales.length,
    returnCount: returns.length,
    grossSales: Number(grossSales.toFixed(2)),
    returnedAmount: Number(returnedAmount.toFixed(2)),
    exchangeSalesAmount: Number(exchangeSalesAmount.toFixed(2)),
    netSales,
    cashSales: Number(cashSales.toFixed(2)),
    onlineSales: Number(onlineSales.toFixed(2)),
    totalDiscount: Number(totalDiscount.toFixed(2)),
    cogs: netCogs,
    damagedWriteOffCost: Number(damagedWriteOffCost.toFixed(2)),
    grossProfit,
    variableExpenses,
    fixedExpenses,
    totalExpenses,
    includeFixedExpenses,
    netProfit,
    externalSalesRevenue: Number(externalRevenue.toFixed(2)),
    externalPurchaseCost: Number(externalCost.toFixed(2)),
    externalProfit: Number((externalRevenue - externalCost).toFixed(2)),
  };
};

/**
 * Aggregates Product-wise and Category-wise sales from non-voided sales.
 */
export const computeProductAndCategorySales = ({ sales = [], productCategoryMap = new Map() }) => {
  const byProduct = new Map();
  const byCategory = new Map();

  for (const s of sales) {
    if (s.status === 'voided') continue;
    const scale = s.subtotal > 0 ? s.grandTotal / s.subtotal : 1;

    for (const it of s.items || []) {
      const qty = Number(it.qty || 0);
      const revenue = Number((Number(it.lineTotal || 0) * scale).toFixed(2));
      const cogs = Number((Number(it.purchaseRateSnapshot || 0) * qty).toFixed(2));
      const profit = Number((revenue - cogs).toFixed(2));

      const prodKey = it.productId ? String(it.productId) : `EXT:${it.name}`;
      const category = it.isExternal
        ? 'External / Ad-Hoc'
        : productCategoryMap.get(String(it.productId)) || 'Uncategorized';

      const prevP = byProduct.get(prodKey) || {
        key: prodKey,
        name: it.variant && !it.isExternal ? `${it.name} (${it.variant})` : it.name,
        category,
        isExternal: Boolean(it.isExternal),
        qtySold: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
      };
      prevP.qtySold += qty;
      prevP.revenue = Number((prevP.revenue + revenue).toFixed(2));
      prevP.cogs = Number((prevP.cogs + cogs).toFixed(2));
      prevP.profit = Number((prevP.profit + profit).toFixed(2));
      byProduct.set(prodKey, prevP);

      const prevC = byCategory.get(category) || {
        category,
        qtySold: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
      };
      prevC.qtySold += qty;
      prevC.revenue = Number((prevC.revenue + revenue).toFixed(2));
      prevC.cogs = Number((prevC.cogs + cogs).toFixed(2));
      prevC.profit = Number((prevC.profit + profit).toFixed(2));
      byCategory.set(category, prevC);
    }
  }

  return {
    productSales: Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue),
    categorySales: Array.from(byCategory.values()).sort((a, b) => b.revenue - a.revenue),
  };
};

/**
 * Aggregates Employee-wise sales performance.
 */
export const computeEmployeeSales = (sales = []) => {
  const byEmp = new Map();
  for (const s of sales) {
    if (s.status === 'voided') continue;
    const empId = String(s.cashierId?._id || s.cashierId || 'unknown');
    const empName = s.cashierId?.name || 'Unknown';
    const prev = byEmp.get(empId) || {
      employeeId: empId,
      name: empName,
      billCount: 0,
      totalSales: 0,
    };
    prev.billCount += 1;
    prev.totalSales = Number((prev.totalSales + Number(s.grandTotal || 0)).toFixed(2));
    byEmp.set(empId, prev);
  }

  return Array.from(byEmp.values())
    .map((e) => ({
      ...e,
      averageBill: e.billCount > 0 ? Number((e.totalSales / e.billCount).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.totalSales - a.totalSales);
};

/**
 * Computes Account-wise Cash Flow (Opening, IN, OUT, Closing) for a date range.
 */
export const computeAccountCashFlow = ({
  accounts = [],
  transactionsInRange = [],
  transactionsAfterEnd = [],
}) => {
  const afterNetByAcc = new Map();
  for (const tx of transactionsAfterEnd) {
    const id = String(tx.accountId);
    const delta = tx.type === 'IN' ? Number(tx.amount || 0) : -Number(tx.amount || 0);
    afterNetByAcc.set(id, (afterNetByAcc.get(id) || 0) + delta);
  }

  const rangeStatsByAcc = new Map();
  for (const tx of transactionsInRange) {
    const id = String(tx.accountId);
    const entry = rangeStatsByAcc.get(id) || { totalIn: 0, totalOut: 0 };
    if (tx.type === 'IN') entry.totalIn += Number(tx.amount || 0);
    else entry.totalOut += Number(tx.amount || 0);
    rangeStatsByAcc.set(id, entry);
  }

  return accounts.map((acc) => {
    const id = String(acc._id);
    const stats = rangeStatsByAcc.get(id) || { totalIn: 0, totalOut: 0 };
    const afterNet = afterNetByAcc.get(id) || 0;
    const closingBalance = Number((Number(acc.currentBalance || 0) - afterNet).toFixed(2));
    const totalIn = Number(stats.totalIn.toFixed(2));
    const totalOut = Number(stats.totalOut.toFixed(2));
    const openingBalance = Number((closingBalance - totalIn + totalOut).toFixed(2));

    return {
      accountId: id,
      name: acc.name,
      type: acc.type,
      openingBalance,
      totalIn,
      totalOut,
      closingBalance,
    };
  });
};

/**
 * Serializes headers + rows into RFC-4180 CSV with UTF-8 BOM for Excel.
 */
export const toCsvString = (headers = [], rows = []) => {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  return `\uFEFF${lines.join('\r\n')}`;
};
