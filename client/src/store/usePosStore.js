import { create } from 'zustand';

const getItemMaxDiscount = (it) => {
  const gross = Number((it.qty * it.sellingPrice).toFixed(2));
  const cost = it.isExternal
    ? Number(it.purchaseCost)
    : it.purchaseRate !== null && it.purchaseRate !== undefined
    ? Number(it.purchaseRate)
    : null;
  if (cost !== null && Number.isFinite(cost)) {
    return Math.max(0, Number((it.qty * (it.sellingPrice - cost)).toFixed(2)));
  }
  return gross;
};

export const usePosStore = create((set, get) => ({
  items: [],
  billDiscount: 0,
  note: '',

  addProduct: (product) => {
    const availableStock = Math.max(0, Number(product.stockQty ?? 0));
    if (availableStock <= 0) {
      return { ok: false, message: `"${product.name}" is out of stock (0 available).` };
    }

    const state = get();
    const key = `P:${product._id}`;
    const existing = state.items.find((it) => it.cartKey === key);
    if (existing) {
      if (existing.qty + 1 > availableStock) {
        return {
          ok: false,
          message: `Only ${availableStock} unit(s) of "${product.name}" available in stock.`,
        };
      }
      set({
        items: state.items.map((it) =>
          it.cartKey === key ? { ...it, qty: it.qty + 1, stockQty: availableStock } : it
        ),
      });
      return { ok: true };
    }

    set({
      items: [
        ...state.items,
        {
          cartKey: key,
          productId: product._id,
          name: product.name,
          variant: product.variant || '',
          barcode: product.barcode || '',
          productCode: product.productCode || '',
          purchaseRate:
            product.purchaseRate !== undefined && product.purchaseRate !== null
              ? Number(product.purchaseRate)
              : null,
          sellingPrice: Number(product.sellingPrice),
          qty: 1,
          itemDiscount: 0,
          stockQty: availableStock,
          isExternal: false,
        },
      ],
    });
    return { ok: true };
  },

  addExternalItem: ({ name, purchaseCost, sellingPrice, externalAccountId, qty = 1 }) => {
    const cost = Number(purchaseCost);
    const sell = Number(sellingPrice);
    if (sell < cost) {
      return { ok: false, message: 'Selling price cannot be less than purchase cost.' };
    }
    set((state) => ({
      items: [
        ...state.items,
        {
          cartKey: `E:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId: null,
          name: String(name).trim(),
          variant: 'External Item',
          barcode: '',
          productCode: '',
          purchaseCost: cost,
          purchaseRate: cost,
          sellingPrice: sell,
          qty: Number(qty) || 1,
          itemDiscount: 0,
          isExternal: true,
          externalAccountId,
        },
      ],
    }));
    return { ok: true };
  },

  updateQty: (cartKey, qty) => {
    const num = Number(qty);
    if (!Number.isFinite(num) || num <= 0) {
      set((state) => ({ items: state.items.filter((it) => it.cartKey !== cartKey) }));
      return { ok: true };
    }

    const state = get();
    const target = state.items.find((it) => it.cartKey === cartKey);
    if (!target) return { ok: true };

    let nextQty = Math.floor(num);
    let warning = null;
    if (!target.isExternal && target.stockQty !== undefined) {
      const maxStock = Math.max(0, Number(target.stockQty));
      if (nextQty > maxStock) {
        nextQty = maxStock;
        warning = `Only ${maxStock} unit(s) of "${target.name}" available in stock.`;
      }
    }

    set({
      items: state.items.map((it) => {
        if (it.cartKey !== cartKey) return it;
        const updated = { ...it, qty: nextQty };
        const maxDisc = getItemMaxDiscount(updated);
        if ((updated.itemDiscount || 0) > maxDisc) {
          updated.itemDiscount = maxDisc;
        }
        return updated;
      }),
    });

    return warning ? { ok: false, message: warning } : { ok: true };
  },

  updateItemDiscount: (cartKey, discount) => {
    const state = get();
    const target = state.items.find((it) => it.cartKey === cartKey);
    if (!target) return { ok: true };

    const rawVal = Math.max(0, Number(discount || 0));
    const maxAllowed = getItemMaxDiscount(target);
    const clamped = Math.min(maxAllowed, rawVal);

    set({
      items: state.items.map((it) =>
        it.cartKey === cartKey ? { ...it, itemDiscount: clamped } : it
      ),
    });

    if (rawVal > maxAllowed) {
      return {
        ok: false,
        message: `Discount on "${target.name}" cannot exceed ${maxAllowed} (cannot sell below purchase amount).`,
      };
    }
    return { ok: true };
  },

  removeItem: (cartKey) =>
    set((state) => ({
      items: state.items.filter((it) => it.cartKey !== cartKey),
    })),

  setBillDiscount: (discount) => {
    const rawVal = Math.max(0, Number(discount || 0));
    const totals = get().getTotals();
    const maxAllowed = totals.maxBillDiscount;
    const clamped = Math.min(maxAllowed, rawVal);
    set({ billDiscount: clamped });
    if (rawVal > maxAllowed) {
      return {
        ok: false,
        message: `Bill discount cannot exceed ${maxAllowed} (grand total cannot be below purchase amount).`,
      };
    }
    return { ok: true };
  },

  setNote: (note) => set({ note }),

  clearCart: () => set({ items: [], billDiscount: 0, note: '' }),

  getTotals: () => {
    const { items, billDiscount } = get();
    let subtotal = 0;
    let totalPurchaseCost = 0;
    let hasAllPurchaseRates = items.length > 0;
    let totalItems = 0;

    for (const it of items) {
      const line = Math.max(0, it.qty * it.sellingPrice - (it.itemDiscount || 0));
      subtotal += line;
      totalItems += Number(it.qty || 0);
      const cost = it.isExternal ? it.purchaseCost : it.purchaseRate;
      if (cost !== null && cost !== undefined && Number.isFinite(Number(cost))) {
        totalPurchaseCost += it.qty * Number(cost);
      } else {
        hasAllPurchaseRates = false;
      }
    }

    subtotal = Number(subtotal.toFixed(2));
    totalPurchaseCost = Number(totalPurchaseCost.toFixed(2));
    const maxBillDiscount = hasAllPurchaseRates
      ? Math.max(0, Number((subtotal - totalPurchaseCost).toFixed(2)))
      : subtotal;
    const clampedDiscount = Math.min(maxBillDiscount, Math.max(0, Number(billDiscount || 0)));
    const grandTotal = Math.max(0, subtotal - clampedDiscount);

    return {
      subtotal,
      discount: Number(clampedDiscount.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
      totalItems,
      totalPurchaseCost,
      maxBillDiscount,
      hasAllPurchaseRates,
    };
  },
}));
