import { ReturnRecord } from '../models/Return.js';
import { createReturnService } from '../services/returnService.js';
import { serializeReturnForRole } from '../utils/posHelpers.js';

export const createReturn = async (req, res, next) => {
  try {
    const {
      offlineId,
      originalSaleId,
      originalInvoiceNo,
      type,
      returnedItems,
      exchangeItems,
      accountId,
      reason,
      createdAt,
    } = req.body;

    const { returnRecord, duplicate } = await createReturnService({
      offlineId,
      originalSaleId,
      originalInvoiceNo,
      type,
      returnedItems,
      exchangeItems,
      accountId,
      reason,
      processedBy: req.user._id,
      createdAt,
    });

    return res.status(duplicate ? 200 : 201).json({
      message: duplicate ? 'Return already synced.' : 'Return/Exchange processed successfully.',
      returnRecord: serializeReturnForRole(req.user.role, returnRecord),
      duplicate,
    });
  } catch (error) {
    return next(error);
  }
};

export const listReturns = async (req, res, next) => {
  try {
    const { startDate, endDate, type, invoiceNo } = req.query;
    const filter = {};

    if (type && ['return', 'exchange'].includes(type)) {
      filter.type = type;
    }
    if (invoiceNo && String(invoiceNo).trim()) {
      filter.originalInvoiceNo = new RegExp(String(invoiceNo).trim(), 'i');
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

    const returns = await ReturnRecord.find(filter)
      .populate('processedBy', 'name username')
      .populate('accountId', 'name type')
      .sort({ createdAt: -1 })
      .limit(req.user.role === 'admin' ? 300 : 50)
      .lean();

    return res.json({
      returns: returns.map((r) => serializeReturnForRole(req.user.role, r)),
    });
  } catch (error) {
    return next(error);
  }
};
