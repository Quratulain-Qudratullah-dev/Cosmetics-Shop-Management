import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { requireRole } from '../src/middleware/auth.js';
import { computeEan13CheckDigit, generateEan13Candidate } from '../src/utils/barcodeGenerator.js';
import {
  getDaysUntilExpiry,
  isSlowMovingProduct,
  serializeProductForRole,
} from '../src/utils/productHelpers.js';
import { buildSupplierLedger } from '../src/utils/supplierHelpers.js';

test('EAN-13 barcode generator produces valid 13-digit codes with 20 prefix', () => {
  assert.equal(computeEan13CheckDigit('400638133393'), '1');
  const code = generateEan13Candidate();
  assert.match(code, /^20\d{11}$/);
  assert.equal(code[12], computeEan13CheckDigit(code.slice(0, 12)));
});

test('serializeProductForRole strictly hides purchaseRate and defaultSupplierId from employees', () => {
  const sample = {
    _id: 'prod-1',
    name: 'Matte Lipstick',
    category: 'Makeup',
    variant: 'Shade 120',
    barcode: '2012345678901',
    purchaseRate: 450,
    sellingPrice: 850,
    stockQty: 12,
    minStockAlert: 5,
    defaultSupplierId: 'sup-1',
  };

  const adminView = serializeProductForRole('admin', sample);
  assert.equal(adminView.purchaseRate, 450);
  assert.equal(adminView.defaultSupplierId, 'sup-1');

  const employeeView = serializeProductForRole('employee', sample);
  assert.equal('purchaseRate' in employeeView, false);
  assert.equal('defaultSupplierId' in employeeView, false);
  assert.equal(employeeView.sellingPrice, 850);
  assert.equal(employeeView.stockQty, 12);
});

test('Expiry and slow-moving alert helpers classify products accurately', () => {
  const now = new Date('2026-12-03T00:00:00Z');

  assert.equal(getDaysUntilExpiry(null, now), null);
  assert.equal(getDaysUntilExpiry('2026-12-13T00:00:00Z', now), 10);
  assert.equal(getDaysUntilExpiry('2026-11-30T00:00:00Z', now), -3);

  // Sold 45 days ago -> slow moving for 30d window, not for 60d window
  const oldSold = {
    stockQty: 10,
    lastSoldAt: new Date('2026-10-19T00:00:00Z'),
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  assert.equal(isSlowMovingProduct(oldSold, 30, now), true);
  assert.equal(isSlowMovingProduct(oldSold, 60, now), false);

  // Zero stock should never be flagged as slow-moving dead stock
  assert.equal(isSlowMovingProduct({ ...oldSold, stockQty: 0 }, 30, now), false);
});

test('buildSupplierLedger computes chronological Khata running balance accurately', () => {
  const supplier = {
    _id: 'sup-1',
    openingBalance: 5000,
    createdAt: '2026-11-01T10:00:00Z',
  };

  const purchases = [
    {
      _id: 'pur-1',
      invoiceRef: 'INV-101',
      items: [{ productId: 'p1', qty: 10, purchaseRate: 1000, total: 10000 }],
      totalAmount: 10000,
      paidAmount: 4000,
      balanceAdded: 6000,
      paymentAccountId: { name: 'Shop Cash Drawer' },
      addedBy: { name: 'Shop Owner' },
      date: '2026-11-05T10:00:00Z',
    },
  ];

  const payments = [
    {
      _id: 'pay-1',
      amount: 3500,
      paymentAccountId: { name: 'EasyPaisa' },
      note: 'Partial settlement',
      addedBy: { name: 'Shop Owner' },
      date: '2026-11-10T10:00:00Z',
    },
  ];

  const ledger = buildSupplierLedger(supplier, purchases, payments);

  assert.equal(ledger.openingBalance, 5000);
  // 5000 + (10000 - 4000) - 3500 = 7500
  assert.equal(ledger.currentBalance, 7500);
  assert.equal(ledger.entries.length, 3);
  assert.equal(ledger.entries[0].runningBalance, 5000);
  assert.equal(ledger.entries[1].runningBalance, 11000);
  assert.equal(ledger.entries[2].runningBalance, 7500);
});

test('requireRole middleware blocks employee from admin-only endpoints', () => {
  const guard = requireRole('admin');
  let statusCode = null;
  let body = null;
  let nextCalled = false;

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

  guard({ user: { role: 'employee' } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
  assert.match(body.message, /Access denied/i);

  guard({ user: { role: 'admin' } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('HTTP endpoints enforce authentication and return health check', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const unauthProducts = await fetch(`http://127.0.0.1:${port}/api/products`);
    assert.equal(unauthProducts.status, 401);

    const unauthSuppliers = await fetch(`http://127.0.0.1:${port}/api/suppliers`);
    assert.equal(unauthSuppliers.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
