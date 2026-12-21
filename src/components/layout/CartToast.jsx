import { CheckCircle2, ShoppingBag, X } from 'lucide-react'
import { useEffect } from 'react'
import { VARIANT_TYPE_LABELS } from '../../config/storeInfo'
import { useCartStore } from '../../store/useCartStore'
import { formatSoles } from '../../utils/whatsapp'

export function CartToast() {
  const lastAdded = useCartStore((state) => state.lastAdded)
  const dismissNotification = useCartStore((state) => state.dismissNotification)
  const openDrawer = useCartStore((state) => state.openDrawer)

  useEffect(() => {
    if (!lastAdded) return
    const timer = setTimeout(() => {
      dismissNotification()
    }, 3800)
    return () => clearTimeout(timer)
  }, [lastAdded, dismissNotification])

  if (!lastAdded) return null

  return (
    <div
      key={lastAdded.id}
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-4 sm:bottom-auto sm:top-20 sm:left-auto sm:right-6 z-50 sm:w-full max-w-sm mx-auto sm:mx-0 animate-cart-toast"
    >
      <div className="rounded-2xl bg-white border border-capitana-purple/35 shadow-xl overflow-hidden">
        <div className="px-3.5 py-2 bg-capitana-lilac/80 border-b border-outline-variant/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-capitana-purple">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-navy">
              Agregado a tu bolsa
            </span>
          </div>
          <button
            type="button"
            onClick={dismissNotification}
            aria-label="Cerrar aviso"
            className="w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-capitana-navy/70 hover:text-capitana-navy hover:bg-white/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3.5 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-capitana-lilac/40 border border-outline-variant shrink-0">
            {lastAdded.imageUrl ? (
              <img
                src={lastAdded.imageUrl}
                alt={lastAdded.productName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-capitana-purple/50">
                <ShoppingBag className="w-5 h-5" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-xs sm:text-sm font-bold text-capitana-navy truncate">
              {lastAdded.productName}
            </p>
            {lastAdded.variantName && (
              <p className="text-[11px] text-on-surface-variant flex items-center gap-1.5 truncate mt-0.5">
                {lastAdded.colorHex && (
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: lastAdded.colorHex }}
                  />
                )}
                <span className="truncate">
                  {VARIANT_TYPE_LABELS[lastAdded.variantType] || 'Opción'}: {lastAdded.variantName}
                </span>
              </p>
            )}
            <p className="text-xs font-display font-bold text-capitana-purple tabular-nums mt-0.5">
              {lastAdded.quantity > 1 ? `${lastAdded.quantity} × ` : ''}
              {formatSoles(lastAdded.unitPrice)}
            </p>
          </div>

          <button
            type="button"
            onClick={openDrawer}
            className="shrink-0 rounded-full bg-capitana-purple text-white px-3.5 min-h-[36px] py-1.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors cursor-pointer"
          >
            Ver bolsa
          </button>
        </div>
      </div>
    </div>
  )
}
