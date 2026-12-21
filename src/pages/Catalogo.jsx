import {
  LayoutGrid,
  List,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ProductCard } from '../components/ui/ProductCard'
import { COLLECTION_TAGS, GENDER_LABELS, STORE_INFO } from '../config/storeInfo'
import {
  fetchCategories,
  fetchPublicProducts,
  getProductPriceSummary,
  resolveCategorySelection,
} from '../lib/catalogService'
import { buildQuickContactWhatsAppUrl, formatSoles } from '../utils/whatsapp'

const SORT_OPTIONS = [
  { value: 'featured', label: 'Destacados' },
  { value: 'price-asc', label: 'Menor precio (S/)' },
  { value: 'price-desc', label: 'Mayor precio (S/)' },
  { value: 'discount', label: 'Mayor ahorro' },
]

export function Catalogo() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const selectedCategory = searchParams.get('categoria') || ''
  const selectedGender = searchParams.get('genero') || ''
  const selectedCollection = searchParams.get('coleccion') || ''
  const searchQuery = searchParams.get('q') || ''
  const maxPriceParam = searchParams.get('maxPrecio')
  const parsedMaxPrice = Number(maxPriceParam)
  const maxPriceOverride =
    maxPriceParam && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0
      ? parsedMaxPrice
      : null
  const sortParam = searchParams.get('orden')
  const sortBy = SORT_OPTIONS.some((opt) => opt.value === sortParam) ? sortParam : 'featured'

  const [mobileView, setMobileView] = useState('grid')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const filterSheetRef = useRef(null)
  const filterCloseBtnRef = useRef(null)
  const filterPrevFocusRef = useRef(null)

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }

  function handleSortChange(nextSort) {
    updateParam('orden', nextSort === 'featured' ? '' : nextSort)
  }

  function handleMaxPriceChange(value, ceiling) {
    if (value === null || value >= ceiling) {
      updateParam('maxPrecio', '')
    } else {
      updateParam('maxPrecio', String(value))
    }
  }

  async function loadCatalogData({ forceRefresh = false } = {}) {
    setLoading(true)
    setLoadError(false)
    const [cats, prodResult] = await Promise.all([
      fetchCategories({ forceRefresh }),
      fetchPublicProducts({ forceRefresh }),
    ])
    setCategories(cats)
    setProducts(prodResult.products)
    setLoadError(Boolean(prodResult.error))
    setLoading(false)
  }

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      setLoadError(false)
      const [cats, prodResult] = await Promise.all([
        fetchCategories(),
        fetchPublicProducts(),
      ])
      if (!mounted) return
      setCategories(cats)
      setProducts(prodResult.products)
      setLoadError(Boolean(prodResult.error))
      setLoading(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!mobileFiltersOpen) return
    filterPrevFocusRef.current = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    filterCloseBtnRef.current?.focus()

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setMobileFiltersOpen(false)
        return
      }
      if (e.key === 'Tab' && filterSheetRef.current) {
        const focusables = filterSheetRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
      if (filterPrevFocusRef.current instanceof HTMLElement) {
        filterPrevFocusRef.current.focus()
      }
    }
  }, [mobileFiltersOpen])

  const categorySelection = useMemo(
    () => resolveCategorySelection(categories, selectedCategory),
    [categories, selectedCategory]
  )

  const {
    parents: parentCategories,
    activeParent,
    activeSubcategory,
    activeSubcategories,
    matchingCategoryIds,
  } = categorySelection

  const priceCeiling = useMemo(() => {
    if (products.length === 0) return 300
    const highest = Math.max(
      ...products.map((p) => getProductPriceSummary(p).max),
      150
    )
    return Math.ceil(highest / 10) * 10
  }, [products])

  const maxPrice =
    maxPriceOverride === null ? priceCeiling : Math.min(maxPriceOverride, priceCeiling)

  const secondaryFilterCount =
    Number(Boolean(selectedGender)) +
    Number(Boolean(selectedCollection)) +
    Number(maxPriceOverride !== null && maxPriceOverride < priceCeiling) +
    Number(sortBy !== 'featured')

  const hasActiveFilters = Boolean(
    selectedCategory ||
      selectedGender ||
      selectedCollection ||
      searchQuery ||
      maxPriceOverride !== null
  )

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    const list = products.filter((product) => {
      if (selectedCategory) {
        if (matchingCategoryIds && matchingCategoryIds.size > 0) {
          const matchesId =
            matchingCategoryIds.has(product.category_id) ||
            matchingCategoryIds.has(product.categories?.id)
          if (!matchesId) return false
        } else if (product.categories?.slug !== selectedCategory) {
          return false
        }
      }
      if (selectedGender && product.gender !== selectedGender) {
        return false
      }
      if (selectedCollection) {
        const productTags = Array.isArray(product.tags) ? product.tags : []
        if (!productTags.includes(selectedCollection)) {
          return false
        }
      }
      const { min } = getProductPriceSummary(product)
      if (min > maxPrice) {
        return false
      }
      if (q) {
        const inName = product.name?.toLowerCase().includes(q)
        const inDesc = product.description?.toLowerCase().includes(q)
        const inCat = product.categories?.name?.toLowerCase().includes(q)
        const inVariant = (product.product_variants || []).some((v) =>
          v.name?.toLowerCase().includes(q)
        )
        if (!inName && !inDesc && !inCat && !inVariant) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const priceA = getProductPriceSummary(a).min
      const priceB = getProductPriceSummary(b).min
      if (sortBy === 'price-asc') return priceA - priceB
      if (sortBy === 'price-desc') return priceB - priceA
      if (sortBy === 'discount') {
        const discA = a.original_price ? a.original_price - priceA : 0
        const discB = b.original_price ? b.original_price - priceB : 0
        return discB - discA
      }
      return Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))
    })
  }, [
    products,
    selectedCategory,
    matchingCategoryIds,
    selectedGender,
    selectedCollection,
    searchQuery,
    maxPrice,
    sortBy,
  ])

  function resetFilters() {
    setSearchParams({})
  }

  const activeCollectionObj = COLLECTION_TAGS.find((t) => t.slug === selectedCollection)
  const catalogHeading =
    activeSubcategory?.name ||
    activeParent?.name ||
    activeCollectionObj?.label ||
    (selectedGender ? `Detalles ${GENDER_LABELS[selectedGender] || ''}` : 'Catálogo Capitana')

  const activeSortLabel = SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label || 'Destacados'

  return (
    <div className="flex flex-col">
      {/* 1. COMPACT MOBILE / BENTO DESKTOP CATALOG HEADER */}
      <section className="py-2.5 sm:py-5 lg:py-7 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 items-stretch">
          {/* Left 8 Cols: Compact row on mobile, Pastel Lilac Bento on sm+ */}
          <div className="lg:col-span-8 rounded-2xl sm:rounded-3xl bg-transparent sm:bg-capitana-lilac sm:border sm:border-outline-variant p-0.5 sm:p-6 lg:p-8 flex flex-col justify-between gap-2 sm:gap-5">
            <div>
              <nav aria-label="Ruta de navegación" className="mb-1 sm:mb-2">
                <ol className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-on-surface-variant">
                  <li>
                    <Link to="/" className="hover:text-capitana-purple transition-colors">
                      Inicio
                    </Link>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li>
                    <button
                      type="button"
                      onClick={() => updateParam('categoria', '')}
                      className={`hover:text-capitana-purple transition-colors cursor-pointer ${
                        !activeParent ? 'text-capitana-purple font-semibold' : ''
                      }`}
                    >
                      Catálogo
                    </button>
                  </li>
                  {activeParent && (
                    <>
                      <li aria-hidden="true">/</li>
                      <li>
                        <button
                          type="button"
                          onClick={() => updateParam('categoria', activeParent.slug)}
                          className={`hover:text-capitana-purple transition-colors cursor-pointer ${
                            !activeSubcategory ? 'text-capitana-purple font-semibold' : ''
                          }`}
                        >
                          {activeParent.name}
                        </button>
                      </li>
                    </>
                  )}
                  {activeSubcategory && (
                    <>
                      <li aria-hidden="true">/</li>
                      <li className="text-capitana-purple font-semibold" aria-current="page">
                        {activeSubcategory.name}
                      </li>
                    </>
                  )}
                </ol>
              </nav>

              <div className="flex items-baseline justify-between gap-2">
                <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-extrabold text-capitana-navy tracking-tight text-balance">
                  {catalogHeading}
                </h1>
                <span className="lg:hidden shrink-0 rounded-full bg-white border border-outline-variant px-2.5 py-1 font-display text-[11px] font-bold text-capitana-navy tabular-nums">
                  {filteredProducts.length}{' '}
                  {filteredProducts.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <p className="hidden sm:block text-sm text-on-surface-variant mt-2 max-w-prose">
                Selecciona tonos, aromas o modelos en cada tarjeta para ver su precio exacto en
                Soles antes de agregarlo a tu bolsa.
              </p>
            </div>

            {/* Desktop Controls Row */}
            <div className="hidden lg:flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-white border border-outline-variant px-3.5 py-1.5 font-display text-xs font-bold text-capitana-navy tabular-nums">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'producto' : 'productos'}
              </span>

              <select
                value={sortBy}
                onChange={(e) => handleSortChange(e.target.value)}
                aria-label="Ordenar productos"
                className="rounded-full bg-white border border-outline px-4 py-1.5 text-xs font-medium text-capitana-navy focus-visible:outline-none focus-visible:border-capitana-purple focus-visible:ring-2 focus-visible:ring-capitana-purple/25 cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full bg-capitana-navy text-white px-3.5 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-capitana-purple transition-colors cursor-pointer"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          {/* Desktop Right 4 Cols: Royal Purple Local Logistics Bento */}
          <div className="hidden lg:flex lg:col-span-4 rounded-3xl bg-capitana-purple text-white p-6 flex-col justify-between gap-4 border border-outline-variant">
            <div>
              <span className="inline-block rounded-full bg-capitana-navy text-capitana-surface px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider">
                Boutique Cajamarca
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold mt-3 text-balance">
                Recojo Gratis y Envíos por Agencia
              </h2>
              <p className="text-xs text-inverse-primary mt-1.5 leading-relaxed">
                Recoge sin costo en {STORE_INFO.address}, pide delivery en Cajamarca o coordina tu
                envío a provincias por Shalom u otra agencia (Yape / Plin).
              </p>
            </div>
            <a
              href={buildQuickContactWhatsAppUrl()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white text-capitana-navy px-4 py-2.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-capitana-lilac transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-capitana-purple" />
              <span>Consultar por WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      {/* 2. MOBILE-FIRST SWIPEABLE CATEGORIES & FILTER BAR */}
      <section
        aria-label="Filtros de catálogo"
        className="py-3 sm:py-4 bg-surface-low border-y border-outline-variant"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 flex flex-col gap-2.5 sm:gap-3">
          {/* Level 1: Horizontal Swipeable Parent Pills (Mobile) + Search & Mobile Filter Trigger */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3">
            <div
              className="flex flex-nowrap lg:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 py-0.5"
              role="group"
              aria-label="Departamentos"
            >
              <button
                type="button"
                aria-pressed={!activeParent}
                onClick={() => updateParam('categoria', '')}
                className={`rounded-full px-3.5 sm:px-4 min-h-[38px] py-1.5 font-display text-[11px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !activeParent
                    ? 'bg-capitana-purple text-white'
                    : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                }`}
              >
                Todas
              </button>
              {parentCategories.map((cat) => {
                const isSelected = activeParent?.id === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      updateParam('categoria', isSelected && !activeSubcategory ? '' : cat.slug)
                    }
                    className={`rounded-full px-3.5 sm:px-4 min-h-[38px] py-1.5 font-display text-[11px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-capitana-purple text-white'
                        : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                    }`}
                  >
                    {cat.name}
                  </button>
                )
              })}
            </div>

            {/* Search + Mobile Filter & View Controls */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="flex items-center rounded-full bg-white border border-outline-variant px-3.5 min-h-[40px] flex-1 lg:w-64 focus-within:border-capitana-purple">
                <Search className="w-4 h-4 text-capitana-purple mr-2 shrink-0" />
                <input
                  id="catalog-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => updateParam('q', e.target.value)}
                  placeholder="Buscar producto, tono..."
                  aria-label="Buscar en el catálogo"
                  className="w-full bg-transparent text-base sm:text-xs text-capitana-navy placeholder:text-on-surface-variant focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => updateParam('q', '')}
                    aria-label="Borrar búsqueda"
                    className="p-1 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Mobile Filter Sheet Trigger (<lg) */}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                aria-label="Abrir filtros y orden"
                className={`lg:hidden inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 min-h-[40px] font-display text-[11px] font-bold uppercase tracking-wider shrink-0 transition-colors cursor-pointer ${
                  secondaryFilterCount > 0
                    ? 'bg-capitana-purple border-capitana-purple text-white'
                    : 'bg-white border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filtros</span>
                {secondaryFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-capitana-purple text-[10px] font-extrabold tabular-nums">
                    {secondaryFilterCount}
                  </span>
                )}
              </button>

              {/* Mobile View Density Toggle (<sm): 2-Col Grid vs Horizontal List */}
              <div
                className="sm:hidden inline-flex items-center rounded-full bg-white border border-outline-variant p-0.5 shrink-0"
                role="group"
                aria-label="Cambiar vista de catálogo"
              >
                <button
                  type="button"
                  onClick={() => setMobileView('grid')}
                  aria-label="Vista cuadrícula de 2 columnas"
                  aria-pressed={mobileView === 'grid'}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors cursor-pointer ${
                    mobileView === 'grid'
                      ? 'bg-capitana-purple text-white'
                      : 'text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  aria-label="Vista lista compacta"
                  aria-pressed={mobileView === 'list'}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors cursor-pointer ${
                    mobileView === 'list'
                      ? 'bg-capitana-purple text-white'
                      : 'text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Level 2: Dynamic Subcategory Pills */}
          {activeParent && activeSubcategories.length > 0 && (
            <div className="flex items-center gap-2 pt-2 border-t border-outline-variant/60 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-0.5">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple shrink-0 mr-0.5">
                {activeParent.name}:
              </span>
              <button
                type="button"
                onClick={() => updateParam('categoria', activeParent.slug)}
                className={`rounded-full px-3.5 min-h-[32px] py-1 font-display text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !activeSubcategory
                    ? 'bg-capitana-navy text-white'
                    : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                }`}
              >
                Todos
              </button>
              {activeSubcategories.map((sub) => {
                const isSubActive = activeSubcategory?.id === sub.id
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      updateParam('categoria', isSubActive ? activeParent.slug : sub.slug)
                    }
                    className={`rounded-full px-3.5 min-h-[32px] py-1 font-display text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSubActive
                        ? 'bg-capitana-navy text-white'
                        : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                    }`}
                  >
                    {sub.name}
                  </button>
                )
              })}
            </div>
          )}

          {/* Mobile Active Secondary Filter Chips (<lg) */}
          {(secondaryFilterCount > 0 || hasActiveFilters) && (
            <div className="flex lg:hidden flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant/60">
              {selectedGender && (
                <button
                  type="button"
                  onClick={() => updateParam('genero', '')}
                  className="inline-flex items-center gap-1 rounded-full bg-capitana-navy text-white px-3 min-h-[32px] py-1 font-display text-[11px] font-bold cursor-pointer"
                >
                  <span>{GENDER_LABELS[selectedGender]}</span>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {activeCollectionObj && (
                <button
                  type="button"
                  onClick={() => updateParam('coleccion', '')}
                  className="inline-flex items-center gap-1 rounded-full bg-capitana-orchid text-white px-3 min-h-[32px] py-1 font-display text-[11px] font-bold cursor-pointer"
                >
                  <span>{activeCollectionObj.label}</span>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {maxPriceOverride !== null && maxPriceOverride < priceCeiling && (
                <button
                  type="button"
                  onClick={() => handleMaxPriceChange(null, priceCeiling)}
                  className="inline-flex items-center gap-1 rounded-full bg-white border border-capitana-purple text-capitana-purple px-3 min-h-[32px] py-1 font-display text-[11px] font-bold tabular-nums cursor-pointer"
                >
                  <span>Hasta {formatSoles(maxPrice)}</span>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {sortBy !== 'featured' && (
                <button
                  type="button"
                  onClick={() => handleSortChange('featured')}
                  className="inline-flex items-center gap-1 rounded-full bg-white border border-outline-variant text-capitana-navy px-3 min-h-[32px] py-1 font-display text-[11px] font-bold cursor-pointer"
                >
                  <span>{activeSortLabel}</span>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="ml-auto font-display text-[11px] font-bold uppercase tracking-wider text-capitana-purple underline underline-offset-2 min-h-[32px] px-1 cursor-pointer"
                >
                  Limpiar todo
                </button>
              )}
            </div>
          )}

          {/* Desktop Row 3: Gender + Collections + Max Price Slider */}
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-outline-variant/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mr-1">
                Sección:
              </span>
              {Object.entries(GENDER_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateParam('genero', selectedGender === key ? '' : key)
                  }
                  className={`rounded-full px-3.5 py-1 font-display text-[11px] font-bold transition-colors cursor-pointer ${
                    selectedGender === key
                      ? 'bg-capitana-navy text-white'
                      : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  {label}
                </button>
              ))}

              <span
                className="inline-block h-4 w-px bg-outline-variant mx-1"
                aria-hidden="true"
              />

              {COLLECTION_TAGS.map((tag) => {
                const active = selectedCollection === tag.slug
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    onClick={() =>
                      updateParam('coleccion', active ? '' : tag.slug)
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-display text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-capitana-orchid text-white'
                        : 'bg-capitana-lilac/60 border border-outline-variant/80 text-capitana-purple hover:bg-capitana-lilac'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>{tag.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-navy">
                Hasta:
              </span>
              <span className="font-display text-xs font-extrabold text-capitana-purple tabular-nums">
                {formatSoles(maxPrice)}
              </span>
              <input
                type="range"
                min="10"
                max={priceCeiling}
                step="5"
                value={maxPrice}
                onChange={(e) => handleMaxPriceChange(Number(e.target.value), priceCeiling)}
                aria-label="Precio máximo"
                className="w-36 accent-capitana-purple cursor-pointer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. RESPONSIVE PRODUCT GRID (2-col mobile default, optional list on mobile, 3-col md, 4-col lg) */}
      <section className="py-4 sm:py-8 lg:py-10 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-xl sm:rounded-2xl bg-white border border-outline-variant h-64 sm:h-96 animate-pulse"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-3xl bg-white border border-outline-variant p-8 sm:p-12 text-center flex flex-col items-center gap-3">
              <Sparkles className="w-8 h-8 text-capitana-purple" aria-hidden="true" />
              <p className="font-display text-base font-bold text-capitana-navy">
                No pudimos cargar el catálogo en este momento
              </p>
              <p className="text-sm text-on-surface-variant">
                Verifica tu conexión a internet e inténtalo de nuevo.
              </p>
              <button
                type="button"
                onClick={() => loadCatalogData({ forceRefresh: true })}
                className="mt-2 rounded-full bg-capitana-purple text-white px-6 min-h-[44px] py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl bg-white border border-outline-variant p-8 sm:p-12 text-center flex flex-col items-center gap-3">
              <Sparkles className="w-8 h-8 text-capitana-purple" />
              <p className="font-display text-base font-bold text-capitana-navy">
                No encontramos productos con esos filtros
              </p>
              <p className="text-sm text-on-surface-variant">
                Prueba limpiando los filtros o buscando con otra palabra.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 rounded-full bg-capitana-purple text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple cursor-pointer"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div
              className={`grid gap-2.5 sm:gap-4 lg:gap-5 ${
                mobileView === 'list'
                  ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
                  : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
              }`}
            >
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  mobileLayout={mobileView}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. MOBILE BOTTOM SHEET FOR FILTERS & SORT (<lg) */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros y orden del catálogo"
        >
          {/* Backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setMobileFiltersOpen(false)}
            className="absolute inset-0 bg-capitana-navy/50 backdrop-blur-[2px]"
          />

          {/* Sheet Panel */}
          <div
            ref={filterSheetRef}
            className="relative bg-capitana-surface rounded-t-3xl border-t border-outline-variant shadow-2xl max-h-[85dvh] flex flex-col animate-sheet-up"
          >
            {/* Header */}
            <div className="flex items-center justify-between py-3.5 px-4 border-b border-outline-variant">
              <h2 className="font-display text-base font-extrabold text-capitana-navy">
                Filtros y Orden
              </h2>
              <button
                ref={filterCloseBtnRef}
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Cerrar filtros"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-low text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Filter Sections */}
            <div className="overflow-y-auto px-4 py-4 flex flex-col gap-5">
              {/* Sort */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2.5">
                  Ordenar por
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSortChange(opt.value)}
                      className={`rounded-xl px-3 min-h-[42px] py-2 font-display text-xs font-bold text-left transition-colors cursor-pointer ${
                        sortBy === opt.value
                          ? 'bg-capitana-purple text-white'
                          : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gender */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2.5">
                  Sección
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(GENDER_LABELS).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updateParam('genero', selectedGender === key ? '' : key)
                      }
                      className={`rounded-full px-4 min-h-[40px] py-2 font-display text-xs font-bold transition-colors cursor-pointer ${
                        selectedGender === key
                          ? 'bg-capitana-navy text-white'
                          : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collections */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2.5">
                  Colecciones
                </p>
                <div className="flex flex-wrap gap-2">
                  {COLLECTION_TAGS.map((tag) => {
                    const active = selectedCollection === tag.slug
                    return (
                      <button
                        key={tag.slug}
                        type="button"
                        onClick={() =>
                          updateParam('coleccion', active ? '' : tag.slug)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[40px] py-2 font-display text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-capitana-orchid text-white'
                            : 'bg-capitana-lilac/60 border border-outline-variant text-capitana-purple'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{tag.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Max Price */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Precio máximo
                  </p>
                  <span className="font-display text-sm font-extrabold text-capitana-purple tabular-nums">
                    {formatSoles(maxPrice)}
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max={priceCeiling}
                  step="5"
                  value={maxPrice}
                  onChange={(e) => handleMaxPriceChange(Number(e.target.value), priceCeiling)}
                  aria-label="Precio máximo"
                  className="w-full h-2 accent-capitana-purple cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-on-surface-variant mt-1 tabular-nums">
                  <span>{formatSoles(10)}</span>
                  <span>{formatSoles(priceCeiling)}</span>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="border-t border-outline-variant bg-white px-4 pt-3 pb-safe flex items-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border border-outline-variant bg-surface-low text-capitana-navy px-4 min-h-[44px] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Limpiar
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 rounded-full bg-capitana-purple text-white px-5 min-h-[44px] font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.99] transition-all cursor-pointer tabular-nums"
              >
                Ver {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'producto' : 'productos'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
