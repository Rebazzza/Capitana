import { ArrowLeft, Mail, MapPin, MessageCircle, ShieldCheck } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { STORE_INFO } from '../config/storeInfo'
import { buildQuickContactWhatsAppUrl } from '../utils/whatsapp'

export function PoliticaPrivacidad() {
  useEffect(() => {
    const prevTitle = document.title
    document.title = `Política de Privacidad | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [])

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-night-accent hover:text-capitana-lilac hover:underline mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Volver a la tienda</span>
      </Link>

      <article className="rounded-3xl bg-night-surface border border-night-border p-6 sm:p-10 shadow-lg flex flex-col gap-8">
        <header className="border-b border-night-border pb-6 flex flex-col gap-3">
          <span className="inline-flex items-center gap-1.5 w-fit rounded-full bg-night-pill border border-night-border-strong px-3.5 py-1 font-display text-[11px] font-bold uppercase tracking-wider text-night-on-pill">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ley N° 29733 — Protección de Datos Personales</span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-night-heading tracking-tight">
            Política de Privacidad
          </h1>
          <p className="text-sm text-night-muted">
            Última actualización: <strong className="text-night-text">{STORE_INFO.legal.lastUpdated}</strong>
          </p>
        </header>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            1. Identidad del titular del banco de datos
          </h2>
          <p className="text-night-muted">
            <strong className="text-night-text">{STORE_INFO.legal.razonSocial}</strong> (nombre comercial:{' '}
            <strong className="text-night-text">{STORE_INFO.brandName}</strong>), con RUC{' '}
            <strong className="text-night-text">{STORE_INFO.legal.ruc}</strong> y domicilio en{' '}
            <strong className="text-night-text">{STORE_INFO.address}</strong>, es responsable del tratamiento de los datos
            personales recopilados a través de este sitio web, conforme a la{' '}
            <strong className="text-night-text">Ley N° 29733</strong> (Ley de Protección de Datos Personales del Perú) y su
            Reglamento (D.S. N° 003-2013-JUS).
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            2. ¿Qué datos personales recopilamos?
          </h2>
          <p className="text-night-muted">Recopilamos únicamente los datos estrictamente necesarios para atenderte:</p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-night-muted">
            <li>
              <strong className="text-night-text">Consultas y pedidos por WhatsApp:</strong>{' '}
              nombre (opcional en recojo en tienda), modalidad de entrega, dirección o agencia
              destino (cuando solicitas delivery o envío a provincia) y el detalle de los productos
              consultados.
            </li>
            <li>
              <strong className="text-night-text">Libro de Reclamaciones Virtual:</strong>{' '}
              nombre completo, tipo y número de documento de identidad, domicilio, teléfono, correo
              electrónico, datos del padre/madre o tutor (si es menor de edad) y el detalle del
              reclamo o queja, exigidos por el D.S. N° 011-2011-PCM.
            </li>
          </ul>
          <p className="text-night-muted">
            No solicitamos ni almacenamos datos de tarjetas de crédito/débito ni claves bancarias en
            esta web; los pagos se coordinan directamente por WhatsApp mediante Yape o Plin.
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            3. Finalidad del tratamiento
          </h2>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-night-muted">
            <li>Verificar disponibilidad de stock y coordinar la entrega o recojo de tu pedido.</li>
            <li>Gestionar el envío local en Cajamarca o despacho por agencia a provincias.</li>
            <li>
              Atender y responder consultas, reclamos o quejas registrados en nuestro Libro de
              Reclamaciones Virtual dentro del plazo legal.
            </li>
            <li>Cumplir obligaciones legales ante autoridades competentes (como INDECOPI).</li>
          </ul>
          <p className="text-night-muted">
            No vendemos, alquilamos ni cedemos tus datos personales a terceros con fines
            publicitarios.
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            4. Encargados de tratamiento y almacenamiento
          </h2>
          <p className="text-night-muted">
            Para operar el sitio web utilizamos proveedores tecnológicos con estándares de seguridad
            internacionales: <strong className="text-night-text">Vercel</strong> (alojamiento web
            con cifrado HTTPS), <strong className="text-night-text">Supabase</strong> (base de
            datos protegida con control de acceso a nivel de fila) y{' '}
            <strong className="text-night-text">WhatsApp</strong> (mensajería directa iniciada
            voluntariamente por ti).
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            5. Almacenamiento local y cookies
          </h2>
          <p className="text-night-muted">
            Utilizamos el almacenamiento local de tu navegador (<code className="text-night-accent">localStorage</code>)
            únicamente para recordar los productos de tu bolsa de compras y tu zona de entrega
            seleccionada mientras navegas. No empleamos cookies publicitarias ni rastreadores de
            terceros con fines de perfilamiento comercial.
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            6. Plazo de conservación
          </h2>
          <p className="text-night-muted">
            Los datos de consultas de pedido se conservan solo por el tiempo necesario para
            completar la atención, entrega y soporte postventa, tras lo cual se eliminan o
            anonimizan periódicamente. Las hojas del Libro de Reclamaciones se conservan durante el
            plazo mínimo exigido por la normativa peruana vigente.
          </p>
        </section>

        <section className="flex flex-col gap-3 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            7. Tus derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)
          </h2>
          <p className="text-night-muted">
            En cualquier momento puedes solicitar conocer qué datos tenemos sobre ti, corregirlos,
            pedir su eliminación o revocar tu consentimiento escribiéndonos a través de nuestros
            canales oficiales:
          </p>
          <div className="rounded-2xl bg-night-bg-alt border border-night-border p-4 flex flex-col gap-2 text-xs sm:text-sm">
            <a
              href={`mailto:${STORE_INFO.legal.email}`}
              className="inline-flex items-center gap-2 font-semibold text-night-accent hover:text-capitana-lilac hover:underline w-fit"
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{STORE_INFO.legal.email}</span>
            </a>
            <a
              href={buildQuickContactWhatsAppUrl()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-night-text hover:text-capitana-lilac w-fit"
            >
              <MessageCircle className="w-4 h-4 shrink-0 text-night-accent" aria-hidden="true" />
              <span>WhatsApp: {STORE_INFO.whatsappDisplay}</span>
            </a>
            <p className="inline-flex items-center gap-2 text-night-muted">
              <MapPin className="w-4 h-4 shrink-0 text-night-accent" aria-hidden="true" />
              <span>Tienda presencial: {STORE_INFO.address}</span>
            </p>
          </div>
        </section>

        <footer className="pt-4 border-t border-night-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <Link
            to="/terminos-y-condiciones"
            className="font-display font-bold text-night-accent hover:text-capitana-lilac hover:underline"
          >
            Ver Términos y Condiciones →
          </Link>
          <Link
            to="/libro-de-reclamaciones"
            className="font-display font-bold text-night-text hover:text-capitana-lilac hover:underline"
          >
            Ir al Libro de Reclamaciones Virtual →
          </Link>
        </footer>
      </article>
    </div>
  )
}
