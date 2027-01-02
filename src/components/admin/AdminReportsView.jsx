import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Download,
  Package,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { PAYMENT_METHOD_CONFIG } from '../../config/storeInfo'
import { getProductStock, getVariantStock } from '../../lib/catalogService'
import { accumulateOrderByPaymentMethod } from '../../utils/cashRegister'
import { exportInventoryCsv, exportSalesCsv } from '../../utils/csvExport'
import { formatSoles } from '../../utils/whatsapp'

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Hoy' },
  { id: '7d', label: '7 días' },
  { id: 'month', label: 'Este mes' },
  { id: 'all', label: 'Todo' },
]

const CHANNEL_OPTIONS = [
  { id: 'all', label: 'Todos los canales' },
  { id: 'pos', label: 'Tienda POS' },
  { id: 'whatsapp', label: 'WhatsApp' },
]

function getPeriodStartMs(periodId, nowMs) {
  const now = new Date(nowMs)
  if (periodId === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  }
  if (periodId === '7d') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    start.setDate(start.getDate() - 6)
    return start.getTime()
  }
  if (periodId === 'month') {
    return new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  }
  return 0
}

function getDayKey(dateLike) {
  const d = new Date(dateLike)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatShortDay(dayKey) {
  const [y, m, d] = dayKey.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  })
}

export function AdminReportsView({ orders = [], products = [], onGoToProducts }) {
  const [period, setPeriod] = useState('month')
  const [channel, setChannel] = useState('all')
  const [nowMs] = useState(() => Date.now())

  // Catalog cost lookup fallback for orders that didn't snapshot unit_cost (e.g. older WhatsApp orders)
  const catalogCostIndex = useMemo(() => {
    const productCosts = new Map()
    const variantCosts = new Map()
    for (const p of products) {
      if (p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== '') {
        productCosts.set(p.id, Number(p.cost_price))
      }
      for (const v of p.product_variants || []) {
        if (v.cost_price !== null && v.cost_price !== undefined && v.cost_price !== '') {
          variantCosts.set(v.id, Number(v.cost_price))
        }
      }
    }
    return { productCosts, variantCosts }
  }, [products])

  const getOrderFinancials = useCallback(
    (order) => {
      const revenue = Number(order.total ?? order.subtotal) || 0
      if (
        order.total_cost !== null &&
        order.total_cost !== undefined &&
        order.profit !== null &&
        order.profit !== undefined
      ) {
        return {
          revenue,
          cost: Number(order.total_cost),
          profit: Number(order.profit),
        }
      }

      const items = Array.isArray(order.items_json) ? order.items_json : []
      let hasAnyCost = false
      let totalCost = 0

      for (const item of items) {
        const qty = Math.max(1, Number(item.quantity) || 1)
        let unitCost = null
        if (item.unit_cost !== null && item.unit_cost !== undefined && item.unit_cost !== '') {
          unitCost = Number(item.unit_cost)
        } else if (item.variant_id && catalogCostIndex.variantCosts.has(item.variant_id)) {
          unitCost = catalogCostIndex.variantCosts.get(item.variant_id)
        } else if (item.product_id && catalogCostIndex.productCosts.has(item.product_id)) {
          unitCost = catalogCostIndex.productCosts.get(item.product_id)
        }

        if (unitCost !== null && !Number.isNaN(unitCost)) {
          hasAnyCost = true
          totalCost += unitCost * qty
        }
      }

      if (!hasAnyCost) {
        return { revenue, cost: null, profit: null }
      }
      return {
        revenue,
        cost: Number(totalCost.toFixed(2)),
        profit: Number((revenue - totalCost).toFixed(2)),
      }
    },
    [catalogCostIndex]
  )

  const confirmedOrders = useMemo(() => {
    const startMs = getPeriodStartMs(period, nowMs)
    return orders.filter((o) => {
      if (o.status !== 'pagado' && o.status !== 'entregado') return false
      const orderChannel = o.channel === 'pos' ? 'pos' : 'whatsapp'
      if (channel !== 'all' && orderChannel !== channel) return false
      if (startMs > 0 && new Date(o.created_at).getTime() < startMs) return false
      return true
    })
  }, [orders, period, channel, nowMs])

  const analytics = useMemo(() => {
    let totalRevenue = 0
    let totalCost = 0
    let totalProfit = 0
    let revenueWithCost = 0
    let totalUnits = 0
    let posRevenue = 0
    let whatsappRevenue = 0
    let posCount = 0
    let whatsappCount = 0
    const byMethod = {}
    const byDay = new Map()
    const productRanking = new Map()

    for (const order of confirmedOrders) {
      const fin = getOrderFinancials(order)
      totalRevenue += fin.revenue
      if (fin.cost !== null && fin.profit !== null) {
        totalCost += fin.cost
        totalProfit += fin.profit
        revenueWithCost += fin.revenue
      }

      if (order.channel === 'pos') {
        posRevenue += fin.revenue
        posCount += 1
        accumulateOrderByPaymentMethod(order, byMethod)
      } else {
        whatsappRevenue += fin.revenue
        whatsappCount += 1
        byMethod.whatsapp = (byMethod.whatsapp || 0) + fin.revenue
      }

      const dayKey = getDayKey(order.created_at)
      const dayBucket = byDay.get(dayKey) || { dayKey, revenue: 0, profit: 0, count: 0 }
      dayBucket.revenue += fin.revenue
      if (fin.profit !== null) dayBucket.profit += fin.profit
      dayBucket.count += 1
      byDay.set(dayKey, dayBucket)

      const items = Array.isArray(order.items_json) ? order.items_json : []
      for (const item of items) {
        const qty = Math.max(1, Number(item.quantity) || 1)
        const lineRevenue = (Number(item.unit_price) || 0) * qty
        totalUnits += qty

        const key = `${item.product_id || item.product_name}::${item.variant_id || item.variant_name || 'base'}`
        const prev = productRanking.get(key) || {
          key,
          name: item.product_name || 'Producto',
          variantName: item.variant_name || '',
          units: 0,
          revenue: 0,
          profit: 0,
          hasCost: false,
        }
        prev.units += qty
        prev.revenue += lineRevenue

        let unitCost = null
        if (item.unit_cost !== null && item.unit_cost !== undefined && item.unit_cost !== '') {
          unitCost = Number(item.unit_cost)
        } else if (item.variant_id && catalogCostIndex.variantCosts.has(item.variant_id)) {
          unitCost = catalogCostIndex.variantCosts.get(item.variant_id)
        } else if (item.product_id && catalogCostIndex.productCosts.has(item.product_id)) {
          unitCost = catalogCostIndex.productCosts.get(item.product_id)
        }
        if (unitCost !== null && !Number.isNaN(unitCost)) {
          prev.hasCost = true
          prev.profit += lineRevenue - unitCost * qty
        }
        productRanking.set(key, prev)
      }
    }

    const dailySeries = Array.from(byDay.values())
      .sort((a, b) => a.dayKey.localeCompare(b.dayKey))
      .slice(-14)
    const maxDailyRevenue = dailySeries.reduce((m, d) => Math.max(m, d.revenue), 0)

    const topProducts = Array.from(productRanking.values())
      .sort((a, b) => b.revenue - a.revenue || b.units - a.units)
      .slice(0, 8)

    const marginPct =
      revenueWithCost > 0 ? Math.round((totalProfit / revenueWithCost) * 100) : null
    const avgTicket = confirmedOrders.length > 0 ? totalRevenue / confirmedOrders.length : 0

    return {
      count: confirmedOrders.length,
      totalRevenue,
      totalCost: revenueWithCost > 0 ? totalCost : null,
      totalProfit: revenueWithCost > 0 ? totalProfit : null,
      marginPct,
      avgTicket,
      totalUnits,
      posRevenue,
      whatsappRevenue,
      posCount,
      whatsappCount,
      byMethod,
      dailySeries,
      maxDailyRevenue,
      topProducts,
    }
  }, [confirmedOrders, getOrderFinancials, catalogCostIndex])

  // Low stock / out of stock restock list + inventory valuation
  const inventoryStats = useMemo(() => {
    const restockAlerts = []
    let stockValueAtCost = 0
    let stockValueAtSale = 0
    let hasCostData = false

    for (const p of products) {
      if (p.is_active === false) continue
      const variants = p.product_variants || []

      if (variants.length > 0) {
        for (const v of variants) {
          const stock = getVariantStock(v) ?? 0
          const sale = Number(v.price ?? p.base_price) || 0
          const cost =
            v.cost_price !== null && v.cost_price !== undefined && v.cost_price !== ''
              ? Number(v.cost_price)
              : p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== ''
                ? Number(p.cost_price)
                : null
          stockValueAtSale += sale * stock
          if (cost !== null) {
            hasCostData = true
            stockValueAtCost += cost * stock
          }
          if (stock <= 3) {
            restockAlerts.push({
              id: `${p.id}-${v.id}`,
              name: p.name,
              variantName: v.name,
              category: p.categories?.name || 'Sin categoría',
              stock,
              cost,
            })
          }
        }
      } else {
        const stock = getProductStock(p) ?? 0
        const sale = Number(p.base_price) || 0
        const cost =
          p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== ''
            ? Number(p.cost_price)
            : null
        stockValueAtSale += sale * stock
        if (cost !== null) {
          hasCostData = true
          stockValueAtCost += cost * stock
        }
        if (stock <= 3) {
          restockAlerts.push({
            id: p.id,
            name: p.name,
            variantName: '',
            category: p.categories?.name || 'Sin categoría',
            stock,
            cost,
          })
        }
      }
    }

    restockAlerts.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'es'))

    return {
      restockAlerts: restockAlerts.slice(0, 12),
      totalRestockCount: restockAlerts.length,
      stockValueAtCost: hasCostData ? stockValueAtCost : null,
      stockValueAtSale,
    }
  }, [products])

  return (
    <div className="flex flex-col gap-5">
      {/* Filters & Export Bar */}
      <div className="rounded-3xl bg-white border border-outline-variant p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-surface-low border border-outline-variant p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-8 rounded-full px-3 py-1 text-xs font-display font-bold transition-all cursor-pointer ${
                  period === opt.id
                    ? 'bg-capitana-purple text-white shadow-xs'
                    : 'text-capitana-navy hover:bg-capitana-lilac/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-full bg-surface-low border border-outline-variant p-1">
            {CHANNEL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChannel(opt.id)}
                className={`min-h-8 rounded-full px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                  channel === opt.id
                    ? 'bg-capitana-navy text-white'
                    : 'text-capitana-navy hover:bg-capitana-lilac/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-Click CSV / Excel Exports */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={confirmedOrders.length === 0}
            onClick={() =>
              exportSalesCsv(confirmedOrders, {
                periodLabel: period,
                getOrderFinancials,
              })
            }
            className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-purple hover:bg-secondary-purple disabled:opacity-45 text-white px-4 py-2 text-xs font-display font-bold uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ventas CSV</span>
          </button>

          <button
            type="button"
            disabled={products.length === 0}
            onClick={() => exportInventoryCsv(products)}
            className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-surface-low border border-outline-variant hover:bg-capitana-lilac disabled:opacity-45 text-capitana-navy px-4 py-2 text-xs font-display font-bold uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-capitana-purple" />
            <span>Inventario CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-3xl bg-capitana-purple text-white p-5 border border-outline-variant flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-inverse-primary">
              Ventas del período
            </span>
            <TrendingUp className="w-4 h-4 text-inverse-primary" />
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
              {formatSoles(analytics.totalRevenue)}
            </p>
            <p className="text-[11px] text-inverse-primary mt-1 tabular-nums">
              {analytics.count} {analytics.count === 1 ? 'venta' : 'ventas'} • Ticket prom.{' '}
              {formatSoles(analytics.avgTicket)}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-emerald-50 text-emerald-950 p-5 border border-emerald-200 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Ganancia neta
            </span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-emerald-800">
              {analytics.totalProfit !== null ? formatSoles(analytics.totalProfit) : '—'}
            </p>
            <p className="text-[11px] text-emerald-900/80 mt-1 tabular-nums">
              {analytics.marginPct !== null
                ? `Margen promedio: ${analytics.marginPct}%`
                : 'Agrega precios de costo para calcularla'}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-outline-variant flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Costo mercadería
            </span>
            <ShoppingBag className="w-4 h-4 text-capitana-purple" />
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-navy tabular-nums">
              {analytics.totalCost !== null ? formatSoles(analytics.totalCost) : '—'}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
              {analytics.totalUnits} {analytics.totalUnits === 1 ? 'unidad vendida' : 'unidades vendidas'}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-outline-variant flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Valor inventario
            </span>
            <Package className="w-4 h-4 text-capitana-purple" />
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-navy tabular-nums">
              {formatSoles(inventoryStats.stockValueAtSale)}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
              {inventoryStats.stockValueAtCost !== null
                ? `Costo en stock: ${formatSoles(inventoryStats.stockValueAtCost)}`
                : 'A precio de venta actual'}
            </p>
          </div>
        </div>
      </div>

      {/* Daily Trend Bar Chart + Channel / Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 rounded-3xl bg-white border border-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-capitana-purple" />
              <h2 className="font-display text-base font-extrabold text-capitana-navy">
                Evolución diaria (Ventas vs. Ganancia)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-capitana-purple">
                <span className="w-2.5 h-2.5 rounded-sm bg-capitana-purple" />
                Ventas
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Ganancia
              </span>
            </div>
          </div>

          {analytics.dailySeries.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-10">
              No hay ventas confirmadas en este período.
            </p>
          ) : (
            <div className="flex items-end gap-2 sm:gap-3 h-48 pt-4 overflow-x-auto pb-1">
              {analytics.dailySeries.map((day) => {
                const revPct =
                  analytics.maxDailyRevenue > 0
                    ? Math.max(8, Math.round((day.revenue / analytics.maxDailyRevenue) * 100))
                    : 8
                const profPct =
                  analytics.maxDailyRevenue > 0 && day.profit > 0
                    ? Math.max(6, Math.round((day.profit / analytics.maxDailyRevenue) * 100))
                    : 0

                return (
                  <div
                    key={day.dayKey}
                    title={`${formatShortDay(day.dayKey)}: Ventas ${formatSoles(day.revenue)} (${day.count} vtas)${day.profit > 0 ? ` • Ganancia ${formatSoles(day.profit)}` : ''}`}
                    className="flex-1 min-w-[44px] h-full flex flex-col items-center justify-end gap-1.5"
                  >
                    <span className="text-[10px] font-bold text-capitana-navy tabular-nums">
                      {Math.round(day.revenue)}
                    </span>
                    <div className="w-full flex items-end justify-center gap-1 flex-1">
                      <div
                        className="w-3.5 sm:w-5 rounded-t-lg bg-capitana-purple transition-all"
                        style={{ height: `${revPct}%` }}
                      />
                      {profPct > 0 && (
                        <div
                          className="w-3 sm:w-4 rounded-t-lg bg-emerald-500 transition-all"
                          style={{ height: `${profPct}%` }}
                        />
                      )}
                    </div>
                    <span className="text-[10px] text-on-surface-variant whitespace-nowrap">
                      {formatShortDay(day.dayKey)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 rounded-3xl bg-white border border-outline-variant p-5 flex flex-col gap-4">
          <h2 className="font-display text-base font-extrabold text-capitana-navy pb-3 border-b border-outline-variant">
            Desglose por Canal y Pago
          </h2>

          <div className="flex flex-col gap-2.5 text-xs">
            <div className="rounded-2xl bg-surface-low border border-outline-variant/70 p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-capitana-navy">Tienda Física (POS)</p>
                <p className="text-[11px] text-on-surface-variant">{analytics.posCount} ventas</p>
              </div>
              <span className="font-display text-sm font-extrabold text-capitana-purple tabular-nums">
                {formatSoles(analytics.posRevenue)}
              </span>
            </div>

            <div className="rounded-2xl bg-surface-low border border-outline-variant/70 p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-capitana-navy">Pedidos WhatsApp</p>
                <p className="text-[11px] text-on-surface-variant">
                  {analytics.whatsappCount} pedidos
                </p>
              </div>
              <span className="font-display text-sm font-extrabold text-emerald-700 tabular-nums">
                {formatSoles(analytics.whatsappRevenue)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant/60">
            <span className="text-[11px] font-display font-bold uppercase tracking-wider text-on-surface-variant">
              Por método de pago
            </span>
            {Object.entries(analytics.byMethod).filter(([, amt]) => amt > 0).length === 0 ? (
              <p className="text-xs text-on-surface-variant">Sin pagos en este período.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {Object.entries(analytics.byMethod)
                  .filter(([, amt]) => amt > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([method, amt]) => {
                    const label =
                      method === 'whatsapp'
                        ? 'WhatsApp (Yape/Plin)'
                        : PAYMENT_METHOD_CONFIG[method]?.label || method
                    const pct =
                      analytics.totalRevenue > 0
                        ? Math.round((amt / analytics.totalRevenue) * 100)
                        : 0
                    return (
                      <div key={method} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-capitana-navy">
                          {label}{' '}
                          <span className="text-[11px] text-on-surface-variant">({pct}%)</span>
                        </span>
                        <span className="font-mono font-bold text-capitana-navy tabular-nums">
                          {formatSoles(amt)}
                        </span>
                      </div>
                    )
                  })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Top Selling Products + Low Stock Restock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-3xl bg-white border border-outline-variant p-5 flex flex-col gap-3.5">
          <h2 className="font-display text-base font-extrabold text-capitana-navy pb-3 border-b border-outline-variant">
            Productos más vendidos
          </h2>

          {analytics.topProducts.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-8">
              Aún no hay productos vendidos en este período.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {analytics.topProducts.map((item, idx) => (
                <li
                  key={item.key}
                  className="rounded-2xl bg-surface-low/80 border border-outline-variant/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-capitana-lilac text-capitana-purple font-display text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-capitana-navy truncate">
                        {item.name}
                        {item.variantName ? (
                          <span className="text-capitana-purple font-semibold">
                            {' '}
                            ({item.variantName})
                          </span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-on-surface-variant tabular-nums">
                        {item.units} {item.units === 1 ? 'unidad' : 'unidades'}
                        {item.hasCost && (
                          <span className="text-emerald-700 font-bold">
                            {' '}
                            • Ganancia: {item.profit >= 0 ? '+' : ''}
                            {formatSoles(item.profit)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="font-display text-sm font-extrabold text-capitana-purple tabular-nums shrink-0">
                    {formatSoles(item.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-white border border-outline-variant p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="font-display text-base font-extrabold text-capitana-navy">
                Reposición ({inventoryStats.totalRestockCount})
              </h2>
            </div>
            {onGoToProducts && (
              <button
                type="button"
                onClick={onGoToProducts}
                className="inline-flex items-center gap-1 text-xs font-display font-bold uppercase text-capitana-purple hover:underline cursor-pointer"
              >
                <span>Ver catálogo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {inventoryStats.restockAlerts.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-8">
              ¡Todo tu inventario activo tiene stock suficiente!
            </p>
          ) : (
            <ul className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-0.5">
              {inventoryStats.restockAlerts.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl bg-surface-low/80 border border-outline-variant/60 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-capitana-navy truncate">
                      {item.name}
                      {item.variantName ? ` (${item.variantName})` : ''}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {item.category}
                      {item.cost !== null ? ` • Costo: ${formatSoles(item.cost)}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums shrink-0 ${
                      item.stock === 0
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {item.stock === 0 ? 'Agotado' : `${item.stock} uds.`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
