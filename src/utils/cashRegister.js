import { supabase } from '../lib/supabase'

export function accumulateOrderByPaymentMethod(order, byMethod) {
  const amount = Number(order.total ?? order.subtotal) || 0
  if (
    order.payment_method === 'mixto' &&
    Array.isArray(order.payment_breakdown) &&
    order.payment_breakdown.length > 0
  ) {
    let accounted = 0
    for (const leg of order.payment_breakdown) {
      const method = leg?.method
      const legAmt = Number(leg?.amount) || 0
      if (method && legAmt > 0) {
        byMethod[method] = (byMethod[method] || 0) + legAmt
        accounted += legAmt
      }
    }
    if (accounted > 0) return
  }
  const m = order.payment_method || 'efectivo'
  byMethod[m] = (byMethod[m] || 0) + amount
}

export function computeOpenSessionMetrics(openSession, orders = [], movements = []) {
  if (!openSession) return null
  const openedTime = new Date(openSession.opened_at).getTime()

  const sessionOrders = orders.filter((o) => {
    if (o.channel !== 'pos' || o.status === 'cancelado') return false
    if (o.cash_session_id) return o.cash_session_id === openSession.id
    return new Date(o.created_at).getTime() >= openedTime
  })

  const byMethod = { efectivo: 0, yape: 0, plin: 0, tarjeta: 0, mixto: 0 }
  let totalSales = 0
  let totalProfit = 0
  let hasProfit = false

  for (const o of sessionOrders) {
    const amount = Number(o.total ?? o.subtotal) || 0
    totalSales += amount
    accumulateOrderByPaymentMethod(o, byMethod)
    if (o.profit !== null && o.profit !== undefined) {
      totalProfit += Number(o.profit) || 0
      hasProfit = true
    }
  }

  let cashIn = 0
  let cashOut = 0
  for (const mv of movements) {
    if (mv.session_id !== openSession.id) continue
    if (mv.type === 'ingreso') cashIn += Number(mv.amount) || 0
    else cashOut += Number(mv.amount) || 0
  }

  const openingAmount = Number(openSession.opening_amount) || 0
  const expectedCash = openingAmount + (byMethod.efectivo || 0) + cashIn - cashOut

  return {
    salesCount: sessionOrders.length,
    totalSales,
    totalProfit: hasProfit ? totalProfit : null,
    byMethod,
    cashIn,
    cashOut,
    openingAmount,
    expectedCash,
  }
}

export async function fetchCashRegisterState() {
  try {
    const { data: sessions, error } = await supabase
      .from('cash_sessions')
      .select('*')
      .order('opened_at', { ascending: false })
      .limit(20)
    if (error || !sessions) return null
    const active = sessions.find((s) => s.status === 'open')
    if (!active) return { sessions, movements: [] }
    const { data: movs } = await supabase
      .from('cash_movements')
      .select('*')
      .eq('session_id', active.id)
      .order('created_at', { ascending: false })
    return { sessions, movements: movs || [] }
  } catch {
    return null
  }
}
