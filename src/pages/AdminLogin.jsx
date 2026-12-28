import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import gorraLogo from '../assets/GorraTransparente.png'
import { STORE_INFO } from '../config/storeInfo'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const MAX_FAILED_ATTEMPTS = 5
const COOLDOWN_MS = 30_000

export function AdminLogin() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockedUntil, setLockedUntil] = useState(0)
  const [mfaFactorId, setMfaFactorId] = useState(null)
  const [mfaCode, setMfaCode] = useState('')

  useEffect(() => {
    const prevTitle = document.title
    document.title = `Acceso Administración | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    async function checkExistingSession() {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors()
        const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified')
        if (verifiedTotp) {
          setMfaFactorId(verifiedTotp.id)
          return
        }
      }
      navigate('/admin', { replace: true })
    }
    checkExistingSession()
  }, [navigate])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isSupabaseConfigured) {
      setErrorMsg('El acceso de administración no está disponible temporalmente.')
      return
    }

    const now = Date.now()
    if (lockedUntil > now) {
      const secondsLeft = Math.ceil((lockedUntil - now) / 1000)
      setErrorMsg(`Demasiados intentos fallidos. Espera ${secondsLeft} segundos para reintentar.`)
      return
    }

    setLoading(true)
    setErrorMsg('')
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      const nextAttempts = failedAttempts + 1
      setFailedAttempts(nextAttempts)
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        setLockedUntil(Date.now() + COOLDOWN_MS)
        setFailedAttempts(0)
        setErrorMsg('Demasiados intentos fallidos. Espera 30 segundos antes de volver a intentar.')
      } else {
        setErrorMsg('Correo o contraseña incorrectos.')
      }
      setLoading(false)
      return
    }

    setFailedAttempts(0)
    setLockedUntil(0)

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
      const { data: factors } = await supabase.auth.mfa.listFactors()
      const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified')
      if (verifiedTotp) {
        setMfaFactorId(verifiedTotp.id)
        setMfaCode('')
        setLoading(false)
        return
      }
    }

    navigate('/admin', { replace: true })
  }

  async function handleVerifyMfa(e) {
    e.preventDefault()
    if (!mfaFactorId || loading) return

    const cleanCode = mfaCode.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      setErrorMsg('Ingresa el código de 6 dígitos de tu app autenticadora.')
      return
    }

    setLoading(true)
    setErrorMsg('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: mfaFactorId,
      code: cleanCode,
    })

    if (error) {
      setErrorMsg('Código incorrecto o expirado. Intenta nuevamente.')
      setLoading(false)
      return
    }

    navigate('/admin', { replace: true })
  }

  async function handleCancelMfa() {
    await supabase?.auth.signOut()
    setMfaFactorId(null)
    setMfaCode('')
    setPassword('')
    setErrorMsg('')
  }

  return (
    <div className="min-h-screen bg-capitana-surface flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden border border-outline-variant bg-white shadow-xl">
        {/* Left Bento Brand Panel */}
        <div className="md:col-span-5 bg-capitana-navy text-capitana-surface p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-capitana-lilac p-1.5 flex items-center justify-center shrink-0">
              <img
                src={gorraLogo}
                alt={STORE_INFO.brandName}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="font-display text-base font-extrabold leading-none">CAPITANA</p>
              <p className="font-display text-[10px] font-bold uppercase tracking-widest text-inverse-primary mt-1">
                Accesorios y Regalos
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-1.5 w-fit rounded-full bg-white/10 px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-inverse-primary">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Acceso Administrador</span>
            </span>
            <h1 className="font-display text-2xl font-extrabold leading-tight">
              Gestiona tu catálogo y pedidos en un solo lugar.
            </h1>
            <p className="text-xs text-inverse-primary/90 leading-relaxed">
              Administra productos, variantes con precios por modelo, categorías y el seguimiento de
              pedidos coordinados por WhatsApp.
            </p>
          </div>

          <p className="text-[11px] text-white/80">
            {STORE_INFO.address} • {STORE_INFO.city}
          </p>
        </div>

        {/* Right Login Form */}
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center gap-6">
          <div>
            <h2 className="font-display text-xl font-extrabold text-capitana-navy">
              {mfaFactorId ? 'Verificación en dos pasos (2FA)' : 'Iniciar sesión'}
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              {mfaFactorId
                ? 'Ingresa el código de 6 dígitos generado por tu app autenticadora.'
                : `Ingresa con tu cuenta autorizada de ${STORE_INFO.brandName}.`}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-error"
            >
              {errorMsg}
            </div>
          )}

          {mfaFactorId ? (
            <form onSubmit={handleVerifyMfa} className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="admin-mfa-code"
                  className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5"
                >
                  Código de verificación
                </label>
                <input
                  id="admin-mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-12 rounded-xl border border-outline-variant bg-surface-low px-4 py-3 text-center font-mono text-xl tracking-[0.35em] text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
                />
              </div>

              <button
                type="submit"
                disabled={loading || mfaCode.length !== 6}
                className="mt-2 min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white py-3.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? 'Verificando...' : 'Verificar e ingresar'}</span>
              </button>

              <button
                type="button"
                onClick={handleCancelMfa}
                className="text-xs font-display font-bold text-on-surface-variant hover:text-capitana-purple transition-colors w-fit cursor-pointer"
              >
                Usar otra cuenta
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5"
              >
                Correo electrónico
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@capitana.pe"
                className="w-full min-h-12 rounded-xl border border-outline-variant bg-surface-low px-4 py-3 text-base sm:text-sm text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5"
              >
                Contraseña
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-12 rounded-xl border border-outline-variant bg-surface-low px-4 py-3 text-base sm:text-sm text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white py-3.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? 'Ingresando...' : 'Ingresar al Panel'}</span>
            </button>
            </form>
          )}

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-on-surface-variant hover:text-capitana-purple transition-colors w-fit"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a la tienda</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
