import { Clock, ExternalLink, MapPin, MessageCircle, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import gorraLogo from '../../assets/GorraTransparente.png'
import { STORE_INFO } from '../../config/storeInfo'
import { buildQuickContactWhatsAppUrl } from '../../utils/whatsapp'

const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="bg-capitana-navy text-capitana-surface pt-14 pb-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/15">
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

            <div className="flex items-start gap-2 text-sm text-white/90">
              <MapPin className="w-4 h-4 text-inverse-primary mt-0.5 shrink-0" />
              <span>Tienda presencial: {STORE_INFO.address}</span>
            </div>

            <a
              href={buildQuickContactWhatsAppUrl()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm text-inverse-primary hover:text-white transition-colors w-fit"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp ventas: {STORE_INFO.whatsappDisplay}</span>
            </a>
          </div>

          {/* Categorías */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary">
              Tienda
            </h3>
            <ul className="flex flex-col gap-2 text-sm text-white/85">
              <li>
                <Link to="/catalogo?categoria=maquillaje" className="hover:text-inverse-primary transition-colors">
                  Maquillaje
                </Link>
              </li>
              <li>
                <Link to="/catalogo?categoria=joyeria" className="hover:text-inverse-primary transition-colors">
                  Joyería
                </Link>
              </li>
              <li>
                <Link to="/catalogo?categoria=accesorios" className="hover:text-inverse-primary transition-colors">
                  Accesorios
                </Link>
              </li>
              <li>
                <Link to="/catalogo?categoria=carteras-billeteras" className="hover:text-inverse-primary transition-colors">
                  Carteras y Billeteras
                </Link>
              </li>
              <li>
                <Link to="/catalogo?categoria=perfumes" className="hover:text-inverse-primary transition-colors">
                  Perfumes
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
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Atención en Tienda</span>
            </h3>
            <ul className="flex flex-col gap-2 text-sm text-white/85">
              {STORE_INFO.schedule.map((slot) => (
                <li
                  key={slot.days}
                  className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10"
                >
                  <span className="font-medium text-white">{slot.days}</span>
                  <span className="text-inverse-primary text-xs font-mono">{slot.hours}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-white/65">
              Pagos coordinados por WhatsApp con <strong>Yape</strong> y <strong>Plin</strong> previa confirmación de stock.
            </p>
          </div>

          {/* Redes Sociales */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary">
              Síguenos en Redes
            </h3>
            <div className="flex flex-col gap-2 text-sm">
              <a
                href={STORE_INFO.socials.instagram}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition-colors"
              >
                <span>Instagram • @capitanaregaloscajamarca</span>
                <ExternalLink className="w-3.5 h-3.5 text-inverse-primary shrink-0" />
              </a>
              <a
                href={STORE_INFO.socials.tiktokPrimary}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition-colors"
              >
                <span>TikTok • @capitanacajamarca</span>
                <ExternalLink className="w-3.5 h-3.5 text-inverse-primary shrink-0" />
              </a>
              <a
                href={STORE_INFO.socials.tiktokSecondary}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition-colors"
              >
                <span>TikTok • @capitana.cajamarcapro</span>
                <ExternalLink className="w-3.5 h-3.5 text-inverse-primary shrink-0" />
              </a>
              <a
                href={STORE_INFO.socials.facebook}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition-colors"
              >
                <span>Facebook • Capitana Cajamarca</span>
                <ExternalLink className="w-3.5 h-3.5 text-inverse-primary shrink-0" />
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-inverse-primary/90">
          <p>
            © {CURRENT_YEAR} {STORE_INFO.brandName} — {STORE_INFO.city}.
          </p>
          <div className="flex items-center gap-4">
            <span className="font-mono px-2.5 py-0.5 rounded-full bg-capitana-purple text-white">
              YAPE
            </span>
            <span className="font-mono px-2.5 py-0.5 rounded-full bg-white/10 text-white">
              PLIN
            </span>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 text-white/60 hover:text-white transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
