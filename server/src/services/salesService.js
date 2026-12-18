import { Account } from '../models/Account.js';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { recordAccountTransaction } from './accountLedgerService.js';
import {
  computeSaleTotals,
  generateDocumentNo,
  validateSalePricingAgainstCost,
} from '../utils/posHelpers.js';

const generateUniqueInvoiceNo = async (date = new Date()) => {
  for (let i = 0; i < 10; i += 1) {
    const candidate = generateDocumentNo('INV', date);
    const exists = await Sale.exists({ invoiceNo: candidate });
    if (!exists) return candidate;
  }
  return `INV-${Date.now()}`;
};

/**
 * Allocates tendered payments against grandTotal, deducting cash change so account IN equals grandTotal.
 */
export const allocateSalePayments = (payments = [], grandTotal = 0) => {
  const totalTendered = Number(
    payments.reduce((sum, p) => sum + Number(p.amount || 0), 0).toFixed(2)
  );
  const changeAmount = Math.max(0, Number((totalTendered - grandTotal).toFixed(2)));

  let remainingChange = changeAmount;
  // Deduct change from cash payment(s) first, then from last payment if needed
  const allocated = payments.map((p) => ({ ...p, amount: Number(p.amount || 0) }));
  for (const p of allocated) {
    if (remainingChange <= 0) break;
    if (p.accountType === 'cash') {
      const deduct = Math.min(p.amount, remainingChange);
      p.amount = Number((p.amount - deduct).toFixed(2));
      remainingChange = Number((remainingChange - deduct).toFixed(2));
    }
  }
  for (let i = allocated.length - 1; i >= 0 && remainingChange > 0; i -= 1) {
    const deduct = Math.min(allocated[i].amount, remainingChange);
    allocated[i].amount = Number((allocated[i].amount - deduct).toFixed(2));
    remainingChange = Number((remainingChange - deduct).toFixed(2));
  }

  return {
    paidAmount: totalTendered,
    changeAmount,
    netPayments: allocated.filter((p) => p.amount > 0),
  };
};

export const createSaleService = async ({
  offlineId,
  invoiceNo,
  items = [],
  discount = 0,
  payments = [],
  note = '',
  cashierId,
  createdAt,
}) => {
  if (offlineId) {
    const existing = await Sale.findOne({ offlineId })
      .populate('cashierId', 'name username')
      .lean();
    if (existing) {
      return { sale: existing, duplicate: true };
    }
  }

  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('Cart is empty. Add at least one product or external item.');
    err.statusCode = 400;
    throw err;
  }

  const saleDate = createdAt ? new Date(createdAt) : new Date();
  const preparedItems = [];
  const requestedQtyByProduct = new Map();
  const productCache = new Map();

  for (const raw of items) {
    const qty = Number(raw.qty);
    if (!Number.isFinite(qty) || qty < 1) {
      const err = new Error('Each item quantity must be at least 1.');
      err.statusCode = 400;
      throw err;
    }

    if (raw.isExternal) {
      const purchaseCost = Number(raw.purchaseCost ?? raw.purchaseRateSnapshot ?? 0);
      const sellingPrice = Number(raw.sellingPrice);
      if (
        !raw.name ||
        !String(raw.name).trim() ||
        !Number.isFinite(purchaseCost) ||
        purchaseCost < 0 ||
        !Number.isFinite(sellingPrice) ||
        sellingPrice < 0 ||
        !raw.externalAccountId
      ) {
        const err = new Error(
          'External items require name, purchaseCost >= 0, sellingPrice >= 0, and payment source account.'
        );
        err.statusCode = 400;
        throw err;
      }

      preparedItems.push({
        productId: null,
        name: String(raw.name).trim(),
        variant: 'External Item',
        barcode: '',
        qty,
        purchaseRateSnapshot: purchaseCost,
        sellingPrice,
        itemDiscount: Number(raw.itemDiscount || 0),
        isExternal: true,
        externalAccountId: raw.externalAccountId,
      });
    } else {
      const idStr = String(raw.productId);
      let product = productCache.get(idStr);
      if (!product) {
        product = await Product.findById(raw.productId);
        if (!product || !product.isActive) {
          const err = new Error(`Product not found or inactive: ${raw.productId}`);
          err.statusCode = 404;
          throw err;
        }
        productCache.set(idStr, product);
      }

      const nextRequested = (requestedQtyByProduct.get(idStr) || 0) + qty;
      if (Number(product.stockQty || 0) < nextRequested) {
        const err = new Error(
          `Insufficient stock for "${product.name}". Available: ${Math.max(0, Number(product.stockQty || 0))}, requested: ${nextRequested}.`
        );
        err.statusCode = 400;
        throw err;
      }
      requestedQtyByProduct.set(idStr, nextRequested);

      const unitPrice =
        raw.sellingPrice !== undefined ? Number(raw.sellingPrice) : Number(product.sellingPrice);

      preparedItems.push({
        productId: product._id,
        name: product.name,
        variant: product.variant || '',
        barcode: product.barcode || '',
        qty,
        // CRITICAL SRS RULE: snapshot purchaseRate at transaction time
        purchaseRateSnapshot: Number(product.purchaseRate),
        sellingPrice: unitPrice,
        itemDiscount: Number(raw.itemDiscount || 0),
        isExternal: false,
        externalAccountId: null,
      });
    }
  }

  const totals = computeSaleTotals(preparedItems, discount);

  // Enforce purchase-rate floor: no item or bill can be sold below purchase cost
  const pricingCheck = validateSalePricingAgainstCost(totals.items, totals.discount);
  if (!pricingCheck.valid) {
    const err = new Error(pricingCheck.message);
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(payments) || payments.length === 0) {
    const err = new Error('At least one payment entry is required.');
    err.statusCode = 400;
    throw err;
  }

  const enrichedPayments = [];
  for (const p of payments) {
    const amt = Number(p.amount || 0);
    if (!p.accountId || !Number.isFinite(amt) || amt < 0) {
      const err = new Error('Invalid payment account or amount.');
      err.statusCode = 400;
      throw err;
    }
    if (amt === 0 && totals.grandTotal > 0) continue;

    const acc = await Account.findOne({ _id: p.accountId, isActive: true }).lean();
    if (!acc) {
      const err = new Error('Selected payment account was not found or is inactive.');
      err.statusCode = 404;
      throw err;
    }

    enrichedPayments.push({
      accountId: acc._id,
      accountName: acc.name,
      accountType: acc.type,
      amount: amt,
    });
  }

  const totalPaid = enrichedPayments.reduce((s, p) => s + p.amount, 0);
  if (totalPaid + 0.01 < totals.grandTotal) {
    const err = new Error(
      `Insufficient payment. Grand total is ${totals.grandTotal}, paid is ${totalPaid}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const { paidAmount, changeAmount, netPayments } = allocateSalePayments(
    enrichedPayments,
    totals.grandTotal
  );

  const finalInvoiceNo = invoiceNo ? String(invoiceNo).trim() : await generateUniqueInvoiceNo(saleDate);

  const saleDoc = {
    invoiceNo: finalInvoiceNo,
    items: totals.items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    grandTotal: totals.grandTotal,
    payments: netPayments,
    paidAmount,
    changeAmount,
    cashierId,
    status: 'completed',
    note: String(note || '').trim(),
    createdAt: saleDate,
  };
  if (offlineId) {
    saleDoc.offlineId = String(offlineId).trim();
  }

  // Atomically decrement stock BEFORE creating Sale so stockQty can never go negative
  const deductedStock = [];
  try {
    for (const [prodId, qtyToDeduct] of requestedQtyByProduct.entries()) {
      const updatedProd = await Product.findOneAndUpdate(
        { _id: prodId, isActive: true, stockQty: { $gte: qtyToDeduct } },
        {
          $inc: { stockQty: -qtyToDeduct },
          $set: { lastSoldAt: saleDate },
        },
        { new: true }
      );
      if (!updatedProd) {
        const cached = productCache.get(prodId);
        const err = new Error(
          `Insufficient stock for "${cached?.name || prodId}". Stock cannot go below 0.`
        );
        err.statusCode = 400;
        throw err;
      }
      deductedStock.push({ prodId, qty: qtyToDeduct });
    }
  } catch (stockErr) {
    // Roll back any stock already deducted in this sale
    await Promise.all(
      deductedStock.map(({ prodId, qty }) =>
        Product.findByIdAndUpdate(prodId, { $inc: { stockQty: qty } })
      )
    );
    throw stockErr;
  }

  let sale;
  try {
    sale = await Sale.create(saleDoc);
  } catch (saleCreateErr) {
    await Promise.all(
      deductedStock.map(({ prodId, qty }) =>
        Product.findByIdAndUpdate(prodId, { $inc: { stockQty: qty } })
      )
    );
    throw saleCreateErr;
  }

  // Record IN transactions for each payment account
  for (const pay of netPayments) {
    if (pay.amount > 0) {
      await recordAccountTransaction({
        accountId: pay.accountId,
        type: 'IN',
        category: 'sale',
        amount: pay.amount,
        referenceId: sale._id,
        note: `Sale ${sale.invoiceNo}`,
        createdBy: cashierId,
        date: saleDate,
      });
    }
  }

  // Record OUT transactions for external / ad-hoc item purchases
  for (const it of totals.items) {
    if (it.isExternal && it.externalAccountId) {
      const totalCost = Number((it.purchaseRateSnapshot * it.qty).toFixed(2));
      if (totalCost > 0) {
        await recordAccountTransaction({
          accountId: it.externalAccountId,
          type: 'OUT',
          category: 'external_purchase',
          amount: totalCost,
          referenceId: sale._id,
          note: `External Item (${it.name} x${it.qty}) on ${sale.invoiceNo}`,
          createdBy: cashierId,
          date: saleDate,
        });
      }
    }
  }

  const populated = await Sale.findById(sale._id)
    .populate('cashierId', 'name username')
    .lean();

  return { sale: populated, duplicate: false };
};
