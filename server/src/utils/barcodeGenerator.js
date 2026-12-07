import crypto from 'node:crypto';

/**
 * Computes the EAN-13 check digit for a 12-digit numeric string.
 */
export const computeEan13CheckDigit = (twelveDigits) => {
  const digits = String(twelveDigits);
  if (!/^\d{12}$/.test(digits)) {
    throw new Error('EAN-13 base must be exactly 12 numeric digits.');
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const num = Number(digits[i]);
    sum += i % 2 === 0 ? num : num * 3;
  }
  return String((10 - (sum % 10)) % 10);
};

/**
 * Generates a valid EAN-13 barcode using the '20' in-store retail prefix.
 */
export const generateEan13Candidate = () => {
  // 20 + 10 random digits + 1 check digit = 13 digits
  const randomTen = String(crypto.randomInt(0, 10_000_000_000)).padStart(10, '0');
  const base12 = `20${randomTen}`;
  return `${base12}${computeEan13CheckDigit(base12)}`;
};
