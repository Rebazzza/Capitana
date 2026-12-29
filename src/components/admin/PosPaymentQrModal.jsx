import {
  CheckCircle2,
  Loader2,
  QrCode,
  Settings2,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { STORE_INFO } from '../../config/storeInfo'
import { uploadImageToCloudinary } from '../../lib/cloudinary'
import { formatSoles } from '../../utils/whatsapp'

const QR_BRANDS = {
  yape: {
    label: 'Yape',
    headerBg: 'bg-[#742284]',
    badgeBg: 'bg-[#742284]/10 text-[#742284]',
    ring: 'ring-[#742284]/25',
  },
  plin: {
    label: 'Plin',
    headerBg: 'bg-[#00A8A8]',
    badgeBg: 'bg-[#00A8A8]/10 text-[#007D7D]',
    ring: 'ring-[#00A8A8]/25',
  },
}

export function PosPaymentQrModal(props) {
  if (!props.open) return null
  return <PosPaymentQrDialog {...props} />
}

function PosPaymentQrDialog({
  initialMethod = 'yape', // 'yape' | 'plin'
  initialEditMode = false,
  total = 0,
  hasItems = false,
  submitting = false,
  qrConfig,
  onSaveQrConfig,
  onConfirmSale,
  onClose,
}) {
  const defaultBrand = initialMethod === 'plin' ? 'plin' : 'yape'
  const [activeBrand, setActiveBrand] = useState(defaultBrand)
  const [editMode, setEditMode] = useState(
    () => initialEditMode || !qrConfig?.[defaultBrand]?.imageUrl
  )
  const [draft, setDraft] = useState(() => qrConfig)
  const [uploadingBrand, setUploadingBrand] = useState(null)
  const [savingConfig, setSavingConfig] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const brandMeta = QR_BRANDS[activeBrand] || QR_BRANDS.yape
  const currentQr = qrConfig?.[activeBrand] || {}
  const draftCurrent = draft?.[activeBrand] || {}

  async function handleUploadQr(brandKey, e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingBrand(brandKey)
    setErrorMsg('')
    try {
      const url = await uploadImageToCloudinary(file, { preset: 'category' })
      setDraft((prev) => ({
        ...prev,
        [brandKey]: {
          ...(prev[brandKey] || {}),
          imageUrl: url,
        },
      }))
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo subir la imagen del QR.')
    } finally {
      setUploadingBrand(null)
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault()
    setSavingConfig(true)
    setErrorMsg('')
    try {
      await onSaveQrConfig(draft)
      setEditMode(false)
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar la configuración de QR.')
    } finally {
      setSavingConfig(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-capitana-navy/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`QR de pago ${brandMeta.label}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting && !savingConfig) onClose?.()
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-sheet-up">
        {/* Branded Top Header */}
        <div
          className={`${brandMeta.headerBg} text-white px-5 py-4 flex items-center justify-between gap-3 transition-colors`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-display font-bold uppercase tracking-wider text-white/85">
                {STORE_INFO.brandName}
              </p>
              <h3 className="font-display text-lg font-extrabold leading-tight">
                {editMode ? 'Configurar QR de pago' : `Escanea con ${brandMeta.label}`}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!editMode && (
              <button
                type="button"
                onClick={() => {
                  setDraft(qrConfig)
                  setEditMode(true)
                }}
                title="Cambiar imagen o datos del QR"
                aria-label="Configurar QR"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <Settings2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              disabled={submitting || savingConfig}
              onClick={onClose}
              aria-label="Cerrar"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Yape / Plin Switcher Tabs */}
        <div className="px-5 pt-3.5 pb-1 flex items-center gap-2">
          {(['yape', 'plin']).map((key) => {
            const active = activeBrand === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveBrand(key)}
                className={`flex-1 min-h-10 rounded-xl font-display text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border ${
                  active
                    ? key === 'yape'
                      ? 'bg-[#742284] text-white border-[#742284]'
                      : 'bg-[#00A8A8] text-white border-[#00A8A8]'
                    : 'bg-surface-low text-capitana-navy border-outline-variant hover:bg-capitana-lilac'
                }`}
              >
                {QR_BRANDS[key].label}
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-error">
              {errorMsg}
            </div>
          )}

          {editMode ? (
            <form onSubmit={handleSaveConfig} className="flex flex-col gap-3.5">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Sube la imagen oficial de tu QR de <strong>{brandMeta.label}</strong> (descargada
                desde la app). Se guardará para mostrarla al cliente al cobrar.
              </p>

              {/* Upload Preview */}
              <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-surface-low border border-dashed border-outline-variant p-4">
                {draftCurrent.imageUrl ? (
                  <div className="relative">
                    <img
                      src={draftCurrent.imageUrl}
                      alt={`QR ${brandMeta.label}`}
                      className="w-48 h-48 object-contain rounded-2xl bg-white p-2 border border-outline-variant"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          [activeBrand]: { ...(prev[activeBrand] || {}), imageUrl: '' },
                        }))
                      }
                      aria-label="Quitar imagen QR"
                      className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-capitana-navy text-white hover:bg-error flex items-center justify-center shadow cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="w-36 h-36 rounded-2xl bg-white border border-outline-variant flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                    <QrCode className="w-10 h-10 opacity-40" />
                    <span className="text-[11px] font-medium">Sin QR cargado</span>
                  </div>
                )}

                <label className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 px-4 py-2 text-xs font-bold cursor-pointer transition-all">
                  {uploadingBrand === activeBrand ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Subiendo QR...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>
                        {draftCurrent.imageUrl
                          ? `Cambiar imagen QR ${brandMeta.label}`
                          : `Subir imagen QR ${brandMeta.label}`}
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    disabled={Boolean(uploadingBrand)}
                    onChange={(e) => handleUploadQr(activeBrand, e)}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-capitana-navy mb-1">
                  Nombre del titular (opcional)
                </label>
                <input
                  type="text"
                  value={draftCurrent.holderName || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [activeBrand]: { ...(prev[activeBrand] || {}), holderName: e.target.value },
                    }))
                  }
                  placeholder="Ej. María Pérez / Capitana Accesorios"
                  className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-capitana-navy mb-1">
                  Número {brandMeta.label} (opcional)
                </label>
                <input
                  type="text"
                  value={draftCurrent.phone || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [activeBrand]: { ...(prev[activeBrand] || {}), phone: e.target.value },
                    }))
                  }
                  placeholder={STORE_INFO.whatsappDisplay}
                  className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-sm font-mono text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                {Boolean(currentQr.imageUrl) && (
                  <button
                    type="button"
                    onClick={() => setEditMode(false)}
                    className="min-h-10 rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-capitana-navy hover:bg-surface-low cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingConfig || Boolean(uploadingBrand)}
                  className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white hover:bg-secondary-purple px-5 py-2 text-xs font-display font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                  {savingConfig ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <span>Guardar QR</span>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Customer-Facing High-Contrast QR View */
            <div className="flex flex-col items-center text-center gap-3.5">
              {total > 0 && (
                <div className="w-full rounded-2xl bg-surface-low border border-outline-variant py-3 px-4">
                  <p className="text-[11px] font-display font-bold uppercase tracking-wider text-on-surface-variant">
                    Monto a pagar
                  </p>
                  <p className="font-display text-3xl sm:text-4xl font-extrabold text-capitana-purple tabular-nums mt-0.5">
                    {formatSoles(total)}
                  </p>
                </div>
              )}

              {currentQr.imageUrl ? (
                <div
                  className={`w-full max-w-[280px] aspect-square rounded-3xl bg-white p-3 border-2 border-outline-variant ring-4 ${brandMeta.ring} flex items-center justify-center shadow-sm`}
                >
                  <img
                    src={currentQr.imageUrl}
                    alt={`Código QR de ${brandMeta.label}`}
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
              ) : (
                <div className="w-full rounded-2xl bg-surface-low border border-dashed border-outline-variant p-6 flex flex-col items-center gap-2.5">
                  <QrCode className="w-10 h-10 text-on-surface-variant opacity-50" />
                  <p className="text-xs font-medium text-on-surface-variant">
                    Aún no subiste tu QR de <strong>{brandMeta.label}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(qrConfig)
                      setEditMode(true)
                    }}
                    className="rounded-full bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple cursor-pointer"
                  >
                    Subir QR de {brandMeta.label}
                  </button>
                </div>
              )}

              {(currentQr.holderName || currentQr.phone) && (
                <div className="flex flex-col items-center gap-0.5">
                  {currentQr.holderName && (
                    <p className="text-sm font-extrabold text-capitana-navy">
                      {currentQr.holderName}
                    </p>
                  )}
                  {currentQr.phone && (
                    <p className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-capitana-purple">
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{currentQr.phone}</span>
                    </p>
                  )}
                </div>
              )}

              {hasItems && onConfirmSale && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onConfirmSale}
                  className="w-full min-h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 text-white px-5 py-3 font-display text-sm font-extrabold uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 mt-1"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Registrando venta...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Pago recibido — Cobrar {formatSoles(total)}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
