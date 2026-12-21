import { Sparkles } from 'lucide-react'
import { STORE_INFO } from '../../config/storeInfo'

export function TopBar() {
  return (
    <div className="bg-capitana-navy text-capitana-surface py-2 px-4 text-center">
      <p className="font-display text-[11px] font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 flex-wrap">
        <Sparkles className="w-3.5 h-3.5 text-inverse-primary shrink-0" aria-hidden="true" />
        <span>
          TIENDA PRESENCIAL EN {STORE_INFO.address.toUpperCase()} • DELIVERY LOCAL Y ENVÍOS POR AGENCIA A COORDINAR
        </span>
      </p>
    </div>
  )
}
