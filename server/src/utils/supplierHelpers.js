/**
 * Builds a chronological Khata statement with running payable balance
 * from openingBalance, purchases, and payments.
 */
export const buildSupplierLedger = (supplier, purchases = [], payments = []) => {
  let runningBalance = Number(supplier?.openingBalance || 0);

  const entries = [];

  if (runningBalance !== 0) {
    entries.push({
      id: `opening-${supplier._id}`,
      entryType: 'opening_balance',
      date: supplier.createdAt,
      reference: 'Opening Balance',
      description: 'Initial payable balance',
      debit: runningBalance > 0 ? runningBalance : 0,
      credit: runningBalance < 0 ? Math.abs(runningBalance) : 0,
      runningBalance,
    });
  }

  const rawEvents = [
    ...purchases.map((p) => ({
      kind: 'purchase',
      date: new Date(p.date || p.createdAt),
      doc: p,
    })),
    ...payments.map((pay) => ({
      kind: 'payment',
      date: new Date(pay.date || pay.createdAt),
      doc: pay,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const event of rawEvents) {
    if (event.kind === 'purchase') {
      const p = event.doc;
      const totalAmount = Number(p.totalAmount || 0);
      const paidAmount = Number(p.paidAmount || 0);
      const balanceAdded = Number(p.balanceAdded ?? totalAmount - paidAmount);
      runningBalance += balanceAdded;

      entries.push({
        id: String(p._id),
        entryType: 'purchase',
        date: event.date,
        reference: p.invoiceRef || `PUR-${String(p._id).slice(-6).toUpperCase()}`,
        description: `${p.items?.length || 0} item(s) purchased${
          paidAmount > 0 ? ` (Paid Rs. ${paidAmount.toLocaleString('en-PK')} upfront)` : ' (On Credit)'
        }`,
        totalAmount,
        paidAmount,
        debit: totalAmount,
        credit: paidAmount,
        balanceDelta: balanceAdded,
        runningBalance,
        paymentAccount: p.paymentAccountId?.name || null,
        items: p.items || [],
        note: p.note || '',
        addedBy: p.addedBy?.name || '',
      });
    } else {
      const pay = event.doc;
      const amount = Number(pay.amount || 0);
      runningBalance -= amount;

      entries.push({
        id: String(pay._id),
        entryType: 'payment',
        date: event.date,
        reference: `PAY-${String(pay._id).slice(-6).toUpperCase()}`,
        description: `Payment via ${pay.paymentAccountId?.name || 'Account'}`,
        debit: 0,
        credit: amount,
        balanceDelta: -amount,
        runningBalance,
        paymentAccount: pay.paymentAccountId?.name || null,
        note: pay.note || '',
        addedBy: pay.addedBy?.name || '',
      });
    }
  }

  return {
    openingBalance: Number(supplier?.openingBalance || 0),
    currentBalance: runningBalance,
    entries,
  };
};
