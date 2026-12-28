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
      className="fixed inset-0 z-50 flex justify-end bg-night-deep/75 backdrop-blur-[2px]"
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
        className="w-full max-w-md bg-night-bg h-full flex flex-col border-l border-night-border shadow-2xl"
      >
        {/* Medianoche Capitana Header */}
        <div className="px-5 py-4 border-b border-night-border flex items-center justify-between bg-night-surface">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-night-accent" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-night-text leading-tight">
                Tu Bolsa Capitana
              </h2>
              <p className="text-xs text-night-muted">
                Confirmamos stock por WhatsApp antes de pagar (Yape / Plin)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Cerrar bolsa"
            className="w-10 h-10 rounded-full bg-night-pill border border-night-border-strong flex items-center justify-center text-night-text hover:bg-night-pill-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-night-pill border border-night-border flex items-center justify-center text-night-accent">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div>
              <p className="font-display text-base font-bold text-night-text">
                Tu bolsa está vacía
              </p>
              <p className="text-sm text-night-muted mt-1">
                Explora nuestro catálogo y agrega tus favoritos para consultar stock por WhatsApp.
              </p>
            </div>
            <Link
              to="/catalogo"
              onClick={closeDrawer}
              className="rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Ver Catálogo
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
              {/* Items */}
              <div className="rounded-2xl bg-night-surface border border-night-border p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-night-border">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-night-text">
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
                        className="rounded-full bg-night-pill border border-night-border text-night-text px-3 min-h-[32px] font-display text-[11px] font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(true)}
                      className="text-xs text-night-muted hover:text-rose-300 px-2 min-h-[32px] rounded-full transition-colors cursor-pointer"
                    >
                      Vaciar bolsa
                    </button>
                  )}
                </div>

                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex gap-3 p-3 rounded-xl bg-night-bg-alt border border-night-border"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-night-surface-elevated border border-night-border shrink-0">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-night-accent/50">
                          <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-sm font-bold text-night-text leading-snug line-clamp-2 pt-0.5">
                          {item.productName}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Quitar ${item.productName}`}
                          className="w-9 h-9 -mr-1.5 -mt-1.5 rounded-full inline-flex items-center justify-center text-night-muted hover:text-rose-300 hover:bg-night-surface shrink-0 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {item.variantName && (
                        <p className="text-xs text-night-muted mt-0.5 flex items-center gap-1.5">
                          {item.colorHex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                              style={{ backgroundColor: item.colorHex }}
                            />
                          )}
                          <span>
                            {VARIANT_TYPE_LABELS[item.variantType] || 'Opción'}:{' '}
                            <strong className="text-night-text">{item.variantName}</strong>
                          </span>
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-2">
                        <span className="font-display text-sm font-bold text-night-price tabular-nums">
                          {formatSoles(item.unitPrice * item.quantity)}
                        </span>

                        <div className="inline-flex items-center rounded-full bg-night-surface border border-night-border-strong p-0.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, -1)}
                            aria-label={`Disminuir cantidad de ${item.productName}`}
                            className="w-9 h-9 rounded-full flex items-center justify-center text-night-text hover:bg-night-pill hover:text-night-on-pill transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="text-xs font-bold text-night-text tabular-nums min-w-6 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.maxStock != null && item.quantity >= item.maxStock}
                            onClick={() => updateQuantity(item.key, 1)}
                            aria-label={`Aumentar cantidad de ${item.productName}`}
                            className="w-9 h-9 rounded-full flex items-center justify-center text-night-text hover:bg-night-pill hover:text-night-on-pill disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
              <div className="flex flex-col gap-2.5 rounded-2xl bg-night-surface border border-night-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="delivery-zone-select"
                    className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-night-text"
                  >
                    <Truck className="w-4 h-4 text-night-accent" />
                    <span>Modalidad de Entrega</span>
                  </label>
                  <span
                    className={`text-[11px] font-display font-bold shrink-0 tabular-nums px-2 py-0.5 rounded-full ${
                      selectedZone.isFree
                        ? 'night-badge-emerald bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                        : 'bg-night-pill text-night-on-pill border border-night-border-strong'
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
                    className="w-full appearance-none rounded-xl border border-night-border-strong bg-night-bg-alt pl-3.5 pr-9 min-h-[44px] py-2.5 text-sm sm:text-xs font-semibold text-night-text focus-visible:outline-none focus-visible:border-night-orchid focus-visible:ring-2 focus-visible:ring-night-orchid/30 transition-colors cursor-pointer"
                  >
                    {DELIVERY_ZONES.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label} — {zone.priceLabel}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-night-accent"
                  />
                </div>

                <p className="text-xs text-night-muted leading-snug">
                  {selectedZone.description}
                </p>
              </div>

              {/* Customer Details Bento */}
              <div className="flex flex-col gap-2.5 rounded-2xl bg-night-surface border border-night-border p-4">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-night-accent" aria-hidden="true" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-night-text">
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
                    maxLength={150}
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full rounded-lg border border-night-border-strong bg-night-bg-alt px-3 min-h-[44px] py-2 text-base sm:text-xs text-night-text placeholder:text-night-muted focus-visible:outline-none focus-visible:border-night-orchid focus-visible:ring-2 focus-visible:ring-night-orchid/30"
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
                      maxLength={300}
                      autoComplete="street-address"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder={
                        selectedZone.id === 'shalom'
                          ? 'Ciudad y agencia destino (ej. Shalom u otra a coordinar)'
                          : 'Dirección o referencia en Cajamarca'
                      }
                      className="w-full rounded-lg border border-night-border-strong bg-night-bg-alt px-3 min-h-[44px] py-2 text-base sm:text-xs text-night-text placeholder:text-night-muted focus-visible:outline-none focus-visible:border-night-orchid focus-visible:ring-2 focus-visible:ring-night-orchid/30"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Footer Totals & WhatsApp CTA */}
            <div className="p-5 pb-safe border-t border-night-border bg-night-surface flex flex-col gap-3">
              <div className="rounded-xl bg-night-bg-alt border border-night-border p-3 flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-night-muted">Subtotal productos</span>
                  <span className="font-display font-bold text-night-text tabular-nums">
                    {formatSoles(subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-night-muted">
                    Envío ({selectedZone.id === 'recojo' ? 'Recojo' : 'Delivery / Agencia'})
                  </span>
                  <span className="font-display font-bold text-night-accent tabular-nums">
                    {selectedZone.priceLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1.5 mt-0.5 border-t border-night-border">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-night-text">
                    Total estimado
                  </span>
                  <span className="font-display text-base font-extrabold text-night-price tabular-nums">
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
                      ? 'night-badge-amber bg-amber-500/15 border border-amber-400/35 text-amber-100'
                      : 'bg-night-pill border border-night-orchid/50 text-night-on-pill'
                  }`}
                >
                  <p>{activeFeedback.text}</p>
                  {activeFeedback.url && (
                    <a
                      href={activeFeedback.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-display font-bold underline underline-offset-2 w-fit text-night-accent"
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white min-h-[48px] py-3.5 px-5 font-display text-xs font-bold uppercase tracking-wider shadow-[0_10px_24px_-10px_rgba(157,78,221,0.7)] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>
                  {submitting ? 'Registrando pedido...' : 'Consultar y pedir por WhatsApp'}
                </span>
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-night-muted">
                <span>Pagos coordinados por WhatsApp:</span>
                <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-night-orchid text-white text-[10px] tracking-wider">
                  YAPE
                </span>
                <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-night-pill border border-night-border-strong text-night-text text-[10px] tracking-wider">
                  PLIN
                </span>
              </div>

              <p className="text-[11px] text-center text-night-muted leading-snug">
                Al enviar tu consulta aceptas nuestra{' '}
                <Link
                  to="/politica-de-privacidad"
                  onClick={handleCloseDrawer}
                  className="font-semibold text-night-accent hover:underline"
                >
                  Política de Privacidad
                </Link>{' '}
                y{' '}
                <Link
                  to="/terminos-y-condiciones"
                  onClick={handleCloseDrawer}
                  className="font-semibold text-night-accent hover:underline"
                >
                  Términos y Condiciones
                </Link>
                .
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
