import mongoose from 'mongoose';
import { Account } from '../models/Account.js';
import { AccountTransaction } from '../models/AccountTransaction.js';
import { Product } from '../models/Product.js';
import { recordAccountTransaction } from '../services/accountLedgerService.js';

export const listAccounts = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';

    if (!isAdmin) {
      // Strictly strip balances & account numbers for employees (needed only for payment mode selection)
      const accounts = await Account.find({ isActive: true })
        .select('_id name type isActive')
        .sort({ type: 1, name: 1 })
        .lean();
      return res.json({ accounts });
    }

    const filter = req.query.active === 'true' ? { isActive: true } : {};
    const accounts = await Account.find(filter).sort({ type: 1, name: 1 }).lean();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const todayAgg = await AccountTransaction.aggregate([
      { $match: { date: { $gte: startOfToday } } },
      {
        $group: {
          _id: { accountId: '$accountId', type: '$type' },
          total: { $sum: '$amount' },
        },
      },
    ]);

    const todayMap = new Map();
    for (const row of todayAgg) {
      const idStr = String(row._id.accountId);
      const entry = todayMap.get(idStr) || { todayIn: 0, todayOut: 0 };
      if (row._id.type === 'IN') entry.todayIn = row.total;
      if (row._id.type === 'OUT') entry.todayOut = row.total;
      todayMap.set(idStr, entry);
    }

    const enriched = accounts.map((acc) => {
      const stats = todayMap.get(String(acc._id)) || { todayIn: 0, todayOut: 0 };
      return {
        ...acc,
        todayIn: Number(stats.todayIn.toFixed(2)),
        todayOut: Number(stats.todayOut.toFixed(2)),
      };
    });

    return res.json({ accounts: enriched });
  } catch (error) {
    return next(error);
  }
};

export const createAccount = async (req, res, next) => {
  try {
    const { name, type, accountNumber = '', initialBalance = 0 } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Account name is required.' });
    }
    if (!['cash', 'bank', 'wallet'].includes(type)) {
      return res.status(400).json({ message: 'Account type must be cash, bank, or wallet.' });
    }

    const numericInitial = Number(initialBalance || 0);
    if (!Number.isFinite(numericInitial) || numericInitial < 0) {
      return res.status(400).json({ message: 'Initial balance must be 0 or greater.' });
    }

    const account = await Account.create({
      name: String(name).trim(),
      type,
      accountNumber: String(accountNumber || '').trim(),
      currentBalance: 0,
      isActive: true,
    });

    let finalAccount = account;
    if (numericInitial > 0) {
      const result = await recordAccountTransaction({
        accountId: account._id,
        type: 'IN',
        category: 'manual_adjustment',
        amount: numericInitial,
        note: 'Opening account balance',
        createdBy: req.user._id,
      });
      finalAccount = result.account;
    }

    return res.status(201).json({
      message: 'Account created successfully.',
      account: finalAccount,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAccount = async (req, res, next) => {
  try {
    const account = await Account.findById(req.params.id);
    if (!account) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    const { name, type, accountNumber, isActive } = req.body;
    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Account name cannot be empty.' });
      }
      account.name = String(name).trim();
    }
    if (type !== undefined) {
      if (!['cash', 'bank', 'wallet'].includes(type)) {
        return res.status(400).json({ message: 'Invalid account type.' });
      }
      account.type = type;
    }
    if (accountNumber !== undefined) account.accountNumber = String(accountNumber || '').trim();
    if (isActive !== undefined) account.isActive = Boolean(isActive);

    await account.save();
    return res.json({ message: 'Account updated successfully.', account });
  } catch (error) {
    return next(error);
  }
};

export const deleteAccount = async (req, res, next) => {
  try {
    const account = await Account.findById(req.params.id);
    if (!account) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    const hasTx = await AccountTransaction.exists({ accountId: account._id });
    if (hasTx) {
      account.isActive = false;
      await account.save();
      return res.json({ message: 'Account archived (has transaction history).', account });
    }

    await account.deleteOne();
    return res.json({ message: 'Account deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};

export const recordManualAdjustment = async (req, res, next) => {
  try {
    const { type, amount, note = '', date } = req.body;

    if (!['IN', 'OUT'].includes(type)) {
      return res.status(400).json({ message: 'Adjustment type must be IN (Deposit) or OUT (Withdrawal).' });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Amount must be greater than 0.' });
    }

    const { account, transaction } = await recordAccountTransaction({
      accountId: req.params.id,
      type,
      category: 'manual_adjustment',
      amount: numericAmount,
      note: String(note || '').trim() || (type === 'IN' ? 'Owner deposit' : 'Owner withdrawal'),
      createdBy: req.user._id,
      date: date ? new Date(date) : new Date(),
    });

    return res.status(201).json({
      message: `${type === 'IN' ? 'Deposit' : 'Withdrawal'} recorded successfully.`,
      account,
      transaction,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAccountTransactions = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid account ID.' });
    }

    const account = await Account.findById(id).lean();
    if (!account) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    const { startDate, endDate, type, category } = req.query;
    const filter = { accountId: account._id };

    if (type && ['IN', 'OUT'].includes(type)) filter.type = type;
    if (category) filter.category = category;

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        filter.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const transactions = await AccountTransaction.find(filter)
      .populate('createdBy', 'name role')
      .sort({ date: -1, createdAt: -1 })
      .limit(250)
      .lean();

    let totalIn = 0;
    let totalOut = 0;
    for (const tx of transactions) {
      if (tx.type === 'IN') totalIn += Number(tx.amount || 0);
      if (tx.type === 'OUT') totalOut += Number(tx.amount || 0);
    }

    return res.json({
      account,
      transactions,
      summary: {
        totalIn: Number(totalIn.toFixed(2)),
        totalOut: Number(totalOut.toFixed(2)),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getOverallLedger = async (req, res, next) => {
  try {
    const { accountId, type, category, startDate, endDate, search } = req.query;
    const filter = {};

    if (accountId && accountId !== 'all') {
      if (!mongoose.Types.ObjectId.isValid(accountId)) {
        return res.status(400).json({ message: 'Invalid account ID.' });
      }
      filter.accountId = new mongoose.Types.ObjectId(accountId);
    }

    if (type && ['IN', 'OUT'].includes(type)) {
      filter.type = type;
    }

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        filter.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(
        String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
      filter.note = regex;
    }

    const [transactionsAsc, activeAccounts, inventoryAgg] = await Promise.all([
      AccountTransaction.find(filter)
        .populate('accountId', 'name type')
        .populate('createdBy', 'name role')
        .sort({ date: 1, createdAt: 1 })
        .limit(500)
        .lean(),
      Account.find({ isActive: true }).select('_id name type currentBalance').lean(),
      Product.aggregate([
        { $match: { isActive: true } },
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            totalStockUnits: { $sum: { $max: [0, '$stockQty'] } },
            totalPurchaseValue: {
              $sum: { $multiply: [{ $max: [0, '$stockQty'] }, '$purchaseRate'] },
            },
            totalSaleValue: {
              $sum: { $multiply: [{ $max: [0, '$stockQty'] }, '$sellingPrice'] },
            },
          },
        },
      ]),
    ]);

    let runningBalance = 0;
    let totalIn = 0;
    let totalOut = 0;
    const dailyMap = new Map();

    const withRunning = transactionsAsc.map((tx) => {
      const amt = Number(tx.amount || 0);
      if (tx.type === 'IN') {
        totalIn += amt;
        runningBalance += amt;
      } else {
        totalOut += amt;
        runningBalance -= amt;
      }

      const d = new Date(tx.date || tx.createdAt);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const dayEntry = dailyMap.get(dateKey) || {
        date: dateKey,
        salesTotal: 0,
        totalIn: 0,
        totalOut: 0,
        net: 0,
        txCount: 0,
      };
      if (tx.type === 'IN') {
        dayEntry.totalIn += amt;
        if (tx.category === 'sale') dayEntry.salesTotal += amt;
      } else {
        dayEntry.totalOut += amt;
      }
      dayEntry.net = dayEntry.totalIn - dayEntry.totalOut;
      dayEntry.txCount += 1;
      dailyMap.set(dateKey, dayEntry);

      return {
        ...tx,
        dateKey,
        runningBalance: Number(runningBalance.toFixed(2)),
      };
    });

    const dailySummary = Array.from(dailyMap.values())
      .map((day) => ({
        ...day,
        salesTotal: Number(day.salesTotal.toFixed(2)),
        totalIn: Number(day.totalIn.toFixed(2)),
        totalOut: Number(day.totalOut.toFixed(2)),
        net: Number(day.net.toFixed(2)),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    // Return newest-first for ledger table display
    withRunning.reverse();

    const totalAccountBalance = activeAccounts.reduce(
      (sum, acc) => sum + Number(acc.currentBalance || 0),
      0
    );

    const inv = inventoryAgg[0] || {
      totalProducts: 0,
      totalStockUnits: 0,
      totalPurchaseValue: 0,
      totalSaleValue: 0,
    };
    const totalPurchaseValue = Number((inv.totalPurchaseValue || 0).toFixed(2));
    const totalSaleValue = Number((inv.totalSaleValue || 0).toFixed(2));

    return res.json({
      transactions: withRunning,
      dailySummary,
      summary: {
        totalIn: Number(totalIn.toFixed(2)),
        totalOut: Number(totalOut.toFixed(2)),
        netFlow: Number((totalIn - totalOut).toFixed(2)),
        totalAccountBalance: Number(totalAccountBalance.toFixed(2)),
        transactionCount: withRunning.length,
      },
      inventoryValuation: {
        totalProducts: inv.totalProducts || 0,
        totalStockUnits: inv.totalStockUnits || 0,
        totalPurchaseValue,
        totalSaleValue,
        expectedProfitValue: Number((totalSaleValue - totalPurchaseValue).toFixed(2)),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const createLedgerEntry = async (req, res, next) => {
  try {
    const { accountId, type, amount, note = '', date } = req.body;

    if (!accountId || !mongoose.Types.ObjectId.isValid(accountId)) {
      return res.status(400).json({ message: 'Please select a valid account.' });
    }
    if (!['IN', 'OUT'].includes(type)) {
      return res.status(400).json({ message: 'Entry type must be IN (+) or OUT (-).' });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Amount must be greater than 0.' });
    }

    const trimmedNote = String(note || '').trim();
    if (!trimmedNote) {
      return res.status(400).json({ message: 'Description / note is required for ledger entries.' });
    }

    const { account, transaction } = await recordAccountTransaction({
      accountId,
      type,
      category: 'manual_adjustment',
      amount: numericAmount,
      note: trimmedNote,
      createdBy: req.user._id,
      date: date ? new Date(date) : new Date(),
    });

    return res.status(201).json({
      message: `Ledger ${type === 'IN' ? 'credit (+)' : 'debit (-)'} recorded successfully.`,
      account,
      transaction,
    });
  } catch (error) {
    return next(error);
  }
};
