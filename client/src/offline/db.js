import Dexie from 'dexie';

export const db = new Dexie('cosmeticsPosDb');

db.version(1).stores({
  products: '_id, barcode, category, name',
  accounts: '_id, type, name',
  sales: 'invoiceNo, _id, createdAt',
  shopSettings: 'key',
  syncQueue: 'offlineId, type, createdAt',
});

db.version(2).stores({
  products: '_id, barcode, productCode, category, name',
  accounts: '_id, type, name',
  sales: 'invoiceNo, _id, createdAt',
  shopSettings: 'key',
  syncQueue: 'offlineId, type, createdAt',
});
