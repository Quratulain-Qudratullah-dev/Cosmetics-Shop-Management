import { create } from 'zustand';
import { api } from '../api/client.js';

const DEFAULT_SETTINGS = {
  shopName: 'Glow & Grace Cosmetics',
  logoUrl: '',
  address: '',
  phone: '',
  receiptFooter: 'Items can be exchanged within 7 days with original receipt. Sealed items only.',
  printerWidth: '80mm',
  currencyCode: 'PKR',
  currencySymbol: 'Rs.',
};

export const useSettingsStore = create((set) => ({
  settings: DEFAULT_SETTINGS,
  loading: false,

  fetchSettings: async () => {
    set({ loading: true });
    try {
      const { data } = await api.get('/settings');
      set({ settings: { ...DEFAULT_SETTINGS, ...data.settings }, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  updateSettings: async (payload) => {
    const { data } = await api.put('/settings', payload);
    set({ settings: { ...DEFAULT_SETTINGS, ...data.settings } });
    return data;
  },
}));
