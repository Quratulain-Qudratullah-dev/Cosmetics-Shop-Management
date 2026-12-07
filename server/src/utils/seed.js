import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { Account } from '../models/Account.js';

dotenv.config();

const seed = async () => {
  await connectDB();

  const adminName = process.env.SEED_ADMIN_NAME || 'Shop Owner';
  const adminUsername = (process.env.SEED_ADMIN_USERNAME || 'admin').toLowerCase().trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const adminPhone = process.env.SEED_ADMIN_PHONE || '0300-0000000';

  const existingAdmin = await User.findOne({ username: adminUsername });
  if (!existingAdmin) {
    const passwordHash = await User.hashPassword(adminPassword);
    await User.create({
      name: adminName,
      username: adminUsername,
      passwordHash,
      role: 'admin',
      phone: adminPhone,
      isActive: true,
    });
    console.log(`Seeded admin user: "${adminUsername}"`);
  } else {
    console.log(`Admin user "${adminUsername}" already exists. Skipping.`);
  }

  const existingSettings = await ShopSettings.findOne({ singletonKey: 'default' });
  if (!existingSettings) {
    await ShopSettings.create({
      singletonKey: 'default',
      shopName: 'Glow & Grace Cosmetics',
      address: 'Main Market, Shop #12',
      phone: '0300-0000000',
      receiptFooter: 'Items can be exchanged within 7 days with original receipt. Sealed items only.',
      printerWidth: '80mm',
      currencyCode: 'PKR',
      currencySymbol: 'Rs.',
    });
    console.log('Seeded default shop settings.');
  } else {
    console.log('Shop settings already exist. Skipping.');
  }

  const accountCount = await Account.countDocuments();
  if (accountCount === 0) {
    await Account.insertMany([
      { name: 'Shop Cash Drawer', type: 'cash', accountNumber: '', currentBalance: 0, isActive: true },
      { name: 'Bank Account', type: 'bank', accountNumber: '', currentBalance: 0, isActive: true },
      { name: 'EasyPaisa', type: 'wallet', accountNumber: '', currentBalance: 0, isActive: true },
      { name: 'JazzCash', type: 'wallet', accountNumber: '', currentBalance: 0, isActive: true },
    ]);
    console.log('Seeded default shop accounts (Shop Cash Drawer, Bank, EasyPaisa, JazzCash).');
  } else {
    console.log('Shop accounts already exist. Skipping.');
  }

  await mongoose.disconnect();
  console.log('Seed complete.');
};

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
