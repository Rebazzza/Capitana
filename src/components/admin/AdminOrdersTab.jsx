import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  MapPin,
  Printer,
  Search,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { ORDER_STATUS_CONFIG, PAYMENT_METHOD_CONFIG } from '../../config/storeInfo'
import { invalidateProductsCache } from '../../lib/catalogService'
import { supabase } from '../../lib/supabase'
import {
  downloadSalesReceiptPng,
  orderToReceipt,
  printSalesReceipt,
} from '../../utils/posReceipt'
import { formatSoles, getDeliveryZone } from '../../utils/whatsapp'
import { ConfirmDialog } from '../common/ConfirmDialog'

const STOCK_DEDUCTED_STATUSES = new Set(['pagado', 'entregado'])

async function adjustInventoryForOrderItems(items, direction) {
  if (!Array.isArray(items) || items.length === 0) {
    return { adjustedCount: 0, warnings: [] }
  }

  // Group quantities by product_id + variant_id
  const aggregated = new Map()
  for (const raw of items) {
    const productId = raw?.product_id
    const qty = Math.floor(Number(raw?.quantity) || 0)
    if (!productId || qty <= 0) continue
    const variantId = raw?.variant_id || null
    const key = `${productId}::${variantId || 'base'}`
    const prev = aggregated.get(key)
    if (prev) {
      prev.quantity += qty
    } else {
      aggregated.set(key, {
        productId,
        variantId,
        quantity: qty,
        label: raw?.variant_name
          ? `${raw.product_name || 'Producto'} (${raw.variant_name})`
          : raw?.product_name || 'Producto',
      })
    }
  }

  const entries = Array.from(aggregated.values())
  if (entries.length === 0) {
    return { adjustedCount: 0, warnings: [] }
  }

  const productIds = Array.from(new Set(entries.map((e) => e.productId)))
  const { data: dbProducts, error: fetchError } = await supabase
    .from('products')
    .select('id, name, stock, product_variants ( id, name, stock, is_available )')
    .in('id', productIds)

  if (fetchError) {
    throw fetchError
  }

  const productById = new Map((dbProducts || []).map((p) => [p.id, p]))
  const warnings = []
  let adjustedCount = 0

  // Track updated variant stocks per product so parent product stock stays in sync
  const updatedVariantsByProduct = new Map()

  for (const entry of entries) {
    const dbProduct = productById.get(entry.productId)
    if (!dbProduct) {
      warnings.push(`"${entry.label}" ya no existe en el catálogo`)
      continue
    }

    const dbVariants = dbProduct.product_variants || []

    if (entry.variantId) {
      const dbVariant = dbVariants.find((v) => v.id === entry.variantId)
      if (!dbVariant) {
        warnings.push(`Variante de "${entry.label}" ya no existe`)
        continue
      }
      const currentStock = Math.max(0, Math.floor(Number(dbVariant.stock) || 0))
      const rawNext = currentStock + direction * entry.quantity
      if (direction < 0 && rawNext < 0) {
        warnings.push(`"${entry.label}" solo tenía ${currentStock} en stock (quedó en 0)`)
      }
      const nextStock = Math.max(0, rawNext)
      const { error: varErr } = await supabase
        .from('product_variants')
        .update({ stock: nextStock, is_available: nextStock > 0 })
        .eq('id', dbVariant.id)
      if (varErr) throw varErr

      let productMap = updatedVariantsByProduct.get(dbProduct.id)
      if (!productMap) {
        productMap = new Map(
          dbVariants.map((v) => [v.id, Math.max(0, Math.floor(Number(v.stock) || 0))])
        )
        updatedVariantsByProduct.set(dbProduct.id, productMap)
      }
      productMap.set(dbVariant.id, nextStock)
      adjustedCount += entry.quantity
    } else {
      const currentStock = Math.max(0, Math.floor(Number(dbProduct.stock) || 0))
      const rawNext = currentStock + direction * entry.quantity
      if (direction < 0 && rawNext < 0) {
        warnings.push(`"${entry.label}" solo tenía ${currentStock} en stock (quedó en 0)`)
      }
      const nextStock = Math.max(0, rawNext)
      const { error: prodErr } = await supabase
        .from('products')
        .update({ stock: nextStock })
        .eq('id', dbProduct.id)
      if (prodErr) throw prodErr
      dbProduct.stock = nextStock
      adjustedCount += entry.quantity
    }
  }

  // Sync parent product total stock for any product whose variants changed
  for (const [productId, variantStockMap] of updatedVariantsByProduct.entries()) {
    let totalStock = 0
    for (const s of variantStockMap.values()) {
      totalStock += s
    }
    const { error: syncErr } = await supabase
      .from('products')
      .update({ stock: totalStock })
      .eq('id', productId)
    if (syncErr) throw syncErr
  }

  invalidateProductsCache()
  return { adjustedCount, warnings }
}

export function AdminOrdersTab({ orders, onRefresh }) {
  const [channelFilter, setChannelFilter] = useState('all') // 'all' | 'pos' | 'whatsapp'
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [updatingId, setUpdatingId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [toastMsg, setToastMsg] = useState('')
  const [orderToDelete, setOrderToDelete] = useState(null)

  useEffect(() => {
    if (!toastMsg) return
    const timer = setTimeout(() => setToastMsg(''), 3600)
    return () => clearTimeout(timer)
  }, [toastMsg])

  const filtered = orders.filter((order) => {
    const orderChannel = order.channel === 'pos' ? 'pos' : 'whatsapp'
    if (channelFilter !== 'all' && orderChannel !== channelFilter) return false
    if (statusFilter !== 'all' && order.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    const inCustomer = order.customer_name?.toLowerCase().includes(q)
    const inSaleCode = order.sale_code?.toLowerCase().includes(q)
    const inPayment = order.payment_method?.toLowerCase().includes(q)
    const inAddress = order.customer_address?.toLowerCase().includes(q)
    const inZone = getDeliveryZone(order.delivery_zone).label.toLowerCase().includes(q)
    const items = Array.isArray(order.items_json) ? order.items_json : []
    const inItems = items.some(
      (i) =>
        i.product_name?.toLowerCase().includes(q) ||
        i.variant_name?.toLowerCase().includes(q)
    )
    return inCustomer || inSaleCode || inPayment || inAddress || inZone || inItems
  })

  const filteredTotal = filtered.reduce((sum, o) => sum + (Number(o.total ?? o.subtotal) || 0), 0)
  const posCount = orders.filter((o) => o.channel === 'pos').length
  const whatsappCount = orders.length - posCount

  async function handleStatusChange(order, newStatus) {
    if (!order || order.status === newStatus) return
    const prevStatus = order.status
    const wasDeducted = STOCK_DEDUCTED_STATUSES.has(prevStatus)
    const willBeDeducted = STOCK_DEDUCTED_STATUSES.has(newStatus)
    const stockDirection = !wasDeducted && willBeDeducted ? -1 : wasDeducted && !willBeDeducted ? 1 : 0

    setUpdatingId(order.id)
    setActionError('')

    try {
      const { data: updatedRows, error } = await supabase
        .from('whatsapp_orders')
        .update({ status: newStatus })
        .eq('id', order.id)
        .eq('status', prevStatus)
        .select('id')

      if (error) {
        setActionError(error.message || 'No se pudo actualizar el estado del pedido.')
        setUpdatingId(null)
        return
      }

      if (!updatedRows || updatedRows.length === 0) {
        setActionError('El estado de este pedido cambió recientemente. Actualizando lista...')
        setUpdatingId(null)
        await onRefresh()
        return
      }

      let stockFeedback = ''
      if (stockDirection !== 0) {
        try {
          const { adjustedCount, warnings } = await adjustInventoryForOrderItems(
            order.items_json,
            stockDirection
          )
          if (stockDirection < 0) {
            stockFeedback =
              adjustedCount > 0
                ? ` Stock descontado (${adjustedCount} ${adjustedCount === 1 ? 'ud.' : 'uds.'}).`
                : ''
          } else {
            stockFeedback =
              adjustedCount > 0
                ? ` Stock devuelto al inventario (${adjustedCount} ${adjustedCount === 1 ? 'ud.' : 'uds.'}).`
                : ''
          }
          if (warnings.length > 0) {
            setActionError(`Aviso de inventario: ${warnings.join(' • ')}`)
          }
        } catch (invErr) {
          setActionError(
            invErr?.message ||
              'El estado se actualizó, pero hubo un error ajustando el stock del inventario.'
          )
        }
      }

      const statusLabel = ORDER_STATUS_CONFIG[newStatus]?.label || newStatus
      setToastMsg(`Pedido marcado como ${statusLabel}.${stockFeedback}`)
      await onRefresh()
    } finally {
      setUpdatingId(null)
    }
  }

  function handleDeleteOrder(order) {
    setOrderToDelete(order)
  }

  async function confirmDeleteOrder() {
    if (!orderToDelete) return
    setUpdatingId(orderToDelete.id)
    setActionError('')
    const { error } = await supabase.from('whatsapp_orders').delete().eq('id', orderToDelete.id)
    setUpdatingId(null)
    setOrderToDelete(null)
    if (error) {
      setActionError(error.message || 'No se pudo eliminar el pedido.')
      return
    }
    await onRefresh()
  }

  function handleCopySummary(order) {
    const zone = getDeliveryZone(order.delivery_zone)
    const items = Array.isArray(order.items_json) ? order.items_json : []
    const lines = [
      `Pedido Capitana — ${order.customer_name || 'Cliente Web'}`,
      ...items.map(
        (i) =>
          `• ${i.quantity}x ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''} — ${formatSoles(Number(i.unit_price) * Number(i.quantity))}`
      ),
      `Subtotal: ${formatSoles(order.subtotal)}`,
      `Entrega: ${zone.label} (${zone.priceLabel})`,
      ...(order.customer_address ? [`Dirección / Referencia: ${order.customer_address}`] : []),
    ]
    navigator.clipboard?.writeText(lines.join('\n'))
    setCopiedId(order.id)
    setTimeout(() => setCopiedId(null), 1800)
  }

  return (
    <div className="flex flex-col gap-5">
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-40 rounded-2xl bg-capitana-navy text-white px-4 py-3 shadow-lg flex items-center gap-2 text-xs sm:text-sm font-medium animate-cart-toast"
        >
          <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <span>{toastMsg}</span>
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-error flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Cerrar error"
            className="p-1 text-error hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Bento Bar */}
      <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3">
          {/* Channel Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-outline-variant/60">
            {[
              { id: 'all', label: `Todos los canales (${orders.length})` },
              { id: 'pos', label: `Tienda POS (${posCount})` },
              { id: 'whatsapp', label: `WhatsApp (${whatsappCount})` },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelFilter(ch.id)}
                className={`min-h-9 rounded-full px-3.5 py-1.5 font-display text-xs font-bold active:scale-95 transition-all cursor-pointer ${
                  channelFilter === ch.id
                    ? 'bg-capitana-navy text-white'
                    : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-10 rounded-full px-4 py-2 font-display text-xs font-bold uppercase tracking-wider active:scale-95 transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-capitana-purple text-white'
                  : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
              }`}
            >
              Todos ({orders.length})
            </button>
            {Object.entries(ORDER_STATUS_CONFIG).map(([key, cfg]) => {
              const count = orders.filter((o) => o.status === key).length
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`min-h-10 rounded-full px-4 py-2 font-display text-xs font-bold uppercase tracking-wider active:scale-95 transition-all cursor-pointer ${
                    statusFilter === key
                      ? 'bg-capitana-purple text-white'
                      : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  {cfg.label} ({count})
                </button>
              )
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center min-h-11 rounded-full bg-surface-low border border-outline-variant px-4 py-2 flex-1 sm:max-w-sm focus-within:border-capitana-purple">
              <Search className="w-4 h-4 text-capitana-purple mr-2 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar cliente o producto..."
                className="w-full bg-transparent text-base sm:text-sm text-capitana-navy focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="p-1.5 -mr-1.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center sm:flex-col sm:items-end justify-between shrink-0 bg-surface-low sm:bg-transparent rounded-2xl px-3.5 py-2 sm:p-0">
              <span className="text-[11px] font-display font-bold uppercase text-on-surface-variant">
                Suma filtrada
              </span>
              <span className="font-display text-base font-extrabold text-capitana-purple tabular-nums">
                {formatSoles(filteredTotal)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Orders List */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white border border-outline-variant p-12 text-center text-sm text-on-surface-variant">
          No hay pedidos registrados que coincidan con este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((order) => {
            const isPos = order.channel === 'pos'
            const zone = getDeliveryZone(order.delivery_zone)
            const statusCfg =
              ORDER_STATUS_CONFIG[order.status] || ORDER_STATUS_CONFIG.consultado
            const paymentCfg = order.payment_method
              ? PAYMENT_METHOD_CONFIG[order.payment_method]
              : null
            const orderTotal = Number(order.total ?? order.subtotal) || 0
            const items = Array.isArray(order.items_json) ? order.items_json : []
            const isUpdating = updatingId === order.id

            return (
              <article
                key={order.id}
                className="rounded-2xl bg-white border border-outline-variant p-5 flex flex-col justify-between gap-4 hover:border-capitana-purple/60 transition-colors"
              >
                <div className="flex flex-col gap-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-base font-extrabold text-capitana-navy truncate">
                          {order.customer_name || (isPos ? 'Venta en Tienda' : 'Cliente Web')}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${
                            isPos
                              ? 'bg-capitana-navy text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isPos ? order.sale_code || 'POS' : 'WhatsApp'}
                        </span>
                        {paymentCfg && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${paymentCfg.color}`}
                          >
                            {paymentCfg.label}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${statusCfg.color}`}
                        >
                          {statusCfg.label}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>{new Date(order.created_at).toLocaleString('es-PE')}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-capitana-navy font-medium">
                          {isPos ? (
                            <>
                              <Store className="w-3.5 h-3.5 text-capitana-purple" />
                              Tienda física
                            </>
                          ) : (
                            <>
                              <Truck className="w-3.5 h-3.5 text-capitana-purple" />
                              {zone.label}
                            </>
                          )}
                        </span>
                      </p>
                      {order.customer_address && (
                        <p className="text-xs text-capitana-navy/85 mt-1 flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-capitana-purple mt-0.5 shrink-0" />
                          <span>{order.customer_address}</span>
                        </p>
                      )}
                      {order.notes && (
                        <p className="text-xs text-on-surface-variant mt-1 italic">
                          Nota: {order.notes}
                        </p>
                      )}
                      {order.payment_method === 'mixto' &&
                        Array.isArray(order.payment_breakdown) &&
                        order.payment_breakdown.length > 0 && (
                          <p className="text-[11px] text-capitana-navy/85 mt-1 font-semibold tabular-nums">
                            Desglose:{' '}
                            {order.payment_breakdown
                              .map(
                                (leg) =>
                                  `${PAYMENT_METHOD_CONFIG[leg.method]?.label || leg.method} ${formatSoles(leg.amount)}`
                              )
                              .join(' + ')}
                          </p>
                        )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display text-lg font-extrabold text-capitana-purple tabular-nums">
                        {formatSoles(orderTotal)}
                      </p>
                      {Number(order.discount) > 0 && (
                        <p className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                          Desc.: -{formatSoles(order.discount)}
                        </p>
                      )}
                      {!isPos && (
                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                          Envío: {zone.priceLabel}
                        </p>
                      )}
                      {isPos && order.profit !== null && order.profit !== undefined && (
                        <p className="text-[11px] text-emerald-700 font-bold tabular-nums">
                          Ganancia: {Number(order.profit) >= 0 ? '+' : ''}
                          {formatSoles(order.profit)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Items */}
                  <ul className="flex flex-col gap-1.5 text-xs">
                    {items.map((item, idx) => (
                      <li
                        key={`${order.id}-${idx}`}
                        className="flex items-center justify-between gap-2 bg-surface-low border border-outline-variant/60 rounded-xl px-3 py-2"
                      >
                        <span className="min-w-0 truncate">
                          <strong className="text-capitana-navy">{item.quantity}×</strong>{' '}
                          {item.product_name}
                          {item.variant_name && (
                            <span className="text-capitana-purple font-semibold">
                              {' '}
                              ({item.variant_name})
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold tabular-nums shrink-0 text-capitana-navy">
                          {formatSoles(Number(item.unit_price) * Number(item.quantity))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Footer Quick Actions */}
                <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {order.status === 'consultado' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusChange(order, 'pagado')}
                        className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-capitana-purple text-white px-4 py-2 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Marcar Pagado</span>
                      </button>
                    )}

                    {order.status === 'pagado' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusChange(order, 'entregado')}
                        className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-success text-white px-4 py-2 font-display text-xs font-bold uppercase tracking-wider hover:opacity-90 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Marcar Entregado</span>
                      </button>
                    )}

                    <select
                      value={order.status}
                      disabled={isUpdating}
                      aria-label="Cambiar estado del pedido"
                      onChange={(e) => handleStatusChange(order, e.target.value)}
                      className="min-h-11 rounded-full border border-outline-variant bg-surface-low px-3.5 py-2 text-sm sm:text-xs font-bold text-capitana-navy focus:outline-none focus:border-capitana-purple cursor-pointer"
                    >
                      {Object.entries(ORDER_STATUS_CONFIG).map(([k, cfg]) => (
                        <option key={k} value={k}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => printSalesReceipt(orderToReceipt(order))}
                      title="Imprimir Nota de Venta"
                      className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-capitana-lilac/70 border border-capitana-purple/20 px-3.5 py-2 text-xs font-display font-bold text-capitana-purple hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Nota</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadSalesReceiptPng(orderToReceipt(order))}
                      title="Descargar Nota de Venta como imagen PNG"
                      aria-label="Descargar Nota de Venta PNG"
                      className="w-11 h-11 rounded-full bg-surface-low border border-outline-variant text-capitana-purple hover:bg-capitana-lilac active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopySummary(order)}
                      className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-surface-low border border-outline-variant px-3.5 py-2 text-xs font-display font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                    >
                      {copiedId === order.id ? (
                        <>
                          <Check className="w-4 h-4 text-success" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-capitana-purple" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleDeleteOrder(order)}
                      aria-label="Eliminar pedido"
                      className="w-11 h-11 rounded-full bg-red-50 text-error hover:bg-red-100 active:scale-95 disabled:opacity-50 flex items-center justify-center transition-all cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(orderToDelete)}
        tone="danger"
        loading={Boolean(orderToDelete && updatingId === orderToDelete.id)}
        title="¿Eliminar pedido?"
        description={
          orderToDelete
            ? `Se eliminará el pedido de "${orderToDelete.customer_name || 'Cliente Web'}" (${formatSoles(orderToDelete.subtotal)}). Esta acción no se puede deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        onCancel={() => setOrderToDelete(null)}
        onConfirm={confirmDeleteOrder}
      />
    </div>
  )
}
