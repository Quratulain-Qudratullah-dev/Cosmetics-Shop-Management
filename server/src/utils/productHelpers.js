import { sanitizeForRole } from '../middleware/auth.js';

export const EMPLOYEE_RESTRICTED_PRODUCT_FIELDS = ['purchaseRate', 'defaultSupplierId'];

export const serializeProductForRole = (role, product) => {
  const sanitized = sanitizeForRole(role, product, EMPLOYEE_RESTRICTED_PRODUCT_FIELDS);
  if (role !== 'admin' && sanitized && typeof sanitized === 'object') {
    delete sanitized.purchaseRate;
    delete sanitized.defaultSupplierId;
  }
  return sanitized;
};

/**
 * Computes days until expiry (negative if already expired), or null if no expiryDate.
 */
export const getDaysUntilExpiry = (expiryDate, now = new Date()) => {
  if (!expiryDate) return null;
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return null;
  const diffMs = exp.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
};

/**
 * Determines whether a product qualifies as slow-moving/dead stock over `days` days.
 * A product with stockQty > 0 and either never sold (created > days ago) or lastSoldAt older than `days` days.
 */
export const isSlowMovingProduct = (product, days = 30, now = new Date()) => {
  if ((product.stockQty || 0) <= 0) return false;
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  if (product.lastSoldAt) {
    return new Date(product.lastSoldAt) <= cutoff;
  }
  // Never sold: only flag if created before the cutoff window
  return product.createdAt ? new Date(product.createdAt) <= cutoff : false;
};
