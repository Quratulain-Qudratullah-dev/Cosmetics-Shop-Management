import { AccountTransaction } from '../models/AccountTransaction.js';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { recordAccountTransaction } from '../services/accountLedgerService.js';
import { createSaleService } from '../services/salesService.js';
import { serializeSaleForRole } from '../utils/posHelpers.js';

export const createSale = async (req, res, next) => {
  try {
    const { offlineId, items, discount, payments, note, createdAt } = req.body;
    const { sale, duplicate } = await createSaleService({
      offlineId,
      items,
      discount,
      payments,
      note,
      cashierId: req.user._id,
      createdAt,
    });

    return res.status(duplicate ? 200 : 201).json({
      message: duplicate ? 'Sale already synced.' : 'Sale completed successfully.',
      sale: serializeSaleForRole(req.user.role, sale),
      duplicate,
    });
  } catch (error) {
    return next(error);
  }
};

export const listSales = async (req, res, next) => {
  try {
    const { startDate, endDate, status, search, externalOnly } = req.query;
    const filter = {};

    if (status && ['completed', 'partially_returned', 'returned', 'voided'].includes(status)) {
      filter.status = status;
    }

    if (externalOnly === 'true') {
      filter['items.isExternal'] = true;
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ invoiceNo: regex }, { 'items.name': regex }];
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        filter.createdAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    // Employees see recent bills for lookup/reprint, never historical admin full-report dumps
    const sales = await Sale.find(filter)
      .populate('cashierId', 'name username')
      .sort({ createdAt: -1 })
      .limit(req.user.role === 'admin' ? 300 : 50)
      .lean();

    return res.json({
      sales: sales.map((s) => serializeSaleForRole(req.user.role, s)),
    });
  } catch (error) {
    return next(error);
  }
};

export const getSaleByInvoice = async (req, res, next) => {
  try {
    const invoiceNo = String(req.params.invoiceNo || '').trim();
    if (!invoiceNo) {
      return res.status(400).json({ message: 'Invoice number is required.' });
    }

    const sale = await Sale.findOne({ invoiceNo })
      .populate('cashierId', 'name username')
      .lean();

    if (!sale) {
      return res.status(404).json({ message: `Invoice "${invoiceNo}" not found.` });
    }

    return res.json({
      sale: serializeSaleForRole(req.user.role, sale),
    });
  } catch (error) {
    return next(error);
  }
};

export const voidSale = async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found.' });
    }

    if (sale.status === 'voided') {
      return res.status(400).json({ message: 'This invoice is already voided.' });
    }

    if (sale.status === 'partially_returned' || sale.status === 'returned') {
      return res.status(400).json({
        message: 'Cannot void an invoice that already has returns/exchanges recorded.',
      });
    }

    // Restore stock for inventory items
    await Promise.all(
      sale.items
        .filter((it) => !it.isExternal && it.productId)
        .map((it) => Product.findByIdAndUpdate(it.productId, { $inc: { stockQty: it.qty } }))
    );

    // Reverse payment IN transactions
    for (const pay of sale.payments) {
      if (pay.amount > 0) {
        await recordAccountTransaction({
          accountId: pay.accountId,
          type: 'OUT',
          category: 'manual_adjustment',
          amount: pay.amount,
          referenceId: sale._id,
          note: `Voided Invoice ${sale.invoiceNo}`,
          createdBy: req.user._id,
        });
      }
    }

    // Reverse external purchase OUT deductions
    for (const it of sale.items) {
      if (it.isExternal && it.externalAccountId) {
        const totalCost = Number((it.purchaseRateSnapshot * it.qty).toFixed(2));
        if (totalCost > 0) {
          await recordAccountTransaction({
            accountId: it.externalAccountId,
            type: 'IN',
            category: 'manual_adjustment',
            amount: totalCost,
            referenceId: sale._id,
            note: `Reversal of External Item on Voided ${sale.invoiceNo}`,
            createdBy: req.user._id,
          });
        }
      }
    }

    sale.status = 'voided';
    sale.voidedBy = req.user._id;
    sale.voidedAt = new Date();
    if (req.body.note) {
      sale.note = sale.note ? `${sale.note} | Void: ${req.body.note}` : String(req.body.note);
    }
    await sale.save();

    const populated = await Sale.findById(sale._id)
      .populate('cashierId', 'name username')
      .lean();

    return res.json({
      message: `Invoice ${sale.invoiceNo} voided, stock restored, and accounts reversed.`,
      sale: populated,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateSaleNote = async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found.' });
    }

    if (req.body.note !== undefined) {
      sale.note = String(req.body.note || '').trim();
    }
    await sale.save();

    return res.json({ message: 'Invoice updated.', sale });
  } catch (error) {
    return next(error);
  }
};

export const deleteVoidedSale = async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found.' });
    }
    if (sale.status !== 'voided') {
      return res.status(400).json({
        message: 'Void the invoice first so stock and accounts are reversed before deleting.',
      });
    }

    await AccountTransaction.deleteMany({ referenceId: sale._id });
    await sale.deleteOne();
    return res.json({ message: 'Voided invoice deleted permanently.' });
  } catch (error) {
    return next(error);
  }
};
