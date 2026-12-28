import { Shield, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { AdminMfaCard } from './AdminMfaCard'

export function AdminTeamTab({ profiles, currentUser, onRefresh }) {
  const [userId, setUserId] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState('editor')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const myProfile = profiles.find((p) => p.id === currentUser?.id)
  const isOwner = !myProfile || myProfile.role === 'owner'

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (!userId.trim() || !fullName.trim()) return

    setSaving(true)
    setMessage('')
    setErrorMsg('')
    try {
      const { error } = await supabase.from('admin_profiles').upsert({
        id: userId.trim(),
        full_name: fullName.trim(),
        role,
      })

      if (error) throw error
      setUserId('')
      setFullName('')
      setRole('editor')
      setMessage('Perfil de administrador guardado correctamente.')
      await onRefresh()
    } catch (err) {
      setErrorMsg(
        err.message ||
          'No se pudo guardar. Verifica que exista política RLS de escritura en admin_profiles.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <AdminMfaCard />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-5 rounded-3xl bg-white border border-outline-variant overflow-hidden">
        <div className="px-6 py-4 bg-capitana-lilac border-b border-outline-variant flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-capitana-purple" />
          <h2 className="font-display text-base font-extrabold text-capitana-navy">
            Asignar Perfil Admin / Editor
          </h2>
        </div>

        <div className="p-6 flex flex-col gap-4">
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Primero crea la cuenta del colaborador en <strong>Supabase → Authentication → Users</strong>{' '}
            y copia su <strong>User UID</strong> aquí para asignarle nombre y rol.
          </p>

          {!isOwner && (
            <p className="text-xs text-warning bg-amber-50 border border-amber-200 rounded-xl p-3">
              Solo usuarios con rol <strong>owner</strong> pueden modificar perfiles del equipo.
            </p>
          )}

          {message && (
            <p className="text-xs text-success bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              {message}
            </p>
          )}
          {errorMsg && (
            <p className="text-xs text-error bg-red-50 border border-red-200 rounded-xl p-3">
              {errorMsg}
            </p>
          )}

          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
            <div>
              <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
                User UID (de Supabase Auth) *
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-xs font-mono focus:outline-none focus:border-capitana-purple"
              />
            </div>

            <div>
              <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. María (Dueña)"
                className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
              />
            </div>

            <div>
              <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
                Rol
              </label>
              <select
                disabled={!isOwner}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
              >
                <option value="editor">Editor (colaborador)</option>
                <option value="owner">Owner (dueña)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={!isOwner || saving}
              className="min-h-12 rounded-full bg-capitana-purple text-white py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar Perfil'}
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 rounded-3xl bg-white border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-extrabold text-capitana-navy">
            Administradores Registrados
          </h2>
          <span className="rounded-full bg-surface-low border border-outline-variant px-3 py-1 text-xs font-mono text-on-surface-variant">
            Tu UID: {currentUser?.id?.slice(0, 8)}...
          </span>
        </div>

        {profiles.length === 0 ? (
          <p className="text-sm text-on-surface-variant py-8 text-center">
            Aún no hay perfiles en <code>admin_profiles</code>. Registra tu propio UID como{' '}
            <strong>owner</strong>.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {profiles.map((profile) => (
              <div
                key={profile.id}
                className="flex items-center justify-between p-4 rounded-2xl bg-surface-low border border-outline-variant/60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-capitana-navy">{profile.full_name}</p>
                    <p className="font-mono text-[11px] text-on-surface-variant truncate">
                      {profile.id}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase shrink-0 ${
                    profile.role === 'owner'
                      ? 'bg-capitana-purple text-white'
                      : 'bg-capitana-lilac text-capitana-purple'
                  }`}
                >
                  {profile.role}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
