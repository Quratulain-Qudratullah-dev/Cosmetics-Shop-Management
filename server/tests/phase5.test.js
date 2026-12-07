import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import {
  computeAccountCashFlow,
  computeEmployeeSales,
  computeProductAndCategorySales,
  computeProfitLossSummary,
  toCsvString,
} from '../src/utils/reportHelpers.js';

test('computeProfitLossSummary handles COGS snapshots, voided bills, returns, exchanges & fixed expense toggle', () => {
  const sales = [
    {
      _id: 's1',
      status: 'completed',
      subtotal: 2000,
      discount: 0,
      grandTotal: 2000,
      payments: [
        { accountType: 'cash', amount: 1200 },
        { accountType: 'wallet', amount: 800 },
      ],
      items: [
        { productId: 'p1', name: 'Serum', qty: 1, purchaseRateSnapshot: 900, lineTotal: 1500, isExternal: false },
        { productId: null, name: 'Special Brush', qty: 1, purchaseRateSnapshot: 300, lineTotal: 500, isExternal: true },
      ],
    },
    {
      _id: 's2-voided',
      status: 'voided',
      subtotal: 5000,
      discount: 0,
      grandTotal: 5000,
      payments: [{ accountType: 'cash', amount: 5000 }],
      items: [{ productId: 'p1', qty: 5, purchaseRateSnapshot: 900, lineTotal: 5000 }],
    },
  ];

  const returns = [
    {
      _id: 'r1',
      type: 'exchange',
      accountId: { type: 'cash' },
      returnedItems: [
        { productId: 'p1', qty: 1, refundUnitPrice: 1500, purchaseRateSnapshot: 900, restock: true },
      ],
      exchangeItems: [
        { productId: 'p2', qty: 1, sellingPrice: 1800, purchaseRateSnapshot: 1100 },
      ],
      netRefundAmount: 0,
      netPayableAmount: 300,
    },
  ];

  const expenses = [
    { amount: 250, isFixed: false },
    { amount: 10000, isFixed: true },
  ];

  const withFixed = computeProfitLossSummary({
    sales,
    returns,
    expenses,
    includeFixedExpenses: true,
  });

  // Net sales = 2000 - 1500 + 1800 = 2300
  // Cash = 1200 + 300 (exchange top-up) = 1500; Online = 800
  // Net COGS = (900 + 300) - 900 + 1100 = 1400
  // Gross Profit = 2300 - 1400 = 900
  // Expenses (with fixed) = 10250 -> Net Profit = 900 - 10250 = -9350
  assert.equal(withFixed.billCount, 1);
  assert.equal(withFixed.netSales, 2300);
  assert.equal(withFixed.cashSales, 1500);
  assert.equal(withFixed.onlineSales, 800);
  assert.equal(withFixed.cogs, 1400);
  assert.equal(withFixed.grossProfit, 900);
  assert.equal(withFixed.totalExpenses, 10250);
  assert.equal(withFixed.netProfit, -9350);
  assert.equal(withFixed.externalProfit, 200);

  const withoutFixed = computeProfitLossSummary({
    sales,
    returns,
    expenses,
    includeFixedExpenses: false,
  });
  assert.equal(withoutFixed.totalExpenses, 250);
  assert.equal(withoutFixed.netProfit, 650);
});

test('computeProductAndCategorySales and computeEmployeeSales aggregate cleanly', () => {
  const sales = [
    {
      status: 'completed',
      subtotal: 1000,
      grandTotal: 900,
      cashierId: { _id: 'emp1', name: 'Ayesha' },
      items: [
        { productId: 'p1', name: 'Lip Gloss', qty: 2, purchaseRateSnapshot: 300, lineTotal: 1000 },
      ],
    },
  ];
  const categoryMap = new Map([['p1', 'Makeup']]);
  const { productSales, categorySales } = computeProductAndCategorySales({
    sales,
    productCategoryMap: categoryMap,
  });

  assert.equal(productSales.length, 1);
  assert.equal(productSales[0].revenue, 900);
  assert.equal(productSales[0].cogs, 600);
  assert.equal(productSales[0].profit, 300);
  assert.equal(categorySales[0].category, 'Makeup');

  const empSales = computeEmployeeSales(sales);
  assert.equal(empSales[0].name, 'Ayesha');
  assert.equal(empSales[0].billCount, 1);
  assert.equal(empSales[0].totalSales, 900);
});

test('computeAccountCashFlow derives accurate historical Opening and Closing balances', () => {
  const accounts = [{ _id: 'acc1', name: 'Shop Cash', type: 'cash', currentBalance: 15000 }];
  // Suppose after endDate there was +2000 IN -> closingBalance as of endDate was 13000
  const transactionsAfterEnd = [{ accountId: 'acc1', type: 'IN', amount: 2000 }];
  // During range there was +5000 IN and -1000 OUT -> openingBalance was 13000 - 5000 + 1000 = 9000
  const transactionsInRange = [
    { accountId: 'acc1', type: 'IN', amount: 5000 },
    { accountId: 'acc1', type: 'OUT', amount: 1000 },
  ];

  const flow = computeAccountCashFlow({
    accounts,
    transactionsInRange,
    transactionsAfterEnd,
  });

  assert.equal(flow[0].openingBalance, 9000);
  assert.equal(flow[0].totalIn, 5000);
  assert.equal(flow[0].totalOut, 1000);
  assert.equal(flow[0].closingBalance, 13000);
});

test('toCsvString escapes commas and quotes with UTF-8 BOM', () => {
  const csv = toCsvString(['Name', 'Note'], [['Lipstick, Matte', 'Shade "120"']]);
  assert.equal(csv.startsWith('\uFEFFName,Note'), true);
  assert.equal(csv.includes('"Lipstick, Matte","Shade ""120"""'), true);
});

test('Phase 5 report endpoints require authentication', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    for (const path of [
      '/api/reports/dashboard',
      '/api/reports/profit-loss',
      '/api/reports/export',
    ]) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated GET ${path}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
