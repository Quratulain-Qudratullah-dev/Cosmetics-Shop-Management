/**
 * Computes Expected Cash in Drawer for a shift per SRS Module 5:
 * Expected Cash = Opening Cash + Cash Sales - Cash Refunds - Cash Expenses
 *                 - Cash External Purchases - Cash Supplier Payments (+ manual cash adjustments)
 */
export const computeExpectedShiftCash = ({ openingCash = 0, cashTransactions = [] }) => {
  let cashSales = 0;
  let cashRefunds = 0;
  let cashExpenses = 0;
  let cashExternalPurchases = 0;
  let cashSupplierPayments = 0;
  let cashManualNet = 0;

  for (const tx of cashTransactions) {
    const amount = Number(tx.amount || 0);
    if (tx.category === 'sale' && tx.type === 'IN') {
      cashSales += amount;
    } else if (tx.category === 'return_refund' && tx.type === 'OUT') {
      cashRefunds += amount;
    } else if (tx.category === 'expense' && tx.type === 'OUT') {
      cashExpenses += amount;
    } else if (tx.category === 'external_purchase' && tx.type === 'OUT') {
      cashExternalPurchases += amount;
    } else if (tx.category === 'supplier_payment' && tx.type === 'OUT') {
      cashSupplierPayments += amount;
    } else if (tx.category === 'manual_adjustment') {
      cashManualNet += tx.type === 'IN' ? amount : -amount;
    }
  }

  const opening = Number(openingCash || 0);
  const expectedCash = Number(
    (
      opening +
      cashSales -
      cashRefunds -
      cashExpenses -
      cashExternalPurchases -
      cashSupplierPayments +
      cashManualNet
    ).toFixed(2)
  );

  return {
    openingCash: opening,
    expectedCash,
    breakdown: {
      cashSales: Number(cashSales.toFixed(2)),
      cashRefunds: Number(cashRefunds.toFixed(2)),
      cashExpenses: Number(cashExpenses.toFixed(2)),
      cashExternalPurchases: Number(cashExternalPurchases.toFixed(2)),
      cashSupplierPayments: Number(cashSupplierPayments.toFixed(2)),
      cashManualNet: Number(cashManualNet.toFixed(2)),
    },
  };
};

/**
 * Formats a local YYYY-MM-DD date string.
 */
export const toLocalDateKey = (date = new Date()) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
