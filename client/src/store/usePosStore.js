import { create } from 'zustand';

export const usePosStore = create((set, get) => ({
  items: [],
  billDiscount: 0,
  note: '',

  addProduct: (product) =>
    set((state) => {
      const key = `P:${product._id}`;
      const existing = state.items.find((it) => it.cartKey === key);
      if (existing) {
        return {
          items: state.items.map((it) =>
            it.cartKey === key ? { ...it, qty: it.qty + 1 } : it
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            cartKey: key,
            productId: product._id,
            name: product.name,
            variant: product.variant || '',
            barcode: product.barcode || '',
            sellingPrice: Number(product.sellingPrice),
            qty: 1,
            itemDiscount: 0,
            stockQty: product.stockQty,
            isExternal: false,
          },
        ],
      };
    }),

  addExternalItem: ({ name, purchaseCost, sellingPrice, externalAccountId, qty = 1 }) =>
    set((state) => ({
      items: [
        ...state.items,
        {
          cartKey: `E:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId: null,
          name: String(name).trim(),
          variant: 'External Item',
          barcode: '',
          purchaseCost: Number(purchaseCost),
          sellingPrice: Number(sellingPrice),
          qty: Number(qty) || 1,
          itemDiscount: 0,
          isExternal: true,
          externalAccountId,
        },
      ],
    })),

  updateQty: (cartKey, qty) =>
    set((state) => {
      const num = Number(qty);
      if (!Number.isFinite(num) || num <= 0) {
        return { items: state.items.filter((it) => it.cartKey !== cartKey) };
      }
      return {
        items: state.items.map((it) => (it.cartKey === cartKey ? { ...it, qty: num } : it)),
      };
    }),

  updateItemDiscount: (cartKey, discount) =>
    set((state) => ({
      items: state.items.map((it) => {
        if (it.cartKey !== cartKey) return it;
        const max = it.qty * it.sellingPrice;
        const val = Math.max(0, Math.min(max, Number(discount || 0)));
        return { ...it, itemDiscount: val };
      }),
    })),

  removeItem: (cartKey) =>
    set((state) => ({
      items: state.items.filter((it) => it.cartKey !== cartKey),
    })),

  setBillDiscount: (discount) => set({ billDiscount: Math.max(0, Number(discount || 0)) }),
  setNote: (note) => set({ note }),

  clearCart: () => set({ items: [], billDiscount: 0, note: '' }),

  getTotals: () => {
    const { items, billDiscount } = get();
    const subtotal = items.reduce((sum, it) => {
      const line = Math.max(0, it.qty * it.sellingPrice - (it.itemDiscount || 0));
      return sum + line;
    }, 0);
    const clampedDiscount = Math.min(subtotal, Math.max(0, Number(billDiscount || 0)));
    const grandTotal = Math.max(0, subtotal - clampedDiscount);
    return {
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(clampedDiscount.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  },
}));
