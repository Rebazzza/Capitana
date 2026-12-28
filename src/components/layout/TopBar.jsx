import { Sparkles } from 'lucide-react'
import { STORE_INFO } from '../../config/storeInfo'

export function TopBar() {
  return (
    <div className="bg-night-deep text-capitana-lilac border-b border-white/10 py-1.5 sm:py-2 px-3 sm:px-4 text-center">
      <p className="font-display text-[11px] font-bold uppercase tracking-wider sm:tracking-widest inline-flex items-center justify-center gap-1.5 sm:gap-2">
        <Sparkles className="w-3.5 h-3.5 text-inverse-primary shrink-0" aria-hidden="true" />
        <span className="sm:hidden">
          CAJAMARCA: RECOJO GRATIS • DELIVERY Y ENVÍOS
        </span>
        <span className="hidden sm:inline">
          TIENDA PRESENCIAL EN {STORE_INFO.address.toUpperCase()} • DELIVERY LOCAL Y ENVÍOS POR AGENCIA A COORDINAR
        </span>
      </p>
    </div>
  )
}
