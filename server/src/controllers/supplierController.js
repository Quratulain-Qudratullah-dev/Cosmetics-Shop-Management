import { Product } from '../models/Product.js';
import { Supplier } from '../models/Supplier.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { SupplierPurchase } from '../models/SupplierPurchase.js';
import { recordAccountTransaction } from '../services/accountLedgerService.js';
import { buildSupplierLedger } from '../utils/supplierHelpers.js';

export const listSuppliers = async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = {};
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { companyName: regex }, { phone: regex }];
    }

    const suppliers = await Supplier.find(filter).sort({ name: 1 }).lean();
    return res.json({ suppliers });
  } catch (error) {
    return next(error);
  }
};

export const getSupplierById = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id).lean();
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }
    return res.json({ supplier });
  } catch (error) {
    return next(error);
  }
};

export const createSupplier = async (req, res, next) => {
  try {
    const { name, companyName = '', phone = '', address = '', openingBalance = 0 } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Supplier name is required.' });
    }

    const numericOpening = Number(openingBalance || 0);
    if (!Number.isFinite(numericOpening)) {
      return res.status(400).json({ message: 'Invalid opening balance.' });
    }

    const supplier = await Supplier.create({
      name: String(name).trim(),
      companyName: String(companyName || '').trim(),
      phone: String(phone || '').trim(),
      address: String(address || '').trim(),
      openingBalance: numericOpening,
      currentBalance: numericOpening,
    });

    return res.status(201).json({
      message: 'Supplier created successfully.',
      supplier,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    const { name, companyName, phone, address } = req.body;
    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Supplier name cannot be empty.' });
      }
      supplier.name = String(name).trim();
    }
    if (companyName !== undefined) supplier.companyName = String(companyName || '').trim();
    if (phone !== undefined) supplier.phone = String(phone || '').trim();
    if (address !== undefined) supplier.address = String(address || '').trim();

    await supplier.save();
    return res.json({ message: 'Supplier updated successfully.', supplier });
  } catch (error) {
    return next(error);
  }
};

export const deleteSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    const hasPurchases = await SupplierPurchase.exists({ supplierId: supplier._id });
    const hasPayments = await SupplierPayment.exists({ supplierId: supplier._id });
    if (hasPurchases || hasPayments || supplier.currentBalance !== 0) {
      return res.status(400).json({
        message: 'Cannot delete a supplier with existing Khata invoices, payments, or non-zero balance.',
      });
    }

    await supplier.deleteOne();
    return res.json({ message: 'Supplier deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};

export const recordSupplierPurchase = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    const {
      invoiceRef = '',
      items = [],
      paidAmount = 0,
      paymentAccountId = null,
      note = '',
      date,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one purchase item is required.' });
    }

    const numericPaid = Number(paidAmount || 0);
    if (!Number.isFinite(numericPaid) || numericPaid < 0) {
      return res.status(400).json({ message: 'Paid amount must be 0 or greater.' });
    }

    if (numericPaid > 0 && !paymentAccountId) {
      return res.status(400).json({
        message: 'Please select a payment account for the upfront paid amount.',
      });
    }

    const normalizedItems = [];
    let totalAmount = 0;

    for (const raw of items) {
      const qty = Number(raw.qty);
      const purchaseRate = Number(raw.purchaseRate);
      if (!raw.productId || !Number.isFinite(qty) || qty < 1 || !Number.isFinite(purchaseRate) || purchaseRate < 0) {
        return res.status(400).json({
          message: 'Each item requires a valid product, quantity >= 1, and purchaseRate >= 0.',
        });
      }

      const product = await Product.findById(raw.productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${raw.productId}` });
      }

      const lineTotal = Number((qty * purchaseRate).toFixed(2));
      totalAmount += lineTotal;

      normalizedItems.push({
        productId: product._id,
        productName: product.variant ? `${product.name} (${product.variant})` : product.name,
        qty,
        purchaseRate,
        total: lineTotal,
      });
    }

    totalAmount = Number(totalAmount.toFixed(2));
    if (numericPaid > totalAmount) {
      return res.status(400).json({
        message: 'Paid amount cannot exceed the total purchase invoice amount.',
      });
    }

    const balanceAdded = Number((totalAmount - numericPaid).toFixed(2));
    const purchaseDate = date ? new Date(date) : new Date();

    const purchase = await SupplierPurchase.create({
      supplierId: supplier._id,
      invoiceRef: String(invoiceRef || '').trim(),
      items: normalizedItems,
      totalAmount,
      paidAmount: numericPaid,
      balanceAdded,
      paymentAccountId: numericPaid > 0 ? paymentAccountId : null,
      note: String(note || '').trim(),
      addedBy: req.user._id,
      date: purchaseDate,
    });

    // Update inventory quantities and latest purchaseRate for each purchased product
    await Promise.all(
      normalizedItems.map((item) =>
        Product.findByIdAndUpdate(item.productId, {
          $inc: { stockQty: item.qty },
          $set: { purchaseRate: item.purchaseRate },
        })
      )
    );

    if (numericPaid > 0) {
      await recordAccountTransaction({
        accountId: paymentAccountId,
        type: 'OUT',
        category: 'supplier_payment',
        amount: numericPaid,
        referenceId: purchase._id,
        note: `Stock-In Purchase (${supplier.name}${invoiceRef ? ` - ${invoiceRef}` : ''})`,
        createdBy: req.user._id,
        date: purchaseDate,
      });
    }

    const updatedSupplier = await Supplier.findByIdAndUpdate(
      supplier._id,
      { $inc: { currentBalance: balanceAdded } },
      { new: true }
    );

    return res.status(201).json({
      message: 'Stock-in purchase invoice recorded and inventory updated.',
      purchase,
      supplier: updatedSupplier,
    });
  } catch (error) {
    return next(error);
  }
};

export const recordSupplierPayment = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    const { amount, paymentAccountId, note = '', date } = req.body;
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0.' });
    }
    if (!paymentAccountId) {
      return res.status(400).json({ message: 'Payment account is required.' });
    }

    const paymentDate = date ? new Date(date) : new Date();

    const payment = await SupplierPayment.create({
      supplierId: supplier._id,
      amount: numericAmount,
      paymentAccountId,
      note: String(note || '').trim(),
      addedBy: req.user._id,
      date: paymentDate,
    });

    await recordAccountTransaction({
      accountId: paymentAccountId,
      type: 'OUT',
      category: 'supplier_payment',
      amount: numericAmount,
      referenceId: payment._id,
      note: `Supplier Payment to ${supplier.name}${note ? `: ${note}` : ''}`,
      createdBy: req.user._id,
      date: paymentDate,
    });

    const updatedSupplier = await Supplier.findByIdAndUpdate(
      supplier._id,
      { $inc: { currentBalance: -numericAmount } },
      { new: true }
    );

    return res.status(201).json({
      message: 'Supplier payment recorded successfully.',
      payment,
      supplier: updatedSupplier,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSupplierLedger = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id).lean();
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    const [purchases, payments] = await Promise.all([
      SupplierPurchase.find({ supplierId: supplier._id })
        .populate('paymentAccountId', 'name type')
        .populate('addedBy', 'name')
        .lean(),
      SupplierPayment.find({ supplierId: supplier._id })
        .populate('paymentAccountId', 'name type')
        .populate('addedBy', 'name')
        .lean(),
    ]);

    const ledger = buildSupplierLedger(supplier, purchases, payments);

    return res.json({
      supplier,
      ...ledger,
    });
  } catch (error) {
    return next(error);
  }
};
