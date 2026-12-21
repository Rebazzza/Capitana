import {
  ArrowRight,
  Clock,
  ExternalLink,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  Sparkles,
  Truck,
  Verified,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import logoPrincipal from '../assets/LogoPrincipal.jpeg'
import { ProductCard } from '../components/ui/ProductCard'
import { STORE_INFO } from '../config/storeInfo'
import {
  buildCategoryTree,
  fetchCategories,
  fetchPublicProducts,
  getProductDisplayImage,
  getProductPriceSummary,
  isVariantOutOfStock,
  resolveCategorySelection,
} from '../lib/catalogService'
import { buildQuickContactWhatsAppUrl, formatSoles } from '../utils/whatsapp'

const CATEGORY_FALLBACK_IMAGES = {
  belleza:
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=400&q=80',
  maquillaje:
    'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=400&q=80',
  'carteras-billeteras':
    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=400&q=80',
  'carteras-mochilas':
    'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=400&q=80',
  'joyeria-accesorios':
    'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=400&q=80',
  joyeria:
    'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=400&q=80',
  accesorios:
    'https://images.unsplash.com/photo-1611085583191-a3b181a88401?auto=format&fit=crop&w=400&q=80',
  'termos-loncheras':
    'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=400&q=80',
  'hogar-deco':
    'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=400&q=80',
  'tech-electricos':
    'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=400&q=80',
  perfumes:
    'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=400&q=80',
  'para-el':
    'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=400&q=80',
}

const HERO_EDITORIAL_IMAGE =
  'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=85'

function getDefaultVariant(product) {
  const variants = product?.product_variants || []
  return variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
}

export function Home() {
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [activeCategory, setActiveCategory] = useState('all')
  const [loading, setLoading] = useState(true)
  const [isMockData, setIsMockData] = useState(false)

  useEffect(() => {
    let mounted = true
    async function loadData() {
      setLoading(true)
      const [cats, prodResult] = await Promise.all([
        fetchCategories(),
        fetchPublicProducts(),
      ])
      if (!mounted) return
      setCategories(cats)
      setProducts(prodResult.products)
      setIsMockData(prodResult.isMock)
      setLoading(false)
    }
    loadData()
    return () => {
      mounted = false
    }
  }, [])

  const { parents: parentCategories, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const featuredProducts = products.filter((p) => p.is_featured)
  const displaySource = featuredProducts.length > 0 ? featuredProducts : products

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'all') return displaySource
    if (activeCategory === 'para-el') {
      return displaySource.filter((p) => p.gender === 'hombre')
    }
    const { matchingCategoryIds } = resolveCategorySelection(categories, activeCategory)
    if (!matchingCategoryIds || matchingCategoryIds.size === 0) {
      return displaySource.filter((p) => p.categories?.slug === activeCategory)
    }
    return displaySource.filter(
      (p) =>
        matchingCategoryIds.has(p.category_id) ||
        matchingCategoryIds.has(p.categories?.id)
    )
  }, [activeCategory, categories, displaySource])

  const heroSpotlight = displaySource[0] || null
  const heroSpotlightImage = heroSpotlight
    ? getProductDisplayImage(heroSpotlight, getDefaultVariant(heroSpotlight))
    : logoPrincipal
  const heroSpotlightPrice = heroSpotlight
    ? getProductPriceSummary(heroSpotlight).min
    : null

  return (
    <div className="flex flex-col">
      {/* 1. EDITORIAL HERO BANNER */}
      <section className="relative overflow-hidden bg-gradient-to-br from-capitana-lilac via-surface-low to-capitana-surface border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Copy & Dual CTAs */}
          <div className="lg:col-span-6 flex flex-col items-start gap-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white border border-outline-variant px-3.5 py-1.5">
              <Sparkles className="w-4 h-4 text-capitana-purple" />
              <span className="font-display text-[11px] font-bold text-capitana-purple uppercase tracking-wider">
                Boutique Cajamarca • Más por menos
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-capitana-navy tracking-tight leading-[1.08] text-balance">
              Brilla sin límites con{' '}
              <span className="text-capitana-purple">Capitana.</span>
            </h1>

            <p className="text-base text-on-surface-variant max-w-prose">
              Belleza, carteras, termos, hogar, accesorios y detalles seleccionados para sorprender
              en Cajamarca. Elige tus favoritos y coordina tu pedido directo por WhatsApp.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/catalogo"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white px-6 py-3.5 font-display text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.98] transition-all"
              >
                <span>Ver Catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/catalogo?genero=hombre"
                className="inline-flex items-center justify-center rounded-full border-2 border-capitana-navy bg-white text-capitana-navy px-6 py-3 font-display text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-capitana-lilac active:scale-[0.98] transition-all"
              >
                Detalles Para Él
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-on-surface-variant">
              <div className="flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-capitana-purple" />
                <span>Delivery Cajamarca y envíos por agencia a coordinar</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Verified className="w-4 h-4 text-capitana-purple" />
                <span>Atención directa • Pago con Yape / Plin</span>
              </div>
            </div>
          </div>

          {/* Right Editorial Visual + Floating Callouts */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-3xl overflow-hidden border border-outline-variant bg-white shadow-md aspect-[4/3]">
              <img
                src={HERO_EDITORIAL_IMAGE}
                alt={STORE_INFO.brandName}
                className="w-full h-full object-cover"
              />
            </div>

            {heroSpotlight && (
              <Link
                to={`/producto/${heroSpotlight.id}`}
                className="hidden sm:flex items-center gap-3 absolute -bottom-4 left-4 bg-white border border-outline-variant rounded-2xl p-2.5 pr-4 shadow-md hover:border-capitana-purple transition-colors"
              >
                <img
                  src={heroSpotlightImage}
                  alt={heroSpotlight.name}
                  className="w-12 h-12 rounded-xl object-cover bg-capitana-lilac border border-outline-variant/60"
                />
                <div>
                  <p className="font-display text-xs font-bold text-capitana-navy line-clamp-1 max-w-[180px]">
                    {heroSpotlight.name}
                  </p>
                  {heroSpotlightPrice !== null && (
                    <p className="font-display text-xs font-extrabold text-capitana-purple tabular-nums mt-0.5">
                      {formatSoles(heroSpotlightPrice)}
                    </p>
                  )}
                </div>
              </Link>
            )}

            <div className="hidden sm:flex items-center gap-1.5 absolute top-4 right-4 bg-capitana-navy text-white rounded-full px-3.5 py-2 shadow-md">
              <MapPin className="w-3.5 h-3.5 text-inverse-primary" />
              <span className="font-display text-[11px] font-bold uppercase tracking-wider">
                {STORE_INFO.address}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CIRCULAR VISUAL CATEGORY BAR (Only Top-Level Parent Departments) */}
      <section
        aria-label="Departamentos destacados"
        className="py-10 border-b border-outline-variant bg-capitana-surface"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-capitana-navy">
                Explora por Departamento
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Todo organizado en 6 mundos para encontrar lo que buscas al instante.
              </p>
            </div>
            <Link
              to="/catalogo"
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-purple hover:text-secondary-purple inline-flex items-center gap-1 shrink-0"
            >
              <span>Ver todo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 lg:gap-6">
            {parentCategories.slice(0, 6).map((cat) => {
              const img = cat.image_url || CATEGORY_FALLBACK_IMAGES[cat.slug]
              const subs = childrenByParentId.get(cat.id) || []
              const subPreview = subs
                .slice(0, 3)
                .map((s) => s.name)
                .join(', ')

              return (
                <Link
                  key={cat.id}
                  to={
                    cat.slug === 'para-el'
                      ? '/catalogo?genero=hombre'
                      : `/catalogo?categoria=${cat.slug}`
                  }
                  className="group flex flex-col items-center text-center gap-2"
                >
                  <div className="w-20 h-20 lg:w-24 lg:h-24 rounded-full p-1 bg-capitana-lilac border border-outline-variant group-hover:border-capitana-purple group-hover:-translate-y-0.5 transition-all overflow-hidden">
                    {img ? (
                      <img
                        src={img}
                        alt={cat.name}
                        loading="lazy"
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-capitana-purple">
                        <Sparkles className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="font-display text-xs font-bold text-capitana-navy group-hover:text-capitana-purple transition-colors">
                      {cat.name}
                    </span>
                    {subPreview && (
                      <span className="text-[11px] text-on-surface-variant line-clamp-1 mt-0.5 max-w-[160px]">
                        {subPreview}
                      </span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. BENTO EDITORIAL SPOTLIGHT (Collections & Key Worlds) */}
      <section aria-label="Colecciones y mundos destacados" className="py-10 bg-surface-low border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
          {/* Card 1: Termos & Loncheras */}
          <Link
            to="/catalogo?categoria=termos-loncheras"
            className="group lg:col-span-5 rounded-3xl bg-capitana-lilac border border-outline-variant p-6 flex flex-col justify-between gap-5 hover:border-capitana-purple transition-colors"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple">
                <Sparkles className="w-3 h-3" />
                Para tu día a día
              </span>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-capitana-navy mt-3">
                Termos, Tazas y Loncheras
              </h3>
              <p className="text-xs sm:text-sm text-capitana-navy/80 mt-1.5 max-w-sm">
                Tomatodos, thermos, tapers térmicos y yogureras con diseños hermosos para oficina,
                universidad o regalo.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-capitana-purple group-hover:gap-2.5 transition-all">
              <span>Explorar Termos y Loncheras</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>

          {/* Card 2: Colección Licencias */}
          <Link
            to="/catalogo?coleccion=licencia"
            className="group lg:col-span-4 rounded-3xl bg-white border border-outline-variant p-6 flex flex-col justify-between gap-5 hover:border-capitana-purple transition-colors"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-capitana-lilac px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple">
                <Gift className="w-3 h-3" />
                Edición Especial
              </span>
              <h3 className="font-display text-xl font-extrabold text-capitana-navy mt-3">
                Colección Licencias
              </h3>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-1.5">
                Tazas, espejos, monederos, lámparas y accesorios de tus personajes favoritos en un
                solo lugar.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-capitana-purple group-hover:gap-2.5 transition-all">
              <span>Ver Licencias</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>

          {/* Card 3: Especial Para Él / Temporada */}
          <Link
            to="/catalogo?genero=hombre"
            className="group lg:col-span-3 rounded-3xl bg-capitana-navy text-white border border-capitana-navy p-6 flex flex-col justify-between gap-5 hover:bg-capitana-purple hover:border-capitana-purple transition-colors"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-lilac">
                <Heart className="w-3 h-3" />
                Regalos Para Él
              </span>
              <h3 className="font-display text-xl font-extrabold mt-3">
                Especial Para Él
              </h3>
              <p className="text-xs text-white/80 mt-1.5">
                Billeteras, detalles para el Día del Novio, tecnología y accesorios prácticos.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-capitana-lilac group-hover:gap-2.5 transition-all">
              <span>Ver selección</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>
        </div>
      </section>

      {/* 4. FEATURED PRODUCTS GRID */}
      <section id="favoritos" className="py-12 lg:py-16 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-capitana-navy">
                Tus Favoritos
              </h2>
              {isMockData && (
                <p className="text-xs text-on-surface-variant mt-1">
                  Mostrando productos de muestra mientras cargas tu catálogo en el panel /admin.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`rounded-full px-4 py-1.5 font-display text-xs font-bold transition-colors cursor-pointer ${
                  activeCategory === 'all'
                    ? 'bg-capitana-purple text-white'
                    : 'bg-white text-capitana-navy border border-outline-variant hover:bg-capitana-lilac'
                }`}
              >
                Todos
              </button>
              {parentCategories.slice(0, 6).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.slug)}
                  className={`rounded-full px-4 py-1.5 font-display text-xs font-bold transition-colors cursor-pointer ${
                    activeCategory === cat.slug
                      ? 'bg-capitana-purple text-white'
                      : 'bg-white text-capitana-navy border border-outline-variant hover:bg-capitana-lilac'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl bg-white border border-outline-variant p-4 animate-pulse h-96"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl bg-white border border-outline-variant p-10 text-center">
              <p className="font-display text-base font-bold text-capitana-navy">
                No hay productos destacados en este departamento todavía.
              </p>
              <Link
                to="/catalogo"
                className="inline-flex items-center gap-2 mt-4 rounded-full bg-capitana-purple text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors"
              >
                <span>Ver todo el catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {filteredProducts.slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          <div className="mt-10 text-center">
            <Link
              to="/catalogo"
              className="inline-flex items-center gap-2 rounded-full border-2 border-capitana-purple text-capitana-purple px-7 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-capitana-purple hover:text-white transition-colors"
            >
              <span>Explorar Catálogo Completo</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. VISIT OUR STORE IN CAJAMARCA + SCHEDULE */}
      <section className="py-12 lg:py-16 bg-capitana-lilac border-y border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 flex flex-col gap-4">
            <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-capitana-navy">
              Atención en Tienda Presencial
            </h2>
            <p className="text-sm sm:text-base text-capitana-navy/85 max-w-prose">
              Te esperamos en nuestra tienda presencial para que conozcas de cerca nuestros
              productos, tonos y modelos disponibles, o recoge tu pedido coordinado por WhatsApp sin
              costo adicional.
            </p>

            <div className="flex items-center gap-2.5 text-sm font-semibold text-capitana-navy">
              <MapPin className="w-5 h-5 text-capitana-purple shrink-0" />
              <span>{STORE_INFO.address}</span>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href={buildQuickContactWhatsAppUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-capitana-purple text-white px-6 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Escribir por WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl bg-white border border-outline-variant p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-outline-variant">
              <Clock className="w-5 h-5 text-capitana-purple" />
              <h3 className="font-display text-base font-bold text-capitana-navy">
                Horarios de Atención
              </h3>
            </div>
            <div className="flex flex-col gap-3">
              {STORE_INFO.schedule.map((slot) => (
                <div
                  key={slot.days}
                  className="flex items-center justify-between rounded-2xl bg-surface-low border border-outline-variant/60 px-4 py-3"
                >
                  <span className="font-display text-sm font-bold text-capitana-navy">
                    {slot.days}
                  </span>
                  <span className="font-mono text-xs sm:text-sm font-bold text-capitana-purple">
                    {slot.hours}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. COMMUNITY / SOCIAL LINKS */}
      <section className="py-12 lg:py-16 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-capitana-navy">
              Novedades y Looks en Redes
            </h2>
            <a
              href={STORE_INFO.socials.instagram}
              target="_blank"
              rel="noreferrer"
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-purple hover:text-secondary-purple inline-flex items-center gap-1"
            >
              <span>@capitanaregaloscajamarca</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
            {[
              {
                name: 'Instagram',
                handle: '@capitanaregaloscajamarca',
                desc: 'Nuevos ingresos, tonos en vivo y promos semanales.',
                url: STORE_INFO.socials.instagram,
              },
              {
                name: 'TikTok Principal',
                handle: '@capitanacajamarca',
                desc: 'Unboxings, swatches y demostraciones de productos.',
                url: STORE_INFO.socials.tiktokPrimary,
              },
              {
                name: 'TikTok Boutique',
                handle: '@capitana.cajamarcapro',
                desc: 'Ideas de regalos, tips y recomendaciones.',
                url: STORE_INFO.socials.tiktokSecondary,
              },
              {
                name: 'Facebook',
                handle: 'Capitana Cajamarca',
                desc: 'Catálogo actualizado y novedades de tienda.',
                url: STORE_INFO.socials.facebook,
              },
            ].map((social) => (
              <a
                key={social.handle}
                href={social.url}
                target="_blank"
                rel="noreferrer"
                className="group rounded-2xl bg-white border border-outline-variant p-5 hover:border-capitana-purple hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-capitana-purple">
                      {social.name}
                    </span>
                    <ExternalLink className="w-4 h-4 text-on-surface-variant group-hover:text-capitana-purple transition-colors" />
                  </div>
                  <p className="font-display text-sm font-bold text-capitana-navy mt-1.5">
                    {social.handle}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">{social.desc}</p>
                </div>
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-navy group-hover:text-capitana-purple">
                  Visitar perfil →
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
