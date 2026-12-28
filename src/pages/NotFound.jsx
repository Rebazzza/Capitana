import { ArrowLeft, Search, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { STORE_INFO } from '../config/storeInfo'

export function NotFound() {
  useEffect(() => {
    const prevTitle = document.title
    document.title = `Página no encontrada | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [])

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
      <div className="rounded-3xl bg-night-surface border border-night-border p-8 sm:p-12 text-center shadow-lg flex flex-col items-center gap-5">
        <div className="w-16 h-16 rounded-full bg-night-pill border border-night-border-strong flex items-center justify-center text-night-accent">
          <Sparkles className="w-8 h-8" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-display text-xs font-extrabold uppercase tracking-widest text-night-accent">
            Error 404
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-night-heading tracking-tight">
            No encontramos esta página
          </h1>
          <p className="text-sm text-night-muted max-w-md mx-auto leading-relaxed">
            Es posible que el enlace haya cambiado o que el producto ya no esté disponible. Puedes
            volver al inicio o explorar todo nuestro catálogo.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 min-h-[44px] rounded-full bg-night-pill border border-night-border-strong px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-night-on-pill hover:border-night-orchid hover:bg-night-orchid hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Ir al inicio</span>
          </Link>
          <Link
            to="/catalogo"
            className="inline-flex items-center gap-2 min-h-[44px] rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Ver catálogo</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
