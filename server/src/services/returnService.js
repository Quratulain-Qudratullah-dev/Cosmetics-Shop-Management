import { Account } from '../models/Account.js';
import { Product } from '../models/Product.js';
import { ReturnRecord } from '../models/Return.js';
import { Sale } from '../models/Sale.js';
import { recordAccountTransaction } from './accountLedgerService.js';
import { computeReturnExchangeBalance, generateDocumentNo } from '../utils/posHelpers.js';

const generateUniqueReturnNo = async (date = new Date()) => {
  for (let i = 0; i < 10; i += 1) {
    const candidate = generateDocumentNo('RET', date);
    const exists = await ReturnRecord.exists({ returnNo: candidate });
    if (!exists) return candidate;
  }
  return `RET-${Date.now()}`;
};

const getItemMatchKey = (item) =>
  item.productId ? `P:${String(item.productId)}` : `E:${String(item.name).toLowerCase()}`;

export const createReturnService = async ({
  offlineId,
  originalSaleId,
  originalInvoiceNo,
  type = 'return',
  returnedItems = [],
  exchangeItems = [],
  accountId,
  reason,
  processedBy,
  createdAt,
}) => {
  if (offlineId) {
    const existing = await ReturnRecord.findOne({ offlineId })
      .populate('processedBy', 'name username')
      .populate('accountId', 'name type')
      .lean();
    if (existing) {
      return { returnRecord: existing, duplicate: true };
    }
  }

  if (!reason || !String(reason).trim()) {
    const err = new Error('A return/exchange reason is required for the audit trail.');
    err.statusCode = 400;
    throw err;
  }

  if (!['return', 'exchange'].includes(type)) {
    const err = new Error('Type must be return or exchange.');
    err.statusCode = 400;
    throw err;
  }

  if (!accountId) {
    const err = new Error('Payment/Refund account is required.');
    err.statusCode = 400;
    throw err;
  }

  const account = await Account.findOne({ _id: accountId, isActive: true }).lean();
  if (!account) {
    const err = new Error('Selected account was not found or is inactive.');
    err.statusCode = 404;
    throw err;
  }

  const sale = originalSaleId
    ? await Sale.findById(originalSaleId)
    : await Sale.findOne({ invoiceNo: String(originalInvoiceNo || '').trim() });

  if (!sale) {
    const err = new Error('Original sale invoice not found.');
    err.statusCode = 404;
    throw err;
  }

  if (sale.status === 'voided') {
    const err = new Error('Cannot process a return on a voided invoice.');
    err.statusCode = 400;
    throw err;
  }

  if (sale.status === 'returned') {
    const err = new Error('All items in this invoice have already been returned.');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(returnedItems) || returnedItems.length === 0) {
    const err = new Error('Select at least one item to return.');
    err.statusCode = 400;
    throw err;
  }

  // Tally already returned quantities from previous returns on this invoice
  const priorReturns = await ReturnRecord.find({ originalSaleId: sale._id }).lean();
  const alreadyReturnedByKey = new Map();
  for (const prev of priorReturns) {
    for (const rItem of prev.returnedItems || []) {
      const key = getItemMatchKey(rItem);
      alreadyReturnedByKey.set(key, (alreadyReturnedByKey.get(key) || 0) + Number(rItem.qty || 0));
    }
  }

  // Proportionally scale unit refund if a bill-level discount was applied
  const billScale = sale.subtotal > 0 ? sale.grandTotal / sale.subtotal : 1;
  const soldByKey = new Map();
  for (const sItem of sale.items) {
    const key = getItemMatchKey(sItem);
    const prevEntry = soldByKey.get(key);
    if (prevEntry) {
      prevEntry.qty += sItem.qty;
    } else {
      soldByKey.set(key, {
        ...sItem.toObject(),
        effectiveUnitPrice: Number(((sItem.lineTotal / sItem.qty) * billScale).toFixed(2)),
      });
    }
  }

  const preparedReturned = [];
  for (const raw of returnedItems) {
    const qty = Number(raw.qty);
    if (!Number.isFinite(qty) || qty < 1) {
      const err = new Error('Returned quantity must be at least 1.');
      err.statusCode = 400;
      throw err;
    }

    const key = getItemMatchKey(raw);
    const originalItem = soldByKey.get(key);
    if (!originalItem) {
      const err = new Error(`Item "${raw.name || raw.productId}" does not belong to invoice ${sale.invoiceNo}.`);
      err.statusCode = 400;
      throw err;
    }

    const prevQty = alreadyReturnedByKey.get(key) || 0;
    const remainingQty = originalItem.qty - prevQty;
    if (qty > remainingQty) {
      const err = new Error(
        `Cannot return ${qty} of "${originalItem.name}". Only ${remainingQty} remaining on this invoice.`
      );
      err.statusCode = 400;
      throw err;
    }

    alreadyReturnedByKey.set(key, prevQty + qty);

    preparedReturned.push({
      productId: originalItem.productId || null,
      name: originalItem.name,
      qty,
      refundUnitPrice:
        raw.refundUnitPrice !== undefined
          ? Number(raw.refundUnitPrice)
          : originalItem.effectiveUnitPrice,
      // CRITICAL SRS RULE: snapshot purchaseRate from original sale item
      purchaseRateSnapshot: Number(originalItem.purchaseRateSnapshot),
      restock: raw.restock !== undefined ? Boolean(raw.restock) : true,
      isExternal: Boolean(originalItem.isExternal),
    });
  }

  const preparedExchange = [];
  if (type === 'exchange') {
    if (!Array.isArray(exchangeItems) || exchangeItems.length === 0) {
      const err = new Error('Exchange requires at least one replacement item.');
      err.statusCode = 400;
      throw err;
    }
    for (const rawEx of exchangeItems) {
      const qty = Number(rawEx.qty);
      if (!rawEx.productId || !Number.isFinite(qty) || qty < 1) {
        const err = new Error('Each exchange item needs a valid product and quantity >= 1.');
        err.statusCode = 400;
        throw err;
      }
      const product = await Product.findById(rawEx.productId);
      if (!product || !product.isActive) {
        const err = new Error(`Replacement product not found: ${rawEx.productId}`);
        err.statusCode = 404;
        throw err;
      }
      preparedExchange.push({
        productId: product._id,
        name: product.variant ? `${product.name} (${product.variant})` : product.name,
        qty,
        purchaseRateSnapshot: Number(product.purchaseRate),
        sellingPrice:
          rawEx.sellingPrice !== undefined ? Number(rawEx.sellingPrice) : Number(product.sellingPrice),
      });
    }
  }

  const { netRefundAmount, netPayableAmount } = computeReturnExchangeBalance(
    preparedReturned,
    preparedExchange
  );

  const returnDate = createdAt ? new Date(createdAt) : new Date();
  const returnNo = await generateUniqueReturnNo(returnDate);

  const doc = {
    returnNo,
    originalSaleId: sale._id,
    originalInvoiceNo: sale.invoiceNo,
    type,
    returnedItems: preparedReturned,
    exchangeItems: preparedExchange,
    netRefundAmount,
    netPayableAmount,
    accountId: account._id,
    reason: String(reason).trim(),
    processedBy,
    createdAt: returnDate,
  };
  if (offlineId) {
    doc.offlineId = String(offlineId).trim();
  }

  const returnRecord = await ReturnRecord.create(doc);

  // Restock sellable returned inventory items (Damaged / Opened items have restock: false and are NOT added back)
  await Promise.all(
    preparedReturned
      .filter((it) => it.restock && !it.isExternal && it.productId)
      .map((it) => Product.findByIdAndUpdate(it.productId, { $inc: { stockQty: it.qty } }))
  );

  // Deduct stock for replacement exchange items
  await Promise.all(
    preparedExchange.map((it) =>
      Product.findByIdAndUpdate(it.productId, {
        $inc: { stockQty: -it.qty },
        $set: { lastSoldAt: returnDate },
      })
    )
  );

  // Record financial impact against selected account
  if (netRefundAmount > 0) {
    await recordAccountTransaction({
      accountId: account._id,
      type: 'OUT',
      category: 'return_refund',
      amount: netRefundAmount,
      referenceId: returnRecord._id,
      note: `${type === 'exchange' ? 'Exchange' : 'Return'} Refund (${returnNo} / ${sale.invoiceNo})`,
      createdBy: processedBy,
      date: returnDate,
    });
  } else if (netPayableAmount > 0) {
    await recordAccountTransaction({
      accountId: account._id,
      type: 'IN',
      category: 'sale',
      amount: netPayableAmount,
      referenceId: returnRecord._id,
      note: `Exchange Top-Up (${returnNo} / ${sale.invoiceNo})`,
      createdBy: processedBy,
      date: returnDate,
    });
  }

  // Determine whether original invoice is now fully returned or partially returned
  let allReturned = true;
  for (const [key, orig] of soldByKey.entries()) {
    if ((alreadyReturnedByKey.get(key) || 0) < orig.qty) {
      allReturned = false;
      break;
    }
  }
  sale.status = allReturned ? 'returned' : 'partially_returned';
  await sale.save();

  const populated = await ReturnRecord.findById(returnRecord._id)
    .populate('processedBy', 'name username')
    .populate('accountId', 'name type')
    .lean();

  return { returnRecord: populated, duplicate: false };
};
