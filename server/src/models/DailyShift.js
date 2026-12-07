import mongoose from 'mongoose';

const dailyShiftSchema = new mongoose.Schema(
  {
    date: {
      type: String, // YYYY-MM-DD local shop date string
      required: true,
      index: true,
    },
    openedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    openingCash: {
      type: Number,
      required: true,
      min: [0, 'Opening cash cannot be negative'],
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    expectedCash: {
      type: Number,
      default: null,
    },
    actualCash: {
      type: Number,
      default: null,
    },
    difference: {
      type: Number,
      default: null,
    },
    breakdown: {
      cashSales: { type: Number, default: 0 },
      cashRefunds: { type: Number, default: 0 },
      cashExpenses: { type: Number, default: 0 },
      cashExternalPurchases: { type: Number, default: 0 },
      cashSupplierPayments: { type: Number, default: 0 },
      cashManualNet: { type: Number, default: 0 },
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const DailyShift = mongoose.model('DailyShift', dailyShiftSchema);
