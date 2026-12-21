import {
  ChevronDown,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DELIVERY_ZONES, VARIANT_TYPE_LABELS } from '../../config/storeInfo'
import { createWhatsAppOrder } from '../../lib/catalogService'
import { useCartStore } from '../../store/useCartStore'
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatSoles,
  getDeliveryZone,
} from '../../utils/whatsapp'

export function CartDrawer() {
  const {
    items,
    deliveryZone,
    customerName,
    customerAddress,
    isDrawerOpen,
    closeDrawer,
    setDeliveryZone,
    setCustomerName,
    setCustomerAddress,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCartStore()

  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    if (!isDrawerOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(e) {
      if (e.key === 'Escape') closeDrawer()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDrawerOpen, closeDrawer])

  if (!isDrawerOpen) return null

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const selectedZone = getDeliveryZone(deliveryZone)
  const totalCount = items.reduce((s, i) => s + i.quantity, 0)

  async function handleCheckoutWhatsApp() {
    if (items.length === 0 || submitting) return

    setSubmitting(true)
    setFeedback(null)

    const message = buildWhatsAppOrderMessage({
      items,
      subtotal,
      deliveryZoneId: selectedZone.id,
      customerName,
      customerAddress,
    })
    const url = buildWhatsAppUrl(message)

    try {
      const orderResult = await createWhatsAppOrder({
        customerName,
        customerAddress: selectedZone.requiresAddress ? customerAddress : '',
        deliveryZone: selectedZone.id,
        estimatedShipping: selectedZone.estimatedShipping,
        subtotal,
        items,
      })

      const popup = window.open(url, '_blank')
      if (popup) {
        popup.opener = null
      }

      if (orderResult.ok || orderResult.skipped) {
        setFeedback({
          type: 'success',
          text: '¡Pedido registrado! Si WhatsApp no se abrió automáticamente, usa el enlace de abajo.',
          url,
        })
      } else {
        setFeedback({
          type: 'warning',
          text: 'No se pudo guardar el historial en la web, pero puedes enviar tu pedido directo por WhatsApp.',
          url,
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-capitana-navy/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Tu Bolsa Capitana"
    >
      <button
        type="button"
        aria-label="Cerrar bolsa"
        onClick={closeDrawer}
        className="flex-1 cursor-default"
      />

      <div className="w-full max-w-md bg-capitana-surface h-full flex flex-col border-l border-outline-variant shadow-2xl">
        {/* Stitch v2 Pastel Lilac Header */}
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between bg-capitana-lilac">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-capitana-purple" />
            <div>
              <h2 className="font-display text-base font-bold text-capitana-navy leading-tight">
                Tu Bolsa Capitana
              </h2>
              <p className="text-xs text-capitana-navy/75">
                Coordinación y pago por WhatsApp (Yape / Plin)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar bolsa"
            className="w-9 h-9 rounded-full bg-white border border-outline-variant flex items-center justify-center text-capitana-navy hover:bg-surface-low transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-capitana-lilac flex items-center justify-center text-capitana-purple">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div>
              <p className="font-display text-base font-bold text-capitana-navy">
                Tu bolsa está vacía
              </p>
              <p className="text-sm text-on-surface-variant mt-1">
                Explora nuestro catálogo y agrega tus favoritos para consultar stock por WhatsApp.
              </p>
            </div>
            <Link
              to="/catalogo"
              onClick={closeDrawer}
              className="rounded-full bg-capitana-purple text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors"
            >
              Ver Catálogo
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
              {/* Items (Stitch v2 Surface-Low Bento Cards) */}
              <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    Productos ({totalCount})
                  </span>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs text-on-surface-variant hover:text-error transition-colors cursor-pointer"
                  >
                    Vaciar bolsa
                  </button>
                </div>

                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex gap-3 p-3 rounded-xl bg-surface-low border border-outline-variant/80"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-capitana-lilac/40 border border-outline-variant shrink-0">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-capitana-purple/40">
                          <ShoppingBag className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-capitana-navy leading-snug truncate">
                          {item.productName}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Quitar ${item.productName}`}
                          className="text-on-surface-variant hover:text-error shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {item.variantName && (
                        <p className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1.5">
                          {item.colorHex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: item.colorHex }}
                            />
                          )}
                          <span>
                            {VARIANT_TYPE_LABELS[item.variantType] || 'Opción'}:{' '}
                            <strong className="text-capitana-navy">{item.variantName}</strong>
                          </span>
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-2">
                        <span className="font-display text-sm font-bold text-capitana-purple tabular-nums">
                          {formatSoles(item.unitPrice * item.quantity)}
                        </span>

                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-outline-variant px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, -1)}
                            aria-label="Disminuir cantidad"
                            className="w-5 h-5 flex items-center justify-center text-capitana-navy hover:text-capitana-purple cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-bold tabular-nums min-w-4 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.maxStock != null && item.quantity >= item.maxStock}
                            onClick={() => updateQuantity(item.key, 1)}
                            aria-label="Aumentar cantidad"
                            className="w-5 h-5 flex items-center justify-center text-capitana-navy hover:text-capitana-purple disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery Zone Dropdown Selector */}
              <div className="flex flex-col gap-2.5 rounded-2xl bg-white border border-outline-variant p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="delivery-zone-select"
                    className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-capitana-navy"
                  >
                    <Truck className="w-4 h-4 text-capitana-purple" />
                    <span>Modalidad de Entrega</span>
                  </label>
                  <span
                    className={`text-[11px] font-display font-bold shrink-0 tabular-nums px-2 py-0.5 rounded-full ${
                      selectedZone.isFree
                        ? 'bg-success text-white'
                        : 'bg-capitana-lilac text-capitana-purple'
                    }`}
                  >
                    {selectedZone.priceLabel}
                  </span>
                </div>

                <div className="relative">
                  <select
                    id="delivery-zone-select"
                    value={deliveryZone}
                    onChange={(e) => setDeliveryZone(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-outline-variant bg-surface-low pl-3.5 pr-9 py-2.5 text-xs font-semibold text-capitana-navy focus:outline-none focus:border-capitana-purple focus:ring-2 focus:ring-capitana-purple/20 transition-colors cursor-pointer"
                  >
                    {DELIVERY_ZONES.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label} — {zone.priceLabel}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-capitana-purple"
                  />
                </div>

                <p className="text-[11px] text-on-surface-variant leading-snug">
                  {selectedZone.description}
                </p>
              </div>

              {/* Customer Details Bento */}
              <div className="flex flex-col gap-2.5 rounded-2xl bg-white border border-outline-variant p-4">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-capitana-purple" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    Tus datos (opcional)
                  </h3>
                </div>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-xs text-capitana-navy placeholder:text-on-surface-variant focus:outline-none focus:border-capitana-purple"
                />
                {selectedZone.requiresAddress && (
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder={
                      selectedZone.id === 'shalom'
                        ? 'Ciudad y agencia destino (ej. Shalom u otra a coordinar)'
                        : 'Dirección o referencia en Cajamarca'
                    }
                    className="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-xs text-capitana-navy placeholder:text-on-surface-variant focus:outline-none focus:border-capitana-purple"
                  />
                )}
              </div>
            </div>

            {/* Footer Totals & WhatsApp CTA */}
            <div className="p-5 border-t border-outline-variant bg-white flex flex-col gap-3">
              <div className="rounded-xl bg-surface-low border border-outline-variant p-3 flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-on-surface-variant">Subtotal productos</span>
                  <span className="font-display text-base font-extrabold text-capitana-navy tabular-nums">
                    {formatSoles(subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-on-surface-variant">
                    Envío ({selectedZone.id === 'recojo' ? 'Recojo' : 'Delivery / Agencia'})
                  </span>
                  <span className="font-display font-bold text-capitana-purple tabular-nums">
                    {selectedZone.priceLabel}
                  </span>
                </div>
              </div>

              {feedback && (
                <div
                  className={`text-xs rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5 ${
                    feedback.type === 'warning'
                      ? 'bg-amber-50 border border-amber-300 text-amber-950'
                      : 'bg-capitana-navy text-white'
                  }`}
                >
                  <p>{feedback.text}</p>
                  {feedback.url && (
                    <a
                      href={feedback.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`font-display font-bold underline underline-offset-2 w-fit ${
                        feedback.type === 'warning' ? 'text-capitana-purple' : 'text-inverse-primary'
                      }`}
                    >
                      Abrir WhatsApp ahora →
                    </a>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleCheckoutWhatsApp}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white py-3.5 px-5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>
                  {submitting ? 'Registrando pedido...' : 'Consultar y pedir por WhatsApp'}
                </span>
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-on-surface-variant">
                <span>Pagos coordinados por WhatsApp:</span>
                <span className="font-mono px-2 py-0.5 rounded-full bg-capitana-purple text-white text-[10px]">
                  YAPE
                </span>
                <span className="font-mono px-2 py-0.5 rounded-full bg-capitana-navy text-white text-[10px]">
                  PLIN
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
