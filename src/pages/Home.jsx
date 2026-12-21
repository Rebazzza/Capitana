import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Truck,
  Wallet,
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

const HERO_TRUST_ITEMS = [
  { Icon: MapPin, label: 'Recojo gratis en Iquique 171' },
  { Icon: Truck, label: 'Delivery en Cajamarca y envíos por agencia' },
  { Icon: Wallet, label: 'Pagas con Yape o Plin al confirmar' },
]

function getDefaultVariant(product) {
  const variants = product?.product_variants || []
  return variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
}

const HOW_TO_BUY_STEPS = [
  {
    Icon: ShoppingBag,
    title: 'Arma tu bolsa',
    desc: 'Elige tonos, modelos o aromas con precio exacto en Soles.',
  },
  {
    Icon: MessageCircle,
    title: 'Envía por WhatsApp',
    desc: 'No pagas en la web: te confirmamos stock disponible al instante.',
  },
  {
    Icon: CheckCircle2,
    title: 'Paga y recibe',
    desc: 'Yape o Plin con recojo gratis en Iquique 171, delivery o envío por agencia.',
  },
]

export function Home() {
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [activeCategory, setActiveCategory] = useState('all')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [isMockData, setIsMockData] = useState(false)
  const [failedCatImgs, setFailedCatImgs] = useState(() => new Set())
  const [heroIndex, setHeroIndex] = useState(0)
  const [heroDirection, setHeroDirection] = useState(null)
  const [selectedHeroVariantId, setSelectedHeroVariantId] = useState(null)

  async function loadHomeData({ forceRefresh = false } = {}) {
    setLoading(true)
    setLoadError(false)
    const [cats, prodResult] = await Promise.all([
      fetchCategories({ forceRefresh }),
      fetchPublicProducts({ forceRefresh }),
    ])
    setCategories(cats)
    setProducts(prodResult.products)
    setIsMockData(prodResult.isMock)
    setLoadError(Boolean(prodResult.error))
    setLoading(false)
  }

  useEffect(() => {
    let mounted = true
    async function init() {
      setLoading(true)
      setLoadError(false)
      const [cats, prodResult] = await Promise.all([
        fetchCategories(),
        fetchPublicProducts(),
      ])
      if (!mounted) return
      setCategories(cats)
      setProducts(prodResult.products)
      setIsMockData(prodResult.isMock)
      setLoadError(Boolean(prodResult.error))
      setLoading(false)
    }
    init()
    return () => {
      mounted = false
    }
  }, [])

  const { parents: parentCategories } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const displaySource = useMemo(() => {
    const featured = products.filter((p) => p.is_featured)
    return featured.length > 0 ? featured : products
  }, [products])

  const licensedProducts = useMemo(
    () => products.filter((p) => Array.isArray(p.tags) && p.tags.includes('licencia')),
    [products]
  )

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

  const bentoPhotos = useMemo(() => {
    const termosIds = resolveCategorySelection(categories, 'termos-loncheras').matchingCategoryIds
    const termosProduct = products.find(
      (p) =>
        termosIds?.has(p.category_id) ||
        termosIds?.has(p.categories?.id) ||
        p.categories?.slug === 'termos-loncheras'
    )
    const licenciasProduct = products.find(
      (p) => Array.isArray(p.tags) && p.tags.includes('licencia')
    )
    const paraElProduct = products.find((p) => p.gender === 'hombre')

    return {
      termos: termosProduct
        ? getProductDisplayImage(termosProduct, getDefaultVariant(termosProduct))
        : null,
      licencias: licenciasProduct
        ? getProductDisplayImage(licenciasProduct, getDefaultVariant(licenciasProduct))
        : null,
      paraEl: paraElProduct
        ? getProductDisplayImage(paraElProduct, getDefaultVariant(paraElProduct))
        : null,
    }
  }, [categories, products])

  const heroShowcaseItems = useMemo(() => displaySource.slice(0, 4), [displaySource])

  const safeHeroIndex =
    heroShowcaseItems.length > 0 ? heroIndex % heroShowcaseItems.length : 0
  const activeHeroProduct = heroShowcaseItems[safeHeroIndex] || null

  const activeHeroVariants = useMemo(
    () => activeHeroProduct?.product_variants || [],
    [activeHeroProduct]
  )
  const activeHeroVariant = useMemo(() => {
    if (!activeHeroProduct) return null
    if (selectedHeroVariantId) {
      const matched = activeHeroVariants.find((v) => v.id === selectedHeroVariantId)
      if (matched) return matched
    }
    return getDefaultVariant(activeHeroProduct)
  }, [activeHeroProduct, activeHeroVariants, selectedHeroVariantId])

  const activeHeroImage = activeHeroProduct
    ? getProductDisplayImage(activeHeroProduct, activeHeroVariant)
    : logoPrincipal

  const activeHeroPrice = useMemo(() => {
    if (!activeHeroProduct) return null
    if (activeHeroVariant?.price != null) return Number(activeHeroVariant.price)
    return getProductPriceSummary(activeHeroProduct).min
  }, [activeHeroProduct, activeHeroVariant])

  const heroThumbnailEntries = useMemo(() => {
    const total = heroShowcaseItems.length
    if (total === 0) return []
    const count = Math.min(3, total)
    const start =
      total <= 3 ? 0 : Math.min(Math.max(0, safeHeroIndex - 1), total - count)
    return Array.from({ length: count }, (_, offset) => {
      const idx = start + offset
      return { product: heroShowcaseItems[idx], index: idx }
    })
  }, [heroShowcaseItems, safeHeroIndex])

  function handleSelectHeroProduct(nextIndex, explicitDirection = null) {
    if (heroShowcaseItems.length === 0) return
    const wrapped = (nextIndex + heroShowcaseItems.length) % heroShowcaseItems.length
    if (wrapped === safeHeroIndex) return
    const direction =
      explicitDirection || (nextIndex >= safeHeroIndex ? 'next' : 'prev')
    setHeroDirection(direction)
    setHeroIndex(wrapped)
    setSelectedHeroVariantId(null)
  }

  const heroSlideClass =
    heroDirection === 'next'
      ? 'animate-hero-next'
      : heroDirection === 'prev'
        ? 'animate-hero-prev'
        : ''

  return (
    <div className="flex flex-col">
      {/* 1. HERO: value proposition + department mosaic */}
      <section className="relative overflow-hidden bg-capitana-surface border-b border-outline-variant">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_40%,rgba(229,212,247,0.9)_0%,rgba(245,238,252,0.45)_40%,transparent_70%)]"
        />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left: value proposition, CTAs and trust list */}
          <div className="lg:col-span-5 flex flex-col items-start">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold text-capitana-purple tracking-tight leading-[1.04] text-balance">
              <span className="sr-only">Capitana Accesorios y Regalos: </span>
              Más por menos, aquí en Cajamarca.
            </h1>
            <p className="mt-4 sm:mt-5 text-base sm:text-lg text-capitana-navy/85 max-w-md leading-relaxed text-pretty">
              Maquillaje, joyería, termos y regalos con precio exacto en Soles. Arma tu bolsa y
              confirma stock por WhatsApp.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/catalogo"
                className="inline-flex items-center justify-center gap-2.5 rounded-full bg-capitana-purple text-white px-6 sm:px-7 min-h-[48px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.98] transition-all shadow-[0_10px_24px_-12px_rgba(91,27,130,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple focus-visible:ring-offset-2"
              >
                <span>Ver catálogo</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href={buildQuickContactWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white border border-capitana-purple/30 text-capitana-purple px-6 min-h-[48px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider hover:border-capitana-purple hover:bg-surface-low active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple focus-visible:ring-offset-2"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Escríbenos</span>
              </a>
            </div>

            <ul className="mt-8 sm:mt-10 pt-6 border-t border-outline-variant/80 w-full max-w-md flex flex-col gap-3 text-sm text-capitana-navy">
              {HERO_TRUST_ITEMS.map(({ Icon, label }) => (
                <li key={label} className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="font-medium">{label}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Interactive Featured Product Showcase */}
          <div className="lg:col-span-7 flex flex-col items-center">
            {loading ? (
              <div className="w-full max-w-[430px] rounded-3xl bg-white border border-outline-variant/70 p-4 sm:p-5 shadow-[0_20px_50px_-20px_rgba(91,27,130,0.16)] animate-pulse">
                <div className="aspect-[4/3.6] rounded-2xl bg-surface-low" />
                <div className="mt-4 h-5 w-3/4 rounded-full bg-surface-low" />
                <div className="mt-3 flex gap-2">
                  <div className="w-5 h-5 rounded-full bg-surface-low" />
                  <div className="w-5 h-5 rounded-full bg-surface-low" />
                  <div className="w-5 h-5 rounded-full bg-surface-low" />
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <div className="h-7 w-24 rounded-full bg-surface-low" />
                  <div className="h-10 w-32 rounded-full bg-surface-low" />
                </div>
              </div>
            ) : activeHeroProduct ? (
              <div className="w-full max-w-[430px] flex flex-col items-center">
                {/* Main Elevated Product Card */}
                <div className="w-full overflow-hidden rounded-3xl bg-white border border-outline-variant/70 p-4 sm:p-5 shadow-[0_20px_50px_-20px_rgba(91,27,130,0.18)]">
                  <div key={activeHeroProduct.id} className={heroSlideClass}>
                    <Link
                      to={`/producto/${activeHeroProduct.id}`}
                      className="group relative block aspect-[4/3.6] w-full rounded-2xl overflow-hidden bg-surface-low"
                    >
                      <img
                        key={activeHeroImage}
                        src={activeHeroImage}
                        alt={activeHeroProduct.name}
                        fetchPriority="high"
                        onError={(e) => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = logoPrincipal
                        }}
                        className={`w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500 ${
                          selectedHeroVariantId ? 'animate-hero-variant' : ''
                        }`}
                      />
                      <span className="absolute top-3 left-3 inline-flex items-center rounded-full bg-capitana-orchid text-white px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider shadow-xs">
                        {activeHeroProduct.is_featured
                          ? 'Destacado'
                          : activeHeroProduct.categories?.name || 'Nuevo'}
                      </span>
                    </Link>

                    <div className="pt-4">
                      <Link
                        to={`/producto/${activeHeroProduct.id}`}
                        className="block font-display text-base sm:text-lg font-bold text-capitana-navy hover:text-capitana-purple transition-colors line-clamp-1"
                      >
                        {activeHeroProduct.name}
                      </Link>

                      {/* Interactive Color/Variant Swatches */}
                      {activeHeroVariants.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-h-[32px]">
                          <div className="flex flex-wrap items-center gap-1">
                            {activeHeroVariants.slice(0, 5).map((variant) => {
                              const isSelected = activeHeroVariant?.id === variant.id
                              const outOfStock = isVariantOutOfStock(variant)
                              if (variant.color_hex) {
                                return (
                                  <button
                                    key={variant.id}
                                    type="button"
                                    onClick={() => setSelectedHeroVariantId(variant.id)}
                                    title={variant.name}
                                    aria-label={`Seleccionar variante ${variant.name}`}
                                    aria-pressed={isSelected}
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-full cursor-pointer"
                                  >
                                    <span
                                      className={`w-5 h-5 rounded-full border transition-all ${
                                        isSelected
                                          ? 'ring-2 ring-capitana-purple ring-offset-2 border-capitana-purple scale-105'
                                          : 'border-capitana-navy/25 hover:scale-110'
                                      } ${outOfStock ? 'opacity-45' : ''}`}
                                      style={{
                                        backgroundColor: variant.color_hex,
                                      }}
                                    />
                                  </button>
                                )
                              }
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  onClick={() => setSelectedHeroVariantId(variant.id)}
                                  title={variant.name}
                                  aria-pressed={isSelected}
                                  className={`px-2.5 min-h-[30px] py-1 rounded-full text-[11px] font-display font-bold max-w-[8rem] truncate transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-capitana-purple text-white'
                                      : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                                  } ${outOfStock ? 'opacity-50 line-through' : ''}`}
                                >
                                  {variant.name}
                                </button>
                              )
                            })}
                          </div>
                          {activeHeroVariant?.name && activeHeroVariant?.color_hex && (
                            <span className="text-xs text-on-surface-variant line-clamp-1 ml-1">
                              {activeHeroVariant.name}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="flex items-baseline gap-2">
                          {activeHeroPrice !== null && (
                            <span className="font-display text-xl sm:text-2xl font-extrabold text-capitana-purple tabular-nums">
                              {formatSoles(activeHeroPrice)}
                            </span>
                          )}
                          {activeHeroProduct.original_price &&
                            activeHeroPrice !== null &&
                            Number(activeHeroProduct.original_price) > activeHeroPrice && (
                              <span className="text-xs text-outline line-through tabular-nums">
                                {formatSoles(activeHeroProduct.original_price)}
                              </span>
                            )}
                        </div>

                        <Link
                          to={`/producto/${activeHeroProduct.id}`}
                          className="inline-flex items-center justify-center rounded-full bg-capitana-lilac hover:bg-capitana-purple active:scale-[0.98] text-capitana-navy hover:text-white px-5 min-h-[42px] py-2.5 font-display text-xs font-bold transition-all shadow-xs shrink-0"
                        >
                          Ver producto
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Thumbnail Switcher Carousel */}
                {heroShowcaseItems.length > 1 && (
                  <div className="mt-4 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSelectHeroProduct(safeHeroIndex - 1, 'prev')}
                      aria-label="Producto destacado anterior"
                      className="w-10 h-10 rounded-full bg-white border border-outline-variant/80 text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple active:scale-95 flex items-center justify-center shadow-xs transition-all cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <div className="flex items-center gap-2.5">
                      {heroThumbnailEntries.map(({ product, index }) => {
                        const thumbImg = getProductDisplayImage(
                          product,
                          getDefaultVariant(product)
                        )
                        const isActive = index === safeHeroIndex
                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => handleSelectHeroProduct(index)}
                            aria-label={`Ver ${product.name}`}
                            aria-pressed={isActive}
                            className={`w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl bg-white p-1.5 border transition-all duration-300 cursor-pointer shadow-xs ${
                              isActive
                                ? 'border-capitana-purple ring-2 ring-capitana-lilac scale-[1.05]'
                                : 'border-outline-variant/70 hover:border-capitana-purple/60 opacity-80 hover:opacity-100 hover:scale-[1.02]'
                            }`}
                          >
                            <img
                              src={thumbImg}
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              onError={(e) => {
                                e.currentTarget.onerror = null
                                e.currentTarget.src = logoPrincipal
                              }}
                              className="w-full h-full rounded-xl object-cover bg-surface-low"
                            />
                          </button>
                        )
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectHeroProduct(safeHeroIndex + 1, 'next')}
                      aria-label="Siguiente producto destacado"
                      className="w-10 h-10 rounded-full bg-white border border-outline-variant/80 text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple active:scale-95 flex items-center justify-center shadow-xs transition-all cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* 2. CIRCULAR VISUAL CATEGORY BAR (Only Top-Level Parent Departments) */}
      <section
        aria-label="Departamentos destacados"
        className="py-6 sm:py-10 border-b border-outline-variant bg-capitana-surface"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <div>
              <h2 className="font-display text-base sm:text-xl font-bold text-capitana-navy">
                Explora por Departamento
              </h2>
              <p className="hidden sm:block text-xs text-on-surface-variant mt-0.5">
                Encuentra maquillaje, accesorios, termos y detalles organizados por departamento.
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

          <div className="grid grid-cols-3 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-4 lg:gap-6">
            {parentCategories.slice(0, 6).map((cat) => {
              const img = cat.image_url || CATEGORY_FALLBACK_IMAGES[cat.slug]

              return (
                <Link
                  key={cat.id}
                  to={
                    cat.slug === 'para-el'
                      ? '/catalogo?genero=hombre'
                      : `/catalogo?categoria=${cat.slug}`
                  }
                  className="group flex flex-col items-center text-center gap-1.5 sm:gap-2"
                >
                  <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full p-1 bg-capitana-lilac border border-outline-variant group-hover:border-capitana-purple group-hover:-translate-y-0.5 transition-all overflow-hidden">
                    {img && !failedCatImgs.has(cat.id) ? (
                      <img
                        src={img}
                        alt={cat.name}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedCatImgs((prev) => new Set([...prev, cat.id]))
                        }
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-capitana-purple">
                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <span className="font-display text-[11px] sm:text-xs font-bold text-capitana-navy group-hover:text-capitana-purple transition-colors leading-tight text-balance">
                    {cat.name}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. BENTO EDITORIAL SPOTLIGHT (With real product photography) */}
      <section
        aria-label="Colecciones y mundos destacados"
        className="py-5 sm:py-7 lg:py-10 bg-surface-low border-b border-outline-variant"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          <h2 className="sr-only">Colecciones destacadas</h2>
          <div className="flex lg:grid lg:grid-cols-12 gap-3 lg:gap-5 overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
            {/* Card 1: Termos & Loncheras */}
            <Link
              to="/catalogo?categoria=termos-loncheras"
              className="group min-w-[260px] sm:min-w-[290px] lg:min-w-0 shrink-0 snap-start lg:col-span-5 rounded-2xl lg:rounded-3xl bg-capitana-lilac border border-outline-variant p-4 lg:p-6 flex items-stretch justify-between gap-3.5 hover:border-capitana-purple transition-colors"
            >
              <div className="flex flex-col justify-between gap-2.5 min-w-0">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 lg:px-3 lg:py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Para tu día a día
                  </span>
                  <h3 className="font-display text-sm sm:text-base lg:text-2xl font-extrabold text-capitana-navy mt-2 lg:mt-3 leading-snug">
                    Termos, Tazas y Loncheras
                  </h3>
                  <p className="hidden lg:block text-sm text-capitana-navy/80 mt-1.5 max-w-xs">
                    Tomatodos, thermos y tapers térmicos para oficina, universidad o regalo.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-display text-[11px] lg:text-xs font-bold uppercase tracking-wider text-capitana-purple group-hover:gap-2 transition-all">
                  <span>Explorar</span>
                  <ArrowRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" aria-hidden="true" />
                </span>
              </div>
              {bentoPhotos.termos && (
                <div className="w-20 h-20 sm:w-24 sm:h-24 lg:w-32 lg:h-32 rounded-2xl overflow-hidden bg-white border border-outline-variant/80 shrink-0 self-center">
                  <img
                    src={bentoPhotos.termos}
                    alt="Termos, tazas y loncheras Capitana"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              )}
            </Link>

            {/* Card 2: Colección Licencias */}
            <Link
              to="/catalogo?coleccion=licencia"
              className="group min-w-[260px] sm:min-w-[290px] lg:min-w-0 shrink-0 snap-start lg:col-span-4 rounded-2xl lg:rounded-3xl bg-white border border-outline-variant p-4 lg:p-6 flex items-stretch justify-between gap-3.5 hover:border-capitana-purple transition-colors"
            >
              <div className="flex flex-col justify-between gap-2.5 min-w-0">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-capitana-lilac px-2.5 py-0.5 lg:px-3 lg:py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple">
                    <Gift className="w-3 h-3" aria-hidden="true" />
                    Edición Especial
                  </span>
                  <h3 className="font-display text-sm sm:text-base lg:text-xl font-extrabold text-capitana-navy mt-2 lg:mt-3 leading-snug">
                    Colección Licencias
                  </h3>
                  <p className="hidden lg:block text-sm text-on-surface-variant mt-1.5">
                    Tazas, espejos, monederos y accesorios de tus personajes favoritos.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-display text-[11px] lg:text-xs font-bold uppercase tracking-wider text-capitana-purple group-hover:gap-2 transition-all">
                  <span>Ver Licencias</span>
                  <ArrowRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" aria-hidden="true" />
                </span>
              </div>
              {bentoPhotos.licencias && (
                <div className="w-20 h-20 sm:w-24 sm:h-24 lg:w-28 lg:h-28 rounded-2xl overflow-hidden bg-surface-low border border-outline-variant/80 shrink-0 self-center">
                  <img
                    src={bentoPhotos.licencias}
                    alt="Colección Licencias Capitana"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              )}
            </Link>

            {/* Card 3: Especial Para Él */}
            <Link
              to="/catalogo?genero=hombre"
              className="group min-w-[260px] sm:min-w-[290px] lg:min-w-0 shrink-0 snap-start lg:col-span-3 rounded-2xl lg:rounded-3xl bg-capitana-navy text-white border border-capitana-navy p-4 lg:p-6 flex items-stretch justify-between gap-3 hover:bg-capitana-purple hover:border-capitana-purple transition-colors"
            >
              <div className="flex flex-col justify-between gap-2.5 min-w-0">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 lg:px-3 lg:py-1 font-display text-[10px] font-bold uppercase tracking-wider text-capitana-lilac">
                    <Heart className="w-3 h-3" aria-hidden="true" />
                    Regalos Para Él
                  </span>
                  <h3 className="font-display text-sm sm:text-base lg:text-xl font-extrabold mt-2 lg:mt-3 leading-snug">
                    Especial Para Él
                  </h3>
                  <p className="hidden lg:block text-xs text-white/80 mt-1.5">
                    Billeteras, tecnología y detalles prácticos.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-display text-[11px] lg:text-xs font-bold uppercase tracking-wider text-capitana-lilac group-hover:gap-2 transition-all">
                  <span>Ver selección</span>
                  <ArrowRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" aria-hidden="true" />
                </span>
              </div>
              {bentoPhotos.paraEl && (
                <div className="w-20 h-20 sm:w-24 sm:h-24 lg:w-20 lg:h-20 rounded-2xl overflow-hidden bg-white/10 border border-white/20 shrink-0 self-center">
                  <img
                    src={bentoPhotos.paraEl}
                    alt="Especial Para Él Capitana"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              )}
            </Link>
          </div>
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
              {import.meta.env.DEV && isMockData && (
                <p className="text-xs text-on-surface-variant mt-1">
                  Mostrando productos de muestra (modo desarrollo).
                </p>
              )}
            </div>

            <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 py-0.5">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`rounded-full px-4 min-h-[36px] py-1.5 font-display text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
                  className={`rounded-full px-4 min-h-[36px] py-1.5 font-display text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="rounded-xl sm:rounded-2xl bg-white border border-outline-variant p-3 sm:p-4 animate-pulse h-64 sm:h-96"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-3xl bg-white border border-outline-variant p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-base font-bold text-capitana-navy">
                No pudimos cargar los productos en este momento.
              </p>
              <p className="text-sm text-on-surface-variant">
                Revisa tu conexión e inténtalo nuevamente.
              </p>
              <button
                type="button"
                onClick={() => loadHomeData({ forceRefresh: true })}
                className="mt-1 rounded-full bg-capitana-purple text-white px-6 min-h-[44px] py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors cursor-pointer"
              >
                Reintentar
              </button>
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
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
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

      {/* 4.5. LICENSED PRODUCTS SECTION */}
      {!loading && !loadError && licensedProducts.length > 0 && (
        <section
          id="con-licencia"
          aria-labelledby="con-licencia-heading"
          className="py-12 lg:py-16 bg-surface-low border-t border-outline-variant"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider mb-2">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Colección Oficial</span>
                </span>
                <h2
                  id="con-licencia-heading"
                  className="font-display text-2xl lg:text-3xl font-extrabold text-capitana-navy"
                >
                  Con Licencia
                </h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  Accesorios, tazas y detalles seleccionados de tus personajes favoritos.
                </p>
              </div>

              <Link
                to="/catalogo?coleccion=licencia"
                className="inline-flex items-center gap-2 rounded-full bg-white border border-outline-variant text-capitana-purple px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:border-capitana-purple hover:bg-capitana-lilac transition-colors w-fit shrink-0"
              >
                <span>Ver todos con licencia</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {licensedProducts.slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. HOW TO BUY (3 STEPS) + VISIT OUR STORE IN CAJAMARCA (No footer duplication) */}
      <section className="py-10 lg:py-14 bg-capitana-lilac border-t border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          {/* 3-Step Buying Guide */}
          <div className="rounded-3xl bg-white border border-outline-variant p-5 sm:p-7">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-capitana-navy mb-4">
              Cómo comprar en Capitana
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {HOW_TO_BUY_STEPS.map(({ Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-capitana-navy">{title}</h3>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 leading-relaxed">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Visit Store Banner with Google Maps + WhatsApp */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex flex-col gap-2">
              <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-capitana-navy">
                Visítanos en Tienda Presencial
              </h2>
              <p className="text-sm sm:text-base text-capitana-navy/85 max-w-2xl">
                Ven a conocer tonos, texturas y novedades en persona o recoge tu pedido coordinado
                por WhatsApp sin costo adicional en{' '}
                <strong className="text-capitana-navy">{STORE_INFO.address}</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={STORE_INFO.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-white border border-outline text-capitana-navy px-5 min-h-[46px] py-3 font-display text-xs font-bold uppercase tracking-wider hover:border-capitana-purple hover:text-capitana-purple transition-colors"
              >
                <MapPin className="w-4 h-4 text-capitana-purple" aria-hidden="true" />
                <span>Cómo llegar</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <a
                href={buildQuickContactWhatsAppUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-capitana-purple text-white px-6 min-h-[46px] py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Escribir por WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
