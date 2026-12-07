import { ShopSettings } from '../models/ShopSettings.js';

const getOrCreateSettings = async () => {
  let settings = await ShopSettings.findOne({ singletonKey: 'default' });
  if (!settings) {
    settings = await ShopSettings.create({ singletonKey: 'default' });
  }
  return settings;
};

export const getSettings = async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({ settings });
  } catch (error) {
    return next(error);
  }
};

export const updateSettings = async (req, res, next) => {
  try {
    const { shopName, logoUrl, address, phone, receiptFooter, printerWidth } = req.body;

    if (printerWidth !== undefined && !['58mm', '80mm'].includes(printerWidth)) {
      return res.status(400).json({ message: 'Printer width must be 58mm or 80mm.' });
    }

    if (shopName !== undefined && !String(shopName).trim()) {
      return res.status(400).json({ message: 'Shop name cannot be empty.' });
    }

    const settings = await getOrCreateSettings();

    if (shopName !== undefined) settings.shopName = String(shopName).trim();
    if (logoUrl !== undefined) settings.logoUrl = String(logoUrl).trim();
    if (address !== undefined) settings.address = String(address).trim();
    if (phone !== undefined) settings.phone = String(phone).trim();
    if (receiptFooter !== undefined) settings.receiptFooter = String(receiptFooter).trim();
    if (printerWidth !== undefined) settings.printerWidth = printerWidth;

    await settings.save();

    return res.json({
      message: 'Shop settings updated successfully.',
      settings,
    });
  } catch (error) {
    return next(error);
  }
};
