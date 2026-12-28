import { BookOpen, CheckCircle2, Clock, Mail, Phone } from 'lucide-react'
import { useState } from 'react'
import { COMPLAINT_STATUS_CONFIG, STORE_INFO } from '../../config/storeInfo'
import { supabase } from '../../lib/supabase'
import { formatSoles } from '../../utils/whatsapp'

export function AdminComplaintsTab({ complaints = [], errorMsg = '', onRefresh }) {
  const [savingId, setSavingId] = useState(null)
  const [draftResponses, setDraftResponses] = useState({})
  const [feedback, setFeedback] = useState('')

  async function handleSaveComplaint(complaint, nextStatus) {
    if (!supabase) return
    setSavingId(complaint.id)
    setFeedback('')

    const responseText =
      draftResponses[complaint.id] !== undefined
        ? draftResponses[complaint.id]
        : complaint.provider_response || ''

    const updatePayload = {
      status: nextStatus,
      provider_response: responseText.trim() || null,
      responded_at: nextStatus === 'respondido' ? new Date().toISOString() : complaint.responded_at,
    }

    const { error } = await supabase
      .from('complaints')
      .update(updatePayload)
      .eq('id', complaint.id)

    setSavingId(null)
    if (error) {
      setFeedback('No se pudo actualizar la hoja de reclamación.')
      return
    }

    setFeedback(`Hoja ${complaint.complaint_code} actualizada.`)
    onRefresh?.()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-3xl bg-white border border-outline-variant p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-capitana-navy flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-capitana-purple" aria-hidden="true" />
            <span>Libro de Reclamaciones Virtual</span>
          </h2>
          <p className="text-xs text-on-surface-variant mt-1">
            Plazo legal máximo de respuesta: <strong>{STORE_INFO.legal.responseBusinessDays} días hábiles</strong> (Ley N° 31435).
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-capitana-lilac px-3.5 py-1.5 font-display text-xs font-bold text-capitana-purple w-fit tabular-nums">
          Total registradas: {complaints.length}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950">
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {complaints.length === 0 ? (
        <div className="rounded-3xl bg-white border border-outline-variant p-10 text-center flex flex-col items-center gap-2">
          <BookOpen className="w-8 h-8 text-capitana-purple/40" aria-hidden="true" />
          <p className="font-display text-sm font-bold text-capitana-navy">
            No hay hojas de reclamación registradas
          </p>
          <p className="text-xs text-on-surface-variant max-w-md">
            Cuando un cliente envíe un reclamo o queja desde <code>/libro-de-reclamaciones</code>,
            aparecerá aquí con su código correlativo.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {complaints.map((item) => {
            const statusMeta =
              COMPLAINT_STATUS_CONFIG[item.status] || COMPLAINT_STATUS_CONFIG.pendiente
            const responseValue =
              draftResponses[item.id] !== undefined
                ? draftResponses[item.id]
                : item.provider_response || ''

            return (
              <article
                key={item.id}
                className="rounded-3xl bg-white border border-outline-variant p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-capitana-purple tabular-nums">
                        {item.complaint_code}
                      </span>
                      <span className="rounded-full bg-capitana-navy text-white px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider">
                        {item.complaint_type}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${statusMeta.color}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{new Date(item.created_at).toLocaleString('es-PE')}</span>
                    </p>
                  </div>

                  <div className="text-xs text-right">
                    <p className="font-bold text-capitana-navy">{item.consumer_name}</p>
                    <p className="text-on-surface-variant">
                      {item.document_type}: {item.document_number}
                    </p>
                    <div className="flex items-center justify-end gap-3 mt-1 text-capitana-purple">
                      <a
                        href={`mailto:${item.email}`}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        <Mail className="w-3 h-3" aria-hidden="true" />
                        <span>{item.email}</span>
                      </a>
                      <a
                        href={`tel:${item.phone}`}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>{item.phone}</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl bg-surface-low border border-outline-variant p-3.5">
                    <p className="font-display font-bold uppercase text-[10px] text-on-surface-variant">
                      Bien contratado ({item.item_type})
                    </p>
                    <p className="font-bold text-capitana-navy mt-1">{item.item_description}</p>
                    <p className="text-on-surface-variant mt-0.5">
                      Monto: <strong>{formatSoles(item.claimed_amount)}</strong>
                      {item.order_reference ? ` • Ref: ${item.order_reference}` : ''}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-surface-low border border-outline-variant p-3.5">
                    <p className="font-display font-bold uppercase text-[10px] text-on-surface-variant">
                      Domicilio {item.is_minor ? '• Menor de edad' : ''}
                    </p>
                    <p className="text-capitana-navy mt-1">{item.address}</p>
                    {item.is_minor && item.guardian_name && (
                      <p className="text-on-surface-variant mt-0.5">
                        Apoderado: <strong>{item.guardian_name}</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl border border-outline-variant p-3.5">
                    <p className="font-display font-bold uppercase text-[10px] text-on-surface-variant mb-1">
                      Detalle del consumidor
                    </p>
                    <p className="text-capitana-navy whitespace-pre-line">{item.detail}</p>
                  </div>
                  <div className="rounded-2xl border border-outline-variant p-3.5">
                    <p className="font-display font-bold uppercase text-[10px] text-on-surface-variant mb-1">
                      Pedido del consumidor
                    </p>
                    <p className="text-capitana-navy whitespace-pre-line">{item.consumer_request}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
                  <label
                    htmlFor={`resp-${item.id}`}
                    className="font-display text-xs font-bold text-capitana-navy"
                  >
                    Respuesta del proveedor (registro interno y constancia)
                  </label>
                  <textarea
                    id={`resp-${item.id}`}
                    rows={2}
                    value={responseValue}
                    onChange={(e) =>
                      setDraftResponses((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Registra aquí la respuesta enviada al cliente por correo o WhatsApp..."
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2 text-xs text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => handleSaveComplaint(item, 'en_proceso')}
                      className="min-h-[38px] rounded-full bg-surface-low border border-outline-variant px-4 py-1.5 font-display text-[11px] font-bold text-capitana-navy hover:border-capitana-purple transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Marcar en revisión
                    </button>
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => handleSaveComplaint(item, 'respondido')}
                      className="min-h-[38px] rounded-full bg-capitana-purple text-white px-4 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingId === item.id ? 'Guardando...' : 'Guardar y marcar respondido'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
