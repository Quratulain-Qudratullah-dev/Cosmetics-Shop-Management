import mongoose from 'mongoose';

const returnedItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    refundUnitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    purchaseRateSnapshot: {
      type: Number,
      required: true,
      min: 0,
    },
    restock: {
      type: Boolean,
      default: true,
    },
    isExternal: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const exchangeItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    purchaseRateSnapshot: {
      type: Number,
      required: true,
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const returnSchema = new mongoose.Schema(
  {
    returnNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    offlineId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    originalSaleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
      index: true,
    },
    originalInvoiceNo: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['return', 'exchange'],
      required: true,
    },
    returnedItems: {
      type: [returnedItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one returned item is required'],
    },
    exchangeItems: {
      type: [exchangeItemSchema],
      default: [],
    },
    netRefundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    netPayableAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    reason: {
      type: String,
      required: [true, 'Return/Exchange reason is required'],
      trim: true,
      maxlength: 300,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const ReturnRecord = mongoose.model('Return', returnSchema);
