import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

/**
 * Verifies the Bearer JWT, loads the user from MongoDB, and rejects inactive accounts.
 */
export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ message: 'Authentication required. Please log in.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);

    if (!user) {
      return res.status(401).json({ message: 'User account no longer exists.' });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: 'Your account has been deactivated. Contact the shop owner.',
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid authentication token.' });
    }
    return next(error);
  }
};

/**
 * Restricts route access to one or more allowed roles (e.g., 'admin').
 */
export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      message: 'Access denied. You do not have permission for this action.',
    });
  }
  return next();
};

/**
 * Strips sensitive fields (e.g., purchaseRate, COGS, balances) when the caller is an employee.
 */
export const sanitizeForRole = (role, record, restrictedFields = []) => {
  if (role === 'admin' || !record) return record;
  const plain = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  for (const field of restrictedFields) {
    delete plain[field];
  }
  return plain;
};
