import { BookOpen, Clock, ExternalLink, Lock, MapPin, MessageCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import gorraLogo from '../../assets/GorraTransparente.png'
import { SOCIAL_LINKS, STORE_INFO } from '../../config/storeInfo'
import { buildCategoryTree, fetchCategories } from '../../lib/catalogService'
import { buildQuickContactWhatsAppUrl } from '../../utils/whatsapp'

const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {
  const [categories, setCategories] = useState([])

  useEffect(() => {
    let mounted = true
    fetchCategories().then((cats) => {
      if (mounted) setCategories(cats)
    })
    return () => {
      mounted = false
    }
  }, [])

  const parentCategories = useMemo(
    () => buildCategoryTree(categories).parents.slice(0, 5),
    [categories]
  )
  return (
    <footer className="bg-night-deep text-capitana-surface border-t border-night-border pt-14 pb-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-night-border/80">
          {/* Brand Column */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-capitana-lilac p-1 flex items-center justify-center shrink-0">
                <img
                  src={gorraLogo}
                  alt={STORE_INFO.brandName}
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="font-display text-base font-extrabold tracking-tight leading-none">
                  CAPITANA
                </p>
                <p className="font-display text-[11px] font-bold uppercase tracking-widest text-inverse-primary mt-0.5">
                  Accesorios y Regalos
                </p>
              </div>
            </div>

            <p className="text-sm text-inverse-primary/90 max-w-prose">
              Tu tienda de maquillaje, joyería, accesorios, carteras, perfumes y detalles seleccionados en Cajamarca, Perú.
            </p>

            <a
              href={STORE_INFO.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-start gap-2 text-sm text-white/90 hover:text-inverse-primary transition-colors w-fit"
            >
              <MapPin className="w-4 h-4 text-inverse-primary mt-0.5 shrink-0" aria-hidden="true" />
              <span>Tienda presencial: {STORE_INFO.address}</span>
            </a>

            <a
              href={buildQuickContactWhatsAppUrl()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm text-inverse-primary hover:text-white transition-colors w-fit"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>WhatsApp ventas: {STORE_INFO.whatsappDisplay}</span>
            </a>
          </div>

          {/* Categorías */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary">
              Tienda
            </h2>
            <ul className="flex flex-col gap-2 text-sm text-white/85">
              {parentCategories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/catalogo?categoria=${cat.slug}`}
                    className="hover:text-inverse-primary transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/catalogo?coleccion=licencia" className="hover:text-inverse-primary transition-colors">
                  Con Licencia
                </Link>
              </li>
              <li>
                <Link to="/catalogo?genero=hombre" className="hover:text-inverse-primary transition-colors">
                  Para Él
                </Link>
              </li>
            </ul>
          </div>

          {/* Horarios de Atención */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Atención en Tienda</span>
            </h2>
            <ul className="flex flex-col gap-2 text-sm text-white/85">
              {STORE_INFO.schedule.map((slot) => (
                <li
                  key={slot.days}
                  className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10"
                >
                  <span className="font-medium text-white">{slot.days}</span>
                  <span className="text-inverse-primary text-xs font-display font-bold tabular-nums">
                    {slot.hours}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-white/75">
              Pagos coordinados por WhatsApp con <strong>Yape</strong> y <strong>Plin</strong> previa confirmación de stock.
            </p>
            <Link
              to="/libro-de-reclamaciones"
              className="mt-1 inline-flex items-center gap-3 rounded-xl border border-inverse-primary/35 bg-white/10 hover:bg-white/15 px-3.5 py-2.5 transition-colors w-fit"
            >
              <BookOpen className="w-5 h-5 text-inverse-primary shrink-0" aria-hidden="true" />
              <span className="flex flex-col leading-tight">
                <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-white">
                  Libro de Reclamaciones
                </span>
                <span className="text-[11px] text-inverse-primary">
                  Virtual • INDECOPI Perú
                </span>
              </span>
            </Link>
          </div>

          {/* Redes Sociales */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary">
              Síguenos en Redes
            </h2>
            <div className="flex flex-col gap-2 text-sm">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition-colors min-w-0"
                >
                  <span className="truncate">
                    {social.shortName} • {social.handle}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-inverse-primary shrink-0" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-inverse-primary/90">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
            <p>
              © {CURRENT_YEAR} {STORE_INFO.brandName} — {STORE_INFO.city}.
            </p>
            <nav aria-label="Enlaces legales" className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/terminos-y-condiciones"
                className="text-white/80 hover:text-inverse-primary underline-offset-2 hover:underline transition-colors"
              >
                Términos y Condiciones
              </Link>
              <span aria-hidden="true" className="text-white/30">
                •
              </span>
              <Link
                to="/politica-de-privacidad"
                className="text-white/80 hover:text-inverse-primary underline-offset-2 hover:underline transition-colors"
              >
                Política de Privacidad
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-night-orchid text-white tracking-wider">
              YAPE
            </span>
            <span className="font-display font-bold px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-white tracking-wider">
              PLIN
            </span>
            <Link
              to="/admin"
              aria-label="Acceso al panel de administración"
              className="inline-flex items-center gap-1.5 font-display font-bold px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 hover:text-white transition-colors tracking-wider"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
