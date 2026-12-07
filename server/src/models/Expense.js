import mongoose from 'mongoose';

export const FIXED_EXPENSE_CATEGORIES = ['rent', 'electricity', 'wifi', 'salary', 'maintenance'];
export const VARIABLE_EXPENSE_CATEGORIES = ['daily_misc'];
export const ALL_EXPENSE_CATEGORIES = [...VARIABLE_EXPENSE_CATEGORIES, ...FIXED_EXPENSE_CATEGORIES];

const expenseSchema = new mongoose.Schema(
  {
    offlineId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 150,
    },
    category: {
      type: String,
      required: true,
      enum: ALL_EXPENSE_CATEGORIES,
      default: 'daily_misc',
    },
    amount: {
      type: Number,
      required: [true, 'Expense amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    isFixed: {
      type: Boolean,
      default: false,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'Payment account is required'],
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    addedBy: {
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

expenseSchema.index({ category: 1, date: -1 });
expenseSchema.index({ isFixed: 1, date: -1 });

export const Expense = mongoose.model('Expense', expenseSchema);
