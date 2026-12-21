import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'
import { useEffect } from 'react'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'warning', // 'warning' | 'danger'
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!loading) onCancel?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [open, loading, onCancel])

  if (!open) return null

  const isDanger = tone === 'danger'

  return (
    <div
      className="fixed inset-0 z-[60] bg-capitana-navy/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="capitana-confirm-title"
      aria-describedby={description ? 'capitana-confirm-desc' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.()
      }}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden animate-sheet-up">
        <div className="p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-red-50 text-error border border-red-200'
                  : 'bg-capitana-lilac text-capitana-purple border border-capitana-purple/20'
              }`}
            >
              {isDanger ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <h3
                id="capitana-confirm-title"
                className="font-display text-base font-extrabold text-capitana-navy leading-snug"
              >
                {title}
              </h3>
              {description && (
                <p
                  id="capitana-confirm-desc"
                  className="text-xs sm:text-sm text-on-surface-variant mt-1.5 leading-relaxed"
                >
                  {description}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              aria-label="Cerrar aviso"
              className="w-8 h-8 rounded-full bg-surface-low text-on-surface-variant hover:text-capitana-navy hover:bg-capitana-lilac flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="min-h-10 rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-bold text-capitana-navy hover:bg-surface-low active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className={`inline-flex items-center justify-center gap-1.5 min-h-10 rounded-full px-5 py-2 font-display text-xs font-bold uppercase tracking-wider text-white active:scale-95 transition-all cursor-pointer disabled:opacity-60 ${
                isDanger
                  ? 'bg-error hover:bg-red-700'
                  : 'bg-capitana-purple hover:bg-secondary-purple'
              }`}
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
