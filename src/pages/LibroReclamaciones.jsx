import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  Printer,
  Send,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { STORE_INFO } from '../config/storeInfo'
import { submitComplaint } from '../lib/legalService'
import { buildWhatsAppUrl, formatSoles } from '../utils/whatsapp'

const INITIAL_FORM = {
  consumerName: '',
  documentType: 'DNI',
  documentNumber: '',
  address: '',
  phone: '',
  email: '',
  isMinor: false,
  guardianName: '',
  itemType: 'producto',
  claimedAmount: '',
  orderReference: '',
  itemDescription: '',
  complaintType: 'reclamo',
  detail: '',
  consumerRequest: '',
  acceptedPrivacy: false,
}

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl border border-night-border-strong bg-night-bg-alt px-3.5 py-2.5 text-base sm:text-sm text-night-text placeholder:text-night-muted focus-visible:outline-none focus-visible:border-night-orchid focus-visible:ring-2 focus-visible:ring-night-orchid/30 transition-colors'

function formatLimaDateTime(isoString) {
  try {
    return new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'America/Lima',
    }).format(new Date(isoString))
  } catch {
    return new Date(isoString).toLocaleString('es-PE')
  }
}

export function LibroReclamaciones() {
  const [form, setForm] = useState(INITIAL_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [copied, setCopied] = useState(false)
  const [fallbackWhatsAppUrl, setFallbackWhatsAppUrl] = useState('')
  const [todayFormatted] = useState(() => formatLimaDateTime(new Date().toISOString()))

  useEffect(() => {
    const prevTitle = document.title
    document.title = `Libro de Reclamaciones Virtual | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [])

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function validateForm() {
    if (form.consumerName.trim().length < 2) return 'Ingresa tu nombre completo.'
    if (form.documentNumber.trim().length < 6) return 'Ingresa un número de documento válido.'
    if (form.address.trim().length < 5) return 'Ingresa tu domicilio actual.'
    if (form.phone.trim().length < 6) return 'Ingresa un teléfono de contacto válido.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return 'Ingresa un correo electrónico válido.'
    }
    if (form.isMinor && form.guardianName.trim().length < 2) {
      return 'Debes indicar el nombre del padre, madre o tutor.'
    }
    if (form.itemDescription.trim().length < 3) {
      return 'Describe el producto o servicio materia de la reclamación.'
    }
    if (form.detail.trim().length < 10) {
      return 'Detalla lo ocurrido (mínimo 10 caracteres).'
    }
    if (form.consumerRequest.trim().length < 5) {
      return 'Indica tu pedido concreto frente a la reclamación.'
    }
    if (!form.acceptedPrivacy) {
      return 'Debes confirmar la veracidad de los datos y aceptar la Política de Privacidad.'
    }
    return ''
  }

  function buildFallbackWhatsAppMessage() {
    const lines = [
      `Hola ${STORE_INFO.brandName}, envío mi Hoja de Reclamación (${form.complaintType.toUpperCase()}):`,
      `• Reclamante: ${form.consumerName.trim()} (${form.documentType} ${form.documentNumber.trim()})`,
      `• Correo / Teléfono: ${form.email.trim()} / ${form.phone.trim()}`,
      `• Bien (${form.itemType}): ${form.itemDescription.trim()}`,
      form.claimedAmount ? `• Monto: ${formatSoles(form.claimedAmount)}` : null,
      `• Detalle: ${form.detail.trim()}`,
      `• Pedido: ${form.consumerRequest.trim()}`,
    ].filter(Boolean)
    return buildWhatsAppUrl(lines.join('\n'))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return

    const validationError = validateForm()
    if (validationError) {
      setErrorMsg(validationError)
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    setFallbackWhatsAppUrl('')

    const result = await submitComplaint(form)
    setSubmitting(false)

    if (!result.ok) {
      setErrorMsg(result.errorMessage)
      setFallbackWhatsAppUrl(buildFallbackWhatsAppMessage())
      return
    }

    setReceipt({
      code: result.complaintCode,
      createdAt: result.createdAt,
      snapshot: { ...form },
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleCopyCode() {
    if (!receipt?.code) return
    try {
      await navigator.clipboard.writeText(receipt.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-night-accent hover:text-capitana-lilac hover:underline mb-6 print:hidden"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Volver a la tienda</span>
      </Link>

      {receipt ? (
        <article className="rounded-3xl bg-night-surface border border-night-border p-6 sm:p-10 shadow-lg flex flex-col gap-6 print:bg-white print:text-black print:border-gray-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-night-border pb-6">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl night-badge-emerald bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-night-status-emerald">
                  Constancia de Registro — Hoja de Reclamación
                </p>
                <h1 className="font-display text-2xl font-extrabold text-night-heading mt-0.5">
                  Código: <span className="text-night-accent tabular-nums">{receipt.code}</span>
                </h1>
                <p className="text-xs text-night-muted mt-1">
                  Registrado el {formatLimaDateTime(receipt.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-night-pill border border-night-border-strong px-4 py-2 font-display text-xs font-bold text-night-text hover:border-night-orchid transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copiar código</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-4 py-2 font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Imprimir / PDF</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4 text-xs sm:text-sm text-night-text grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-display font-bold uppercase text-night-muted">
                Proveedor
              </p>
              <p className="font-bold">{STORE_INFO.legal.razonSocial}</p>
              <p className="text-xs text-night-muted">
                RUC: {STORE_INFO.legal.ruc} • {STORE_INFO.address}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-display font-bold uppercase text-night-muted">
                Consumidor reclamante
              </p>
              <p className="font-bold">{receipt.snapshot.consumerName}</p>
              <p className="text-xs text-night-muted">
                {receipt.snapshot.documentType}: {receipt.snapshot.documentNumber} •{' '}
                {receipt.snapshot.email}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-display font-bold uppercase text-night-muted">
                Tipo y bien contratado
              </p>
              <p className="font-bold uppercase">
                {receipt.snapshot.complaintType} ({receipt.snapshot.itemType})
              </p>
              <p className="text-xs text-night-muted">
                {receipt.snapshot.itemDescription}
                {receipt.snapshot.claimedAmount
                  ? ` — Monto: ${formatSoles(receipt.snapshot.claimedAmount)}`
                  : ''}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-display font-bold uppercase text-night-muted">
                Plazo legal de respuesta
              </p>
              <p className="font-bold text-night-accent">
                Máximo {STORE_INFO.legal.responseBusinessDays} días hábiles
              </p>
              <p className="text-xs text-night-muted">
                Te responderemos al correo {receipt.snapshot.email}.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 text-sm">
            <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4">
              <p className="text-[11px] font-display font-bold uppercase text-night-muted mb-1">
                Detalle registrado
              </p>
              <p className="text-night-text whitespace-pre-line">{receipt.snapshot.detail}</p>
            </div>
            <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4">
              <p className="text-[11px] font-display font-bold uppercase text-night-muted mb-1">
                Pedido del consumidor
              </p>
              <p className="text-night-text whitespace-pre-line">
                {receipt.snapshot.consumerRequest}
              </p>
            </div>
          </div>

          <p className="text-xs text-night-muted leading-relaxed">
            Guarda o imprime esta constancia como comprobante oficial de tu registro conforme al
            D.S. N° 011-2011-PCM y la Ley N° 29571.
          </p>

          <div className="pt-2 flex flex-wrap gap-3 print:hidden">
            <button
              type="button"
              onClick={() => {
                setReceipt(null)
                setForm(INITIAL_FORM)
              }}
              className="rounded-full bg-night-pill border border-night-border-strong px-5 py-2.5 font-display text-xs font-bold text-night-text hover:border-night-orchid transition-colors cursor-pointer"
            >
              Registrar otra hoja
            </button>
            <Link
              to="/"
              className="rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Volver a la tienda
            </Link>
          </div>
        </article>
      ) : (
        <div className="rounded-3xl bg-night-surface border border-night-border p-6 sm:p-10 shadow-lg flex flex-col gap-8">
          {/* Official Header */}
          <header className="border-b border-night-border pb-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-night-pill border border-night-border-strong px-3.5 py-1 font-display text-[11px] font-bold uppercase tracking-wider text-night-on-pill">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>INDECOPI • Ley N° 29571 / D.S. N° 011-2011-PCM</span>
              </span>
              <span className="text-xs text-night-muted">{todayFormatted}</span>
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-night-heading tracking-tight">
                Libro de Reclamaciones Virtual
              </h1>
              <p className="text-sm text-night-muted mt-1">
                Conforme a lo establecido en el Código de Protección y Defensa del Consumidor, esta
                tienda cuenta con un Libro de Reclamaciones Virtual a tu disposición.
              </p>
            </div>

            <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="font-display font-bold uppercase text-night-muted text-[10px]">
                  Razón Social / Proveedor
                </p>
                <p className="font-bold text-night-text mt-0.5">
                  {STORE_INFO.legal.razonSocial}
                </p>
              </div>
              <div>
                <p className="font-display font-bold uppercase text-night-muted text-[10px]">
                  RUC
                </p>
                <p className="font-bold text-night-text mt-0.5 tabular-nums">
                  {STORE_INFO.legal.ruc}
                </p>
              </div>
              <div>
                <p className="font-display font-bold uppercase text-night-muted text-[10px]">
                  Domicilio del establecimiento
                </p>
                <p className="font-bold text-night-text mt-0.5">{STORE_INFO.address}</p>
              </div>
            </div>
          </header>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl night-badge-rose bg-rose-500/15 border border-rose-400/35 p-4 text-xs sm:text-sm text-rose-200 flex flex-col gap-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
              {fallbackWhatsAppUrl && (
                <a
                  href={fallbackWhatsAppUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-capitana-lilac underline underline-offset-2 w-fit"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Enviar hoja de reclamación por WhatsApp</span>
                </a>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-8" noValidate>
            {/* Section 1: Consumer */}
            <fieldset className="flex flex-col gap-4">
              <legend className="font-display text-sm font-extrabold uppercase tracking-wider text-night-accent pb-2 border-b border-night-border w-full">
                1. Identificación del Consumidor Reclamante
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="lr-name"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Nombres y apellidos completos *
                  </label>
                  <input
                    id="lr-name"
                    type="text"
                    required
                    maxLength={150}
                    autoComplete="name"
                    value={form.consumerName}
                    onChange={(e) => updateField('consumerName', e.target.value)}
                    placeholder="Ej. María Fernanda Quispe Torres"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="lr-doc-type"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Tipo de documento *
                  </label>
                  <select
                    id="lr-doc-type"
                    value={form.documentType}
                    onChange={(e) => updateField('documentType', e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="DNI">DNI</option>
                    <option value="CE">Carné de Extranjería (CE)</option>
                    <option value="Pasaporte">Pasaporte</option>
                    <option value="RUC">RUC</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lr-doc-num"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Número de documento *
                  </label>
                  <input
                    id="lr-doc-num"
                    type="text"
                    required
                    maxLength={20}
                    value={form.documentNumber}
                    onChange={(e) => updateField('documentNumber', e.target.value)}
                    placeholder="Ej. 71234567"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lr-address"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Domicilio *
                  </label>
                  <input
                    id="lr-address"
                    type="text"
                    required
                    maxLength={250}
                    autoComplete="street-address"
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Dirección, distrito y ciudad"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="lr-phone"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Teléfono / Celular *
                  </label>
                  <input
                    id="lr-phone"
                    type="tel"
                    required
                    maxLength={30}
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="Ej. 987 654 321"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="lr-email"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Correo electrónico *
                  </label>
                  <input
                    id="lr-email"
                    type="email"
                    required
                    maxLength={150}
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="ejemplo@correo.com"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col gap-3">
                  <label className="inline-flex items-center gap-2.5 text-sm text-night-text cursor-pointer w-fit">
                    <input
                      type="checkbox"
                      checked={form.isMinor}
                      onChange={(e) => updateField('isMinor', e.target.checked)}
                      className="w-4 h-4 accent-night-orchid rounded"
                    />
                    <span>El consumidor reclamante es menor de edad</span>
                  </label>

                  {form.isMinor && (
                    <div>
                      <label
                        htmlFor="lr-guardian"
                        className="block font-display text-xs font-bold text-night-text mb-1.5"
                      >
                        Nombre completo del padre, madre o tutor *
                      </label>
                      <input
                        id="lr-guardian"
                        type="text"
                        required
                        maxLength={150}
                        value={form.guardianName}
                        onChange={(e) => updateField('guardianName', e.target.value)}
                        placeholder="Nombres y apellidos del apoderado"
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                </div>
              </div>
            </fieldset>

            {/* Section 2: Good / Service */}
            <fieldset className="flex flex-col gap-4">
              <legend className="font-display text-sm font-extrabold uppercase tracking-wider text-night-accent pb-2 border-b border-night-border w-full">
                2. Identificación del Bien Contratado
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="block font-display text-xs font-bold text-night-text mb-1.5">
                    Tipo de bien *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'producto', label: 'Producto' },
                      { value: 'servicio', label: 'Servicio' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={form.itemType === opt.value}
                        onClick={() => updateField('itemType', opt.value)}
                        className={`min-h-[44px] rounded-xl border font-display text-xs font-bold transition-colors cursor-pointer ${
                          form.itemType === opt.value
                            ? 'bg-night-orchid text-white border-night-orchid'
                            : 'bg-night-bg-alt text-night-text border-night-border-strong hover:border-night-orchid'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="lr-amount"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Monto reclamado (S/)
                  </label>
                  <input
                    id="lr-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.claimedAmount}
                    onChange={(e) => updateField('claimedAmount', e.target.value)}
                    placeholder="0.00"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="lr-ref"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    N° de pedido / comprobante (opcional)
                  </label>
                  <input
                    id="lr-ref"
                    type="text"
                    maxLength={100}
                    value={form.orderReference}
                    onChange={(e) => updateField('orderReference', e.target.value)}
                    placeholder="Ej. Pedido WhatsApp 24/12"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="lr-item-desc"
                    className="block font-display text-xs font-bold text-night-text mb-1.5"
                  >
                    Descripción del producto o servicio *
                  </label>
                  <input
                    id="lr-item-desc"
                    type="text"
                    required
                    maxLength={300}
                    value={form.itemDescription}
                    onChange={(e) => updateField('itemDescription', e.target.value)}
                    placeholder="Ej. Cartera modelo ejecutivo negro / Servicio de delivery"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </fieldset>

            {/* Section 3: Complaint Details */}
            <fieldset className="flex flex-col gap-4">
              <legend className="font-display text-sm font-extrabold uppercase tracking-wider text-night-accent pb-2 border-b border-night-border w-full">
                3. Detalle de la Reclamación y Pedido del Consumidor
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={form.complaintType === 'reclamo'}
                  onClick={() => updateField('complaintType', 'reclamo')}
                  className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    form.complaintType === 'reclamo'
                      ? 'bg-night-pill border-night-orchid ring-2 ring-night-orchid/25'
                      : 'bg-night-bg-alt border-night-border-strong hover:border-night-orchid'
                  }`}
                >
                  <p className="font-display text-xs font-extrabold uppercase tracking-wider text-night-accent">
                    Reclamo
                  </p>
                  <p className="text-xs text-night-muted mt-1 leading-snug">
                    Disconformidad relacionada directamente a los productos o servicios adquiridos.
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={form.complaintType === 'queja'}
                  onClick={() => updateField('complaintType', 'queja')}
                  className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    form.complaintType === 'queja'
                      ? 'bg-night-pill border-night-orchid ring-2 ring-night-orchid/25'
                      : 'bg-night-bg-alt border-night-border-strong hover:border-night-orchid'
                  }`}
                >
                  <p className="font-display text-xs font-extrabold uppercase tracking-wider text-night-accent">
                    Queja
                  </p>
                  <p className="text-xs text-night-muted mt-1 leading-snug">
                    Disconformidad no relacionada a los productos o servicios; o malestar respecto a
                    la atención al público.
                  </p>
                </button>
              </div>

              <div>
                <label
                  htmlFor="lr-detail"
                  className="block font-display text-xs font-bold text-night-text mb-1.5"
                >
                  Detalle del {form.complaintType} *
                </label>
                <textarea
                  id="lr-detail"
                  rows={4}
                  required
                  maxLength={2000}
                  value={form.detail}
                  onChange={(e) => updateField('detail', e.target.value)}
                  placeholder="Explícanos con detalle lo sucedido, fecha y cualquier dato relevante..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="lr-request"
                  className="block font-display text-xs font-bold text-night-text mb-1.5"
                >
                  Pedido concreto del consumidor *
                </label>
                <textarea
                  id="lr-request"
                  rows={3}
                  required
                  maxLength={1000}
                  value={form.consumerRequest}
                  onChange={(e) => updateField('consumerRequest', e.target.value)}
                  placeholder="Indica qué solución solicitas (ej. cambio de producto, devolución, aclaración)..."
                  className={INPUT_CLASS}
                />
              </div>
            </fieldset>

            {/* Legal Notice & Consent */}
            <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4 flex flex-col gap-3 text-xs text-night-muted leading-relaxed">
              <p>
                <strong className="text-night-text">Aviso legal INDECOPI:</strong> La formulación
                del reclamo no impide acudir a otras vías de solución de controversias ni es
                requisito previo para interponer una denuncia ante el INDECOPI. El proveedor debe
                dar respuesta al reclamo o queja en un plazo no mayor a{' '}
                <strong className="text-night-text">
                  {STORE_INFO.legal.responseBusinessDays} días hábiles
                </strong>{' '}
                improrrogables (Ley N° 31435).
              </p>

              <label className="inline-flex items-start gap-2.5 text-night-text cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={form.acceptedPrivacy}
                  onChange={(e) => updateField('acceptedPrivacy', e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-night-orchid rounded shrink-0"
                />
                <span>
                  Declaro que los datos consignados son verdaderos y autorizo su tratamiento
                  conforme a la{' '}
                  <Link
                    to="/politica-de-privacidad"
                    className="font-bold text-night-accent hover:underline"
                  >
                    Política de Privacidad
                  </Link>{' '}
                  para la atención de esta hoja de reclamación. *
                </span>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-night-muted">* Campos obligatorios</p>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white min-h-[48px] px-8 py-3 font-display text-xs font-bold uppercase tracking-wider shadow-[0_10px_24px_-10px_rgba(157,78,221,0.7)] active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Registrando...' : 'Enviar Hoja de Reclamación'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
