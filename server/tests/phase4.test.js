import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { allocateSalePayments } from '../src/services/salesService.js';
import {
  computeReturnExchangeBalance,
  computeSaleTotals,
  generateDocumentNo,
  serializeReturnForRole,
  serializeSaleForRole,
  validateSalePricingAgainstCost,
} from '../src/utils/posHelpers.js';

test('computeSaleTotals computes item-level and bill-level discounts accurately', () => {
  const result = computeSaleTotals(
    [
      { name: 'Lipstick', qty: 2, sellingPrice: 1000, itemDiscount: 100 },
      { name: 'External Serum', qty: 1, sellingPrice: 1500, itemDiscount: 0, isExternal: true },
    ],
    200
  );

  // Item 1: 2000 - 100 = 1900; Item 2: 1500 -> subtotal = 3400; billDiscount = 200 -> grandTotal = 3200
  assert.equal(result.subtotal, 3400);
  assert.equal(result.discount, 200);
  assert.equal(result.grandTotal, 3200);
  assert.equal(result.items[0].lineTotal, 1900);
  assert.equal(result.items[1].lineTotal, 1500);
});

test('allocateSalePayments deducts cash change from cash account in split/cash payments', () => {
  // Grand total = 2500. Customer pays 1000 via EasyPaisa and hands 2000 cash -> 500 change returned
  const allocated = allocateSalePayments(
    [
      { accountId: 'acc-wallet', accountName: 'EasyPaisa', accountType: 'wallet', amount: 1000 },
      { accountId: 'acc-cash', accountName: 'Shop Cash', accountType: 'cash', amount: 2000 },
    ],
    2500
  );

  assert.equal(allocated.paidAmount, 3000);
  assert.equal(allocated.changeAmount, 500);
  assert.equal(allocated.netPayments[0].amount, 1000);
  assert.equal(allocated.netPayments[1].amount, 1500);
});

test('computeReturnExchangeBalance handles refund, extra payable, and even exchanges', () => {
  const refundCase = computeReturnExchangeBalance(
    [{ qty: 2, refundUnitPrice: 800 }],
    [{ qty: 1, sellingPrice: 1000 }]
  );
  assert.equal(refundCase.netRefundAmount, 600);
  assert.equal(refundCase.netPayableAmount, 0);

  const topUpCase = computeReturnExchangeBalance(
    [{ qty: 1, refundUnitPrice: 800 }],
    [{ qty: 1, sellingPrice: 1250 }]
  );
  assert.equal(topUpCase.netRefundAmount, 0);
  assert.equal(topUpCase.netPayableAmount, 450);

  const evenCase = computeReturnExchangeBalance(
    [{ qty: 1, refundUnitPrice: 1000 }],
    [{ qty: 1, sellingPrice: 1000 }]
  );
  assert.equal(evenCase.netRefundAmount, 0);
  assert.equal(evenCase.netPayableAmount, 0);
});

test('serializeSaleForRole and serializeReturnForRole hide purchaseRateSnapshot from employees', () => {
  const sale = {
    _id: 's1',
    invoiceNo: 'INV-261203-1111',
    items: [
      {
        name: 'Face Wash',
        qty: 1,
        purchaseRateSnapshot: 400,
        sellingPrice: 750,
        isExternal: true,
        externalAccountId: 'acc-1',
      },
    ],
    grandTotal: 750,
  };

  const adminSale = serializeSaleForRole('admin', sale);
  assert.equal(adminSale.items[0].purchaseRateSnapshot, 400);
  assert.equal(adminSale.items[0].externalAccountId, 'acc-1');

  const empSale = serializeSaleForRole('employee', sale);
  assert.equal('purchaseRateSnapshot' in empSale.items[0], false);
  assert.equal('externalAccountId' in empSale.items[0], false);
  assert.equal(empSale.items[0].sellingPrice, 750);

  const ret = {
    _id: 'r1',
    returnNo: 'RET-261203-2222',
    returnedItems: [{ name: 'Face Wash', qty: 1, refundUnitPrice: 750, purchaseRateSnapshot: 400 }],
    exchangeItems: [{ name: 'Toner', qty: 1, sellingPrice: 900, purchaseRateSnapshot: 500 }],
  };

  const empRet = serializeReturnForRole('employee', ret);
  assert.equal('purchaseRateSnapshot' in empRet.returnedItems[0], false);
  assert.equal('purchaseRateSnapshot' in empRet.exchangeItems[0], false);
});

test('generateDocumentNo creates formatted invoice and return codes', () => {
  const fixedDate = new Date(2026, 11, 3);
  assert.match(generateDocumentNo('INV', fixedDate), /^INV-261203-[0-9A-F]{4}$/);
  assert.match(generateDocumentNo('RET', fixedDate), /^RET-261203-[0-9A-F]{4}$/);
});

test('validateSalePricingAgainstCost blocks selling below purchase price or over-discounting', () => {
  // Valid sale within margin (purchase 700, sell 1000, qty 2 -> max discount 600)
  const ok = validateSalePricingAgainstCost(
    [{ name: 'Lipstick', qty: 2, purchaseRateSnapshot: 700, sellingPrice: 1000, itemDiscount: 200 }],
    300
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.totalPurchaseCost, 1400);

  // Selling below purchase price directly
  const belowCost = validateSalePricingAgainstCost(
    [{ name: 'Serum', qty: 1, purchaseRateSnapshot: 900, sellingPrice: 800, itemDiscount: 0 }],
    0
  );
  assert.equal(belowCost.valid, false);

  // Item discount pushes item below purchase amount
  const itemOverDiscount = validateSalePricingAgainstCost(
    [{ name: 'Lipstick', qty: 2, purchaseRateSnapshot: 700, sellingPrice: 1000, itemDiscount: 650 }],
    0
  );
  assert.equal(itemOverDiscount.valid, false);

  // Bill discount pushes grand total below total purchase amount
  const billOverDiscount = validateSalePricingAgainstCost(
    [{ name: 'Lipstick', qty: 2, purchaseRateSnapshot: 700, sellingPrice: 1000, itemDiscount: 200 }],
    450
  );
  assert.equal(billOverDiscount.valid, false);
});

test('Phase 4 sales and returns endpoints enforce authentication', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    for (const path of ['/api/sales', '/api/sales/invoice/INV-1', '/api/returns']) {
      const res = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated GET ${path}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
