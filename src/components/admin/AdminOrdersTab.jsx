import { Check, CheckCircle2, Copy, MapPin, Search, Trash2, Truck, X } from 'lucide-react'
import { useState } from 'react'
import { ORDER_STATUS_CONFIG } from '../../config/storeInfo'
import { supabase } from '../../lib/supabase'
import { formatSoles, getDeliveryZone } from '../../utils/whatsapp'
import { ConfirmDialog } from '../common/ConfirmDialog'

export function AdminOrdersTab({ orders, onRefresh }) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [updatingId, setUpdatingId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [orderToDelete, setOrderToDelete] = useState(null)

  const filtered = orders.filter((order) => {
    if (statusFilter !== 'all' && order.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    const inCustomer = order.customer_name?.toLowerCase().includes(q)
    const inAddress = order.customer_address?.toLowerCase().includes(q)
    const inZone = getDeliveryZone(order.delivery_zone).label.toLowerCase().includes(q)
    const items = Array.isArray(order.items_json) ? order.items_json : []
    const inItems = items.some(
      (i) =>
        i.product_name?.toLowerCase().includes(q) ||
        i.variant_name?.toLowerCase().includes(q)
    )
    return inCustomer || inAddress || inZone || inItems
  })

  const filteredTotal = filtered.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0)

  async function handleStatusChange(orderId, newStatus) {
    setUpdatingId(orderId)
    setActionError('')
    const { error } = await supabase
      .from('whatsapp_orders')
      .update({ status: newStatus })
      .eq('id', orderId)
    setUpdatingId(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el estado del pedido.')
      return
    }
    await onRefresh()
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
            const zone = getDeliveryZone(order.delivery_zone)
            const statusCfg =
              ORDER_STATUS_CONFIG[order.status] || ORDER_STATUS_CONFIG.consultado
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
                          {order.customer_name || 'Cliente Web'}
                        </h3>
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
                          <Truck className="w-3.5 h-3.5 text-capitana-purple" />
                          {zone.label}
                        </span>
                      </p>
                      {order.customer_address && (
                        <p className="text-xs text-capitana-navy/85 mt-1 flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-capitana-purple mt-0.5 shrink-0" />
                          <span>{order.customer_address}</span>
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display text-lg font-extrabold text-capitana-purple tabular-nums">
                        {formatSoles(order.subtotal)}
                      </p>
                      <p className="text-[11px] text-on-surface-variant tabular-nums">
                        Envío: {zone.priceLabel}
                      </p>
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
                        onClick={() => handleStatusChange(order.id, 'pagado')}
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
                        onClick={() => handleStatusChange(order.id, 'entregado')}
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
                      onChange={(e) => handleStatusChange(order.id, e.target.value)}
                      className="min-h-11 rounded-full border border-outline-variant bg-surface-low px-3.5 py-2 text-sm sm:text-xs font-bold text-capitana-navy focus:outline-none focus:border-capitana-purple cursor-pointer"
                    >
                      {Object.entries(ORDER_STATUS_CONFIG).map(([k, cfg]) => (
                        <option key={k} value={k}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopySummary(order)}
                      className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-surface-low border border-outline-variant px-4 py-2 text-xs font-display font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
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
