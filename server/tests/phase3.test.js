import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { createExpense } from '../src/controllers/expenseController.js';
import { computeExpectedShiftCash, toLocalDateKey } from '../src/utils/shiftHelpers.js';

test('computeExpectedShiftCash follows SRS formula accurately', () => {
  const result = computeExpectedShiftCash({
    openingCash: 5000,
    cashTransactions: [
      { type: 'IN', category: 'sale', amount: 18500 },
      { type: 'IN', category: 'sale', amount: 1500 },
      { type: 'OUT', category: 'return_refund', amount: 1200 },
      { type: 'OUT', category: 'expense', amount: 450 },
      { type: 'OUT', category: 'external_purchase', amount: 800 },
      { type: 'OUT', category: 'supplier_payment', amount: 3000 },
    ],
  });

  // 5000 + 20000 - 1200 - 450 - 800 - 3000 = 19550
  assert.equal(result.expectedCash, 19550);
  assert.deepEqual(result.breakdown, {
    cashSales: 20000,
    cashRefunds: 1200,
    cashExpenses: 450,
    cashExternalPurchases: 800,
    cashSupplierPayments: 3000,
    cashManualNet: 0,
  });
});

test('computeExpectedShiftCash incorporates manual cash adjustments cleanly', () => {
  const result = computeExpectedShiftCash({
    openingCash: 2000,
    cashTransactions: [
      { type: 'IN', category: 'manual_adjustment', amount: 1000 },
      { type: 'OUT', category: 'manual_adjustment', amount: 500 },
    ],
  });
  assert.equal(result.expectedCash, 2500);
  assert.equal(result.breakdown.cashManualNet, 500);
});

test('toLocalDateKey produces YYYY-MM-DD format', () => {
  const key = toLocalDateKey(new Date(2026, 11, 3, 14, 30, 0));
  assert.equal(key, '2026-12-03');
});

test('createExpense blocks employee from creating fixed monthly expenses', async () => {
  let statusCode = null;
  let body = null;
  const req = {
    user: { _id: 'emp-1', role: 'employee' },
    body: {
      title: 'Shop Rent',
      category: 'rent',
      amount: 45000,
      accountId: 'acc-1',
    },
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  await createExpense(req, res, (err) => {
    throw err;
  });

  assert.equal(statusCode, 403);
  assert.match(body.message, /daily petty expenses/i);
});

test('Phase 3 endpoints enforce authentication', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    for (const path of ['/api/accounts', '/api/shifts/current', '/api/shifts', '/api/expenses']) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated GET ${path}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
