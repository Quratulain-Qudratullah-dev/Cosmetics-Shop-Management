import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      maxlength: 80,
    },
    type: {
      type: String,
      required: true,
      enum: ['cash', 'bank', 'wallet'],
    },
    accountNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: 60,
    },
    currentBalance: {
      type: Number,
      default: 0,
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

export const Account = mongoose.model('Account', accountSchema);
