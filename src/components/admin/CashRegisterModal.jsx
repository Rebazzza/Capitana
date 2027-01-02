import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
  Unlock,
  Wallet,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { PAYMENT_METHOD_CONFIG, STORE_INFO } from '../../config/storeInfo'
import { supabase } from '../../lib/supabase'
import { computeOpenSessionMetrics } from '../../utils/cashRegister'
import { formatSoles } from '../../utils/whatsapp'

const OPENING_PRESETS = [0, 20, 50, 100, 200]
const QUICK_EGRESO_REASONS = ['Delivery / Motorizado', 'Bolsas / Empaque', 'Retiro dueño', 'Gasto tienda']
const QUICK_INGRESO_REASONS = ['Sencillo / Cambio', 'Aporte caja', 'Cobro deuda']

function buildClosingWhatsAppText(session) {
  const s = session.summary_json || {}
  const byMethod = s.by_method || {}
  const diff = Number(session.difference || 0)
  const diffText =
    Math.abs(diff) < 0.01
      ? 'Cuadrada (S/ 0.00)'
      : diff > 0
        ? `Sobrante (+${formatSoles(diff)})`
        : `Faltante (-${formatSoles(Math.abs(diff))})`

  const lines = [
    `*Cierre de Caja — ${STORE_INFO.brandName}* 🧾`,
    `Apertura: ${new Date(session.opened_at).toLocaleString('es-PE')}`,
    ...(session.closed_at ? [`Cierre: ${new Date(session.closed_at).toLocaleString('es-PE')}`] : []),
    ...(session.closed_by_name ? [`Responsable: ${session.closed_by_name}`] : []),
    '',
    `*Ventas del turno:* ${s.sales_count ?? 0} (${formatSoles(s.total_sales ?? 0)})`,
    ...Object.entries(byMethod)
      .filter(([, amt]) => Number(amt) > 0)
      .map(([k, amt]) => `• ${PAYMENT_METHOD_CONFIG[k]?.label || k}: ${formatSoles(amt)}`),
    ...(s.total_profit !== null && s.total_profit !== undefined
      ? [`*Ganancia estimada:* ${formatSoles(s.total_profit)}`]
      : []),
    '',
    '*Arqueo de Efectivo:*',
    `• Inicial: ${formatSoles(session.opening_amount)}`,
    `• Ventas efectivo: +${formatSoles(byMethod.efectivo || 0)}`,
    `• Ingresos caja: +${formatSoles(s.cash_in || 0)}`,
    `• Egresos caja: -${formatSoles(s.cash_out || 0)}`,
    `• Esperado: ${formatSoles(session.expected_cash)}`,
    `• Contado: ${formatSoles(session.counted_cash)}`,
    `• Resultado: *${diffText}*`,
    ...(session.notes ? ['', `Nota: ${session.notes}`] : []),
  ]
  return lines.join('\n')
}

export function CashRegisterModal(props) {
  if (!props.open) return null
  return <CashRegisterDialog {...props} />
}

function CashRegisterDialog({
  initialTab = 'turno', // 'turno' | 'movimientos' | 'historial'
  openSession,
  closedSessions = [],
  movements = [],
  orders = [],
  currentUser,
  currentProfileName,
  onChanged,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(
    initialTab === 'movimientos' && !openSession ? 'turno' : initialTab
  )
  const [openingAmount, setOpeningAmount] = useState('50')
  const [openingNotes, setOpeningNotes] = useState('')
  const [countedCash, setCountedCash] = useState('')
  const [closingNotes, setClosingNotes] = useState('')

  const [movType, setMovType] = useState('egreso')
  const [movAmount, setMovAmount] = useState('')
  const [movReason, setMovReason] = useState('')

  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [justClosedSession, setJustClosedSession] = useState(null)

  const metrics = useMemo(
    () => computeOpenSessionMetrics(openSession, orders, movements),
    [openSession, orders, movements]
  )

  const sessionMovements = useMemo(
    () => (openSession ? movements.filter((m) => m.session_id === openSession.id) : []),
    [openSession, movements]
  )

  const parsedCounted = useMemo(() => {
    if (countedCash === '' || countedCash === null) return null
    const n = Number(countedCash)
    return Number.isNaN(n) || n < 0 ? null : n
  }, [countedCash])

  const liveDifference =
    metrics && parsedCounted !== null ? Number((parsedCounted - metrics.expectedCash).toFixed(2)) : null

  const actorName = currentProfileName || currentUser?.email || 'Administrador'

  async function handleOpenShift(e) {
    e.preventDefault()
    const amount = Number(openingAmount === '' ? 0 : openingAmount)
    if (Number.isNaN(amount) || amount < 0) {
      setErrorMsg('Ingresa un monto inicial válido (0 o mayor).')
      return
    }
    setBusy(true)
    setErrorMsg('')
    try {
      const { error } = await supabase.from('cash_sessions').insert({
        opened_by: currentUser?.id || null,
        opened_by_name: actorName,
        opening_amount: amount,
        status: 'open',
        notes: openingNotes.trim() || null,
      })
      if (error) {
        const msg = String(error.message || '')
        if (msg.toLowerCase().includes('cash_sessions')) {
          setErrorMsg(
            'Falta ejecutar la migración SQL de Caja (202612290004_add_cash_sessions.sql) en Supabase.'
          )
        } else if (error.code === '23505') {
          setErrorMsg('Ya existe una caja abierta. Actualizando...')
          await onChanged?.()
        } else {
          setErrorMsg(msg || 'No se pudo abrir la caja.')
        }
        return
      }
      await onChanged?.()
      onClose?.()
    } finally {
      setBusy(false)
    }
  }

  async function handleAddMovement(e) {
    e.preventDefault()
    if (!openSession) return
    const amount = Number(movAmount)
    const reason = movReason.trim()
    if (Number.isNaN(amount) || amount <= 0) {
      setErrorMsg('Ingresa un monto mayor a 0.')
      return
    }
    if (reason.length < 2) {
      setErrorMsg('Indica un motivo breve (ej. Delivery, Bolsas, Retiro).')
      return
    }
    setBusy(true)
    setErrorMsg('')
    try {
      const { error } = await supabase.from('cash_movements').insert({
        session_id: openSession.id,
        type: movType,
        amount,
        reason,
        created_by: currentUser?.id || null,
        created_by_name: actorName,
      })
      if (error) {
        setErrorMsg(error.message || 'No se pudo registrar el movimiento.')
        return
      }
      setMovAmount('')
      setMovReason('')
      await onChanged?.()
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteMovement(movementId) {
    setBusy(true)
    setErrorMsg('')
    try {
      const { error } = await supabase.from('cash_movements').delete().eq('id', movementId)
      if (error) {
        setErrorMsg(error.message || 'No se pudo eliminar el movimiento.')
        return
      }
      await onChanged?.()
    } finally {
      setBusy(false)
    }
  }

  async function handleCloseShift(e) {
    e.preventDefault()
    if (!openSession || !metrics) return
    if (parsedCounted === null) {
      setErrorMsg('Ingresa el efectivo contado físicamente en caja para cerrar el turno.')
      return
    }
    setBusy(true)
    setErrorMsg('')
    try {
      const closedAt = new Date().toISOString()
      const difference = Number((parsedCounted - metrics.expectedCash).toFixed(2))
      const summary = {
        sales_count: metrics.salesCount,
        total_sales: Number(metrics.totalSales.toFixed(2)),
        total_profit:
          metrics.totalProfit !== null ? Number(metrics.totalProfit.toFixed(2)) : null,
        by_method: metrics.byMethod,
        cash_in: Number(metrics.cashIn.toFixed(2)),
        cash_out: Number(metrics.cashOut.toFixed(2)),
      }

      const { data, error } = await supabase
        .from('cash_sessions')
        .update({
          status: 'closed',
          closed_by: currentUser?.id || null,
          closed_by_name: actorName,
          closed_at: closedAt,
          expected_cash: Number(metrics.expectedCash.toFixed(2)),
          counted_cash: Number(parsedCounted.toFixed(2)),
          difference,
          summary_json: summary,
          notes: closingNotes.trim() || openSession.notes || null,
        })
        .eq('id', openSession.id)
        .eq('status', 'open')
        .select('*')
        .single()

      if (error) {
        setErrorMsg(error.message || 'No se pudo cerrar la caja.')
        return
      }

      setJustClosedSession(data)
      await onChanged?.()
    } finally {
      setBusy(false)
    }
  }

  function shareClosingOnWhatsApp(session) {
    const text = buildClosingWhatsAppText(session)
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-capitana-navy/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Control y Arqueo de Caja"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.()
      }}
    >
      <div className="w-full max-w-xl rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-sheet-up">
        {/* Header */}
        <div className="bg-capitana-navy text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                openSession ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/15 text-capitana-lilac'
              }`}
            >
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-extrabold leading-tight">
                Control de Caja
              </h3>
              <p className="text-[11px] text-inverse-primary truncate">
                {openSession
                  ? `Caja abierta desde ${new Date(openSession.opened_at).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Caja cerrada — abre turno para llevar arqueo diario'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Pills */}
        {!justClosedSession && (
          <div className="px-5 py-3 flex items-center gap-1.5 flex-wrap border-b border-outline-variant/60 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('turno')
                setErrorMsg('')
              }}
              className={`inline-flex items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-display font-bold transition-all cursor-pointer ${
                activeTab === 'turno'
                  ? 'bg-capitana-purple text-white shadow-xs'
                  : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
              }`}
            >
              {openSession ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{openSession ? 'Arqueo y Cierre' : 'Abrir Caja'}</span>
            </button>

            {openSession && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('movimientos')
                  setErrorMsg('')
                }}
                className={`inline-flex items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-display font-bold transition-all cursor-pointer ${
                  activeTab === 'movimientos'
                    ? 'bg-capitana-purple text-white shadow-xs'
                    : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Movimientos ({sessionMovements.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab('historial')
                setErrorMsg('')
              }}
              className={`inline-flex items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-display font-bold transition-all cursor-pointer ${
                activeTab === 'historial'
                  ? 'bg-capitana-purple text-white shadow-xs'
                  : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Historial ({closedSessions.length})</span>
            </button>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {errorMsg && (
            <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-error flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* JUST CLOSED CONFIRMATION VIEW */}
          {justClosedSession ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-display text-base font-extrabold text-emerald-950">
                    ¡Caja cerrada correctamente!
                  </h4>
                  <p className="text-xs text-emerald-800">
                    El arqueo quedó guardado en tu historial.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-surface-low border border-outline-variant p-4 flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Ventas totales del turno</span>
                  <strong className="font-display text-capitana-purple tabular-nums">
                    {formatSoles(justClosedSession.summary_json?.total_sales || 0)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Efectivo esperado</span>
                  <strong className="tabular-nums">{formatSoles(justClosedSession.expected_cash)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Efectivo contado</span>
                  <strong className="tabular-nums">{formatSoles(justClosedSession.counted_cash)}</strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-outline-variant/70">
                  <span className="font-bold text-capitana-navy">Diferencia</span>
                  <strong
                    className={`tabular-nums ${
                      Math.abs(Number(justClosedSession.difference || 0)) < 0.01
                        ? 'text-emerald-700'
                        : Number(justClosedSession.difference || 0) > 0
                          ? 'text-blue-700'
                          : 'text-error'
                    }`}
                  >
                    {Math.abs(Number(justClosedSession.difference || 0)) < 0.01
                      ? 'Cuadrada (S/ 0.00)'
                      : `${Number(justClosedSession.difference) > 0 ? '+' : ''}${formatSoles(justClosedSession.difference)}`}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => shareClosingOnWhatsApp(justClosedSession)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Enviar WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 rounded-2xl bg-capitana-purple hover:bg-secondary-purple text-white px-4 py-2.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </div>
          ) : activeTab === 'turno' && !openSession ? (
            /* OPEN SHIFT FORM */
            <form onSubmit={handleOpenShift} className="flex flex-col gap-4">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Indica cuánto <strong>efectivo inicial (sencillo)</strong> tienes en caja al iniciar
                el turno. Todas las ventas POS se sumarán automáticamente para tu arqueo al cerrar.
              </p>

              <div>
                <label
                  htmlFor="cash-opening-amount"
                  className="block text-xs font-bold text-capitana-navy mb-1.5"
                >
                  Efectivo inicial en caja (S/)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-on-surface-variant">
                    S/
                  </span>
                  <input
                    id="cash-opening-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.50"
                    min="0"
                    required
                    value={openingAmount}
                    onChange={(e) => setOpeningAmount(e.target.value)}
                    className="w-full min-h-12 rounded-2xl border border-outline-variant bg-surface-low pl-10 pr-4 text-lg font-extrabold text-capitana-purple tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  {OPENING_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOpeningAmount(String(val))}
                      className={`min-h-8 rounded-full px-3 text-xs font-bold tabular-nums cursor-pointer transition-all ${
                        Number(openingAmount) === val
                          ? 'bg-capitana-purple text-white'
                          : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                      }`}
                    >
                      S/ {val}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="cash-opening-notes"
                  className="block text-xs font-bold text-capitana-navy mb-1"
                >
                  Nota de apertura <span className="font-normal text-on-surface-variant">(opcional)</span>
                </label>
                <input
                  id="cash-opening-notes"
                  type="text"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  placeholder="Ej. Turno tarde / Sencillo en monedas"
                  className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-12 rounded-2xl bg-capitana-purple hover:bg-secondary-purple active:scale-[0.99] disabled:opacity-50 text-white px-5 py-3 font-display text-xs font-extrabold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Abriendo caja...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Abrir turno de caja</span>
                  </>
                )}
              </button>
            </form>
          ) : activeTab === 'turno' && openSession && metrics ? (
            /* CLOSE & RECONCILE SHIFT VIEW */
            <form onSubmit={handleCloseShift} className="flex flex-col gap-4">
              {/* Live Cash Breakdown */}
              <div className="rounded-2xl bg-surface-low border border-outline-variant p-4 flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-outline-variant/70">
                  <span className="font-display font-extrabold uppercase tracking-wider text-capitana-navy">
                    Arqueo de Efectivo
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    {metrics.salesCount} {metrics.salesCount === 1 ? 'venta' : 'ventas'} en turno
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Efectivo inicial (sencillo)</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatSoles(metrics.openingAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-800">
                  <span>+ Ventas en Efectivo</span>
                  <span className="font-mono font-bold tabular-nums">
                    +{formatSoles(metrics.byMethod.efectivo || 0)}
                  </span>
                </div>
                {metrics.cashIn > 0 && (
                  <div className="flex justify-between text-emerald-800">
                    <span>+ Otros ingresos de caja</span>
                    <span className="font-mono font-bold tabular-nums">
                      +{formatSoles(metrics.cashIn)}
                    </span>
                  </div>
                )}
                {metrics.cashOut > 0 && (
                  <div className="flex justify-between text-error">
                    <span>− Egresos / gastos de caja</span>
                    <span className="font-mono font-bold tabular-nums">
                      −{formatSoles(metrics.cashOut)}
                    </span>
                  </div>
                )}

                <div className="flex items-baseline justify-between pt-2 border-t border-outline-variant/80">
                  <span className="font-display font-extrabold text-capitana-navy">
                    Efectivo esperado en caja
                  </span>
                  <span className="font-display text-xl font-extrabold text-capitana-purple tabular-nums">
                    {formatSoles(metrics.expectedCash)}
                  </span>
                </div>
              </div>

              {/* Other Payment Methods & Total Sales */}
              <div className="rounded-2xl bg-white border border-outline-variant p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-capitana-navy">Total vendido en el turno</span>
                  <div className="flex items-center gap-2">
                    <strong className="font-display text-sm font-extrabold text-capitana-navy tabular-nums">
                      {formatSoles(metrics.totalSales)}
                    </strong>
                    {metrics.totalProfit !== null && (
                      <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                        Ganancia: +{formatSoles(metrics.totalProfit)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {Object.entries(metrics.byMethod)
                    .filter(([, amt]) => amt > 0)
                    .map(([method, amt]) => (
                      <span
                        key={method}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          PAYMENT_METHOD_CONFIG[method]?.color || 'bg-surface-low text-capitana-navy'
                        }`}
                      >
                        {PAYMENT_METHOD_CONFIG[method]?.label || method}: {formatSoles(amt)}
                      </span>
                    ))}
                  {metrics.totalSales === 0 && (
                    <span className="text-[11px] text-on-surface-variant">
                      Aún no hay ventas registradas en este turno.
                    </span>
                  )}
                </div>
              </div>

              {/* Physical Count Input */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cash-counted-input"
                    className="text-xs font-bold text-capitana-navy"
                  >
                    Efectivo contado físicamente (S/) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setCountedCash(Math.max(0, metrics.expectedCash).toFixed(2))}
                    className="text-[11px] font-bold text-capitana-purple hover:underline cursor-pointer"
                  >
                    Igual al esperado ({formatSoles(metrics.expectedCash)})
                  </button>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-on-surface-variant">
                    S/
                  </span>
                  <input
                    id="cash-counted-input"
                    type="number"
                    inputMode="decimal"
                    step="0.10"
                    min="0"
                    required
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                    placeholder="Cuenta los billetes y monedas..."
                    className="w-full min-h-12 rounded-2xl border border-outline-variant bg-surface-low pl-10 pr-4 text-lg font-extrabold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                  />
                </div>

                {liveDifference !== null && (
                  <div
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold flex items-center justify-between ${
                      Math.abs(liveDifference) < 0.01
                        ? 'bg-emerald-100 text-emerald-900'
                        : liveDifference > 0
                          ? 'bg-blue-100 text-blue-900'
                          : 'bg-red-100 text-red-900'
                    }`}
                  >
                    <span>
                      {Math.abs(liveDifference) < 0.01
                        ? '¡Caja cuadrada!'
                        : liveDifference > 0
                          ? 'Sobrante en caja'
                          : 'Faltante en caja'}
                    </span>
                    <span className="font-mono text-sm tabular-nums">
                      {liveDifference > 0 ? '+' : ''}
                      {formatSoles(liveDifference)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="cash-closing-notes"
                  className="block text-xs font-bold text-capitana-navy mb-1"
                >
                  Observaciones de cierre{' '}
                  <span className="font-normal text-on-surface-variant">(opcional)</span>
                </label>
                <input
                  id="cash-closing-notes"
                  type="text"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Ej. Todo conforme / Se dejó S/ 50 para mañana"
                  className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-12 rounded-2xl bg-capitana-navy hover:bg-capitana-purple active:scale-[0.99] disabled:opacity-50 text-white px-5 py-3 font-display text-xs font-extrabold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Cerrando turno...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Cerrar caja y guardar arqueo</span>
                  </>
                )}
              </button>
            </form>
          ) : activeTab === 'movimientos' && openSession ? (
            /* CASH MOVEMENTS TAB */
            <div className="flex flex-col gap-4">
              <form
                onSubmit={handleAddMovement}
                className="rounded-2xl bg-surface-low border border-outline-variant p-3.5 flex flex-col gap-3"
              >
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white border border-outline-variant p-1">
                  <button
                    type="button"
                    onClick={() => setMovType('egreso')}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-9 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      movType === 'egreso'
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'text-capitana-navy hover:bg-surface-low'
                    }`}
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    <span>Egreso (−)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovType('ingreso')}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-9 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      movType === 'ingreso'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-capitana-navy hover:bg-surface-low'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>Ingreso (+)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4 relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                      S/
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.50"
                      min="0.10"
                      required
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
                      placeholder="0.00"
                      aria-label="Monto del movimiento"
                      className="w-full min-h-10 rounded-xl border border-outline-variant bg-white pl-8 pr-2 text-sm font-bold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={movReason}
                    onChange={(e) => setMovReason(e.target.value)}
                    placeholder="Motivo (ej. Pago delivery, Bolsas)"
                    className="sm:col-span-8 min-h-10 rounded-xl border border-outline-variant bg-white px-3 text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(movType === 'egreso' ? QUICK_EGRESO_REASONS : QUICK_INGRESO_REASONS).map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setMovReason(preset)}
                        className="rounded-full bg-white border border-outline-variant px-2.5 py-1 text-[11px] font-semibold text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-capitana-purple hover:bg-secondary-purple text-white px-4 py-2 text-xs font-display font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>Registrar {movType}</span>
                </button>
              </form>

              {sessionMovements.length === 0 ? (
                <p className="text-xs text-center text-on-surface-variant py-6">
                  Aún no hay egresos ni ingresos extra en este turno.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {sessionMovements.map((mv) => (
                    <li
                      key={mv.id}
                      className="rounded-xl bg-white border border-outline-variant px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-capitana-navy truncate">{mv.reason}</p>
                        <p className="text-[11px] text-on-surface-variant">
                          {new Date(mv.created_at).toLocaleTimeString('es-PE', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {mv.created_by_name ? ` • ${mv.created_by_name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono font-extrabold tabular-nums ${
                            mv.type === 'ingreso' ? 'text-emerald-700' : 'text-error'
                          }`}
                        >
                          {mv.type === 'ingreso' ? '+' : '−'}
                          {formatSoles(mv.amount)}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteMovement(mv.id)}
                          aria-label="Eliminar movimiento"
                          className="w-8 h-8 rounded-lg bg-red-50 text-error hover:bg-red-100 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            /* HISTORY TAB */
            <div className="flex flex-col gap-3">
              {closedSessions.length === 0 ? (
                <div className="rounded-2xl bg-surface-low border border-outline-variant p-8 text-center text-xs text-on-surface-variant">
                  Aún no hay cierres de caja registrados.
                </div>
              ) : (
                closedSessions.map((session) => {
                  const s = session.summary_json || {}
                  const diff = Number(session.difference || 0)
                  const isExact = Math.abs(diff) < 0.01

                  return (
                    <article
                      key={session.id}
                      className="rounded-2xl bg-surface-low/80 border border-outline-variant p-3.5 flex flex-col gap-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-capitana-navy flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-capitana-purple" />
                            <span>
                              {new Date(session.closed_at || session.opened_at).toLocaleDateString(
                                'es-PE',
                                { day: '2-digit', month: 'short', year: 'numeric' }
                              )}
                            </span>
                            <span className="text-on-surface-variant font-normal">
                              {new Date(session.opened_at).toLocaleTimeString('es-PE', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              –{' '}
                              {session.closed_at
                                ? new Date(session.closed_at).toLocaleTimeString('es-PE', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : ''}
                            </span>
                          </p>
                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                            {s.sales_count ?? 0} ventas • Cerró:{' '}
                            {session.closed_by_name || session.opened_by_name || 'Admin'}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-display text-sm font-extrabold text-capitana-purple tabular-nums">
                            {formatSoles(s.total_sales || 0)}
                          </p>
                          <span
                            className={`inline-block rounded-full px-2 py-0.2 text-[10px] font-bold tabular-nums ${
                              isExact
                                ? 'bg-emerald-100 text-emerald-800'
                                : diff > 0
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {isExact
                              ? 'Cuadrada'
                              : diff > 0
                                ? `Sobrante +${formatSoles(diff)}`
                                : `Faltante ${formatSoles(diff)}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60 flex-wrap">
                        <span className="text-[11px] text-on-surface-variant tabular-nums">
                          Efectivo: esp. <strong>{formatSoles(session.expected_cash)}</strong> •
                          cont. <strong>{formatSoles(session.counted_cash)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => shareClosingOnWhatsApp(session)}
                          className="inline-flex items-center gap-1 rounded-full bg-white border border-outline-variant px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
