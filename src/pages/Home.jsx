import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductCard } from '../components/ui/ProductCard'
import { STORE_INFO } from '../config/storeInfo'
import {
  buildCategoryTree,
  fetchCategories,
  fetchPublicProducts,
  getProductDisplayImage,
  isProductOutOfStock,
  isVariantOutOfStock,
  resolveCategorySelection,
} from '../lib/catalogService'
import { buildQuickContactWhatsAppUrl } from '../utils/whatsapp'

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

const MAX_HERO_FEATURED = 10
const PRODUCTS_PER_PAGE = 8

function getDefaultVariant(product) {
  const variants = product?.product_variants || []
  return variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
}

function getRootCategoryKey(product, categoriesById) {
  const catId = product?.category_id || product?.categories?.id
  if (!catId) return '__sin-categoria__'
  let current = categoriesById?.get(catId)
  const visited = new Set()
  while (
    current?.parent_id &&
    categoriesById.has(current.parent_id) &&
    !visited.has(current.id)
  ) {
    visited.add(current.id)
    current = categoriesById.get(current.parent_id)
  }
  return current ? current.id : catId
}

function getVisiblePageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  const pages = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)
  if (start > 2) pages.push('…')
  for (let p = start; p <= end; p += 1) pages.push(p)
  if (end < totalPages - 1) pages.push('…')
  pages.push(totalPages)
  return pages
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
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [isMockData, setIsMockData] = useState(false)
  const [failedCatImgs, setFailedCatImgs] = useState(() => new Set())
  const [heroHasOverflow, setHeroHasOverflow] = useState(false)
  const [heroAutoPaused, setHeroAutoPaused] = useState(false)
  const [heroNavTick, setHeroNavTick] = useState(0)
  const [heroActiveIndex, setHeroActiveIndex] = useState(0)
  const heroTrackRef = useRef(null)
  const productsSectionRef = useRef(null)

  useEffect(() => {
    document.title = `${STORE_INFO.brandName} | ${STORE_INFO.city}`
  }, [])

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

  const { parents: parentCategories, byId: categoriesById } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const featuredProducts = useMemo(() => {
    const featured = products.filter((p) => p.is_featured)
    return (featured.length > 0 ? featured : products).slice(0, MAX_HERO_FEATURED)
  }, [products])

  const licensedProducts = useMemo(
    () => products.filter((p) => Array.isArray(p.tags) && p.tags.includes('licencia')),
    [products]
  )

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'all') return products
    if (activeCategory === 'para-el') {
      return products.filter((p) => p.gender === 'hombre')
    }
    const { matchingCategoryIds } = resolveCategorySelection(categories, activeCategory)
    if (!matchingCategoryIds || matchingCategoryIds.size === 0) {
      return products.filter((p) => p.categories?.slug === activeCategory)
    }
    return products.filter(
      (p) =>
        matchingCategoryIds.has(p.category_id) ||
        matchingCategoryIds.has(p.categories?.id)
    )
  }, [activeCategory, categories, products])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PRODUCTS_PER_PAGE
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE)
  }, [filteredProducts, safePage])

  function handleSelectCategory(slug) {
    setActiveCategory(slug)
    setCurrentPage(1)
  }

  function handlePageChange(nextPage) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    if (clamped === safePage) return
    setCurrentPage(clamped)
    productsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const categoryProductImages = useMemo(() => {
    const bestByCatId = new Map()

    for (const product of products) {
      const img = getProductDisplayImage(product, getDefaultVariant(product))
      if (!img) continue

      const rootId = getRootCategoryKey(product, categoriesById)
      const score = (product.is_featured ? 2 : 0) + (!isProductOutOfStock(product) ? 1 : 0)

      const existing = bestByCatId.get(rootId)
      if (!existing || score > existing.score) {
        bestByCatId.set(rootId, { img, score })
      }
    }

    const imageMap = new Map()
    for (const cat of parentCategories) {
      const match = bestByCatId.get(cat.id)
      if (match) {
        imageMap.set(cat.id, match.img)
        continue
      }
      if (cat.slug === 'para-el') {
        const paraElProduct = products.find(
          (p) => p.gender === 'hombre' && getProductDisplayImage(p, getDefaultVariant(p))
        )
        if (paraElProduct) {
          imageMap.set(cat.id, getProductDisplayImage(paraElProduct, getDefaultVariant(paraElProduct)))
        }
      }
    }

    return imageMap
  }, [categoriesById, parentCategories, products])

  const getHeroStep = useCallback((el) => {
    const firstCard = el.firstElementChild
    const style = window.getComputedStyle(el)
    const gap = parseFloat(style.columnGap || style.gap || '16') || 16
    return (firstCard ? firstCard.getBoundingClientRect().width : el.clientWidth) + gap
  }, [])

  const scrollHeroToIndex = useCallback(
    (index) => {
      const el = heroTrackRef.current
      if (!el) return
      const step = getHeroStep(el)
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      const targetLeft = Math.min(maxScroll, Math.max(0, index * step))
      el.scrollTo({ left: targetLeft, behavior: 'smooth' })
      setHeroActiveIndex(index)
    },
    [getHeroStep]
  )

  const scrollHeroBy = useCallback(
    (direction) => {
      const el = heroTrackRef.current
      if (!el) return
      const step = getHeroStep(el)
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      if (maxScroll <= 4) return

      if (direction > 0) {
        if (el.scrollLeft >= maxScroll - 8) {
          el.scrollTo({ left: 0, behavior: 'smooth' })
          setHeroActiveIndex(0)
        } else {
          const nextIndex = Math.floor((el.scrollLeft + 8) / step) + 1
          el.scrollTo({ left: Math.min(maxScroll, nextIndex * step), behavior: 'smooth' })
          setHeroActiveIndex(Math.min(featuredProducts.length - 1, nextIndex))
        }
      } else {
        if (el.scrollLeft <= 8) {
          el.scrollTo({ left: maxScroll, behavior: 'smooth' })
          setHeroActiveIndex(Math.max(0, featuredProducts.length - 1))
        } else {
          const prevIndex = Math.ceil((el.scrollLeft - 8) / step) - 1
          el.scrollTo({ left: Math.max(0, prevIndex * step), behavior: 'smooth' })
          setHeroActiveIndex(Math.max(0, prevIndex))
        }
      }
    },
    [getHeroStep, featuredProducts.length]
  )

  const handleHeroTrackScroll = useCallback(() => {
    const el = heroTrackRef.current
    if (!el) return
    const step = getHeroStep(el)
    if (step <= 0) return
    const idx = Math.round(el.scrollLeft / step)
    const clamped = Math.min(Math.max(0, idx), Math.max(0, featuredProducts.length - 1))
    setHeroActiveIndex(clamped)
  }, [getHeroStep, featuredProducts.length])

  useEffect(() => {
    const checkOverflow = () => {
      const el = heroTrackRef.current
      if (!el) {
        setHeroHasOverflow(false)
        return
      }
      setHeroHasOverflow(el.scrollWidth > el.clientWidth + 4)
    }

    const frame = window.requestAnimationFrame(checkOverflow)
    window.addEventListener('resize', checkOverflow)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', checkOverflow)
    }
  }, [featuredProducts.length, loading])

  useEffect(() => {
    if (loading || !heroHasOverflow || heroAutoPaused) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const timer = window.setInterval(() => {
      scrollHeroBy(1)
    }, 4000)

    return () => window.clearInterval(timer)
  }, [heroAutoPaused, heroHasOverflow, heroNavTick, loading, scrollHeroBy])

  return (
    <div className="flex flex-col">
      {/* 1. HERO: "Ofertas del día" — value proposition + tabbed product row */}
      <section className="relative overflow-hidden bg-night-bg border-b border-night-border">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'var(--hero-glow)' }}
        />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-14 lg:pt-16 pb-7 sm:pb-10">
          {/* Headline row */}
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 sm:gap-6">
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-night-heading tracking-tight leading-[1.06] text-balance">
                Capitana - Accesorios y regalos
              </h1>
              <p className="mt-2 sm:mt-4 font-display text-base sm:text-xl lg:text-2xl font-bold text-night-muted tracking-tight text-balance">
                Más por menos, aquí en Cajamarca.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/catalogo"
                className="inline-flex items-center justify-center gap-2.5 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 sm:px-7 min-h-[48px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider active:scale-[0.98] transition-all shadow-[0_12px_28px_-10px_rgba(157,78,221,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-accent focus-visible:ring-offset-2 focus-visible:ring-offset-night-bg"
              >
                <span>Ver catálogo</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href={buildQuickContactWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-night-surface/90 border border-night-accent/45 text-night-accent px-6 min-h-[48px] font-display text-xs sm:text-sm font-bold uppercase tracking-wider hover:border-night-orchid hover:bg-night-pill hover:text-night-on-pill active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-accent focus-visible:ring-offset-2 focus-visible:ring-offset-night-bg"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Escríbenos</span>
              </a>
            </div>
          </div>

          {/* Featured Header + Carousel Controls */}
          <div className="mt-6 sm:mt-10 flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-night-tab-bg text-night-tab-text px-4 min-h-[40px] font-display text-[13px] sm:text-sm font-bold shadow-sm">
              <Flame className="w-4 h-4" aria-hidden="true" />
              <span>Destacados</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              {!loading && heroHasOverflow && (
                <div className="flex items-center gap-1.5" aria-label="Navegar productos destacados">
                  <button
                    type="button"
                    onClick={() => {
                      scrollHeroBy(-1)
                      setHeroNavTick((t) => t + 1)
                    }}
                    aria-label="Ver producto anterior"
                    className="w-9 h-9 rounded-full bg-night-surface border border-night-border text-night-text hover:border-night-orchid hover:text-night-accent active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-accent focus-visible:ring-offset-2 focus-visible:ring-offset-night-bg"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      scrollHeroBy(1)
                      setHeroNavTick((t) => t + 1)
                    }}
                    aria-label="Ver siguiente producto"
                    className="w-9 h-9 rounded-full bg-night-surface border border-night-border text-night-text hover:border-night-orchid hover:text-night-accent active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-accent focus-visible:ring-offset-2 focus-visible:ring-offset-night-bg"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              <Link
                to="/catalogo"
                className="inline-flex items-center gap-1 shrink-0 font-display text-xs font-bold uppercase tracking-wider text-night-accent hover:text-capitana-lilac pl-1"
              >
                <span>Ver todo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Product row */}
          <div className="mt-4 sm:mt-5">
            {loading ? (
              <div className="flex gap-4 overflow-hidden" aria-hidden="true">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="w-full sm:w-[calc((100%-1rem)/2)] md:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] shrink-0"
                  >
                    <div className="max-w-[310px] mx-auto sm:max-w-none aspect-[3/4] rounded-2xl bg-night-surface/70 border border-night-border animate-pulse" />
                  </div>
                ))}
              </div>
            ) : featuredProducts.length > 0 ? (
              <div
                ref={heroTrackRef}
                onScroll={handleHeroTrackScroll}
                onMouseEnter={() => setHeroAutoPaused(true)}
                onMouseLeave={() => setHeroAutoPaused(false)}
                onFocus={() => setHeroAutoPaused(true)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setHeroAutoPaused(false)
                  }
                }}
                onTouchStart={() => setHeroAutoPaused(true)}
                onTouchEnd={() => {
                  setHeroAutoPaused(false)
                  setHeroNavTick((t) => t + 1)
                }}
                className="animate-hero-row flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar -my-1 py-1"
              >
                {featuredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-full sm:w-[calc((100%-1rem)/2)] md:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] shrink-0 snap-center sm:snap-start snap-always"
                  >
                    <div className="h-full max-w-[310px] mx-auto sm:max-w-none">
                      <ProductCard product={product} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-night-muted">
                Pronto tendremos productos aquí.{' '}
                <Link to="/catalogo" className="font-bold text-night-accent underline underline-offset-4">
                  Mira el catálogo completo
                </Link>
              </p>
            )}

            {/* Mobile carousel controls + Ver todo */}
            <div className="sm:hidden mt-3.5 flex items-center justify-between gap-2">
              <Link
                to="/catalogo"
                className="inline-flex items-center gap-1 shrink-0 font-display text-xs font-bold uppercase tracking-wider text-night-accent"
              >
                <span>Ver todo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>

              {!loading && featuredProducts.length > 1 && (
                <div className="flex items-center gap-1.5" aria-label="Indicador de producto">
                  {featuredProducts.map((product, idx) => {
                    const isCurrent = idx === heroActiveIndex
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          scrollHeroToIndex(idx)
                          setHeroNavTick((t) => t + 1)
                        }}
                        aria-label={`Ver producto ${idx + 1} de ${featuredProducts.length}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          isCurrent
                            ? 'w-5 bg-night-orchid'
                            : 'w-2 bg-night-border-strong hover:bg-night-accent/60'
                        }`}
                      />
                    )
                  })}
                </div>
              )}

              {!loading && heroHasOverflow && (
                <div className="flex items-center gap-1.5 shrink-0" aria-label="Navegar productos destacados">
                  <button
                    type="button"
                    onClick={() => {
                      scrollHeroBy(-1)
                      setHeroNavTick((t) => t + 1)
                    }}
                    aria-label="Ver producto anterior"
                    className="w-9 h-9 rounded-full bg-night-surface border border-night-border text-night-text active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      scrollHeroBy(1)
                      setHeroNavTick((t) => t + 1)
                    }}
                    aria-label="Ver siguiente producto"
                    className="w-9 h-9 rounded-full bg-night-surface border border-night-border text-night-text active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Trust strip */}
          <ul className="mt-8 pt-6 border-t border-night-border/80 flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-x-8 text-sm text-night-text">
            {HERO_TRUST_ITEMS.map(({ Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-night-pill border border-night-border-strong text-night-on-pill flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="font-medium">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2. CIRCULAR VISUAL CATEGORY BAR (Only Top-Level Parent Departments) */}
      <section
        aria-label="Categorías destacadas"
        className="py-6 sm:py-10 border-b border-night-border bg-night-bg"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <div>
              <h2 className="font-display text-base sm:text-xl font-bold text-night-text">
                Explora por Categoría
              </h2>
              <p className="hidden sm:block text-xs text-night-muted mt-0.5">
                Encuentra maquillaje, accesorios, termos y detalles organizados por categoría.
              </p>
            </div>
            <Link
              to="/catalogo"
              className="font-display text-xs font-bold uppercase tracking-wider text-night-accent hover:text-capitana-lilac inline-flex items-center gap-1 shrink-0"
            >
              <span>Ver todo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-4 lg:gap-6">
            {parentCategories.slice(0, 6).map((cat) => {
              const img =
                categoryProductImages.get(cat.id) ||
                cat.image_url ||
                CATEGORY_FALLBACK_IMAGES[cat.slug]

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
                  <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full p-1 bg-night-surface border border-night-border-strong group-hover:border-night-orchid group-hover:-translate-y-0.5 transition-all overflow-hidden">
                    {img && !failedCatImgs.has(img) ? (
                      <img
                        src={img}
                        alt={cat.name}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedCatImgs((prev) => new Set([...prev, img]))
                        }
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-night-pill flex items-center justify-center text-night-on-pill">
                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <span className="font-display text-[11px] sm:text-xs font-bold text-night-text group-hover:text-night-accent transition-colors leading-tight text-balance">
                    {cat.name}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. ALL PRODUCTS PAGINATED GRID */}
      <section
        id="productos"
        ref={productsSectionRef}
        className="py-12 lg:py-16 bg-night-bg scroll-mt-20"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-night-text">
                  Nuestros Productos
                </h2>
                {!loading && !loadError && (
                  <span className="text-xs font-medium text-night-muted tabular-nums">
                    ({filteredProducts.length}{' '}
                    {filteredProducts.length === 1 ? 'producto' : 'productos'})
                  </span>
                )}
              </div>
              {import.meta.env.DEV && isMockData && (
                <p className="text-xs text-night-muted mt-1">
                  Mostrando productos de muestra (modo desarrollo).
                </p>
              )}
            </div>

            <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 py-0.5">
              <button
                type="button"
                onClick={() => handleSelectCategory('all')}
                className={`rounded-full px-4 min-h-[36px] py-1.5 font-display text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeCategory === 'all'
                    ? 'bg-night-tab-bg text-night-tab-text'
                    : 'bg-night-surface text-night-muted border border-night-border hover:border-night-orchid hover:text-night-text'
                }`}
              >
                Todos
              </button>
              {parentCategories.slice(0, 6).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.slug)}
                  className={`rounded-full px-4 min-h-[36px] py-1.5 font-display text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeCategory === cat.slug
                      ? 'bg-night-tab-bg text-night-tab-text'
                      : 'bg-night-surface text-night-muted border border-night-border hover:border-night-orchid hover:text-night-text'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-xl sm:rounded-2xl bg-night-surface border border-night-border p-3 sm:p-4 animate-pulse h-64 sm:h-96"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-3xl bg-night-surface border border-night-border p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-base font-bold text-night-text">
                No pudimos cargar los productos en este momento.
              </p>
              <p className="text-sm text-night-muted">
                Revisa tu conexión e inténtalo nuevamente.
              </p>
              <button
                type="button"
                onClick={() => loadHomeData({ forceRefresh: true })}
                className="mt-1 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 min-h-[44px] py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : paginatedProducts.length === 0 ? (
            <div className="rounded-3xl bg-night-surface border border-night-border p-10 text-center">
              <p className="font-display text-base font-bold text-night-text">
                No hay productos en este departamento todavía.
              </p>
              <Link
                to="/catalogo"
                className="inline-flex items-center gap-2 mt-4 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors"
              >
                <span>Ver todo el catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
                {paginatedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Paginación de productos"
                  className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3"
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => handlePageChange(safePage - 1)}
                      aria-label="Página anterior"
                      className="inline-flex items-center justify-center gap-1 rounded-full bg-night-surface border border-night-border-strong text-night-text hover:border-night-orchid hover:text-night-accent disabled:opacity-40 disabled:cursor-not-allowed px-3.5 min-h-[40px] font-display text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Anterior</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {getVisiblePageNumbers(safePage, totalPages).map((entry, idx) =>
                        entry === '…' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            aria-hidden="true"
                            className="w-8 text-center text-xs font-bold text-night-muted"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={entry}
                            type="button"
                            onClick={() => handlePageChange(entry)}
                            aria-label={`Ir a la página ${entry}`}
                            aria-current={entry === safePage ? 'page' : undefined}
                            className={`min-w-[40px] h-10 px-2 rounded-full font-display text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                              entry === safePage
                                ? 'bg-night-orchid text-white shadow-sm'
                                : 'bg-night-surface border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
                            }`}
                          >
                            {entry}
                          </button>
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => handlePageChange(safePage + 1)}
                      aria-label="Página siguiente"
                      className="inline-flex items-center justify-center gap-1 rounded-full bg-night-surface border border-night-border-strong text-night-text hover:border-night-orchid hover:text-night-accent disabled:opacity-40 disabled:cursor-not-allowed px-3.5 min-h-[40px] font-display text-xs font-bold transition-colors cursor-pointer"
                    >
                      <span className="hidden sm:inline">Siguiente</span>
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <span className="text-xs text-night-muted tabular-nums sm:ml-2">
                    Página {safePage} de {totalPages}
                  </span>
                </nav>
              )}
            </>
          )}

          <div className="mt-10 text-center">
            <Link
              to="/catalogo"
              className="inline-flex items-center gap-2 rounded-full border border-night-accent/55 bg-night-surface text-night-accent px-7 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-night-orchid hover:border-night-orchid hover:text-white transition-colors"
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
          className="py-12 lg:py-16 bg-night-bg-alt border-t border-night-border"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full night-badge-amber bg-amber-400/15 border border-amber-300/35 text-amber-200 px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider mb-2">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Colección Oficial</span>
                </span>
                <h2
                  id="con-licencia-heading"
                  className="font-display text-2xl lg:text-3xl font-extrabold text-night-text"
                >
                  Con Licencia
                </h2>
                <p className="text-sm text-night-muted mt-1">
                  Accesorios, tazas y detalles seleccionados de tus personajes favoritos.
                </p>
              </div>

              <Link
                to="/catalogo?coleccion=licencia"
                className="inline-flex items-center gap-2 rounded-full bg-night-surface border border-night-border-strong text-night-accent px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:border-night-orchid hover:bg-night-pill hover:text-night-on-pill transition-colors w-fit shrink-0"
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
      <section className="py-10 lg:py-14 bg-night-bg-alt border-t border-night-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          {/* 3-Step Buying Guide */}
          <div className="rounded-3xl bg-night-surface border border-night-border p-5 sm:p-7">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-night-text mb-4">
              Cómo comprar en Capitana
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {HOW_TO_BUY_STEPS.map(({ Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-night-pill border border-night-border-strong text-night-on-pill flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-night-text">{title}</h3>
                    <p className="text-xs sm:text-sm text-night-muted mt-0.5 leading-relaxed">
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
              <h2 className="font-display text-2xl lg:text-3xl font-extrabold text-night-text">
                Visítanos en Tienda Presencial
              </h2>
              <p className="text-sm sm:text-base text-night-muted max-w-2xl">
                Ven a conocer tonos, texturas y novedades en persona o recoge tu pedido coordinado
                por WhatsApp sin costo adicional en{' '}
                <strong className="text-night-text">{STORE_INFO.address}</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={STORE_INFO.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-night-surface border border-night-border-strong text-night-text px-5 min-h-[46px] py-3 font-display text-xs font-bold uppercase tracking-wider hover:border-night-orchid hover:text-night-accent transition-colors"
              >
                <MapPin className="w-4 h-4 text-night-accent" aria-hidden="true" />
                <span>Cómo llegar</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <a
                href={buildQuickContactWhatsAppUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 min-h-[46px] py-3 font-display text-xs font-bold uppercase tracking-wider shadow-[0_10px_24px_-10px_rgba(157,78,221,0.65)] transition-colors"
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
