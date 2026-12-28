import { isSupabaseConfigured, supabase } from './supabase'

export async function submitComplaint(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      skipped: true,
      errorMessage:
        'El registro en línea no está disponible temporalmente. Puedes enviar tu constancia por WhatsApp o correo.',
    }
  }

  const { data, error } = await supabase.rpc('submit_complaint', {
    p_consumer_name: payload.consumerName.trim(),
    p_document_type: payload.documentType,
    p_document_number: payload.documentNumber.trim(),
    p_address: payload.address.trim(),
    p_phone: payload.phone.trim(),
    p_email: payload.email.trim(),
    p_is_minor: Boolean(payload.isMinor),
    p_guardian_name: payload.isMinor ? payload.guardianName.trim() : null,
    p_item_type: payload.itemType,
    p_claimed_amount: Number(payload.claimedAmount) || 0,
    p_order_reference: payload.orderReference?.trim() || null,
    p_item_description: payload.itemDescription.trim(),
    p_complaint_type: payload.complaintType,
    p_detail: payload.detail.trim(),
    p_consumer_request: payload.consumerRequest.trim(),
  })

  if (error) {
    console.error('Error registrando hoja de reclamación:', error)
    return {
      ok: false,
      errorMessage:
        'No pudimos registrar tu reclamación en este momento. Verifica los datos e intenta nuevamente.',
    }
  }

  const record = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    complaintCode: record?.complaint_code || 'REGISTRADO',
    createdAt: record?.created_at || new Date().toISOString(),
  }
}
