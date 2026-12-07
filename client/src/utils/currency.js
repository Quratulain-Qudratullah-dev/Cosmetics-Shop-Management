export const formatPKR = (amount, symbol = 'Rs.') => {
  const num = Number(amount || 0);
  const formatted = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${symbol} ${formatted}`;
};
