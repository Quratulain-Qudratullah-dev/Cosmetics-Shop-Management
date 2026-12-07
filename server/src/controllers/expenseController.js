import { Account } from '../models/Account.js';
import { AccountTransaction } from '../models/AccountTransaction.js';
import {
  ALL_EXPENSE_CATEGORIES,
  Expense,
  FIXED_EXPENSE_CATEGORIES,
} from '../models/Expense.js';
import { recordAccountTransaction } from '../services/accountLedgerService.js';

export const listExpenses = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const filter = {};

    if (!isAdmin) {
      // Employees only see their own daily petty entries; never fixed monthly expenses
      filter.addedBy = req.user._id;
      filter.isFixed = false;
    } else {
      const { startDate, endDate, category, isFixed, addedBy, accountId } = req.query;

      if (category && ALL_EXPENSE_CATEGORIES.includes(category)) {
        filter.category = category;
      }
      if (isFixed === 'true' || isFixed === 'false') {
        filter.isFixed = isFixed === 'true';
      }
      if (addedBy) filter.addedBy = addedBy;
      if (accountId) filter.accountId = accountId;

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
    }

    const expenses = await Expense.find(filter)
      .populate('accountId', 'name type')
      .populate('addedBy', 'name username role')
      .sort({ date: -1, createdAt: -1 })
      .limit(isAdmin ? 500 : 50)
      .lean();

    if (!isAdmin) {
      return res.json({ expenses });
    }

    let totalAmount = 0;
    let fixedTotal = 0;
    let variableTotal = 0;
    const byCategory = {};

    for (const exp of expenses) {
      const amt = Number(exp.amount || 0);
      totalAmount += amt;
      if (exp.isFixed) fixedTotal += amt;
      else variableTotal += amt;
      byCategory[exp.category] = Number(((byCategory[exp.category] || 0) + amt).toFixed(2));
    }

    return res.json({
      expenses,
      summary: {
        totalAmount: Number(totalAmount.toFixed(2)),
        fixedTotal: Number(fixedTotal.toFixed(2)),
        variableTotal: Number(variableTotal.toFixed(2)),
        byCategory,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const createExpense = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const {
      offlineId,
      title,
      category = 'daily_misc',
      amount,
      isFixed,
      accountId,
      note = '',
      date,
    } = req.body;

    // Idempotency check for offline sync readiness
    if (offlineId) {
      const existing = await Expense.findOne({ offlineId })
        .populate('accountId', 'name type')
        .populate('addedBy', 'name username role')
        .lean();
      if (existing) {
        return res.json({
          message: 'Expense already synced.',
          expense: existing,
          duplicate: true,
        });
      }
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Expense title is required.' });
    }

    if (!ALL_EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `Category must be one of: ${ALL_EXPENSE_CATEGORIES.join(', ')}`,
      });
    }

    const derivedIsFixed =
      isFixed !== undefined ? Boolean(isFixed) : FIXED_EXPENSE_CATEGORIES.includes(category);

    if (!isAdmin && (derivedIsFixed || FIXED_EXPENSE_CATEGORIES.includes(category))) {
      return res.status(403).json({
        message: 'Employees can only add daily petty expenses, not fixed monthly expenses.',
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Expense amount must be greater than 0.' });
    }

    if (!accountId) {
      return res.status(400).json({ message: 'Payment account is required.' });
    }

    const expenseDate = date ? new Date(date) : new Date();

    const expenseData = {
      title: String(title).trim(),
      category,
      amount: numericAmount,
      isFixed: derivedIsFixed,
      accountId,
      note: String(note || '').trim(),
      addedBy: req.user._id,
      date: expenseDate,
    };
    if (offlineId) {
      expenseData.offlineId = String(offlineId).trim();
    }

    const expense = await Expense.create(expenseData);

    await recordAccountTransaction({
      accountId,
      type: 'OUT',
      category: 'expense',
      amount: numericAmount,
      referenceId: expense._id,
      note: `${derivedIsFixed ? 'Fixed' : 'Daily'} Expense: ${expense.title}`,
      createdBy: req.user._id,
      date: expenseDate,
    });

    const populated = await Expense.findById(expense._id)
      .populate('accountId', 'name type')
      .populate('addedBy', 'name username role')
      .lean();

    return res.status(201).json({
      message: 'Expense recorded successfully.',
      expense: populated,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found.' });
    }

    const { title, category, amount, isFixed, accountId, note, date } = req.body;
    const oldAmount = Number(expense.amount);
    const oldAccountId = String(expense.accountId);

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ message: 'Expense title cannot be empty.' });
      }
      expense.title = String(title).trim();
    }

    if (category !== undefined) {
      if (!ALL_EXPENSE_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: 'Invalid expense category.' });
      }
      expense.category = category;
      if (isFixed === undefined) {
        expense.isFixed = FIXED_EXPENSE_CATEGORIES.includes(category);
      }
    }

    if (isFixed !== undefined) expense.isFixed = Boolean(isFixed);
    if (note !== undefined) expense.note = String(note || '').trim();
    if (date !== undefined) expense.date = new Date(date);

    const newAmount = amount !== undefined ? Number(amount) : oldAmount;
    if (!Number.isFinite(newAmount) || newAmount <= 0) {
      return res.status(400).json({ message: 'Expense amount must be greater than 0.' });
    }
    const newAccountId = accountId ? String(accountId) : oldAccountId;

    if (newAmount !== oldAmount || newAccountId !== oldAccountId) {
      // Reverse previous account ledger deduction and record the updated one
      await Account.findByIdAndUpdate(oldAccountId, { $inc: { currentBalance: oldAmount } });
      await AccountTransaction.deleteMany({ referenceId: expense._id, category: 'expense' });

      await recordAccountTransaction({
        accountId: newAccountId,
        type: 'OUT',
        category: 'expense',
        amount: newAmount,
        referenceId: expense._id,
        note: `${expense.isFixed ? 'Fixed' : 'Daily'} Expense: ${expense.title}`,
        createdBy: req.user._id,
        date: expense.date,
      });

      expense.amount = newAmount;
      expense.accountId = newAccountId;
    }

    await expense.save();
    const populated = await Expense.findById(expense._id)
      .populate('accountId', 'name type')
      .populate('addedBy', 'name username role')
      .lean();

    return res.json({
      message: 'Expense updated successfully.',
      expense: populated,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found.' });
    }

    await Account.findByIdAndUpdate(expense.accountId, {
      $inc: { currentBalance: Number(expense.amount) },
    });
    await AccountTransaction.deleteMany({
      referenceId: expense._id,
      category: 'expense',
    });

    await expense.deleteOne();
    return res.json({ message: 'Expense deleted and account balance restored.' });
  } catch (error) {
    return next(error);
  }
};
