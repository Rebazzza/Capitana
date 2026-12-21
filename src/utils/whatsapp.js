import { DELIVERY_ZONES, STORE_INFO, VARIANT_TYPE_LABELS } from '../config/storeInfo'

export function formatSoles(amount) {
  const num = Number(amount) || 0
  return `S/ ${num.toFixed(2)}`
}

export function getDeliveryZone(zoneId) {
  return DELIVERY_ZONES.find((z) => z.id === zoneId) || DELIVERY_ZONES[0]
}

export function buildWhatsAppOrderMessage({
  items,
  subtotal,
  deliveryZoneId,
  customerName = '',
  customerAddress = '',
}) {
  const zone = getDeliveryZone(deliveryZoneId)

  const itemLines = items
    .map((item, idx) => {
      const variantText = item.variantName
        ? ` — ${VARIANT_TYPE_LABELS[item.variantType] || 'Opción'}: ${item.variantName}`
        : ''
      const lineTotal = item.unitPrice * item.quantity
      return `${idx + 1}. *${item.productName}*${variantText}\n   Cant: ${item.quantity} × ${formatSoles(item.unitPrice)} = ${formatSoles(lineTotal)}`
    })
    .join('\n')

  const lines = [
    `¡Hola *${STORE_INFO.brandName}*! ✨`,
    `Quisiera consultar disponibilidad y realizar el siguiente pedido:`,
    '',
    '*Detalle del pedido:*',
    itemLines,
    '',
    `*Subtotal productos:* ${formatSoles(subtotal)}`,
    `*Modalidad de entrega:* ${zone.label}`,
    `*Envío estimado:* ${zone.priceLabel}`,
  ]

  if (customerName.trim()) {
    lines.push(`*Nombre:* ${customerName.trim()}`)
  }

  if (zone.requiresAddress && customerAddress.trim()) {
    lines.push(`*Dirección / Referencia:* ${customerAddress.trim()}`)
  }

  lines.push(
    '',
    '¿Me confirman stock disponible y los datos de *Yape / Plin* para completar mi compra? ¡Gracias!'
  )

  return lines.join('\n')
}

export function buildWhatsAppUrl(message) {
  return `https://wa.me/${STORE_INFO.whatsappPhone}?text=${encodeURIComponent(message)}`
}

export function buildQuickContactWhatsAppUrl(customText) {
  const text =
    customText ||
    `¡Hola ${STORE_INFO.brandName}! Quisiera hacer una consulta sobre sus productos.`
  return buildWhatsAppUrl(text)
}

export function buildProductConsultWhatsAppUrl({
  productName,
  variantName = null,
  isOutOfStock = false,
}) {
  const variantText = variantName ? ` (${variantName})` : ''
  const text = isOutOfStock
    ? `¡Hola ${STORE_INFO.brandName}! Quisiera consultar por "${productName}"${variantText}. Vi que figura sin stock según el inventario de la aplicación, ¿me confirman si aún tienen disponible o cuándo volvería a ingresar?`
    : `¡Hola ${STORE_INFO.brandName}! Tengo una consulta sobre "${productName}"${variantText}. ¿Tienen stock disponible?`
  return buildWhatsAppUrl(text)
}
