import gorraLogo from '../assets/GorraTransparente.png'
import { PAYMENT_METHOD_CONFIG, STORE_INFO } from '../config/storeInfo'
import { formatSoles, getDeliveryZone } from './whatsapp'

export function formatPaymentSummary(paymentMethod, paymentBreakdown, channel = 'pos') {
  if (channel !== 'pos' && !paymentMethod) {
    return 'Yape / Plin (WhatsApp)'
  }
  if (
    paymentMethod === 'mixto' &&
    Array.isArray(paymentBreakdown) &&
    paymentBreakdown.length > 0
  ) {
    return paymentBreakdown
      .map(
        (leg) =>
          `${PAYMENT_METHOD_CONFIG[leg.method]?.label || leg.method} ${formatSoles(leg.amount)}`
      )
      .join(' + ')
  }
  return PAYMENT_METHOD_CONFIG[paymentMethod]?.label || paymentMethod || 'Efectivo'
}

/**
 * Normalizes a database row from `whatsapp_orders` (POS or WhatsApp) into a uniform receipt object.
 */
export function orderToReceipt(order) {
  const isPos = order.channel === 'pos'
  const items = Array.isArray(order.items_json) ? order.items_json : []
  const subtotal = Number(order.subtotal) || 0
  const discount = Number(order.discount) || 0
  const shipping = !isPos ? Number(order.estimated_shipping) || 0 : 0
  const total =
    order.total !== null && order.total !== undefined
      ? Number(order.total)
      : Math.max(0, subtotal - discount)
  const fallbackCode = `NV-${String(order.id || '').slice(0, 6).toUpperCase() || '0000'}`

  return {
    id: order.id,
    channel: isPos ? 'pos' : 'whatsapp',
    saleCode: order.sale_code || fallbackCode,
    createdAt: order.created_at || new Date().toISOString(),
    customerName: order.customer_name || (isPos ? 'Venta en Tienda' : 'Cliente Web'),
    customerAddress: order.customer_address || '',
    deliveryLabel: isPos ? 'Tienda física' : getDeliveryZone(order.delivery_zone).label,
    items,
    subtotal,
    discount,
    shipping,
    total,
    paymentMethod: order.payment_method || (isPos ? 'efectivo' : null),
    paymentBreakdown: Array.isArray(order.payment_breakdown) ? order.payment_breakdown : null,
    cashReceived:
      order.cash_received !== null && order.cash_received !== undefined
        ? Number(order.cash_received)
        : null,
    changeGiven:
      order.change_given !== null && order.change_given !== undefined
        ? Number(order.change_given)
        : null,
    notes: order.notes || '',
  }
}

export function buildReceiptWhatsAppText(receipt) {
  const paymentLabel = formatPaymentSummary(
    receipt.paymentMethod,
    receipt.paymentBreakdown,
    receipt.channel
  )
  const lines = [
    `*${STORE_INFO.brandName}* ✨`,
    `Nota de Venta: *${receipt.saleCode}*`,
    `Fecha: ${new Date(receipt.createdAt).toLocaleString('es-PE')}`,
    ...(receipt.customerName && receipt.customerName !== 'Venta en Tienda'
      ? [`Cliente: ${receipt.customerName}`]
      : []),
    '',
    '*Detalle de compra:*',
    ...receipt.items.map(
      (i) =>
        `• ${i.quantity}× ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''} — ${formatSoles(Number(i.unit_price) * Number(i.quantity))}`
    ),
    '',
    ...(Number(receipt.discount) > 0
      ? [
          `Subtotal: ${formatSoles(receipt.subtotal)}`,
          `Descuento: -${formatSoles(receipt.discount)}`,
        ]
      : []),
    `*TOTAL: ${formatSoles(receipt.total)}*`,
    `Pago: ${paymentLabel}`,
    ...(receipt.paymentMethod === 'efectivo' && receipt.cashReceived !== null
      ? [
          `Recibido: ${formatSoles(receipt.cashReceived)}`,
          `Vuelto: ${formatSoles(receipt.changeGiven ?? 0)}`,
        ]
      : []),
    '',
    '¡Gracias por tu compra en Capitana! 💜',
  ]
  return lines.join('\n')
}

function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Opens a clean "Boutique Moderno" Nota de Venta that automatically adapts
 * to whatever paper width/scale the user's printer uses (58mm, 80mm, A4, or PDF).
 */
export function printSalesReceipt(receipt) {
  const paymentLabel = formatPaymentSummary(
    receipt.paymentMethod,
    receipt.paymentBreakdown,
    receipt.channel
  )
  const hasRealRuc =
    STORE_INFO.legal?.ruc && !STORE_INFO.legal.ruc.toLowerCase().includes('por actualizar')

  const logoSrc =
    typeof window !== 'undefined' ? new URL(gorraLogo, window.location.origin).href : gorraLogo

  const itemsHtml = (receipt.items || [])
    .map((item) => {
      const qty = Number(item.quantity) || 1
      const unit = Number(item.unit_price) || 0
      const lineTotal = qty * unit
      const variantHtml = item.variant_name
        ? ` <span class="item-variant">(${escapeHtml(item.variant_name)})</span>`
        : ''

      return `
        <div class="item">
          <div class="item-name">${escapeHtml(item.product_name || 'Producto')}${variantHtml}</div>
          <div class="row item-sub">
            <span>${qty} × ${formatSoles(unit)}</span>
            <strong>${formatSoles(lineTotal)}</strong>
          </div>
        </div>
      `
    })
    .join('')

  const totalUnits = (receipt.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0)

  const html = `<!doctype html>
  <html lang="es">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>Nota de Venta ${escapeHtml(receipt.saleCode)}</title>
      <style>
        @page {
          margin: 2mm;
        }
        * {
          box-sizing: border-box;
        }
        html, body {
          margin: 0;
          padding: 0;
          background: #fff;
          color: #111;
          font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
          font-size: 12px;
          line-height: 1.35;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ticket {
          width: 100%;
          margin: 0 auto;
          padding: 2mm 1mm 8mm;
        }
        .center { text-align: center; }
        .logo {
          width: 44px;
          height: 44px;
          object-fit: contain;
          display: block;
          margin: 0 auto 4px;
          filter: grayscale(100%) contrast(150%);
        }
        .brand {
          font-size: 16px;
          font-weight: 900;
          letter-spacing: 0.7px;
          text-transform: uppercase;
          margin: 0;
          line-height: 1.1;
        }
        .brand-sub {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          margin: 2px 0 4px;
        }
        .meta {
          font-size: 10.5px;
          margin: 1px 0;
        }
        .banner {
          background: #111;
          color: #fff;
          text-align: center;
          padding: 6px 8px;
          border-radius: 6px;
          margin: 9px 0 8px;
        }
        .banner-title {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          margin: 0;
        }
        .banner-code {
          font-size: 12.5px;
          font-weight: 700;
          font-family: ui-monospace, 'Cascadia Mono', 'Courier New', monospace;
          margin: 1px 0 0;
        }
        .row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 8px;
        }
        .row > span:first-child {
          min-width: 0;
          word-break: break-word;
        }
        .row > strong, .row > span:last-child {
          white-space: nowrap;
        }
        .info-block {
          font-size: 11px;
          margin-bottom: 8px;
        }
        .info-block .row {
          margin: 2px 0;
        }
        .table-head {
          border-top: 1.5px solid #111;
          border-bottom: 1px solid #111;
          padding: 4px 0;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.4px;
        }
        .items {
          padding: 2px 0;
        }
        .item {
          padding: 5px 0;
          border-bottom: 1px dashed #999;
        }
        .item:last-child {
          border-bottom: 0;
        }
        .item-name {
          font-size: 11.5px;
          font-weight: 700;
          line-height: 1.25;
          word-break: break-word;
        }
        .item-variant {
          font-weight: 500;
        }
        .item-sub {
          font-size: 11px;
          margin-top: 2px;
        }
        .totals {
          border-top: 1px solid #111;
          margin-top: 4px;
          padding-top: 5px;
          font-size: 11px;
        }
        .totals .row {
          margin: 2px 0;
        }
        .total-row {
          border-top: 1.5px solid #111;
          margin-top: 5px;
          padding-top: 5px;
          font-size: 16px;
          font-weight: 900;
        }
        .pay-box {
          margin-top: 6px;
          padding-top: 5px;
          border-top: 1px dashed #111;
          font-size: 11px;
        }
        .pay-box .row {
          margin: 2px 0;
        }
        .footer {
          text-align: center;
          border-top: 1px dashed #111;
          margin-top: 10px;
          padding-top: 8px;
        }
        .thanks {
          font-size: 12px;
          font-weight: 800;
          margin: 0;
        }
        .legal {
          font-size: 9px;
          margin: 5px 0 0;
        }
        @media screen {
          body {
            background: #f3f0f8;
            padding: 20px 12px;
          }
          .ticket {
            max-width: 340px;
            background: #fff;
            border: 1px solid #ddd;
            border-radius: 12px;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
            padding: 18px 16px 22px;
          }
        }
        @media print {
          body {
            background: #fff;
            padding: 0;
          }
          .ticket {
            width: 100%;
            max-width: 100%;
            border: 0;
            box-shadow: none;
            padding: 1mm 0.5mm 8mm;
          }
        }
      </style>
    </head>
    <body>
      <div class="ticket">
        <div class="center">
          <img class="logo" src="${escapeHtml(logoSrc)}" alt="Capitana" />
          <p class="brand">${escapeHtml(STORE_INFO.shortName)}</p>
          <p class="brand-sub">Accesorios y Regalos</p>
          ${hasRealRuc ? `<p class="meta">RUC: ${escapeHtml(STORE_INFO.legal.ruc)}</p>` : ''}
          <p class="meta">${escapeHtml(STORE_INFO.address)}</p>
          <p class="meta">WhatsApp: ${escapeHtml(STORE_INFO.whatsappDisplay)}</p>
        </div>

        <div class="banner">
          <p class="banner-title">Nota de Venta</p>
          <p class="banner-code">${escapeHtml(receipt.saleCode)}</p>
        </div>

        <div class="info-block">
          <div class="row">
            <span>Fecha:</span>
            <strong>${escapeHtml(new Date(receipt.createdAt).toLocaleString('es-PE'))}</strong>
          </div>
          <div class="row">
            <span>Cliente:</span>
            <strong>${escapeHtml(receipt.customerName || 'Venta en Tienda')}</strong>
          </div>
          ${
            receipt.deliveryLabel && receipt.channel !== 'pos'
              ? `<div class="row"><span>Entrega:</span><strong>${escapeHtml(receipt.deliveryLabel)}</strong></div>`
              : ''
          }
          ${
            receipt.customerAddress
              ? `<p class="meta" style="margin-top:3px;">Dir.: ${escapeHtml(receipt.customerAddress)}</p>`
              : ''
          }
        </div>

        <div class="row table-head">
          <span>Detalle (${totalUnits} ${totalUnits === 1 ? 'ud.' : 'uds.'})</span>
          <span>Importe</span>
        </div>

        <div class="items">
          ${itemsHtml}
        </div>

        <div class="totals">
          ${
            Number(receipt.discount) > 0
              ? `<div class="row"><span>Subtotal</span><span>${formatSoles(receipt.subtotal)}</span></div>
                 <div class="row"><span>Descuento</span><span>-${formatSoles(receipt.discount)}</span></div>`
              : ''
          }
          ${
            Number(receipt.shipping) > 0
              ? `<div class="row"><span>Envío estimado</span><span>${formatSoles(receipt.shipping)}</span></div>`
              : ''
          }
          <div class="row total-row">
            <span>TOTAL</span>
            <span>${formatSoles(receipt.total)}</span>
          </div>
        </div>

        <div class="pay-box">
          <div class="row">
            <span>Método de pago:</span>
            <strong>${escapeHtml(paymentLabel)}</strong>
          </div>
          ${
            receipt.paymentMethod === 'efectivo' && receipt.cashReceived !== null
              ? `<div class="row"><span>Recibido:</span><span>${formatSoles(receipt.cashReceived)}</span></div>
                 <div class="row"><span>Vuelto:</span><strong>${formatSoles(receipt.changeGiven ?? 0)}</strong></div>`
              : ''
          }
          ${receipt.notes ? `<p class="meta" style="margin-top:3px;">Nota: ${escapeHtml(receipt.notes)}</p>` : ''}
        </div>

        <div class="footer">
          <p class="thanks">¡Gracias por tu compra!</p>
          <p class="meta">@capitanaregaloscajamarca</p>
          <p class="legal">Documento interno de control de venta.<br/>No válido como comprobante SUNAT.</p>
        </div>
      </div>
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.focus();
            window.print();
          }, 220);
        };
      </script>
    </body>
  </html>`

  const win = window.open('', '_blank', 'width=420,height=680')
  if (win) {
    win.document.open()
    win.document.write(html)
    win.document.close()
    return
  }

  // Fallback for mobile browsers that block popups: hidden iframe print
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)
  const doc = iframe.contentWindow?.document
  if (doc) {
    doc.open()
    doc.write(html)
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => document.body.removeChild(iframe), 2000)
    }, 300)
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Generates a crisp PNG image in the "Boutique Moderno" style
 * ideal for downloading on mobile, sharing on WhatsApp, or printing via Bluetooth printer apps.
 */
export async function downloadSalesReceiptPng(receipt) {
  const width = 576
  const padX = 32
  const items = receipt.items || []
  const paymentLabel = formatPaymentSummary(
    receipt.paymentMethod,
    receipt.paymentBreakdown,
    receipt.channel
  )

  const logoImg = await loadImage(gorraLogo)

  const estimatedHeight =
    600 +
    items.length * 76 +
    (receipt.discount > 0 ? 58 : 0) +
    (receipt.cashReceived !== null ? 58 : 0)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = estimatedHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, estimatedHeight)
  ctx.fillStyle = '#111111'
  ctx.textBaseline = 'top'

  let y = 28

  if (logoImg) {
    const size = 72
    ctx.save()
    ctx.filter = 'grayscale(100%) contrast(150%)'
    ctx.drawImage(logoImg, (width - size) / 2, y, size, size)
    ctx.restore()
    y += size + 8
  }

  function drawCenter(text, font, gap = 6, color = '#111111') {
    ctx.fillStyle = color
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.fillText(text, width / 2, y)
    y += parseInt(font.match(/(\d+)px/)?.[1] || '18', 10) + gap
  }

  function drawRow(left, right, font = '19px sans-serif', gap = 8) {
    ctx.fillStyle = '#111111'
    ctx.font = font
    ctx.textAlign = 'left'
    ctx.fillText(left, padX, y)
    ctx.textAlign = 'right'
    ctx.fillText(right, width - padX, y)
    y += parseInt(font.match(/(\d+)px/)?.[1] || '19', 10) + gap
  }

  function drawLine(dashed = false, lineWidth = 2, color = '#111111', gap = 14) {
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    if (dashed) ctx.setLineDash([7, 5])
    ctx.beginPath()
    ctx.moveTo(padX, y)
    ctx.lineTo(width - padX, y)
    ctx.stroke()
    ctx.restore()
    y += gap
  }

  function wrapLines(text, maxWidth, font) {
    ctx.font = font
    const words = String(text || '').split(/\s+/)
    const lines = []
    let current = ''
    for (const w of words) {
      const test = current ? `${current} ${w}` : w
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current)
        current = w
      } else {
        current = test
      }
    }
    if (current) lines.push(current)
    return lines
  }

  drawCenter(STORE_INFO.shortName.toUpperCase(), '900 30px sans-serif', 4)
  drawCenter('ACCESORIOS Y REGALOS', '700 16px sans-serif', 8)
  drawCenter(`${STORE_INFO.address}`, '15px sans-serif', 4)
  drawCenter(`WhatsApp: ${STORE_INFO.whatsappDisplay}`, '15px sans-serif', 16)

  // Dark rounded banner for NOTA DE VENTA
  const bannerH = 68
  ctx.fillStyle = '#111111'
  ctx.beginPath()
  ctx.roundRect(padX, y, width - padX * 2, bannerH, 12)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.font = '800 17px sans-serif'
  ctx.fillText('NOTA DE VENTA', width / 2, y + 12)
  ctx.font = '700 21px monospace'
  ctx.fillText(receipt.saleCode, width / 2, y + 36)
  y += bannerH + 16

  drawRow('Fecha:', new Date(receipt.createdAt).toLocaleString('es-PE'), '17px sans-serif', 6)
  drawRow(
    'Cliente:',
    String(receipt.customerName || 'Venta en Tienda').slice(0, 28),
    'bold 17px sans-serif',
    14
  )

  drawLine(false, 2.5, '#111111', 10)
  const totalUnits = items.reduce((s, i) => s + (Number(i.quantity) || 1), 0)
  drawRow(
    `DETALLE (${totalUnits} ${totalUnits === 1 ? 'ud.' : 'uds.'})`,
    'IMPORTE',
    '800 15px sans-serif',
    8
  )
  drawLine(false, 1.5, '#111111', 12)

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx]
    const qty = Number(item.quantity) || 1
    const unit = Number(item.unit_price) || 0
    const title = `${item.product_name || 'Producto'}${item.variant_name ? ` (${item.variant_name})` : ''}`
    const wrapped = wrapLines(title, width - padX * 2, '700 18px sans-serif')
    ctx.fillStyle = '#111111'
    ctx.font = '700 18px sans-serif'
    ctx.textAlign = 'left'
    for (const line of wrapped) {
      ctx.fillText(line, padX, y)
      y += 23
    }
    drawRow(`${qty} × ${formatSoles(unit)}`, formatSoles(qty * unit), '17px sans-serif', 10)
    if (idx < items.length - 1) {
      drawLine(true, 1.5, '#BBBBBB', 10)
    }
  }

  y += 4
  drawLine(false, 1.5, '#111111', 12)

  if (Number(receipt.discount) > 0) {
    drawRow('Subtotal', formatSoles(receipt.subtotal), '18px sans-serif', 6)
    drawRow('Descuento', `-${formatSoles(receipt.discount)}`, '18px sans-serif', 10)
  }

  drawLine(false, 2.5, '#111111', 12)
  drawRow('TOTAL', formatSoles(receipt.total), '900 28px sans-serif', 14)

  drawLine(true, 1.5, '#111111', 12)
  drawRow('Pago:', paymentLabel.slice(0, 34), '700 17px sans-serif', 6)
  if (receipt.paymentMethod === 'efectivo' && receipt.cashReceived !== null) {
    drawRow('Recibido:', formatSoles(receipt.cashReceived), '17px sans-serif', 4)
    drawRow('Vuelto:', formatSoles(receipt.changeGiven ?? 0), '800 19px sans-serif', 8)
  }

  y += 6
  drawLine(true, 1.5, '#111111', 14)
  drawCenter('¡Gracias por tu compra!', '800 20px sans-serif', 6)
  drawCenter('@capitanaregaloscajamarca', '16px sans-serif', 8)
  drawCenter('Documento interno • No válido como comprobante SUNAT', '13px sans-serif', 18)

  const finalCanvas = document.createElement('canvas')
  finalCanvas.width = width
  finalCanvas.height = Math.min(canvas.height, y + 12)
  const finalCtx = finalCanvas.getContext('2d')
  if (finalCtx) {
    finalCtx.fillStyle = '#FFFFFF'
    finalCtx.fillRect(0, 0, finalCanvas.width, finalCanvas.height)
    finalCtx.drawImage(canvas, 0, 0)
  }

  const link = document.createElement('a')
  link.download = `Nota-Venta-${receipt.saleCode || 'Capitana'}.png`
  link.href = finalCanvas.toDataURL('image/png')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
