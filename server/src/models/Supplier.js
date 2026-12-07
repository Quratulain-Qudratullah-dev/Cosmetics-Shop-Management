import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      maxlength: 120,
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 150,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 40,
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 250,
    },
    openingBalance: {
      type: Number,
      default: 0,
    },
    currentBalance: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

export const Supplier = mongoose.model('Supplier', supplierSchema);
