import { MessageCircle, Search, Sparkles, Tag, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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

export function Catalogo() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  const selectedCategory = searchParams.get('categoria') || ''
  const selectedGender = searchParams.get('genero') || ''
  const selectedCollection = searchParams.get('coleccion') || ''
  const searchQuery = searchParams.get('q') || ''
  const [maxPriceOverride, setMaxPriceOverride] = useState(null)
  const [sortBy, setSortBy] = useState('featured')

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      const [cats, prodResult] = await Promise.all([
        fetchCategories(),
        fetchPublicProducts(),
      ])
      if (!mounted) return
      setCategories(cats)
      setProducts(prodResult.products)
      setLoading(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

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
    setMaxPriceOverride(null)
    setSortBy('featured')
    setSearchParams({})
  }

  const activeCollectionObj = COLLECTION_TAGS.find((t) => t.slug === selectedCollection)
  const catalogHeading =
    activeSubcategory?.name ||
    activeParent?.name ||
    activeCollectionObj?.label ||
    (selectedGender ? `Detalles ${GENDER_LABELS[selectedGender] || ''}` : 'Catálogo Capitana')

  return (
    <div className="flex flex-col">
      {/* 1. BENTO CATALOG HEADER BANNER */}
      <section className="py-5 lg:py-7 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* Left 8 Cols: Pastel Lilac Title & Controls Bento */}
          <div className="lg:col-span-8 rounded-3xl bg-capitana-lilac border border-outline-variant p-6 lg:p-8 flex flex-col justify-between gap-5">
            <div>
              <nav aria-label="Ruta de navegación" className="mb-2">
                <ol className="flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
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

              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-capitana-navy tracking-tight text-balance">
                {catalogHeading}
              </h1>
              <p className="text-sm text-on-surface-variant mt-2 max-w-prose">
                Selecciona tonos, aromas o modelos en cada tarjeta para ver su precio exacto en
                Soles antes de agregarlo a tu bolsa.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-white border border-outline-variant px-3.5 py-1.5 font-display text-xs font-bold text-capitana-navy tabular-nums">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'producto' : 'productos'}
              </span>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Ordenar productos"
                className="rounded-full bg-white border border-outline-variant px-4 py-1.5 text-xs font-medium text-capitana-navy focus:outline-none focus:border-capitana-purple cursor-pointer"
              >
                <option value="featured">Destacados</option>
                <option value="price-asc">Menor Precio (S/)</option>
                <option value="price-desc">Mayor Precio (S/)</option>
                <option value="discount">Mayor Ahorro</option>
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

          {/* Right 4 Cols: Royal Purple Local Logistics Bento */}
          <div className="lg:col-span-4 rounded-3xl bg-capitana-purple text-white p-6 flex flex-col justify-between gap-4 border border-outline-variant">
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

      {/* 2. TWO-LEVEL HORIZONTAL FILTER BAR */}
      <section
        aria-label="Filtros de catálogo"
        className="py-4 bg-surface-low border-y border-outline-variant"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-3">
          {/* Level 1: Parent Department Pills + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Departamentos"
            >
              <button
                type="button"
                onClick={() => updateParam('categoria', '')}
                className={`rounded-full px-4 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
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
                    onClick={() =>
                      updateParam('categoria', isSelected && !activeSubcategory ? '' : cat.slug)
                    }
                    className={`rounded-full px-4 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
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

            {/* Search Input */}
            <div className="flex items-center rounded-full bg-white border border-outline-variant px-3.5 py-1.5 w-full sm:w-64 focus-within:border-capitana-purple">
              <Search className="w-3.5 h-3.5 text-capitana-purple mr-2 shrink-0" />
              <input
                id="catalog-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => updateParam('q', e.target.value)}
                placeholder="Buscar nombre, tono o modelo..."
                aria-label="Buscar en el catálogo"
                className="w-full bg-transparent text-xs text-capitana-navy placeholder:text-on-surface-variant focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => updateParam('q', '')}
                  aria-label="Borrar búsqueda"
                  className="text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Level 2: Dynamic Subcategory Pills (Only shown when a parent with subcategories is active) */}
          {activeParent && activeSubcategories.length > 0 && (
            <div className="flex items-center gap-2 pt-2.5 border-t border-outline-variant/60 overflow-x-auto pb-1">
              <span className="font-display text-[10px] font-bold uppercase tracking-wider text-capitana-purple shrink-0 mr-1">
                {activeParent.name}:
              </span>
              <button
                type="button"
                onClick={() => updateParam('categoria', activeParent.slug)}
                className={`rounded-full px-3.5 py-1 font-display text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
                    className={`rounded-full px-3.5 py-1 font-display text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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

          {/* Row 3: Gender + Collections + Max Price Slider */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-outline-variant/60">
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

              <span className="hidden sm:inline-block h-4 w-px bg-outline-variant mx-1" aria-hidden="true" />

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
                onChange={(e) => setMaxPriceOverride(Number(e.target.value))}
                aria-label="Precio máximo"
                className="w-28 sm:w-36 accent-capitana-purple cursor-pointer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. FULL-WIDTH 4-COLUMN BENTO PRODUCT GRID */}
      <section className="py-8 lg:py-10 bg-capitana-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl bg-white border border-outline-variant h-96 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl bg-white border border-outline-variant p-12 text-center flex flex-col items-center gap-3">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
