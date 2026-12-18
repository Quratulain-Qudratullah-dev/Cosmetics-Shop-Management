import crypto from 'node:crypto';

/**
 * Generates a unique receipt-friendly invoice/return code, e.g., INV-261203-A4F9
 */
export const generateDocumentNo = (prefix = 'INV', date = new Date()) => {
  const d = new Date(date);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
};

/**
 * Computes line totals, subtotal, discount, and grandTotal for POS checkout.
 */
export const computeSaleTotals = (items = [], billDiscount = 0) => {
  let subtotal = 0;

  const computedItems = items.map((item) => {
    const qty = Number(item.qty);
    const sellingPrice = Number(item.sellingPrice);
    const itemDiscount = Number(item.itemDiscount || 0);
    const gross = qty * sellingPrice;
    const clampedDiscount = Math.min(gross, Math.max(0, itemDiscount));
    const lineTotal = Number((gross - clampedDiscount).toFixed(2));
    subtotal += lineTotal;

    return {
      ...item,
      qty,
      sellingPrice,
      itemDiscount: Number(clampedDiscount.toFixed(2)),
      lineTotal,
    };
  });

  subtotal = Number(subtotal.toFixed(2));
  const clampedBillDiscount = Math.min(subtotal, Math.max(0, Number(billDiscount || 0)));
  const grandTotal = Number((subtotal - clampedBillDiscount).toFixed(2));

  return {
    items: computedItems,
    subtotal,
    discount: Number(clampedBillDiscount.toFixed(2)),
    grandTotal,
  };
};

/**
 * Validates that no item is sold below its purchase rate and total discounts
 * do not reduce any item or the overall bill below purchase cost.
 */
export const validateSalePricingAgainstCost = (items = [], billDiscount = 0) => {
  let totalPurchaseCost = 0;
  let totalSubtotal = 0;

  for (const item of items) {
    const qty = Number(item.qty || 0);
    const sellingPrice = Number(item.sellingPrice || 0);
    const purchaseRate = Number(item.purchaseRateSnapshot ?? item.purchaseCost ?? 0);
    const itemDiscount = Math.max(0, Number(item.itemDiscount || 0));

    if (sellingPrice + 0.001 < purchaseRate) {
      return {
        valid: false,
        message: `"${item.name}" cannot be sold below its purchase price.`,
      };
    }

    const lineCost = Number((qty * purchaseRate).toFixed(2));
    const lineTotal = Number((qty * sellingPrice - itemDiscount).toFixed(2));
    if (lineTotal + 0.001 < lineCost) {
      const maxItemDiscount = Math.max(0, Number((qty * (sellingPrice - purchaseRate)).toFixed(2)));
      return {
        valid: false,
        message: `Discount on "${item.name}" exceeds allowed limit (cannot sell below purchase amount; max discount: ${maxItemDiscount}).`,
      };
    }

    totalPurchaseCost += lineCost;
    totalSubtotal += lineTotal;
  }

  totalPurchaseCost = Number(totalPurchaseCost.toFixed(2));
  totalSubtotal = Number(totalSubtotal.toFixed(2));
  const clampedBillDiscount = Math.max(0, Number(billDiscount || 0));
  const grandTotal = Number((totalSubtotal - clampedBillDiscount).toFixed(2));

  if (grandTotal + 0.001 < totalPurchaseCost) {
    const maxBillDiscount = Math.max(0, Number((totalSubtotal - totalPurchaseCost).toFixed(2)));
    return {
      valid: false,
      message: `Bill discount is too high — grand total cannot be less than purchase amount (max bill discount: ${maxBillDiscount}).`,
    };
  }

  return {
    valid: true,
    totalPurchaseCost,
    maxBillDiscount: Math.max(0, Number((totalSubtotal - totalPurchaseCost).toFixed(2))),
  };
};

/**
 * Computes net refund or net customer payable for returns & direct exchanges.
 */
export const computeReturnExchangeBalance = (returnedItems = [], exchangeItems = []) => {
  const returnedTotal = returnedItems.reduce(
    (sum, item) => sum + Number(item.qty || 0) * Number(item.refundUnitPrice || 0),
    0
  );
  const exchangeTotal = exchangeItems.reduce(
    (sum, item) => sum + Number(item.qty || 0) * Number(item.sellingPrice || 0),
    0
  );

  const diff = Number((returnedTotal - exchangeTotal).toFixed(2));
  return {
    returnedTotal: Number(returnedTotal.toFixed(2)),
    exchangeTotal: Number(exchangeTotal.toFixed(2)),
    netRefundAmount: diff > 0 ? diff : 0,
    netPayableAmount: diff < 0 ? Math.abs(diff) : 0,
  };
};

/**
 * Strips purchaseRateSnapshot and external cost/account metadata from Sale responses for employees.
 */
export const serializeSaleForRole = (role, sale) => {
  if (!sale) return sale;
  const plain = typeof sale.toObject === 'function' ? sale.toObject() : { ...sale };
  if (role === 'admin') return plain;

  if (Array.isArray(plain.items)) {
    plain.items = plain.items.map((it) => {
      const copy = { ...it };
      delete copy.purchaseRateSnapshot;
      delete copy.externalAccountId;
      return copy;
    });
  }
  return plain;
};

/**
 * Strips purchaseRateSnapshot from Return responses for employees.
 */
export const serializeReturnForRole = (role, ret) => {
  if (!ret) return ret;
  const plain = typeof ret.toObject === 'function' ? ret.toObject() : { ...ret };
  if (role === 'admin') return plain;

  if (Array.isArray(plain.returnedItems)) {
    plain.returnedItems = plain.returnedItems.map((it) => {
      const copy = { ...it };
      delete copy.purchaseRateSnapshot;
      return copy;
    });
  }
  if (Array.isArray(plain.exchangeItems)) {
    plain.exchangeItems = plain.exchangeItems.map((it) => {
      const copy = { ...it };
      delete copy.purchaseRateSnapshot;
      return copy;
    });
  }
  return plain;
};
