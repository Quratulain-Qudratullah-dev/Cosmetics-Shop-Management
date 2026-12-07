import { PRODUCT_CATEGORIES, Product } from '../models/Product.js';
import { generateEan13Candidate } from '../utils/barcodeGenerator.js';
import {
  getDaysUntilExpiry,
  isSlowMovingProduct,
  serializeProductForRole,
} from '../utils/productHelpers.js';

const generateUniqueBarcode = async () => {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate = generateEan13Candidate();
    const exists = await Product.exists({ barcode: candidate });
    if (!exists) return candidate;
  }
  throw new Error('Unable to generate a unique barcode. Please try again.');
};

export const generateBarcode = async (req, res, next) => {
  try {
    const barcode = await generateUniqueBarcode();
    return res.json({ barcode });
  } catch (error) {
    return next(error);
  }
};

export const listProducts = async (req, res, next) => {
  try {
    const { search, category, lowStock, includeInactive } = req.query;
    const filter = {};

    if (includeInactive !== 'true' || req.user.role !== 'admin') {
      filter.isActive = true;
    }

    if (category && PRODUCT_CATEGORIES.includes(category)) {
      filter.category = category;
    }

    if (lowStock === 'true') {
      filter.$expr = { $lte: ['$stockQty', '$minStockAlert'] };
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { brand: regex }, { variant: regex }, { barcode: regex }];
    }

    let query = Product.find(filter).sort({ updatedAt: -1, name: 1 });
    if (req.user.role === 'admin') {
      query = query.populate('defaultSupplierId', 'name companyName');
    }

    const products = await query.lean();
    return res.json({
      categories: PRODUCT_CATEGORIES,
      products: products.map((p) => serializeProductForRole(req.user.role, p)),
    });
  } catch (error) {
    return next(error);
  }
};

export const getProductById = async (req, res, next) => {
  try {
    let query = Product.findById(req.params.id);
    if (req.user.role === 'admin') {
      query = query.populate('defaultSupplierId', 'name companyName');
    }
    const product = await query.lean();
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({ product: serializeProductForRole(req.user.role, product) });
  } catch (error) {
    return next(error);
  }
};

export const getProductByBarcode = async (req, res, next) => {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) {
      return res.status(400).json({ message: 'Barcode is required.' });
    }

    const product = await Product.findOne({ barcode: code, isActive: true }).lean();
    if (!product) {
      return res.status(404).json({ message: `No active product found for barcode "${code}".` });
    }

    return res.json({ product: serializeProductForRole(req.user.role, product) });
  } catch (error) {
    return next(error);
  }
};

export const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      brand = '',
      category,
      variant = '',
      barcode,
      autoGenerateBarcode = false,
      purchaseRate,
      sellingPrice,
      stockQty = 0,
      minStockAlert = 5,
      expiryDate = null,
      defaultSupplierId = null,
    } = req.body;

    if (!name || !category || purchaseRate === undefined || sellingPrice === undefined) {
      return res.status(400).json({
        message: 'Name, category, purchase rate, and selling price are required.',
      });
    }

    if (!PRODUCT_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`,
      });
    }

    let finalBarcode = String(barcode || '').trim();
    if (!finalBarcode || autoGenerateBarcode) {
      finalBarcode = await generateUniqueBarcode();
    } else {
      const existing = await Product.exists({ barcode: finalBarcode });
      if (existing) {
        return res.status(409).json({ message: `Barcode "${finalBarcode}" is already assigned.` });
      }
    }

    const parsedExpiry = expiryDate ? new Date(expiryDate) : null;
    if (expiryDate && Number.isNaN(parsedExpiry.getTime())) {
      return res.status(400).json({ message: 'Invalid expiry date.' });
    }

    const product = await Product.create({
      name: String(name).trim(),
      brand: String(brand || '').trim(),
      category,
      variant: String(variant || '').trim(),
      barcode: finalBarcode,
      purchaseRate: Number(purchaseRate),
      sellingPrice: Number(sellingPrice),
      stockQty: Number(stockQty || 0),
      minStockAlert: Number(minStockAlert ?? 5),
      expiryDate: parsedExpiry,
      defaultSupplierId: defaultSupplierId || null,
    });

    const populated = await Product.findById(product._id)
      .populate('defaultSupplierId', 'name companyName')
      .lean();

    return res.status(201).json({
      message: 'Product created successfully.',
      product: populated,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const {
      name,
      brand,
      category,
      variant,
      barcode,
      purchaseRate,
      sellingPrice,
      stockQty,
      minStockAlert,
      expiryDate,
      defaultSupplierId,
      isActive,
    } = req.body;

    if (name !== undefined) product.name = String(name).trim();
    if (brand !== undefined) product.brand = String(brand || '').trim();
    if (variant !== undefined) product.variant = String(variant || '').trim();

    if (category !== undefined) {
      if (!PRODUCT_CATEGORIES.includes(category)) {
        return res.status(400).json({
          message: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`,
        });
      }
      product.category = category;
    }

    if (barcode !== undefined) {
      const trimmed = String(barcode).trim();
      if (!trimmed) {
        return res.status(400).json({ message: 'Barcode cannot be empty.' });
      }
      if (trimmed !== product.barcode) {
        const duplicate = await Product.exists({ barcode: trimmed, _id: { $ne: product._id } });
        if (duplicate) {
          return res.status(409).json({ message: `Barcode "${trimmed}" is already assigned.` });
        }
        product.barcode = trimmed;
      }
    }

    if (purchaseRate !== undefined) product.purchaseRate = Number(purchaseRate);
    if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice);
    if (stockQty !== undefined) product.stockQty = Number(stockQty);
    if (minStockAlert !== undefined) product.minStockAlert = Number(minStockAlert);
    if (isActive !== undefined) product.isActive = Boolean(isActive);

    if (expiryDate !== undefined) {
      if (expiryDate === null || expiryDate === '') {
        product.expiryDate = null;
      } else {
        const parsed = new Date(expiryDate);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ message: 'Invalid expiry date.' });
        }
        product.expiryDate = parsed;
      }
    }

    if (defaultSupplierId !== undefined) {
      product.defaultSupplierId = defaultSupplierId || null;
    }

    await product.save();
    const updated = await Product.findById(product._id)
      .populate('defaultSupplierId', 'name companyName')
      .lean();

    return res.json({
      message: 'Product updated successfully.',
      product: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Soft-deactivate to preserve historical sales, returns, and supplier invoice integrity
    product.isActive = false;
    await product.save();

    return res.json({ message: 'Product archived successfully.' });
  } catch (error) {
    return next(error);
  }
};

export const getProductAlerts = async (req, res, next) => {
  try {
    const slowDays = [30, 60, 90].includes(Number(req.query.slowDays))
      ? Number(req.query.slowDays)
      : 30;
    const expiryDays = [30, 60].includes(Number(req.query.expiryDays))
      ? Number(req.query.expiryDays)
      : 60;

    const now = new Date();
    const isAdmin = req.user.role === 'admin';

    const activeProducts = await Product.find({ isActive: true }).lean();

    const lowStock = activeProducts
      .filter((p) => Number(p.stockQty) <= Number(p.minStockAlert))
      .sort((a, b) => a.stockQty - b.stockQty)
      .map((p) => serializeProductForRole(req.user.role, p));

    if (!isAdmin) {
      // Strictly return ONLY lowStock restock alerts for employees
      return res.json({
        lowStock,
        counts: {
          lowStock: lowStock.length,
        },
      });
    }

    const slowMoving = activeProducts
      .filter((p) => isSlowMovingProduct(p, slowDays, now))
      .sort((a, b) => b.stockQty - a.stockQty);

    const expiringSoon = activeProducts
      .filter((p) => {
        const daysLeft = getDaysUntilExpiry(p.expiryDate, now);
        return daysLeft !== null && daysLeft <= expiryDays;
      })
      .map((p) => ({
        ...p,
        daysUntilExpiry: getDaysUntilExpiry(p.expiryDate, now),
      }))
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

    return res.json({
      lowStock,
      slowMoving,
      expiringSoon,
      meta: { slowDays, expiryDays },
      counts: {
        lowStock: lowStock.length,
        slowMoving: slowMoving.length,
        expiringSoon: expiringSoon.length,
      },
    });
  } catch (error) {
    return next(error);
  }
};
