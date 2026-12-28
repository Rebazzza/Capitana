import {
  ChevronDown,
  LayoutGrid,
  List,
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
import { formatSoles } from '../utils/whatsapp'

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
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false)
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

  const desktopSecondaryFilterCount =
    Number(Boolean(selectedGender)) +
    Number(Boolean(selectedCollection)) +
    Number(maxPriceOverride !== null && maxPriceOverride < priceCeiling)

  const secondaryFilterCount =
    desktopSecondaryFilterCount + Number(sortBy !== 'featured')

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

  useEffect(() => {
    const prevTitle = document.title
    const prefix = searchQuery.trim()
      ? `Búsqueda: ${searchQuery.trim()}`
      : catalogHeading
    document.title = `${prefix} | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [catalogHeading, searchQuery])

  return (
    <div className="flex flex-col">
      {/* 1. CLEAN CATALOG HEADER & UNIFIED TOOLBAR */}
      <section
        aria-label="Cabecera y filtros del catálogo"
        className="bg-night-bg-alt border-b border-night-border"
      >
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-3.5 pb-3 sm:pt-6 sm:pb-4 flex flex-col gap-2.5 sm:gap-3.5">
          {/* Top Row: Breadcrumb + Title + Count (Left) | Search + Sort + Filters Trigger (Right on lg+) */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <nav aria-label="Ruta de navegación" className="hidden sm:block mb-1">
                <ol className="flex flex-wrap items-center gap-1.5 text-xs text-night-muted">
                  <li>
                    <Link to="/" className="hover:text-night-accent transition-colors">
                      Inicio
                    </Link>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li>
                    <button
                      type="button"
                      onClick={() => updateParam('categoria', '')}
                      className={`hover:text-night-accent transition-colors cursor-pointer ${
                        !activeParent ? 'text-night-accent font-semibold' : ''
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
                          className={`hover:text-night-accent transition-colors cursor-pointer ${
                            !activeSubcategory ? 'text-night-accent font-semibold' : ''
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
                      <li className="text-night-accent font-semibold" aria-current="page">
                        {activeSubcategory.name}
                      </li>
                    </>
                  )}
                </ol>
              </nav>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                  <h1 className="font-display text-xl sm:text-3xl font-extrabold text-night-heading tracking-tight text-balance truncate">
                    {catalogHeading}
                  </h1>
                  <span
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-xs font-medium text-night-muted tabular-nums shrink-0"
                  >
                    ({filteredProducts.length}{' '}
                    <span className="hidden sm:inline">
                      {filteredProducts.length === 1 ? 'producto' : 'productos'}
                    </span>
                    <span className="sm:hidden">
                      {filteredProducts.length === 1 ? 'item' : 'items'}
                    </span>
                    )
                  </span>
                </div>

                {/* Mobile View Density Toggle (<sm): neatly aligned on title row so search gets full width */}
                <div
                  className="sm:hidden inline-flex items-center rounded-full bg-night-surface border border-night-border p-0.5 shrink-0"
                  role="group"
                  aria-label="Cambiar vista de catálogo"
                >
                  <button
                    type="button"
                    onClick={() => setMobileView('grid')}
                    aria-label="Vista cuadrícula de 2 columnas"
                    aria-pressed={mobileView === 'grid'}
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors cursor-pointer ${
                      mobileView === 'grid'
                        ? 'bg-night-orchid text-white'
                        : 'text-night-muted hover:text-night-text'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileView('list')}
                    aria-label="Vista lista compacta"
                    aria-pressed={mobileView === 'list'}
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors cursor-pointer ${
                      mobileView === 'list'
                        ? 'bg-night-orchid text-white'
                        : 'text-night-muted hover:text-night-text'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Unified Search + Sort + Filter Controls */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="flex items-center rounded-full bg-night-surface border border-night-border-strong px-3.5 min-h-[42px] flex-1 min-w-0 lg:w-72 focus-within:border-night-orchid transition-colors">
                <Search className="w-4 h-4 text-night-accent mr-2 shrink-0" aria-hidden="true" />
                <input
                  id="catalog-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => updateParam('q', e.target.value)}
                  placeholder="Buscar producto, tono..."
                  aria-label="Buscar en el catálogo"
                  className="w-full min-w-0 bg-transparent text-sm sm:text-xs text-night-text placeholder:text-night-muted focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => updateParam('q', '')}
                    aria-label="Borrar búsqueda"
                    className="p-1 text-night-muted hover:text-night-text cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Desktop Sort Select */}
              <div className="hidden lg:block relative shrink-0">
                <select
                  value={sortBy}
                  onChange={(e) => handleSortChange(e.target.value)}
                  aria-label="Ordenar productos"
                  className="appearance-none rounded-full bg-night-surface border border-night-border-strong pl-4 pr-9 min-h-[42px] text-xs font-semibold text-night-text focus-visible:outline-none focus-visible:border-night-orchid focus-visible:ring-2 focus-visible:ring-night-orchid/30 cursor-pointer transition-colors"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-night-muted"
                />
              </div>

              {/* Desktop More Filters Toggle (lg+) */}
              <button
                type="button"
                onClick={() => setDesktopFiltersOpen((v) => !v)}
                aria-expanded={desktopFiltersOpen}
                aria-controls="desktop-filters-panel"
                className={`hidden lg:inline-flex items-center justify-center gap-2 rounded-full border px-4 min-h-[42px] font-display text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                  desktopFiltersOpen || desktopSecondaryFilterCount > 0
                    ? 'bg-night-orchid border-night-orchid text-white'
                    : 'bg-night-surface border-night-border-strong text-night-text hover:bg-night-pill hover:border-night-orchid'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Filtros</span>
                {desktopSecondaryFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-capitana-purple text-[10px] font-extrabold tabular-nums">
                    {desktopSecondaryFilterCount}
                  </span>
                )}
              </button>

              {/* Mobile Filter Sheet Trigger (<lg) */}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                aria-label="Abrir filtros y orden"
                className={`lg:hidden inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 min-h-[42px] font-display text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                  secondaryFilterCount > 0
                    ? 'bg-night-orchid border-night-orchid text-white'
                    : 'bg-night-surface border-night-border-strong text-night-text hover:bg-night-pill'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Filtros</span>
                {secondaryFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white text-capitana-purple text-[10px] font-extrabold tabular-nums">
                    {secondaryFilterCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Single-line Scrollable Category Bar */}
          <div
            className="flex flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-0.5"
            role="group"
            aria-label="Departamentos"
          >
            <button
              type="button"
              aria-pressed={!activeParent}
              onClick={() => updateParam('categoria', '')}
              className={`rounded-full px-3.5 sm:px-4 min-h-[34px] sm:min-h-[36px] py-1 sm:py-1.5 font-display text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                !activeParent
                  ? 'bg-night-tab-bg text-night-tab-text'
                  : 'bg-night-surface border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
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
                  className={`rounded-full px-3.5 sm:px-4 min-h-[34px] sm:min-h-[36px] py-1 sm:py-1.5 font-display text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-night-tab-bg text-night-tab-text'
                      : 'bg-night-surface border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
                  }`}
                >
                  {cat.name}
                </button>
              )
            })}
          </div>

          {/* Subcategories (only shown when a parent with children is selected) */}
          {activeParent && activeSubcategories.length > 0 && (
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 pb-0.5">
              <span className="hidden sm:inline text-[11px] font-semibold text-night-muted shrink-0">
                Subcategorías:
              </span>
              <button
                type="button"
                onClick={() => updateParam('categoria', activeParent.slug)}
                className={`rounded-full px-3 min-h-[30px] py-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !activeSubcategory
                    ? 'bg-night-orchid text-white'
                    : 'bg-night-surface border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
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
                    className={`rounded-full px-3 min-h-[30px] py-1 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSubActive
                        ? 'bg-night-orchid text-white'
                        : 'bg-night-surface border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
                    }`}
                  >
                    {sub.name}
                  </button>
                )
              })}
            </div>
          )}

          {/* Collapsible Desktop Secondary Filters Drawer (lg+) */}
          {desktopFiltersOpen && (
            <div
              id="desktop-filters-panel"
              className="hidden lg:grid lg:grid-cols-12 gap-5 rounded-2xl bg-night-surface border border-night-border p-4 mt-0.5"
            >
              {/* Section / Gender */}
              <div className="lg:col-span-4 flex flex-col gap-2">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-night-muted">
                  Sección
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(GENDER_LABELS).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updateParam('genero', selectedGender === key ? '' : key)
                      }
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        selectedGender === key
                          ? 'bg-night-tab-bg text-night-tab-text'
                          : 'bg-night-bg-alt border border-night-border text-night-muted hover:border-night-orchid hover:text-night-text'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collections */}
              <div className="lg:col-span-5 flex flex-col gap-2">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-night-muted">
                  Colecciones
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {COLLECTION_TAGS.map((tag) => {
                    const active = selectedCollection === tag.slug
                    return (
                      <button
                        key={tag.slug}
                        type="button"
                        onClick={() =>
                          updateParam('coleccion', active ? '' : tag.slug)
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-night-orchid text-white'
                            : 'bg-night-pill border border-night-border text-night-on-pill hover:border-night-orchid'
                        }`}
                      >
                        <Tag className="w-3 h-3" aria-hidden="true" />
                        <span>{tag.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Max Price */}
              <div className="lg:col-span-3 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[11px] font-bold uppercase tracking-wider text-night-muted">
                    Precio máximo
                  </span>
                  <span className="font-display text-xs font-extrabold text-night-price tabular-nums">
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
                  className="w-full accent-night-orchid cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-night-muted tabular-nums">
                  <span>{formatSoles(10)}</span>
                  <span>{formatSoles(priceCeiling)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Active Filters Summary Bar (Desktop + Mobile, only shown when a filter is active) */}
          {hasActiveFilters && (
            <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 pt-2 border-t border-night-border/70 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
              <span className="hidden sm:inline text-[11px] font-medium text-night-muted mr-1 shrink-0">
                Filtros activos:
              </span>
              {selectedGender && (
                <button
                  type="button"
                  onClick={() => updateParam('genero', '')}
                  className="inline-flex items-center gap-1 rounded-full bg-night-tab-bg text-night-tab-text px-3 min-h-[28px] py-0.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{GENDER_LABELS[selectedGender]}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {activeCollectionObj && (
                <button
                  type="button"
                  onClick={() => updateParam('coleccion', '')}
                  className="inline-flex items-center gap-1 rounded-full bg-night-orchid text-white px-3 min-h-[28px] py-0.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{activeCollectionObj.label}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {maxPriceOverride !== null && maxPriceOverride < priceCeiling && (
                <button
                  type="button"
                  onClick={() => handleMaxPriceChange(null, priceCeiling)}
                  className="inline-flex items-center gap-1 rounded-full bg-night-pill border border-night-orchid text-night-on-pill px-3 min-h-[28px] py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Hasta {formatSoles(maxPrice)}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {sortBy !== 'featured' && (
                <button
                  type="button"
                  onClick={() => handleSortChange('featured')}
                  className="lg:hidden inline-flex items-center gap-1 rounded-full bg-night-surface border border-night-border-strong text-night-text px-3 min-h-[28px] py-0.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{activeSortLabel}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => updateParam('q', '')}
                  className="inline-flex items-center gap-1 rounded-full bg-night-surface border border-night-border-strong text-night-text px-3 min-h-[28px] py-0.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>“{searchQuery}”</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto font-display text-[11px] font-bold uppercase tracking-wider text-night-accent hover:underline underline-offset-2 min-h-[28px] px-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. RESPONSIVE PRODUCT GRID (2-col mobile default, optional list on mobile, 3-col md, 4-col lg) */}
      <section className="py-4 sm:py-8 lg:py-10 bg-night-bg">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-xl sm:rounded-2xl bg-night-surface border border-night-border h-64 sm:h-96 animate-pulse"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-3xl bg-night-surface border border-night-border p-8 sm:p-12 text-center flex flex-col items-center gap-3">
              <Sparkles className="w-8 h-8 text-night-accent" aria-hidden="true" />
              <p className="font-display text-base font-bold text-night-text">
                No pudimos cargar el catálogo en este momento
              </p>
              <p className="text-sm text-night-muted">
                Verifica tu conexión a internet e inténtalo de nuevo.
              </p>
              <button
                type="button"
                onClick={() => loadCatalogData({ forceRefresh: true })}
                className="mt-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 min-h-[44px] py-2.5 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl bg-night-surface border border-night-border p-8 sm:p-12 text-center flex flex-col items-center gap-3">
              <Sparkles className="w-8 h-8 text-night-accent" />
              <p className="font-display text-base font-bold text-night-text">
                No encontramos productos con esos filtros
              </p>
              <p className="text-sm text-night-muted">
                Prueba limpiando los filtros o buscando con otra palabra.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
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
            className="absolute inset-0 bg-night-deep/75 backdrop-blur-[2px]"
          />

          {/* Sheet Panel */}
          <div
            ref={filterSheetRef}
            className="relative bg-night-bg rounded-t-3xl border-t border-night-border-strong shadow-2xl max-h-[85dvh] flex flex-col animate-sheet-up"
          >
            {/* Drag Handle */}
            <div aria-hidden="true" className="w-10 h-1 rounded-full bg-night-border-strong mx-auto mt-2.5" />

            {/* Header */}
            <div className="flex items-center justify-between py-3 px-4 border-b border-night-border">
              <h2 className="font-display text-base font-extrabold text-night-text">
                Filtros y Orden
              </h2>
              <button
                ref={filterCloseBtnRef}
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Cerrar filtros"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-night-surface border border-night-border text-night-text hover:bg-night-pill cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Filter Sections */}
            <div className="overflow-y-auto px-4 py-4 flex flex-col gap-5">
              {/* Sort */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-night-muted mb-2.5">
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
                          ? 'bg-night-orchid text-white'
                          : 'bg-night-surface border border-night-border text-night-text hover:border-night-orchid'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gender */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-night-muted mb-2.5">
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
                          ? 'bg-night-tab-bg text-night-tab-text'
                          : 'bg-night-surface border border-night-border text-night-text hover:border-night-orchid'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collections */}
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-wider text-night-muted mb-2.5">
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
                            ? 'bg-night-orchid text-white'
                            : 'bg-night-pill border border-night-border text-night-on-pill'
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
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-night-muted">
                    Precio máximo
                  </p>
                  <span className="font-display text-sm font-extrabold text-night-price tabular-nums">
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
                  className="w-full h-2 accent-night-orchid cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-night-muted mt-1 tabular-nums">
                  <span>{formatSoles(10)}</span>
                  <span>{formatSoles(priceCeiling)}</span>
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="border-t border-night-border bg-night-surface px-4 pt-3 pb-safe flex items-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full border border-night-border-strong bg-night-pill text-night-text px-4 min-h-[44px] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Limpiar
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-5 min-h-[44px] font-display text-xs font-bold uppercase tracking-wider active:scale-[0.99] transition-all cursor-pointer tabular-nums"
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
