import mongoose from 'mongoose';

const accountTransactionSchema = new mongoose.Schema(
  {
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: ['IN', 'OUT'],
    },
    category: {
      type: String,
      required: true,
      enum: [
        'sale',
        'return_refund',
        'expense',
        'external_purchase',
        'supplier_payment',
        'manual_adjustment',
      ],
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const AccountTransaction = mongoose.model('AccountTransaction', accountTransactionSchema);
