import { Account } from '../models/Account.js';
import { AccountTransaction } from '../models/AccountTransaction.js';

/**
 * Records an IN or OUT ledger entry against an active account and atomically updates currentBalance.
 */
export const recordAccountTransaction = async ({
  accountId,
  type,
  category,
  amount,
  referenceId = null,
  note = '',
  createdBy,
  date = new Date(),
}) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    const err = new Error('Transaction amount must be greater than 0.');
    err.statusCode = 400;
    throw err;
  }

  const delta = type === 'IN' ? numericAmount : -numericAmount;

  const account = await Account.findOneAndUpdate(
    { _id: accountId, isActive: true },
    { $inc: { currentBalance: delta } },
    { new: true }
  );

  if (!account) {
    const err = new Error('Selected payment account was not found or is inactive.');
    err.statusCode = 404;
    throw err;
  }

  const tx = await AccountTransaction.create({
    accountId: account._id,
    type,
    category,
    amount: numericAmount,
    referenceId,
    note,
    createdBy,
    date,
  });

  return { account, transaction: tx };
};
