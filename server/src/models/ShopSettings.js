import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'default',
      unique: true,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      default: 'Glow & Grace Cosmetics',
      maxlength: 120,
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 250,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 40,
    },
    receiptFooter: {
      type: String,
      trim: true,
      default: 'Items can be exchanged within 7 days with original receipt. Sealed items only.',
      maxlength: 400,
    },
    printerWidth: {
      type: String,
      enum: ['58mm', '80mm'],
      default: '80mm',
    },
    currencyCode: {
      type: String,
      default: 'PKR',
      trim: true,
    },
    currencySymbol: {
      type: String,
      default: 'Rs.',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
