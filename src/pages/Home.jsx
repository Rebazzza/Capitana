import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  User,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  isProductOutOfStock,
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

const HERO_TABS = [
  { id: 'mas-pedido', label: 'Lo más pedido', Icon: Flame, to: '/catalogo' },
  { id: 'menos-30', label: 'Menos de S/ 30', Icon: Tag, to: '/catalogo?maxPrecio=30' },
  { id: 'regalo', label: 'Para regalar', Icon: Gift, to: '/catalogo?coleccion=regalo' },
  { id: 'para-el', label: 'Para Él', Icon: User, to: '/catalogo?genero=hombre' },
]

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

function pickOnePerCategory(list, categoriesById) {
  if (!Array.isArray(list) || list.length === 0) return []

  const bestByCategory = new Map()
  const orderedKeys = []

  for (const product of list) {
    const key = getRootCategoryKey(product, categoriesById)
    if (!bestByCategory.has(key)) {
      orderedKeys.push(key)
      bestByCategory.set(key, product)
      continue
    }

    const current = bestByCategory.get(key)
    if (isProductOutOfStock(current) && !isProductOutOfStock(product)) {
      bestByCategory.set(key, product)
    }
  }

  return orderedKeys.map((key) => bestByCategory.get(key))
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
  const [heroTabId, setHeroTabId] = useState('mas-pedido')
  const [heroHasOverflow, setHeroHasOverflow] = useState(false)
  const [heroAutoPaused, setHeroAutoPaused] = useState(false)
  const [heroNavTick, setHeroNavTick] = useState(0)
  const [heroActiveIndex, setHeroActiveIndex] = useState(0)
  const heroTrackRef = useRef(null)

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

  // "Ofertas del día" hero: each tab shows one product per distinct category
  const heroTabsWithProducts = useMemo(() => {
    const minPrice = (p) => Number(getProductPriceSummary(p).min)
    const byTab = {
      'mas-pedido': displaySource,
      'menos-30': products
        .filter((p) => {
          const price = minPrice(p)
          return Number.isFinite(price) && price > 0 && price <= 30
        })
        .sort((a, b) => minPrice(a) - minPrice(b)),
      regalo: products.filter((p) => Array.isArray(p.tags) && p.tags.includes('regalo')),
      'para-el': products.filter((p) => p.gender === 'hombre'),
    }
    return HERO_TABS.map((tab) => ({
      ...tab,
      items: pickOnePerCategory(byTab[tab.id] || [], categoriesById),
    }))
  }, [categoriesById, displaySource, products])

  const visibleHeroTabs = useMemo(() => {
    const withItems = heroTabsWithProducts.filter((t) => t.items.length > 0)
    return withItems.length > 0 ? withItems : heroTabsWithProducts.slice(0, 1)
  }, [heroTabsWithProducts])

  const activeHeroTab =
    visibleHeroTabs.find((t) => t.id === heroTabId) || visibleHeroTabs[0]
  const heroTabProducts = activeHeroTab.items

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
          setHeroActiveIndex(Math.min(heroTabProducts.length - 1, nextIndex))
        }
      } else {
        if (el.scrollLeft <= 8) {
          el.scrollTo({ left: maxScroll, behavior: 'smooth' })
          setHeroActiveIndex(Math.max(0, heroTabProducts.length - 1))
        } else {
          const prevIndex = Math.ceil((el.scrollLeft - 8) / step) - 1
          el.scrollTo({ left: Math.max(0, prevIndex * step), behavior: 'smooth' })
          setHeroActiveIndex(Math.max(0, prevIndex))
        }
      }
    },
    [getHeroStep, heroTabProducts.length]
  )

  const handleHeroTrackScroll = useCallback(() => {
    const el = heroTrackRef.current
    if (!el) return
    const step = getHeroStep(el)
    if (step <= 0) return
    const idx = Math.round(el.scrollLeft / step)
    const clamped = Math.min(Math.max(0, idx), Math.max(0, heroTabProducts.length - 1))
    setHeroActiveIndex(clamped)
  }, [getHeroStep, heroTabProducts.length])

  const selectHeroTab = useCallback((nextTabId) => {
    setHeroTabId(nextTabId)
    setHeroActiveIndex(0)
  }, [])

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
  }, [activeHeroTab.id, heroTabProducts.length, loading])

  useEffect(() => {
    if (loading || !heroHasOverflow || heroAutoPaused) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const timer = window.setInterval(() => {
      scrollHeroBy(1)
    }, 4000)

    return () => window.clearInterval(timer)
  }, [activeHeroTab.id, heroAutoPaused, heroHasOverflow, heroNavTick, loading, scrollHeroBy])

  return (
    <div className="flex flex-col">
      {/* 1. HERO: "Ofertas del día" — value proposition + tabbed product row */}
      <section className="relative overflow-hidden bg-capitana-surface border-b border-outline-variant">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(229,212,247,0.9)_0%,rgba(245,238,252,0.4)_45%,transparent_75%)]"
        />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-14 lg:pt-16 pb-7 sm:pb-10">
          {/* Headline row */}
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 sm:gap-6">
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-capitana-purple tracking-tight leading-[1.06] text-balance">
                Capitana - Accesorios y regalos
              </h1>
              <p className="mt-2 sm:mt-4 font-display text-base sm:text-xl lg:text-2xl font-bold text-capitana-navy tracking-tight text-balance">
                Más por menos, aquí en Cajamarca.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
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
          </div>

          {/* Tabs */}
          <div className="mt-6 sm:mt-10 flex items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Ofertas destacadas"
              className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0"
            >
              {visibleHeroTabs.map((tab, i) => {
                const isActive = tab.id === activeHeroTab.id
                return (
                  <button
                    key={tab.id}
                    id={`hero-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="hero-tabpanel"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => selectHeroTab(tab.id)}
                    onKeyDown={(e) => {
                      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                      e.preventDefault()
                      const step = e.key === 'ArrowRight' ? 1 : -1
                      const next =
                        visibleHeroTabs[(i + step + visibleHeroTabs.length) % visibleHeroTabs.length]
                      selectHeroTab(next.id)
                      document.getElementById(`hero-tab-${next.id}`)?.focus()
                    }}
                    className={`inline-flex items-center gap-2 shrink-0 rounded-full px-4 min-h-[42px] font-display text-[13px] sm:text-sm font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple focus-visible:ring-offset-2 ${
                      isActive
                        ? 'bg-capitana-navy text-white'
                        : 'bg-white border border-outline-variant text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple'
                    }`}
                  >
                    <tab.Icon className="w-4 h-4" aria-hidden="true" />
                    {tab.label}
                  </button>
                )
              })}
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
                    className="w-9 h-9 rounded-full bg-white border border-outline-variant text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple focus-visible:ring-offset-2"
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
                    className="w-9 h-9 rounded-full bg-white border border-outline-variant text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple focus-visible:ring-offset-2"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              <Link
                to={activeHeroTab.to}
                className="inline-flex items-center gap-1 shrink-0 font-display text-xs font-bold uppercase tracking-wider text-capitana-purple hover:text-secondary-purple pl-1"
              >
                <span>Ver todo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Product row */}
          <div
            id="hero-tabpanel"
            role="tabpanel"
            aria-labelledby={`hero-tab-${activeHeroTab.id}`}
            className="mt-4 sm:mt-5"
          >
            {loading ? (
              <div className="flex gap-4 overflow-hidden" aria-hidden="true">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="w-full sm:w-[calc((100%-1rem)/2)] md:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] shrink-0"
                  >
                    <div className="max-w-[310px] mx-auto sm:max-w-none aspect-[3/4] rounded-2xl bg-white/70 border border-outline-variant/60 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : heroTabProducts.length > 0 ? (
              <div
                key={activeHeroTab.id}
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
                {heroTabProducts.map((product) => (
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
              <p className="py-10 text-center text-sm text-on-surface-variant">
                Pronto tendremos productos aquí.{' '}
                <Link to="/catalogo" className="font-bold text-capitana-purple underline underline-offset-4">
                  Mira el catálogo completo
                </Link>
              </p>
            )}

            {/* Mobile carousel controls + Ver todo */}
            <div className="sm:hidden mt-3.5 flex items-center justify-between gap-2">
              <Link
                to={activeHeroTab.to}
                className="inline-flex items-center gap-1 shrink-0 font-display text-xs font-bold uppercase tracking-wider text-capitana-purple"
              >
                <span>Ver todo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>

              {!loading && heroTabProducts.length > 1 && (
                <div className="flex items-center gap-1.5" aria-label="Indicador de producto">
                  {heroTabProducts.map((product, idx) => {
                    const isCurrent = idx === heroActiveIndex
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          scrollHeroToIndex(idx)
                          setHeroNavTick((t) => t + 1)
                        }}
                        aria-label={`Ver producto ${idx + 1} de ${heroTabProducts.length}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          isCurrent
                            ? 'w-5 bg-capitana-purple'
                            : 'w-2 bg-outline-variant hover:bg-capitana-purple/50'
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
                    className="w-9 h-9 rounded-full bg-white border border-outline-variant text-capitana-navy active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer"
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
                    className="w-9 h-9 rounded-full bg-white border border-outline-variant text-capitana-navy active:scale-95 transition-all inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Trust strip */}
          <ul className="mt-8 pt-6 border-t border-outline-variant/80 flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-x-8 text-sm text-capitana-navy">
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
      </section>

      {/* 2. CIRCULAR VISUAL CATEGORY BAR (Only Top-Level Parent Departments) */}
      <section
        aria-label="Categorías destacadas"
        className="py-6 sm:py-10 border-b border-outline-variant bg-capitana-surface"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <div>
              <h2 className="font-display text-base sm:text-xl font-bold text-capitana-navy">
                Explora por Categoría
              </h2>
              <p className="hidden sm:block text-xs text-on-surface-variant mt-0.5">
                Encuentra maquillaje, accesorios, termos y detalles organizados por categoría.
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
                  <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full p-1 bg-capitana-lilac border border-outline-variant group-hover:border-capitana-purple group-hover:-translate-y-0.5 transition-all overflow-hidden">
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
