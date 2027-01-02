import { ORDER_STATUS_CONFIG, PAYMENT_METHOD_CONFIG } from '../config/storeInfo'

function escapeCsvCell(value) {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`
  }
  return str
}

function downloadCsvFile(filename, headers, rows) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  // UTF-8 BOM so Microsoft Excel opens Spanish accents and S/ cleanly
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function formatPaymentMethodForExport(order) {
  if (order.channel !== 'pos') return 'WhatsApp (Yape/Plin)'
  if (
    order.payment_method === 'mixto' &&
    Array.isArray(order.payment_breakdown) &&
    order.payment_breakdown.length > 0
  ) {
    return order.payment_breakdown
      .map(
        (leg) =>
          `${PAYMENT_METHOD_CONFIG[leg.method]?.label || leg.method} S/ ${Number(leg.amount || 0).toFixed(2)}`
      )
      .join(' + ')
  }
  return PAYMENT_METHOD_CONFIG[order.payment_method]?.label || order.payment_method || ''
}

export function exportSalesCsv(orders, { periodLabel = 'reporte', getOrderFinancials }) {
  const todayStamp = new Date().toISOString().slice(0, 10)
  const headers = [
    'Fecha',
    'Codigo',
    'Canal',
    'Cliente',
    'Estado',
    'Metodo de Pago',
    'Subtotal (S/)',
    'Descuento (S/)',
    'Total (S/)',
    'Costo Estimado (S/)',
    'Ganancia Neta (S/)',
    'Detalle Productos',
    'Notas',
  ]

  const rows = orders.map((order) => {
    const fin = getOrderFinancials(order)
    const items = Array.isArray(order.items_json) ? order.items_json : []
    const itemsText = items
      .map(
        (i) =>
          `${i.quantity}x ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''}`
      )
      .join(' | ')

    return [
      new Date(order.created_at).toLocaleString('es-PE'),
      order.sale_code || (order.channel === 'pos' ? 'POS' : 'WEB'),
      order.channel === 'pos' ? 'Tienda POS' : 'WhatsApp',
      order.customer_name || (order.channel === 'pos' ? 'Venta en Tienda' : 'Cliente Web'),
      ORDER_STATUS_CONFIG[order.status]?.label || order.status,
      formatPaymentMethodForExport(order),
      Number(order.subtotal || 0).toFixed(2),
      Number(order.discount || 0).toFixed(2),
      fin.revenue.toFixed(2),
      fin.cost !== null ? fin.cost.toFixed(2) : '',
      fin.profit !== null ? fin.profit.toFixed(2) : '',
      itemsText,
      order.notes || '',
    ]
  })

  downloadCsvFile(`capitana-ventas-${periodLabel}-${todayStamp}.csv`, headers, rows)
}

export function exportInventoryCsv(products) {
  const todayStamp = new Date().toISOString().slice(0, 10)
  const headers = [
    'Producto',
    'Variante',
    'Categoria',
    'Codigo de Barras',
    'Precio Venta (S/)',
    'Precio Costo (S/)',
    'Ganancia Unitaria (S/)',
    'Stock',
    'Valor Stock Costo (S/)',
    'Valor Stock Venta (S/)',
    'Estado',
  ]

  const rows = []
  for (const product of products) {
    const categoryName = product.categories?.name || 'Sin categoría'
    const statusLabel = product.is_active === false ? 'Oculto' : 'Activo'
    const variants = product.product_variants || []

    if (variants.length > 0) {
      for (const v of variants) {
        const sale = Number(v.price ?? product.base_price) || 0
        const rawCost =
          v.cost_price !== null && v.cost_price !== undefined && v.cost_price !== ''
            ? Number(v.cost_price)
            : product.cost_price !== null &&
                product.cost_price !== undefined &&
                product.cost_price !== ''
              ? Number(product.cost_price)
              : null
        const stock = v.is_available === false ? 0 : Math.max(0, Math.floor(Number(v.stock) || 0))
        const unitProfit = rawCost !== null ? sale - rawCost : null

        rows.push([
          product.name,
          v.name,
          categoryName,
          v.barcode || product.barcode || '',
          sale.toFixed(2),
          rawCost !== null ? rawCost.toFixed(2) : '',
          unitProfit !== null ? unitProfit.toFixed(2) : '',
          stock,
          rawCost !== null ? (rawCost * stock).toFixed(2) : '',
          (sale * stock).toFixed(2),
          statusLabel,
        ])
      }
    } else {
      const sale = Number(product.base_price) || 0
      const rawCost =
        product.cost_price !== null &&
        product.cost_price !== undefined &&
        product.cost_price !== ''
          ? Number(product.cost_price)
          : null
      const stock = Math.max(0, Math.floor(Number(product.stock) || 0))
      const unitProfit = rawCost !== null ? sale - rawCost : null

      rows.push([
        product.name,
        '',
        categoryName,
        product.barcode || '',
        sale.toFixed(2),
        rawCost !== null ? rawCost.toFixed(2) : '',
        unitProfit !== null ? unitProfit.toFixed(2) : '',
        stock,
        rawCost !== null ? (rawCost * stock).toFixed(2) : '',
        (sale * stock).toFixed(2),
        statusLabel,
      ])
    }
  }

  downloadCsvFile(`capitana-inventario-${todayStamp}.csv`, headers, rows)
}
