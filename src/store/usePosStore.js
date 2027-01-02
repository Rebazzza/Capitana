import { create } from 'zustand'
import { persist } from 'zustand/middleware'

function buildKey(productId, variantId, manualKey) {
  if (manualKey) return `manual::${manualKey}`
  return `${productId}::${variantId || 'base'}`
}

export const usePosStore = create(
  persist(
    (set) => ({
      items: [],
      paymentMethod: 'efectivo',
      mixedPrimaryMethod: 'efectivo',
      mixedSecondaryMethod: 'yape',
      mixedPrimaryAmount: '',
      discount: '',
      cashReceived: '',
      customerName: '',
      notes: '',
      lastAddedKey: null,
      lastAddedAt: 0,

      addItem: (item) =>
        set((state) => {
          const key = item.key || buildKey(item.productId, item.variantId, item.manualKey)
          const existingIndex = state.items.findIndex((i) => i.key === key)
          const now = Date.now()

          if (existingIndex >= 0) {
            const next = [...state.items]
            const current = next[existingIndex]
            next[existingIndex] = {
              ...current,
              quantity: Math.min(999, current.quantity + (item.quantity || 1)),
              availableStock: item.availableStock ?? current.availableStock,
            }
            return { items: next, lastAddedKey: key, lastAddedAt: now }
          }

          return {
            items: [
              {
                key,
                isManual: Boolean(item.isManual),
                productId: item.productId || null,
                productName: item.productName,
                variantId: item.variantId || null,
                variantType: item.variantType || null,
                variantName: item.variantName || null,
                unitPrice: Number(item.unitPrice) || 0,
                unitCost:
                  item.unitCost !== null && item.unitCost !== undefined && item.unitCost !== ''
                    ? Number(item.unitCost)
                    : null,
                imageUrl: item.imageUrl || '',
                barcode: item.barcode || '',
                availableStock:
                  item.availableStock !== undefined && item.availableStock !== null
                    ? Number(item.availableStock)
                    : null,
                quantity: item.quantity || 1,
              },
              ...state.items,
            ],
            lastAddedKey: key,
            lastAddedAt: now,
          }
        }),

      incrementItem: (key) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.key === key ? { ...item, quantity: Math.min(999, item.quantity + 1) } : item
          ),
        })),

      decrementItem: (key) =>
        set((state) => ({
          items: state.items
            .map((item) => (item.key === key ? { ...item, quantity: item.quantity - 1 } : item))
            .filter((item) => item.quantity > 0),
        })),

      setItemQuantity: (key, quantity) =>
        set((state) => {
          const parsed = Math.floor(Number(quantity) || 0)
          if (parsed <= 0) {
            return { items: state.items.filter((i) => i.key !== key) }
          }
          return {
            items: state.items.map((i) =>
              i.key === key ? { ...i, quantity: Math.min(999, parsed) } : i
            ),
          }
        }),

      setItemPrice: (key, price) =>
        set((state) => {
          const parsed = Number(price)
          if (Number.isNaN(parsed) || parsed < 0) return state
          return {
            items: state.items.map((i) => (i.key === key ? { ...i, unitPrice: parsed } : i)),
          }
        }),

      removeItem: (key) =>
        set((state) => ({
          items: state.items.filter((item) => item.key !== key),
        })),

      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setMixedPrimaryMethod: (mixedPrimaryMethod) => set({ mixedPrimaryMethod }),
      setMixedSecondaryMethod: (mixedSecondaryMethod) => set({ mixedSecondaryMethod }),
      setMixedPrimaryAmount: (mixedPrimaryAmount) => set({ mixedPrimaryAmount }),
      setDiscount: (discount) => set({ discount }),
      setCashReceived: (cashReceived) => set({ cashReceived }),
      setCustomerName: (customerName) => set({ customerName }),
      setNotes: (notes) => set({ notes }),

      clearSale: () =>
        set({
          items: [],
          mixedPrimaryAmount: '',
          discount: '',
          cashReceived: '',
          customerName: '',
          notes: '',
          lastAddedKey: null,
          lastAddedAt: 0,
        }),
    }),
    {
      name: 'capitana-pos-cart-v1',
      partialize: (state) => ({
        items: state.items,
        paymentMethod: state.paymentMethod,
        mixedPrimaryMethod: state.mixedPrimaryMethod,
        mixedSecondaryMethod: state.mixedSecondaryMethod,
        mixedPrimaryAmount: state.mixedPrimaryAmount,
        discount: state.discount,
        cashReceived: state.cashReceived,
        customerName: state.customerName,
        notes: state.notes,
      }),
    }
  )
)
