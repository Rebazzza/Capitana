import { Check, Copy, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

export function AdminMfaCard() {
  const [loading, setLoading] = useState(true)
  const [verifiedFactor, setVerifiedFactor] = useState(null)
  const [enrolling, setEnrolling] = useState(false)
  const [pendingEnrollment, setPendingEnrollment] = useState(null)
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [confirmDisable, setConfirmDisable] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const refreshFactors = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) {
      setErrorMsg('No se pudo consultar el estado de 2FA.')
    } else {
      const verified = data?.totp?.find((f) => f.status === 'verified') || null
      setVerifiedFactor(verified)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let mounted = true
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!mounted) return
      if (error) {
        setErrorMsg('No se pudo consultar el estado de 2FA.')
      } else {
        const verified = data?.totp?.find((f) => f.status === 'verified') || null
        setVerifiedFactor(verified)
      }
      setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [])

  async function handleStartEnroll() {
    if (!supabase || enrolling) return
    setEnrolling(true)
    setErrorMsg('')
    setFeedback('')

    try {
      const { data: existing } = await supabase.auth.mfa.listFactors()
      const staleUnverified = (existing?.all || []).filter(
        (f) => f.factor_type === 'totp' && f.status === 'unverified'
      )
      for (const factor of staleUnverified) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id })
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Capitana Admin',
      })
      if (error) throw error

      setPendingEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      })
      setCode('')
    } catch (err) {
      setErrorMsg(
        err?.message ||
          'No se pudo iniciar la configuración de 2FA. Verifica que TOTP esté habilitado en Supabase Auth.'
      )
    } finally {
      setEnrolling(false)
    }
  }

  async function handleVerifyEnrollment(e) {
    e.preventDefault()
    if (!supabase || !pendingEnrollment || verifying) return
    const cleanCode = code.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      setErrorMsg('Ingresa el código de 6 dígitos de tu app autenticadora.')
      return
    }

    setVerifying(true)
    setErrorMsg('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: pendingEnrollment.factorId,
      code: cleanCode,
    })

    if (error) {
      setErrorMsg('Código incorrecto o expirado. Intenta con el código actual de tu app.')
      setVerifying(false)
      return
    }

    setPendingEnrollment(null)
    setCode('')
    setVerifying(false)
    setFeedback('Verificación en dos pasos (2FA) activada correctamente.')
    await refreshFactors()
  }

  async function handleCancelEnroll() {
    if (supabase && pendingEnrollment?.factorId) {
      await supabase.auth.mfa.unenroll({ factorId: pendingEnrollment.factorId }).catch(() => {})
    }
    setPendingEnrollment(null)
    setCode('')
    setErrorMsg('')
  }

  async function handleDisableMfa() {
    if (!supabase || !verifiedFactor || disabling) return
    setDisabling(true)
    setErrorMsg('')
    setFeedback('')

    const { error } = await supabase.auth.mfa.unenroll({ factorId: verifiedFactor.id })
    setDisabling(false)
    setConfirmDisable(false)

    if (error) {
      setErrorMsg(
        'No se pudo desactivar 2FA. Cierra sesión, vuelve a ingresar con tu código 2FA e inténtalo nuevamente.'
      )
      return
    }

    setFeedback('Verificación en dos pasos (2FA) desactivada.')
    await refreshFactors()
  }

  async function handleCopySecret() {
    if (!pendingEnrollment?.secret) return
    try {
      await navigator.clipboard.writeText(pendingEnrollment.secret)
      setCopiedSecret(true)
      setTimeout(() => setCopiedSecret(false), 2000)
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <section className="rounded-3xl bg-white border border-outline-variant overflow-hidden">
      <div className="px-6 py-4 bg-capitana-navy text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-inverse-primary shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm sm:text-base font-extrabold leading-tight">
              Verificación en dos pasos (2FA / MFA)
            </h2>
            <p className="text-xs text-inverse-primary/90">
              Protege tu cuenta con un código de 6 dígitos en Google Authenticator o Authy.
            </p>
          </div>
        </div>

        {!loading && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase tracking-wider ${
              verifiedFactor
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
            }`}
          >
            {verifiedFactor ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>2FA Activo</span>
              </>
            ) : (
              <>
                <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>2FA Desactivado</span>
              </>
            )}
          </span>
        )}
      </div>

      <div className="p-6 flex flex-col gap-4">
        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3"
          >
            {feedback}
          </p>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="text-xs text-error bg-red-50 border border-red-200 rounded-xl px-4 py-3"
          >
            {errorMsg}
          </p>
        )}

        {loading ? (
          <p className="text-xs text-on-surface-variant">Verificando estado de seguridad...</p>
        ) : pendingEnrollment ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5 flex flex-col items-center gap-3 rounded-2xl bg-surface-low border border-outline-variant p-4">
              <img
                src={pendingEnrollment.qrCode}
                alt="Código QR para configurar 2FA en tu app autenticadora"
                className="w-44 h-44 rounded-xl bg-white p-2 border border-outline-variant"
              />
              <div className="w-full flex items-center justify-between gap-2 rounded-lg bg-white border border-outline-variant px-3 py-2 text-[11px]">
                <span className="font-mono text-capitana-navy truncate">
                  {pendingEnrollment.secret}
                </span>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  aria-label="Copiar clave manual"
                  className="inline-flex items-center gap-1 font-display font-bold text-capitana-purple shrink-0 cursor-pointer"
                >
                  {copiedSecret ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <form onSubmit={handleVerifyEnrollment} className="md:col-span-7 flex flex-col gap-3.5">
              <ol className="list-decimal pl-4 text-xs text-on-surface-variant flex flex-col gap-1 leading-relaxed">
                <li>
                  Abre <strong className="text-capitana-navy">Google Authenticator</strong>,{' '}
                  <strong className="text-capitana-navy">Microsoft Authenticator</strong> o{' '}
                  <strong className="text-capitana-navy">Authy</strong> en tu celular.
                </li>
                <li>Escanea el código QR (o pega la clave manual).</li>
                <li>Escribe el código de 6 dígitos que aparece en la app para confirmar.</li>
              </ol>

              <div>
                <label
                  htmlFor="mfa-enroll-code"
                  className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5"
                >
                  Código de 6 dígitos *
                </label>
                <input
                  id="mfa-enroll-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full max-w-xs min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={verifying || code.length !== 6}
                  className="min-h-11 rounded-full bg-capitana-purple text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {verifying ? 'Verificando...' : 'Confirmar y activar 2FA'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelEnroll}
                  className="min-h-11 rounded-full bg-surface-low border border-outline-variant px-5 py-2.5 font-display text-xs font-bold text-capitana-navy hover:border-capitana-purple transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        ) : verifiedFactor ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Tu cuenta pide un código de 6 dígitos cada vez que inicias sesión en un dispositivo
              nuevo.
            </p>
            {confirmDisable ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={disabling}
                  onClick={handleDisableMfa}
                  className="min-h-10 rounded-full bg-error text-white px-4 py-2 font-display text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {disabling ? 'Desactivando...' : 'Sí, desactivar'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisable(false)}
                  className="min-h-10 rounded-full bg-surface-low border border-outline-variant px-4 py-2 font-display text-xs font-bold text-capitana-navy cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDisable(true)}
                className="min-h-10 rounded-full bg-surface-low border border-outline-variant px-4 py-2 font-display text-xs font-bold text-error hover:border-error transition-colors shrink-0 cursor-pointer"
              >
                Desactivar 2FA
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Recomendado especialmente para la cuenta principal (<strong>owner</strong>). Toma
              menos de 1 minuto con Google Authenticator o Authy.
            </p>
            <button
              type="button"
              disabled={enrolling}
              onClick={handleStartEnroll}
              className="min-h-11 rounded-full bg-capitana-purple text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              {enrolling ? 'Generando QR...' : 'Activar 2FA ahora'}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
