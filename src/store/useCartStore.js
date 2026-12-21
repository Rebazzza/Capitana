import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getProductStock } from '../lib/catalogService'

function getCartKey(productId, variantId) {
  return `${productId}::${variantId || 'base'}`
}

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      deliveryZone: 'recojo',
      customerName: '',
      customerAddress: '',
      isDrawerOpen: false,
      lastAdded: null,
      bagPulseAt: 0,

      openDrawer: () => set({ isDrawerOpen: true, lastAdded: null }),
      closeDrawer: () => set({ isDrawerOpen: false }),
      toggleDrawer: () =>
        set((state) => ({
          isDrawerOpen: !state.isDrawerOpen,
          lastAdded: !state.isDrawerOpen ? null : state.lastAdded,
        })),
      dismissNotification: () => set({ lastAdded: null }),

      setDeliveryZone: (deliveryZone) => set({ deliveryZone }),
      setCustomerName: (customerName) => set({ customerName }),
      setCustomerAddress: (customerAddress) => set({ customerAddress }),

      addItem: ({ product, variant = null, quantity = 1 }) => {
        const key = getCartKey(product.id, variant?.id)
        const unitPrice = Number(variant ? variant.price : product.base_price) || 0
        const imageUrl = variant?.image_url || product.image_url || ''
        const maxStock = getProductStock(product, variant)
        if (maxStock !== null && maxStock <= 0) return

        const now = Date.now()
        const safeQty = maxStock !== null ? Math.min(quantity, maxStock) : quantity
        const addedPayload = {
          id: now,
          productName: product.name,
          variantName: variant?.name || null,
          variantType: variant?.variant_type || null,
          colorHex: variant?.color_hex || null,
          unitPrice,
          imageUrl,
          quantity: safeQty,
        }

        set((state) => {
          const existingIndex = state.items.findIndex((i) => i.key === key)
          if (existingIndex >= 0) {
            const updated = [...state.items]
            const nextQty = updated[existingIndex].quantity + safeQty
            updated[existingIndex] = {
              ...updated[existingIndex],
              quantity: maxStock !== null ? Math.min(nextQty, maxStock) : nextQty,
              maxStock,
              unitPrice,
              imageUrl,
            }
            return { items: updated, lastAdded: addedPayload, bagPulseAt: now }
          }

          return {
            items: [
              ...state.items,
              {
                key,
                productId: product.id,
                productName: product.name,
                variantId: variant?.id || null,
                variantName: variant?.name || null,
                variantType: variant?.variant_type || null,
                colorHex: variant?.color_hex || null,
                unitPrice,
                imageUrl,
                quantity: safeQty,
                maxStock,
              },
            ],
            lastAdded: addedPayload,
            bagPulseAt: now,
          }
        })
      },

      updateQuantity: (key, delta) => {
        set((state) => ({
          items: state.items
            .map((item) => {
              if (item.key !== key) return item
              const next = item.quantity + delta
              const capped =
                item.maxStock != null && item.maxStock > 0
                  ? Math.min(next, item.maxStock)
                  : next
              return { ...item, quantity: capped }
            })
            .filter((item) => item.quantity > 0),
        }))
      },

      removeItem: (key) => {
        set((state) => ({
          items: state.items.filter((item) => item.key !== key),
        }))
      },

      clearCart: () => set({ items: [] }),

      getTotalItems: () =>
        get().items.reduce((acc, item) => acc + item.quantity, 0),

      getSubtotal: () =>
        get().items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    }),
    {
      name: 'capitana-cart-storage',
      partialize: (state) => ({
        items: state.items,
        deliveryZone: state.deliveryZone,
        customerName: state.customerName,
        customerAddress: state.customerAddress,
      }),
    }
  )
)
