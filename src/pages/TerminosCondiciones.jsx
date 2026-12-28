import { ArrowLeft, BookOpen, FileText, PackageCheck, ShieldAlert, Truck } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { DELIVERY_ZONES, STORE_INFO } from '../config/storeInfo'

export function TerminosCondiciones() {
  useEffect(() => {
    const prevTitle = document.title
    document.title = `Términos y Condiciones | ${STORE_INFO.brandName}`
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
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Condiciones de Compra, Envíos y Cambios</span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-night-heading tracking-tight">
            Términos y Condiciones
          </h1>
          <p className="text-sm text-night-muted">
            Última actualización: <strong className="text-night-text">{STORE_INFO.legal.lastUpdated}</strong>
          </p>
        </header>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            1. Identificación del comercio
          </h2>
          <p className="text-night-muted">
            El presente sitio web es operado por <strong className="text-night-text">{STORE_INFO.legal.razonSocial}</strong>{' '}
            (<strong className="text-night-text">{STORE_INFO.brandName}</strong>), con RUC{' '}
            <strong className="text-night-text">{STORE_INFO.legal.ruc}</strong>, tienda física ubicada en{' '}
            <strong className="text-night-text">{STORE_INFO.address}</strong>, teléfono WhatsApp{' '}
            <strong className="text-night-text">{STORE_INFO.whatsappDisplay}</strong> y correo{' '}
            <strong className="text-night-text">{STORE_INFO.legal.email}</strong>.
          </p>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            2. Precios, stock y proceso de compra
          </h2>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-night-muted">
            <li>
              Todos los precios están expresados en <strong className="text-night-text">Soles Peruanos (S/)</strong>{' '}
              e incluyen los impuestos aplicables según corresponda.
            </li>
            <li>
              Un mismo producto puede tener precios diferenciados según la variante elegida (tono,
              modelo, aroma o talla).
            </li>
            <li>
              <strong className="text-night-text">Confirmación previa de stock:</strong> agregar
              productos a la bolsa no reserva inventario automáticamente. Al enviar tu pedido por
              WhatsApp, nuestro equipo confirma disponibilidad real antes de brindarte los datos de
              pago por <strong className="text-night-text">Yape o Plin</strong>.
            </li>
            <li>
              Las fotografías son referenciales; los tonos de maquillaje o accesorios pueden variar
              ligeramente según la iluminación y la pantalla de cada dispositivo.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-3 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent inline-flex items-center gap-2">
            <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>3. Modalidades de entrega y tarifas de envío</span>
          </h2>
          <p className="text-night-muted">
            Las entregas se coordinan directamente por WhatsApp una vez confirmado el pago:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DELIVERY_ZONES.map((zone) => (
              <div
                key={zone.id}
                className="rounded-2xl bg-night-bg-alt border border-night-border p-3.5 flex flex-col gap-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-xs font-bold text-night-text">{zone.label}</p>
                  <span className="text-[11px] font-display font-bold text-night-accent shrink-0 tabular-nums">
                    {zone.priceLabel}
                  </span>
                </div>
                <p className="text-xs text-night-muted">{zone.description}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-night-muted">
            En envíos a provincias vía agencia (como Shalom u otra acordada), entregamos el paquete
            debidamente protegido y compartimos la constancia/clave de envío. Los tiempos de
            tránsito dependen directamente de la agencia transportista.
          </p>
        </section>

        <section className="flex flex-col gap-3 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent inline-flex items-center gap-2">
            <PackageCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>4. Política de cambios, devoluciones y garantías</span>
          </h2>
          <p className="text-night-muted">
            Queremos que recibas tus productos en perfecto estado. Si ocurre algún inconveniente:
          </p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-night-muted">
            <li>
              <strong className="text-night-text">Falla de fábrica o error en el despacho:</strong>{' '}
              comunícanos dentro de las <strong className="text-night-text">48 horas</strong> de
              recibido el pedido con foto o video del producto y su empaque original. Realizaremos el
              cambio sin costo adicional o la devolución del importe correspondiente.
            </li>
            <li>
              <strong className="text-night-text">Cambios por preferencia (modelo o talla):</strong>{' '}
              sujetos a disponibilidad de stock dentro de los <strong className="text-night-text">7 días calendario</strong>,
              siempre que el producto esté sin uso, con etiquetas y empaque intactos. Los costos de
              envío por cambio voluntario corren por cuenta del cliente.
            </li>
          </ul>

          <div className="rounded-2xl night-badge-amber bg-amber-500/15 border border-amber-400/35 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
            <ShieldAlert className="w-5 h-5 text-night-status-amber shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <p className="font-display font-bold">
                Excepción por higiene y salud (Maquillaje, Skincare y Perfumes)
              </p>
              <p className="leading-relaxed">
                Por razones de higiene y seguridad sanitaria, los productos de{' '}
                <strong className="font-bold">maquillaje, cuidado de la piel (skincare), perfumes, accesorios de cabello y aretes</strong>{' '}
                no tienen cambio ni devolución una vez abiertos, probados o sin su sello original,
                salvo defecto de fábrica comprobado al momento de la entrega.
              </p>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-2.5 text-sm text-night-text leading-relaxed">
          <h2 className="font-display text-base font-extrabold text-night-accent">
            5. Atención al cliente y Libro de Reclamaciones
          </h2>
          <p className="text-night-muted">
            Conforme al Código de Protección y Defensa del Consumidor (Ley N° 29571), ponemos a tu
            disposición nuestro{' '}
            <Link
              to="/libro-de-reclamaciones"
              className="font-semibold text-night-accent hover:text-capitana-lilac hover:underline"
            >
              Libro de Reclamaciones Virtual
            </Link>
            , el cual cuenta con un plazo máximo de respuesta de{' '}
            <strong className="text-night-text">
              {STORE_INFO.legal.responseBusinessDays} días hábiles
            </strong>{' '}
            improrrogables.
          </p>
        </section>

        <footer className="pt-4 border-t border-night-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <Link
            to="/politica-de-privacidad"
            className="font-display font-bold text-night-accent hover:text-capitana-lilac hover:underline"
          >
            Ver Política de Privacidad →
          </Link>
          <Link
            to="/libro-de-reclamaciones"
            className="inline-flex items-center gap-1.5 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-4 py-2 font-display text-xs font-bold uppercase tracking-wider transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Libro de Reclamaciones</span>
          </Link>
        </footer>
      </article>
    </div>
  )
}
