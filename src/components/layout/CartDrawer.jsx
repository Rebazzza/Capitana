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
import { useEffect, useRef, useState } from 'react'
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
  const [confirmingClear, setConfirmingClear] = useState(false)
  const panelRef = useRef(null)
  const closeBtnRef = useRef(null)
  const previousFocusRef = useRef(null)

  const cartSignature = `${isDrawerOpen}|${items.map((i) => `${i.key}:${i.quantity}`).join(',')}|${deliveryZone}|${customerName}|${customerAddress}`
  const activeFeedback = feedback && feedback.signature === cartSignature ? feedback : null

  function handleCloseDrawer() {
    setConfirmingClear(false)
    setFeedback(null)
    closeDrawer()
  }

  useEffect(() => {
    if (!isDrawerOpen) return
    previousFocusRef.current = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus()

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setConfirmingClear(false)
        setFeedback(null)
        closeDrawer()
        return
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus()
      }
    }
  }, [isDrawerOpen, closeDrawer])

  if (!isDrawerOpen) return null

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const selectedZone = getDeliveryZone(deliveryZone)
  const totalCount = items.reduce((s, i) => s + i.quantity, 0)

  const estimatedTotalLabel =
    selectedZone.minShipping === null || selectedZone.maxShipping === null
      ? `${formatSoles(subtotal)} + envío`
      : selectedZone.minShipping === selectedZone.maxShipping
        ? formatSoles(subtotal + selectedZone.minShipping)
        : `${formatSoles(subtotal + selectedZone.minShipping)} – ${formatSoles(subtotal + selectedZone.maxShipping)}`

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

    // Open blank tab synchronously inside user gesture so iOS Safari / Instagram / TikTok don't block it
    const popup = window.open('about:blank', '_blank')

    try {
      const orderResult = await createWhatsAppOrder({
        customerName,
        customerAddress: selectedZone.requiresAddress ? customerAddress : '',
        deliveryZone: selectedZone.id,
        estimatedShipping: selectedZone.estimatedShipping,
        subtotal,
        items,
      })

      if (popup && !popup.closed) {
        popup.opener = null
        popup.location.replace(url)
      }

      if (orderResult.ok) {
        setFeedback({
          signature: cartSignature,
          type: 'success',
          text: popup
            ? '¡Pedido listo! Si WhatsApp no se abrió automáticamente, usa el enlace de abajo.'
            : '¡Pedido registrado! Toca el botón de abajo para abrir WhatsApp con tu resumen.',
          url,
        })
      } else {
        setFeedback({
          signature: cartSignature,
          type: 'warning',
          text: orderResult.skipped
            ? 'El historial no está disponible en esta versión de la tienda. Puedes enviar tu pedido por WhatsApp.'
            : 'No se pudo guardar el pedido en el historial. Puedes enviarlo por WhatsApp.',
          url,
        })
      }
    } catch {
      if (popup && !popup.closed) {
        popup.opener = null
        popup.location.replace(url)
      }
      setFeedback({
        signature: cartSignature,
        type: 'warning',
        text: 'Hubo un problema de conexión, pero puedes enviar tu pedido directo por WhatsApp.',
        url,
      })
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
      <div
        aria-hidden="true"
        onClick={handleCloseDrawer}
        className="flex-1 cursor-default"
      />

      <div
        ref={panelRef}
        className="w-full max-w-md bg-capitana-surface h-full flex flex-col border-l border-outline-variant shadow-2xl"
      >
        {/* Stitch v2 Pastel Lilac Header */}
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between bg-capitana-lilac">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-capitana-purple" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-capitana-navy leading-tight">
                Tu Bolsa Capitana
              </h2>
              <p className="text-xs text-capitana-navy/75">
                Confirmamos stock por WhatsApp antes de pagar (Yape / Plin)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Cerrar bolsa"
            className="w-10 h-10 rounded-full bg-white border border-outline-variant flex items-center justify-center text-capitana-navy hover:bg-surface-low transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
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
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-outline-variant">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    Productos ({totalCount})
                  </span>
                  {confirmingClear ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clearCart()
                          setConfirmingClear(false)
                        }}
                        className="rounded-full bg-error text-white px-3 min-h-[32px] font-display text-[11px] font-bold cursor-pointer"
                      >
                        Sí, vaciar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="rounded-full bg-surface-low border border-outline-variant text-capitana-navy px-3 min-h-[32px] font-display text-[11px] font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(true)}
                      className="text-xs text-on-surface-variant hover:text-error px-2 min-h-[32px] rounded-full transition-colors cursor-pointer"
                    >
                      Vaciar bolsa
                    </button>
                  )}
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
                          <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-sm font-bold text-capitana-navy leading-snug line-clamp-2 pt-0.5">
                          {item.productName}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Quitar ${item.productName}`}
                          className="w-9 h-9 -mr-1.5 -mt-1.5 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-white/80 shrink-0 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {item.variantName && (
                        <p className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1.5">
                          {item.colorHex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-capitana-navy/20 shrink-0"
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

                        <div className="inline-flex items-center rounded-full bg-white border border-outline-variant p-0.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, -1)}
                            aria-label={`Disminuir cantidad de ${item.productName}`}
                            className="w-9 h-9 rounded-full flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac/60 hover:text-capitana-purple transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="text-xs font-bold tabular-nums min-w-6 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.maxStock != null && item.quantity >= item.maxStock}
                            onClick={() => updateQuantity(item.key, 1)}
                            aria-label={`Aumentar cantidad de ${item.productName}`}
                            className="w-9 h-9 rounded-full flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac/60 hover:text-capitana-purple disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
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
                    className="w-full appearance-none rounded-xl border border-outline bg-surface-low pl-3.5 pr-9 min-h-[44px] py-2.5 text-sm sm:text-xs font-semibold text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25 transition-colors cursor-pointer"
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

                <p className="text-xs text-on-surface-variant leading-snug">
                  {selectedZone.description}
                </p>
              </div>

              {/* Customer Details Bento */}
              <div className="flex flex-col gap-2.5 rounded-2xl bg-white border border-outline-variant p-4">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-capitana-purple" aria-hidden="true" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    {selectedZone.requiresAddress ? 'Datos para tu entrega' : 'Tus datos (opcional)'}
                  </h3>
                </div>
                <div>
                  <label htmlFor="cart-customer-name" className="sr-only">
                    Tu nombre
                  </label>
                  <input
                    id="cart-customer-name"
                    type="text"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full rounded-lg border border-outline bg-surface-low px-3 min-h-[44px] py-2 text-base sm:text-xs text-capitana-navy placeholder:text-on-surface-variant focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
                  />
                </div>
                {selectedZone.requiresAddress && (
                  <div>
                    <label htmlFor="cart-customer-address" className="sr-only">
                      Dirección o agencia de entrega
                    </label>
                    <input
                      id="cart-customer-address"
                      type="text"
                      autoComplete="street-address"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder={
                        selectedZone.id === 'shalom'
                          ? 'Ciudad y agencia destino (ej. Shalom u otra a coordinar)'
                          : 'Dirección o referencia en Cajamarca'
                      }
                      className="w-full rounded-lg border border-outline bg-surface-low px-3 min-h-[44px] py-2 text-base sm:text-xs text-capitana-navy placeholder:text-on-surface-variant focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Footer Totals & WhatsApp CTA */}
            <div className="p-5 pb-safe border-t border-outline-variant bg-white flex flex-col gap-3">
              <div className="rounded-xl bg-surface-low border border-outline-variant p-3 flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-on-surface-variant">Subtotal productos</span>
                  <span className="font-display font-bold text-capitana-navy tabular-nums">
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
                <div className="flex items-center justify-between pt-1.5 mt-0.5 border-t border-outline-variant/70">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    Total estimado
                  </span>
                  <span className="font-display text-base font-extrabold text-capitana-purple tabular-nums">
                    {estimatedTotalLabel}
                  </span>
                </div>
              </div>

              {activeFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`text-xs rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5 ${
                    activeFeedback.type === 'warning'
                      ? 'bg-amber-50 border border-amber-300 text-amber-950'
                      : 'bg-capitana-navy text-white'
                  }`}
                >
                  <p>{activeFeedback.text}</p>
                  {activeFeedback.url && (
                    <a
                      href={activeFeedback.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`font-display font-bold underline underline-offset-2 w-fit ${
                        activeFeedback.type === 'warning'
                          ? 'text-capitana-purple'
                          : 'text-inverse-primary'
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white min-h-[48px] py-3.5 px-5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>
                  {submitting ? 'Registrando pedido...' : 'Consultar y pedir por WhatsApp'}
                </span>
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-on-surface-variant">
                <span>Pagos coordinados por WhatsApp:</span>
                <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-capitana-purple text-white text-[10px] tracking-wider">
                  YAPE
                </span>
                <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-capitana-navy text-white text-[10px] tracking-wider">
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
