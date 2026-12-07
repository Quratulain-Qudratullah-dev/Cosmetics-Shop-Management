import { Expense, FIXED_EXPENSE_CATEGORIES } from '../models/Expense.js';
import { recordAccountTransaction } from '../services/accountLedgerService.js';
import { createReturnService } from '../services/returnService.js';
import { createSaleService } from '../services/salesService.js';

export const processSyncBatch = async (req, res, next) => {
  try {
    const { operations } = req.body;
    if (!Array.isArray(operations)) {
      return res.status(400).json({ message: 'operations must be an array.' });
    }

    // Process chronologically so stock & balances reconcile in exact order
    const sorted = [...operations].sort(
      (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );

    const results = [];
    let syncedCount = 0;
    let failedCount = 0;

    for (const op of sorted) {
      const { offlineId, type, createdAt, payload = {} } = op || {};
      if (!offlineId || !type) {
        failedCount += 1;
        results.push({
          offlineId: offlineId || null,
          type: type || 'unknown',
          status: 'failed',
          error: 'Missing offlineId or type.',
        });
        continue;
      }

      try {
        if (type === 'sale') {
          const { duplicate } = await createSaleService({
            ...payload,
            offlineId,
            cashierId: req.user._id,
            createdAt: createdAt || payload.createdAt,
          });
          syncedCount += 1;
          results.push({
            offlineId,
            type,
            status: duplicate ? 'duplicate' : 'synced',
          });
        } else if (type === 'return') {
          const { duplicate } = await createReturnService({
            ...payload,
            offlineId,
            processedBy: req.user._id,
            createdAt: createdAt || payload.createdAt,
          });
          syncedCount += 1;
          results.push({
            offlineId,
            type,
            status: duplicate ? 'duplicate' : 'synced',
          });
        } else if (type === 'expense') {
          const category = payload.category || 'daily_misc';
          const isFixed =
            payload.isFixed !== undefined
              ? Boolean(payload.isFixed)
              : FIXED_EXPENSE_CATEGORIES.includes(category);

          if (req.user.role !== 'admin' && (isFixed || FIXED_EXPENSE_CATEGORIES.includes(category))) {
            throw Object.assign(
              new Error('Employees can only add daily petty expenses.'),
              { statusCode: 403 }
            );
          }

          const existing = await Expense.findOne({ offlineId }).lean();
          if (existing) {
            syncedCount += 1;
            results.push({ offlineId, type, status: 'duplicate' });
            continue;
          }

          const expDate = createdAt ? new Date(createdAt) : new Date();
          const expense = await Expense.create({
            offlineId,
            title: String(payload.title || '').trim(),
            category,
            amount: Number(payload.amount),
            isFixed,
            accountId: payload.accountId,
            note: String(payload.note || '').trim(),
            addedBy: req.user._id,
            date: expDate,
          });

          await recordAccountTransaction({
            accountId: payload.accountId,
            type: 'OUT',
            category: 'expense',
            amount: Number(payload.amount),
            referenceId: expense._id,
            note: `${isFixed ? 'Fixed' : 'Daily'} Expense: ${expense.title}`,
            createdBy: req.user._id,
            date: expDate,
          });

          syncedCount += 1;
          results.push({ offlineId, type, status: 'synced' });
        } else {
          failedCount += 1;
          results.push({
            offlineId,
            type,
            status: 'failed',
            error: `Unsupported sync operation type: ${type}`,
          });
        }
      } catch (err) {
        failedCount += 1;
        results.push({
          offlineId,
          type,
          status: 'failed',
          error: err.message || 'Sync error',
        });
      }
    }

    return res.json({
      syncedCount,
      failedCount,
      results,
    });
  } catch (error) {
    return next(error);
  }
};
