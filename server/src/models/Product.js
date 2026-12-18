import mongoose from 'mongoose';

export const PRODUCT_CATEGORIES = [
  'Skincare',
  'Makeup',
  'Lips',
  'Eyes',
  'Face',
  'Nails',
  'Fragrances',
  'Haircare',
  'Bath & Body',
  'Tools & Brushes',
  'Accessories',
  'Bridal & Sets',
];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: 150,
    },
    brand: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: 64,
    },
    categories: {
      type: [String],
      default: [],
    },
    variant: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    barcode: {
      type: String,
      required: [true, 'Barcode / SKU is required'],
      unique: true,
      trim: true,
      maxlength: 64,
    },
    productCode: {
      type: String,
      trim: true,
      default: '',
      maxlength: 64,
    },
    purchaseRate: {
      type: Number,
      required: [true, 'Purchase rate is required'],
      min: [0, 'Purchase rate cannot be negative'],
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    stockQty: {
      type: Number,
      default: 0,
      min: [0, 'Stock quantity cannot be negative'],
    },
    minStockAlert: {
      type: Number,
      default: 5,
      min: [0, 'Minimum stock alert cannot be negative'],
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    defaultSupplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
    },
    lastSoldAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ name: 'text', brand: 'text', variant: 'text', barcode: 'text', productCode: 'text', category: 'text' });
productSchema.index({ productCode: 1 });
productSchema.index({ category: 1 });
productSchema.index({ categories: 1 });
productSchema.index({ stockQty: 1, minStockAlert: 1 });
productSchema.index({ expiryDate: 1 });
productSchema.index({ lastSoldAt: 1 });

export const Product = mongoose.model('Product', productSchema);
