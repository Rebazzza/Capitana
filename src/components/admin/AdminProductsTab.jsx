import {
  Barcode,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Minus,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GENDER_LABELS } from '../../config/storeInfo'
import { useBarcodeHardwareScanner } from '../../hooks/useBarcodeHardwareScanner'
import { getBarcodeDetector } from '../../lib/barcodeDecoder'
import {
  buildCategoryTree,
  getProductPriceSummary,
  getProductStock,
  getVariantStock,
  isProductOutOfStock,
} from '../../lib/catalogService'
import { supabase } from '../../lib/supabase'
import { formatSoles } from '../../utils/whatsapp'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { BarcodeScannerModal } from './BarcodeScannerModal'
import { CategorySearchSelect } from './CategorySearchSelect'
import { loadLastProductDefaults } from './productEditorDefaults'
import { ProductFormModal } from './ProductFormModal'

const PAGE_SIZE = 10

function getPaginationItems(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) pages.push('ellipsis-start')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis-end')
  pages.push(total)
  return pages
}

const EMPTY_PRODUCT = {
  id: null,
  name: '',
  category_id: '',
  description: '',
  base_price: '',
  original_price: '',
  cost_price: '',
  stock: 1,
  barcode: '',
  gender: 'mujer',
  tags: [],
  is_featured: false,
  is_active: true,
  image_url: '',
  gallery_images: [],
}

function getStockBadgeClass(stock) {
  if (stock === 0) return 'bg-red-100 text-red-800'
  if (stock !== null && stock <= 3) return 'bg-amber-100 text-amber-800'
  return 'bg-emerald-100 text-emerald-800'
}

function getStockLabel(stock) {
  if (stock === null) return '—'
  if (stock === 0) return 'Sin stock (0)'
  return `${stock} uds.`
}

function getProductCostSummary(product) {
  const variants = product.product_variants || []
  if (variants.length > 0) {
    const variantCosts = variants
      .map((v) => (v.cost_price !== null && v.cost_price !== undefined ? Number(v.cost_price) : null))
      .filter((c) => c !== null && !Number.isNaN(c))
    if (variantCosts.length > 0) {
      const min = Math.min(...variantCosts)
      const max = Math.max(...variantCosts)
      return { min, max, hasRange: min !== max, hasCost: true }
    }
  }
  if (product.cost_price !== null && product.cost_price !== undefined && product.cost_price !== '') {
    const num = Number(product.cost_price)
    if (!Number.isNaN(num)) {
      return { min: num, max: num, hasRange: false, hasCost: true }
    }
  }
  return { min: null, max: null, hasRange: false, hasCost: false }
}

function getProductRowMeta(product) {
  const thumb =
    product.image_url ||
    product.gallery_images?.[0] ||
    product.product_variants?.find((v) => v.image_url)?.image_url ||
    ''
  const priceSummary = getProductPriceSummary(product)
  const priceLabel = priceSummary.hasRange
    ? `${formatSoles(priceSummary.min)} – ${formatSoles(priceSummary.max)}`
    : formatSoles(priceSummary.min)
  const costSummary = getProductCostSummary(product)
  const costLabel = costSummary.hasCost
    ? costSummary.hasRange
      ? `${formatSoles(costSummary.min)} – ${formatSoles(costSummary.max)}`
      : formatSoles(costSummary.min)
    : null
  const productStock = getProductStock(product)
  const hasVariants = (product.product_variants?.length || 0) > 0
  const simpleProfit =
    !hasVariants && costSummary.hasCost
      ? Number(product.base_price || 0) - Number(costSummary.min || 0)
      : null
  return { thumb, priceLabel, costLabel, costSummary, simpleProfit, productStock, hasVariants }
}

function InlinePriceEditor({
  value,
  onSave,
  onCancel,
  disabled,
  allowEmpty = false,
  placeholder = '',
  label = 'precio',
}) {
  const [draft, setDraft] = useState(value === null || value === undefined ? '' : String(value))

  function submit() {
    if (draft.trim() === '') {
      if (allowEmpty) onSave(null)
      return
    }
    const parsed = Number(draft)
    if (Number.isNaN(parsed) || parsed < 0) return
    onSave(parsed)
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
          S/
        </span>
        <input
          type="number"
          inputMode="decimal"
          step="0.10"
          min="0"
          autoFocus
          disabled={disabled}
          value={draft}
          placeholder={placeholder}
          aria-label={`Editar ${label}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              onCancel()
            }
          }}
          className="w-28 h-10 rounded-xl border border-capitana-purple bg-white pl-7 pr-2 text-base lg:text-sm font-bold text-capitana-purple tabular-nums focus:outline-none"
        />
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={submit}
        aria-label={`Guardar ${label}`}
        className="w-10 h-10 rounded-xl bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 flex items-center justify-center cursor-pointer disabled:opacity-50"
      >
        <Check className="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onCancel}
        aria-label={`Cancelar edición de ${label}`}
        className="w-10 h-10 rounded-xl bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac active:scale-95 flex items-center justify-center cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

function InlineStockEditor({ value, onSave, onCancel, disabled }) {
  const [draft, setDraft] = useState(String(value ?? 0))

  function submit() {
    const parsed = parseInt(draft, 10)
    if (Number.isNaN(parsed) || parsed < 0 || draft === '') return
    onSave(parsed)
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <input
        type="number"
        inputMode="numeric"
        step="1"
        min="0"
        autoFocus
        disabled={disabled}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            submit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onCancel()
          }
        }}
        aria-label="Editar stock"
        className="w-20 h-10 rounded-xl border border-capitana-purple bg-white px-2 text-center text-base lg:text-sm font-bold text-capitana-navy tabular-nums focus:outline-none"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={submit}
        aria-label="Guardar stock"
        className="w-10 h-10 rounded-xl bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 flex items-center justify-center cursor-pointer disabled:opacity-50"
      >
        <Check className="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onCancel}
        aria-label="Cancelar edición de stock"
        className="w-10 h-10 rounded-xl bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac active:scale-95 flex items-center justify-center cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

function QuickVariantsPanel({
  product,
  layout = 'card',
  busyKey,
  editingPriceKey,
  setEditingPriceKey,
  editingStockKey,
  setEditingStockKey,
  onSetVariantStock,
  onSaveVariantPrice,
  onSaveVariantCostPrice,
}) {
  const variants = product.product_variants || []
  if (variants.length === 0) return null

  const gridClass =
    layout === 'table'
      ? 'grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2.5'
      : 'grid grid-cols-1 gap-2.5'

  return (
    <div className="rounded-2xl bg-surface-low/80 border border-outline-variant/80 p-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-0.5">
        <span className="text-[11px] font-display font-bold uppercase tracking-wider text-capitana-purple">
          Edición rápida ({variants.length})
        </span>
        <span className="text-[11px] text-on-surface-variant">
          Toca precio o stock para editar
        </span>
      </div>

      <div className={gridClass}>
        {variants.map((variant) => {
          const vStock = getVariantStock(variant) ?? 0
          const priceKey = `variant-${variant.id}`
          const costKey = `variant-cost-${variant.id}`
          const stockKey = `variant-stock-${variant.id}`
          const isBusy = busyKey === stockKey || busyKey === priceKey || busyKey === costKey
          const isEditingPrice = editingPriceKey === priceKey
          const isEditingCost = editingPriceKey === costKey
          const isEditingStock = editingStockKey === stockKey
          const hasVariantCost =
            variant.cost_price !== null &&
            variant.cost_price !== undefined &&
            variant.cost_price !== ''

          return (
            <div
              key={variant.id}
              className="rounded-xl bg-white border border-outline-variant/80 p-3 flex flex-col gap-2.5"
            >
              {/* Top: Photo/Color + Variant Name */}
              <div className="flex items-center gap-2.5 min-w-0">
                {variant.image_url ? (
                  <img
                    src={variant.image_url}
                    alt={variant.name}
                    loading="lazy"
                    decoding="async"
                    className="w-11 h-11 rounded-xl object-cover border border-outline-variant bg-surface-low shrink-0"
                  />
                ) : variant.color_hex ? (
                  <span
                    className="w-7 h-7 rounded-full border-2 border-white ring-1 ring-black/15 shrink-0"
                    style={{ backgroundColor: variant.color_hex }}
                  />
                ) : null}

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-capitana-navy leading-snug line-clamp-2">
                    {variant.name}
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    {vStock === 0 && (
                      <span className="text-[10px] font-display font-bold uppercase text-red-700">
                        Sin stock
                      </span>
                    )}
                    {variant.barcode && (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-capitana-purple">
                        <Barcode className="w-3 h-3" />
                        {variant.barcode}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom: Price Editor + Cost Editor + Stock Stepper/Editor */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/50">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isEditingPrice ? (
                    <InlinePriceEditor
                      value={variant.price}
                      disabled={isBusy}
                      label="precio de venta"
                      onCancel={() => setEditingPriceKey(null)}
                      onSave={(val) => onSaveVariantPrice(variant, val)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStockKey(null)
                        setEditingPriceKey(priceKey)
                      }}
                      title="Editar precio de venta de variante"
                      className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-capitana-lilac/55 hover:bg-capitana-lilac border border-capitana-purple/20 px-3 py-1.5 text-xs font-display font-bold text-capitana-purple tabular-nums active:scale-95 transition-all cursor-pointer"
                    >
                      <span>{formatSoles(variant.price)}</span>
                      <Pencil className="w-3 h-3 opacity-70" />
                    </button>
                  )}

                  {isEditingCost ? (
                    <InlinePriceEditor
                      value={variant.cost_price}
                      disabled={isBusy}
                      allowEmpty
                      placeholder="Costo"
                      label="precio de costo"
                      onCancel={() => setEditingPriceKey(null)}
                      onSave={(val) => onSaveVariantCostPrice(variant, val)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStockKey(null)
                        setEditingPriceKey(costKey)
                      }}
                      title="Editar precio de costo de variante"
                      className="inline-flex items-center gap-1 min-h-9 rounded-xl bg-surface-low hover:bg-capitana-lilac/50 border border-outline-variant px-2.5 py-1.5 text-[11px] font-semibold text-on-surface-variant hover:text-capitana-navy tabular-nums active:scale-95 transition-all cursor-pointer"
                    >
                      <span>
                        {hasVariantCost
                          ? `Costo ${formatSoles(variant.cost_price)}`
                          : '+ Costo'}
                      </span>
                      <Pencil className="w-2.5 h-2.5 opacity-60" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  {isEditingStock ? (
                    <InlineStockEditor
                      value={vStock}
                      disabled={isBusy}
                      onCancel={() => setEditingStockKey(null)}
                      onSave={(val) => onSetVariantStock(product, variant, val)}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || vStock <= 0}
                        onClick={() => onSetVariantStock(product, variant, Math.max(0, vStock - 1))}
                        aria-label={`Restar stock de ${variant.name}`}
                        className="w-9 h-9 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingPriceKey(null)
                          setEditingStockKey(stockKey)
                        }}
                        title="Toca para editar stock rápido"
                        className={`min-w-14 min-h-9 inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-display font-bold tabular-nums hover:ring-2 hover:ring-capitana-purple/30 active:scale-95 transition-all cursor-pointer ${getStockBadgeClass(vStock)}`}
                      >
                        <span>{vStock}</span>
                        <span className="text-[10px] font-semibold opacity-80">
                          {vStock === 1 ? 'ud.' : 'uds.'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onSetVariantStock(product, variant, vStock + 1)}
                        aria-label={`Sumar stock de ${variant.name}`}
                        className="w-9 h-9 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-35 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function AdminProductsTab({
  products,
  categories,
  onRefresh,
  defaultOpenNew = false,
  defaultNewBarcode = '',
}) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [actionError, setActionError] = useState('')
  const [toastMsg, setToastMsg] = useState('')
  const [busyKey, setBusyKey] = useState(null)
  const [editingPriceKey, setEditingPriceKey] = useState(null)
  const [editingStockKey, setEditingStockKey] = useState(null)
  const [expandedVariantProductIds, setExpandedVariantProductIds] = useState(() => new Set())
  const [productToDelete, setProductToDelete] = useState(null)
  const [deletingProduct, setDeletingProduct] = useState(false)
  const [showSearchScanner, setShowSearchScanner] = useState(false)
  const [scannedNotFoundCode, setScannedNotFoundCode] = useState('')

  function buildNewProductForm(prefillBarcode = '') {
    const saved = loadLastProductDefaults()
    const validSavedCategory =
      saved?.category_id && categories.some((c) => c.id === saved.category_id)
        ? saved.category_id
        : categories[0]?.id || ''
    return {
      ...EMPTY_PRODUCT,
      barcode: prefillBarcode || '',
      category_id: validSavedCategory,
      gender: saved?.gender || 'mujer',
    }
  }

  const [modalState, setModalState] = useState(() =>
    defaultOpenNew
      ? {
          open: true,
          initialForm: buildNewProductForm(defaultNewBarcode),
          initialVariants: [],
          clonedFromName: null,
        }
      : { open: false, initialForm: null, initialVariants: [], clonedFromName: null }
  )

  useEffect(() => {
    if (!toastMsg) return
    const timer = setTimeout(() => setToastMsg(''), 2800)
    return () => clearTimeout(timer)
  }, [toastMsg])

  // Pre-warm the barcode decoder while idle so opening the scanner feels instant
  useEffect(() => {
    const warm = () => {
      getBarcodeDetector().catch(() => {})
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 2500 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = setTimeout(warm, 1500)
    return () => clearTimeout(timer)
  }, [])

  const handleBarcodeScanned = useCallback(
    (rawCode) => {
      const clean = String(rawCode || '').trim()
      if (!clean) return
      const cleanLower = clean.toLowerCase()
      const exactMatch = products.find(
        (p) =>
          (p.barcode || '').trim().toLowerCase() === cleanLower ||
          (p.product_variants || []).some(
            (v) => (v.barcode || '').trim().toLowerCase() === cleanLower
          )
      )
      setCategoryFilter('all')
      setStatusFilter('all')
      setSearch(clean)
      setCurrentPage(1)

      if (exactMatch) {
        setScannedNotFoundCode('')
        setToastMsg(`Encontrado: "${exactMatch.name}"`)
      } else {
        setScannedNotFoundCode(clean)
        setToastMsg(`Código ${clean} no registrado aún.`)
      }
    },
    [products]
  )

  // Listen to USB/Bluetooth barcode guns anywhere on the products tab
  useBarcodeHardwareScanner({
    enabled: !modalState.open && !showSearchScanner && !productToDelete,
    onScan: handleBarcodeScanned,
  })

  const { parents: parentCategories, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const statusCounts = useMemo(() => {
    let active = 0
    let hidden = 0
    let featured = 0
    let outOfStock = 0
    let lowStock = 0

    for (const p of products) {
      if (p.is_active) active++
      else hidden++
      if (p.is_featured) featured++
      if (isProductOutOfStock(p)) outOfStock++
      else {
        const s = getProductStock(p)
        if (s !== null && s > 0 && s <= 3) lowStock++
      }
    }

    return {
      all: products.length,
      active,
      hidden,
      featured,
      out_of_stock: outOfStock,
      low_stock: lowStock,
    }
  }, [products])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'all') {
        const children = childrenByParentId.get(categoryFilter) || []
        const allowedIds = new Set([categoryFilter, ...children.map((c) => c.id)])
        if (!allowedIds.has(p.category_id)) return false
      }
      if (statusFilter === 'active' && !p.is_active) return false
      if (statusFilter === 'hidden' && p.is_active) return false
      if (statusFilter === 'featured' && !p.is_featured) return false
      if (statusFilter === 'out_of_stock' && !isProductOutOfStock(p)) return false
      if (statusFilter === 'low_stock') {
        const s = getProductStock(p)
        if (s === null || s <= 0 || s > 3) return false
      }

      if (!q) return true
      const inVariants = (p.product_variants || []).some(
        (v) =>
          v.name?.toLowerCase().includes(q) ||
          v.barcode?.toLowerCase().includes(q)
      )
      return (
        p.name?.toLowerCase().includes(q) ||
        p.categories?.name?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q) ||
        inVariants
      )
    })
  }, [products, categoryFilter, childrenByParentId, statusFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const pageStartIndex = (safePage - 1) * PAGE_SIZE
  const pageEndIndex = Math.min(pageStartIndex + PAGE_SIZE, filtered.length)
  const paginatedProducts = useMemo(
    () => filtered.slice(pageStartIndex, pageStartIndex + PAGE_SIZE),
    [filtered, pageStartIndex]
  )
  const paginationItems = useMemo(
    () => getPaginationItems(safePage, totalPages),
    [safePage, totalPages]
  )

  function goToPage(nextPage) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    setCurrentPage(clamped)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function openNewModal(prefillBarcode = '') {
    const code = typeof prefillBarcode === 'string' ? prefillBarcode.trim() : ''
    if (code) setScannedNotFoundCode('')
    setModalState({
      open: true,
      initialForm: buildNewProductForm(code),
      initialVariants: [],
      clonedFromName: null,
    })
  }

  function openCloneModal(product) {
    setModalState({
      open: true,
      initialForm: {
        id: null,
        name: product.name || '',
        category_id: product.category_id || '',
        description: product.description || '',
        base_price: product.base_price ?? '',
        original_price: product.original_price ?? '',
        cost_price: product.cost_price ?? '',
        stock: product.stock ?? 1,
        barcode: '',
        gender: product.gender || 'mujer',
        tags: Array.isArray(product.tags) ? [...product.tags] : [],
        is_featured: Boolean(product.is_featured),
        is_active: product.is_active !== false,
        image_url: '',
        gallery_images: [],
      },
      initialVariants: (product.product_variants || []).map((v) => ({
        id: null,
        tempId: crypto.randomUUID(),
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
        cost_price: v.cost_price ?? '',
        barcode: '',
        stock: v.stock ?? (v.is_available === false ? 0 : 1),
        image_url: '',
        is_available: v.is_available !== false && (v.stock === undefined || Number(v.stock) > 0),
      })),
      clonedFromName: product.name || 'producto',
    })
  }

  function openEditModal(product) {
    setModalState({
      open: true,
      initialForm: {
        id: product.id,
        name: product.name || '',
        category_id: product.category_id || '',
        description: product.description || '',
        base_price: product.base_price ?? '',
        original_price: product.original_price ?? '',
        cost_price: product.cost_price ?? '',
        stock: product.stock ?? 1,
        barcode: product.barcode || '',
        gender: product.gender || 'mujer',
        tags: Array.isArray(product.tags) ? product.tags : [],
        is_featured: Boolean(product.is_featured),
        is_active: product.is_active !== false,
        image_url: product.image_url || '',
        gallery_images: Array.isArray(product.gallery_images)
          ? product.gallery_images.filter(Boolean)
          : [],
      },
      initialVariants: (product.product_variants || []).map((v) => ({
        id: v.id,
        tempId: v.id,
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
        cost_price: v.cost_price ?? '',
        barcode: v.barcode || '',
        stock: v.stock ?? (v.is_available === false ? 0 : 1),
        image_url: v.image_url || '',
        is_available: v.is_available !== false && (v.stock === undefined || Number(v.stock) > 0),
      })),
      clonedFromName: null,
    })
  }

  function closeModal() {
    setModalState((prev) => ({ ...prev, open: false }))
  }

  function toggleExpandVariants(productId) {
    setExpandedVariantProductIds((prev) => {
      const next = new Set(prev)
      if (next.has(productId)) next.delete(productId)
      else next.add(productId)
      return next
    })
  }

  async function toggleField(product, field) {
    setActionError('')
    setBusyKey(`toggle-${field}-${product.id}`)
    const nextVal = !product[field]
    const { error } = await supabase
      .from('products')
      .update({ [field]: nextVal })
      .eq('id', product.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el producto.')
      return
    }
    setToastMsg(
      field === 'is_active'
        ? nextVal
          ? `"${product.name}" ahora está visible.`
          : `"${product.name}" oculto de la tienda.`
        : nextVal
          ? `"${product.name}" destacado en portada.`
          : `"${product.name}" quitado de portada.`
    )
    await onRefresh()
  }

  async function saveSimpleStock(product, nextStockValue) {
    setActionError('')
    const nextStock = Math.max(0, Math.floor(Number(nextStockValue) || 0))
    setBusyKey(`stock-${product.id}`)
    const { error } = await supabase
      .from('products')
      .update({ stock: nextStock })
      .eq('id', product.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el stock.')
      return
    }
    setEditingStockKey(null)
    setToastMsg(`Stock de "${product.name}": ${nextStock} uds.`)
    await onRefresh()
  }

  async function adjustSimpleStock(product, delta) {
    const current = getProductStock(product) ?? 0
    await saveSimpleStock(product, Math.max(0, current + delta))
  }

  async function saveSimplePrice(product, nextPrice) {
    setActionError('')
    setBusyKey(`product-${product.id}`)
    const { error } = await supabase
      .from('products')
      .update({ base_price: nextPrice })
      .eq('id', product.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el precio.')
      return
    }
    setEditingPriceKey(null)
    setToastMsg(`Precio actualizado a ${formatSoles(nextPrice)}.`)
    await onRefresh()
  }

  async function saveSimpleCostPrice(product, nextCost) {
    setActionError('')
    setBusyKey(`product-cost-${product.id}`)
    const { error } = await supabase
      .from('products')
      .update({ cost_price: nextCost })
      .eq('id', product.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el precio de costo.')
      return
    }
    setEditingPriceKey(null)
    setToastMsg(
      nextCost === null
        ? `Costo eliminado en "${product.name}".`
        : `Costo actualizado a ${formatSoles(nextCost)}.`
    )
    await onRefresh()
  }

  async function saveVariantStock(product, variant, nextStockValue) {
    setActionError('')
    const nextStock = Math.max(0, Math.floor(Number(nextStockValue) || 0))
    const nextAvailable = nextStock > 0
    setBusyKey(`variant-stock-${variant.id}`)

    const { error: varErr } = await supabase
      .from('product_variants')
      .update({ stock: nextStock, is_available: nextAvailable })
      .eq('id', variant.id)

    if (varErr) {
      setBusyKey(null)
      setActionError(varErr.message || 'No se pudo actualizar el stock de la variante.')
      return
    }

    const totalProductStock = (product.product_variants || []).reduce((sum, v) => {
      if (v.id === variant.id) return sum + nextStock
      return sum + (getVariantStock(v) ?? 0)
    }, 0)

    await supabase.from('products').update({ stock: totalProductStock }).eq('id', product.id)

    setBusyKey(null)
    setEditingStockKey(null)
    setToastMsg(`${variant.name}: ${nextStock} uds.`)
    await onRefresh()
  }

  async function saveVariantPrice(variant, nextPrice) {
    setActionError('')
    setBusyKey(`variant-${variant.id}`)
    const { error } = await supabase
      .from('product_variants')
      .update({ price: nextPrice })
      .eq('id', variant.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el precio de la variante.')
      return
    }
    setEditingPriceKey(null)
    setToastMsg(`${variant.name}: ${formatSoles(nextPrice)}.`)
    await onRefresh()
  }

  async function saveVariantCostPrice(variant, nextCost) {
    setActionError('')
    setBusyKey(`variant-cost-${variant.id}`)
    const { error } = await supabase
      .from('product_variants')
      .update({ cost_price: nextCost })
      .eq('id', variant.id)
    setBusyKey(null)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el costo de la variante.')
      return
    }
    setEditingPriceKey(null)
    setToastMsg(
      nextCost === null
        ? `Costo eliminado en ${variant.name}.`
        : `Costo de ${variant.name}: ${formatSoles(nextCost)}.`
    )
    await onRefresh()
  }

  function handleDelete(product) {
    setProductToDelete(product)
  }

  async function confirmDeleteProduct() {
    if (!productToDelete) return
    setDeletingProduct(true)
    setActionError('')
    const { error } = await supabase.from('products').delete().eq('id', productToDelete.id)
    setDeletingProduct(false)
    if (error) {
      setActionError(error.message || 'No se pudo eliminar el producto.')
      setProductToDelete(null)
      return
    }
    const deletedName = productToDelete.name
    setProductToDelete(null)
    setToastMsg(`"${deletedName}" eliminado.`)
    await onRefresh()
  }

  const quickFilters = [
    { id: 'all', label: 'Todos', count: statusCounts.all },
    { id: 'active', label: 'Activos', count: statusCounts.active },
    { id: 'out_of_stock', label: 'Sin stock', count: statusCounts.out_of_stock },
    { id: 'low_stock', label: 'Stock bajo', count: statusCounts.low_stock },
    { id: 'featured', label: 'Destacados', count: statusCounts.featured },
    { id: 'hidden', label: 'Ocultos', count: statusCounts.hidden },
  ]

  return (
    <div className="flex flex-col gap-4">
      {/* Subtle Non-blocking Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-40 rounded-2xl bg-capitana-navy text-white px-4 py-3 shadow-lg flex items-center gap-2 text-xs sm:text-sm font-medium animate-cart-toast"
        >
          <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <span>{toastMsg}</span>
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-error flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Cerrar error"
            className="p-1 text-error hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search + Category + Quick Filter Pills */}
      <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 flex items-center gap-1.5 min-h-11 rounded-full bg-surface-low border border-outline-variant pl-4 pr-1.5 py-1.5 focus-within:border-capitana-purple focus-within:bg-white transition-colors">
            <Search className="w-4 h-4 text-capitana-purple mr-0.5 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setScannedNotFoundCode('')
                setCurrentPage(1)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && search.trim()) {
                  e.preventDefault()
                  handleBarcodeScanned(search)
                }
              }}
              placeholder="Buscar producto, categoría, tono o código..."
              className="w-full bg-transparent text-base sm:text-sm text-capitana-navy focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setScannedNotFoundCode('')
                  setCurrentPage(1)
                }}
                aria-label="Limpiar búsqueda"
                className="p-1.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSearchScanner(true)}
              title="Escanear código de barras con cámara"
              aria-label="Escanear código de barras"
              className="inline-flex items-center justify-center gap-1.5 min-h-9 rounded-full bg-capitana-lilac text-capitana-purple hover:bg-surface-high active:scale-95 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer shrink-0"
            >
              <ScanBarcode className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Escanear</span>
            </button>
          </div>

          <CategorySearchSelect
            value={categoryFilter}
            onChange={(val) => {
              setCategoryFilter(val)
              setCurrentPage(1)
            }}
            parentCategories={parentCategories}
            childrenByParentId={childrenByParentId}
            emptyOptionLabel="Todas las categorías"
            emptyOptionValue="all"
            parentWithChildrenSuffix="(Todo)"
            placeholder="Buscar categoría..."
            ariaLabel="Filtrar por categoría"
            rounded="full"
            className="sm:w-56"
          />

          <button
            type="button"
            onClick={() => openNewModal()}
            className="inline-flex items-center justify-center gap-2 min-h-11 rounded-full bg-capitana-purple text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Producto</span>
          </button>
        </div>

        {/* Quick action when a scanned barcode has no matching product yet */}
        {scannedNotFoundCode && filtered.length === 0 && (
          <div className="rounded-2xl bg-capitana-lilac/45 border border-capitana-purple/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white text-capitana-purple flex items-center justify-center shrink-0">
                <Barcode className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-capitana-navy leading-snug">
                  No se encontró un producto con el código{' '}
                  <span className="font-mono text-capitana-purple">{scannedNotFoundCode}</span>
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Puedes registrarlo ahora con este código prellenado.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openNewModal(scannedNotFoundCode)}
              className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Crear producto con este código</span>
            </button>
          </div>
        )}

        {/* 1-Tap Status Filter Chips */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {quickFilters.map((f) => {
              const active = statusFilter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f.id)
                    setCurrentPage(1)
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-10 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                    active
                      ? 'bg-capitana-navy text-white'
                      : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-on-surface-variant'
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              )
            })}
          </div>

          <span className="text-xs font-medium text-on-surface-variant tabular-nums">
            {filtered.length === 0
              ? `Mostrando 0 de ${products.length}`
              : `Mostrando ${pageStartIndex + 1}–${pageEndIndex} de ${filtered.length}${
                  filtered.length !== products.length ? ` (${products.length} total)` : ''
                }`}
          </span>
        </div>
      </div>

      {/* Tablet & Mobile Touch Card Grid (< xl) */}
      <div className="xl:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-3xl bg-white border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
            No se encontraron productos. Crea uno nuevo con “Nuevo Producto”.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedProducts.map((product) => {
              const { thumb, priceLabel, costLabel, simpleProfit, productStock, hasVariants } =
                getProductRowMeta(product)
              const isExpanded = expandedVariantProductIds.has(product.id)
              const priceKey = `product-${product.id}`
              const costKey = `product-cost-${product.id}`

              return (
                <article
                  key={product.id}
                  className="rounded-3xl bg-white border border-outline-variant p-4 flex flex-col justify-between gap-3.5 shadow-xs"
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="w-20 h-20 rounded-2xl bg-capitana-lilac/50 overflow-hidden border border-outline-variant shrink-0 cursor-pointer"
                      aria-label={`Editar ${product.name}`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base text-capitana-navy leading-snug line-clamp-2">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          disabled={busyKey === `toggle-is_featured-${product.id}`}
                          onClick={() => toggleField(product, 'is_featured')}
                          title="Destacar en portada"
                          aria-label={
                            product.is_featured ? 'Quitar de destacados' : 'Destacar en portada'
                          }
                          className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer ${
                            product.is_featured
                              ? 'bg-capitana-lilac border-capitana-purple text-capitana-purple'
                              : 'bg-surface-low border-outline-variant text-on-surface-variant'
                          }`}
                        >
                          <Star
                            className="w-4 h-4"
                            fill={product.is_featured ? 'currentColor' : 'none'}
                          />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full bg-surface-low border border-outline-variant/70 px-2.5 py-0.5 font-medium text-capitana-navy">
                          {product.categories?.name || 'Sin categoría'}
                        </span>
                        <span className="text-on-surface-variant">
                          • {GENDER_LABELS[product.gender] || product.gender}
                        </span>
                        {product.barcode && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-capitana-lilac/45 px-2 py-0.5 font-mono text-[11px] font-semibold text-capitana-purple">
                            <Barcode className="w-3 h-3 shrink-0" />
                            <span>{product.barcode}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                        <div className="flex flex-col items-start gap-1">
                          {!hasVariants && editingPriceKey === priceKey ? (
                            <InlinePriceEditor
                              value={product.base_price}
                              disabled={busyKey === priceKey}
                              label="precio de venta"
                              onCancel={() => setEditingPriceKey(null)}
                              onSave={(val) => saveSimplePrice(product, val)}
                            />
                          ) : !hasVariants ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStockKey(null)
                                setEditingPriceKey(priceKey)
                              }}
                              title="Toca para editar precio rápido"
                              className="inline-flex items-center gap-1 font-display text-base font-extrabold text-capitana-purple hover:underline tabular-nums cursor-pointer"
                            >
                              <span>{priceLabel}</span>
                              <Pencil className="w-3 h-3 opacity-60" />
                            </button>
                          ) : (
                            <span className="font-display text-base font-extrabold text-capitana-purple tabular-nums">
                              {priceLabel}
                            </span>
                          )}

                          {!hasVariants && editingPriceKey === costKey ? (
                            <InlinePriceEditor
                              value={product.cost_price}
                              disabled={busyKey === costKey}
                              allowEmpty
                              placeholder="Costo"
                              label="precio de costo"
                              onCancel={() => setEditingPriceKey(null)}
                              onSave={(val) => saveSimpleCostPrice(product, val)}
                            />
                          ) : !hasVariants ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStockKey(null)
                                setEditingPriceKey(costKey)
                              }}
                              title="Toca para editar precio de costo"
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant hover:text-capitana-navy tabular-nums cursor-pointer"
                            >
                              <span>{costLabel ? `Costo: ${costLabel}` : '+ Añadir costo'}</span>
                              {simpleProfit !== null && (
                                <span
                                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                    simpleProfit > 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-red-100 text-red-700'
                                  }`}
                                >
                                  {simpleProfit >= 0 ? '+' : ''}
                                  {formatSoles(simpleProfit)}
                                </span>
                              )}
                            </button>
                          ) : costLabel ? (
                            <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                              Costo: {costLabel}
                            </span>
                          ) : null}
                        </div>

                        {hasVariants ? (
                          <button
                            type="button"
                            onClick={() => toggleExpandVariants(product.id)}
                            className="inline-flex items-center gap-1 rounded-full bg-capitana-lilac/70 text-capitana-purple px-2.5 py-1 text-xs font-bold cursor-pointer hover:bg-capitana-lilac"
                          >
                            <span>{product.product_variants.length} opciones</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-on-surface-variant">Sin variantes</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expandable Inline Variants Editor */}
                  {hasVariants && isExpanded && (
                    <QuickVariantsPanel
                      product={product}
                      layout="card"
                      busyKey={busyKey}
                      editingPriceKey={editingPriceKey}
                      setEditingPriceKey={setEditingPriceKey}
                      editingStockKey={editingStockKey}
                      setEditingStockKey={setEditingStockKey}
                      onSetVariantStock={saveVariantStock}
                      onSaveVariantPrice={saveVariantPrice}
                      onSaveVariantCostPrice={saveVariantCostPrice}
                    />
                  )}

                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-low/80 border border-outline-variant/60 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {!hasVariants && editingStockKey === `stock-${product.id}` ? (
                        <InlineStockEditor
                          value={productStock ?? 0}
                          disabled={busyKey === `stock-${product.id}`}
                          onCancel={() => setEditingStockKey(null)}
                          onSave={(val) => saveSimpleStock(product, val)}
                        />
                      ) : (
                        <>
                          {!hasVariants && (
                            <button
                              type="button"
                              disabled={
                                busyKey === `stock-${product.id}` || (productStock ?? 0) <= 0
                              }
                              onClick={() => adjustSimpleStock(product, -1)}
                              aria-label="Disminuir stock"
                              className="w-10 h-10 rounded-full border border-outline-variant bg-white flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-35 transition-all cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                          )}
                          {!hasVariants ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPriceKey(null)
                                setEditingStockKey(`stock-${product.id}`)
                              }}
                              title="Toca para editar stock rápido"
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-display font-bold tabular-nums hover:ring-2 hover:ring-capitana-purple/30 transition-all cursor-pointer ${getStockBadgeClass(productStock)}`}
                            >
                              <span>{getStockLabel(productStock)}</span>
                              <Pencil className="w-3 h-3 opacity-60" />
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-display font-bold tabular-nums ${getStockBadgeClass(productStock)}`}
                            >
                              {getStockLabel(productStock)}
                            </span>
                          )}
                          {!hasVariants && (
                            <button
                              type="button"
                              disabled={busyKey === `stock-${product.id}`}
                              onClick={() => adjustSimpleStock(product, 1)}
                              aria-label="Aumentar stock"
                              className="w-10 h-10 rounded-full border border-outline-variant bg-white flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-35 transition-all cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busyKey === `toggle-is_active-${product.id}`}
                      onClick={() => toggleField(product, 'is_active')}
                      className={`inline-flex items-center gap-1.5 min-h-10 rounded-full px-3.5 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer ${
                        product.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {product.is_active ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                      <span>{product.is_active ? 'Activo' : 'Oculto'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 rounded-2xl bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCloneModal(product)}
                      title="Clonar producto"
                      aria-label="Clonar"
                      className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-2xl bg-capitana-lilac/70 text-capitana-purple hover:bg-capitana-lilac active:scale-95 px-3.5 py-2 font-display text-xs font-bold transition-all cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Clonar</span>
                    </button>
                    <Link
                      to={`/producto/${product.id}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Ver en tienda"
                      aria-label="Ver en tienda"
                      className="w-11 h-11 rounded-2xl bg-surface-low border border-outline-variant/60 text-on-surface-variant hover:text-capitana-purple hover:bg-capitana-lilac flex items-center justify-center shrink-0 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(product)}
                      aria-label="Eliminar"
                      className="w-11 h-11 rounded-2xl bg-red-50 text-error hover:bg-red-100 active:scale-95 flex items-center justify-center shrink-0 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Desktop Table (xl+) */}
      <div className="hidden xl:block rounded-3xl bg-white border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-low border-b border-outline-variant text-[11px] font-display uppercase tracking-wider text-on-surface-variant">
                <th className="py-3.5 px-4">Producto</th>
                <th className="py-3.5 px-4">Categoría</th>
                <th className="py-3.5 px-4">Precio / Costo (S/)</th>
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4">Variantes</th>
                <th className="py-3.5 px-4">Visibilidad</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-on-surface-variant">
                    No se encontraron productos. Crea uno nuevo con “Nuevo Producto”.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => {
                  const { thumb, priceLabel, costLabel, simpleProfit, productStock, hasVariants } =
                    getProductRowMeta(product)
                  const isExpanded = expandedVariantProductIds.has(product.id)
                  const priceKey = `product-${product.id}`
                  const costKey = `product-cost-${product.id}`

                  return (
                    <Fragment key={product.id}>
                      <tr className="hover:bg-surface-low/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="w-12 h-12 rounded-xl bg-capitana-lilac/50 overflow-hidden border border-outline-variant shrink-0 cursor-pointer"
                              aria-label={`Editar ${product.name}`}
                            >
                              {thumb && (
                                <img
                                  src={thumb}
                                  alt={product.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </button>
                            <div>
                              <button
                                type="button"
                                onClick={() => openEditModal(product)}
                                className="font-bold text-capitana-navy hover:text-capitana-purple text-left leading-snug cursor-pointer"
                              >
                                {product.name}
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <p className="text-xs text-on-surface-variant">
                                  {GENDER_LABELS[product.gender] || product.gender}
                                </p>
                                {product.barcode && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-capitana-lilac/45 px-2 py-0.2 font-mono text-[11px] font-semibold text-capitana-purple">
                                    <Barcode className="w-3 h-3 shrink-0" />
                                    <span>{product.barcode}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-xs text-on-surface-variant">
                          <span className="rounded-full bg-surface-low border border-outline-variant/70 px-2.5 py-1 font-medium text-capitana-navy">
                            {product.categories?.name || 'Sin categoría'}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            {!hasVariants && editingPriceKey === priceKey ? (
                              <InlinePriceEditor
                                value={product.base_price}
                                disabled={busyKey === priceKey}
                                label="precio de venta"
                                onCancel={() => setEditingPriceKey(null)}
                                onSave={(val) => saveSimplePrice(product, val)}
                              />
                            ) : !hasVariants ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStockKey(null)
                                  setEditingPriceKey(priceKey)
                                }}
                                title="Clic para editar precio rápido"
                                className="inline-flex items-center gap-1.5 font-display font-bold text-capitana-purple hover:underline tabular-nums cursor-pointer"
                              >
                                <span>{priceLabel}</span>
                                <Pencil className="w-3 h-3 opacity-50" />
                              </button>
                            ) : (
                              <span className="font-display font-bold text-capitana-purple tabular-nums">
                                {priceLabel}
                              </span>
                            )}

                            {!hasVariants && editingPriceKey === costKey ? (
                              <InlinePriceEditor
                                value={product.cost_price}
                                disabled={busyKey === costKey}
                                allowEmpty
                                placeholder="Costo"
                                label="precio de costo"
                                onCancel={() => setEditingPriceKey(null)}
                                onSave={(val) => saveSimpleCostPrice(product, val)}
                              />
                            ) : !hasVariants ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStockKey(null)
                                  setEditingPriceKey(costKey)
                                }}
                                title="Clic para editar precio de costo"
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant hover:text-capitana-navy tabular-nums cursor-pointer"
                              >
                                <span>{costLabel ? `Costo: ${costLabel}` : '+ Costo'}</span>
                                {simpleProfit !== null && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                      simpleProfit > 0
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-red-100 text-red-700'
                                    }`}
                                  >
                                    {simpleProfit >= 0 ? '+' : ''}
                                    {formatSoles(simpleProfit)}
                                  </span>
                                )}
                              </button>
                            ) : costLabel ? (
                              <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                                Costo: {costLabel}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {!hasVariants && editingStockKey === `stock-${product.id}` ? (
                              <InlineStockEditor
                                value={productStock ?? 0}
                                disabled={busyKey === `stock-${product.id}`}
                                onCancel={() => setEditingStockKey(null)}
                                onSave={(val) => saveSimpleStock(product, val)}
                              />
                            ) : (
                              <>
                                {!hasVariants && (
                                  <button
                                    type="button"
                                    disabled={
                                      busyKey === `stock-${product.id}` ||
                                      (productStock ?? 0) <= 0
                                    }
                                    onClick={() => adjustSimpleStock(product, -1)}
                                    aria-label="Disminuir stock"
                                    className="w-8 h-8 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac disabled:opacity-35 cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {!hasVariants ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPriceKey(null)
                                      setEditingStockKey(`stock-${product.id}`)
                                    }}
                                    title="Clic para editar stock rápido"
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums hover:ring-2 hover:ring-capitana-purple/30 transition-all cursor-pointer ${getStockBadgeClass(productStock)}`}
                                  >
                                    <span>{getStockLabel(productStock)}</span>
                                    <Pencil className="w-2.5 h-2.5 opacity-60" />
                                  </button>
                                ) : (
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums ${getStockBadgeClass(productStock)}`}
                                  >
                                    {getStockLabel(productStock)}
                                  </span>
                                )}
                                {!hasVariants && (
                                  <button
                                    type="button"
                                    disabled={busyKey === `stock-${product.id}`}
                                    onClick={() => adjustSimpleStock(product, 1)}
                                    aria-label="Aumentar stock"
                                    className="w-8 h-8 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac disabled:opacity-35 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {hasVariants ? (
                            <button
                              type="button"
                              onClick={() => toggleExpandVariants(product.id)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                                isExpanded
                                  ? 'bg-capitana-purple text-white'
                                  : 'bg-capitana-lilac/70 text-capitana-purple hover:bg-capitana-lilac'
                              }`}
                            >
                              <span>{product.product_variants.length} opciones</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="text-on-surface-variant">Único</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === `toggle-is_active-${product.id}`}
                              onClick={() => toggleField(product, 'is_active')}
                              title={product.is_active ? 'Ocultar en tienda' : 'Mostrar en tienda'}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                product.is_active
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              {product.is_active ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                              <span>{product.is_active ? 'Activo' : 'Oculto'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyKey === `toggle-is_featured-${product.id}`}
                              onClick={() => toggleField(product, 'is_featured')}
                              title="Destacar en portada"
                              className={`p-1.5 rounded-full border cursor-pointer ${
                                product.is_featured
                                  ? 'bg-capitana-lilac border-capitana-purple text-capitana-purple'
                                  : 'bg-white border-outline-variant text-on-surface-variant hover:border-capitana-purple/60'
                              }`}
                            >
                              <Star
                                className="w-3.5 h-3.5"
                                fill={product.is_featured ? 'currentColor' : 'none'}
                              />
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/producto/${product.id}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Ver en tienda"
                              className="p-2 rounded-xl bg-surface-low text-on-surface-variant hover:text-capitana-purple hover:bg-capitana-lilac"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => openCloneModal(product)}
                              title="Clonar producto"
                              className="p-2 rounded-xl bg-surface-low text-capitana-purple hover:bg-capitana-lilac cursor-pointer"
                              aria-label="Clonar"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              title="Editar producto"
                              className="p-2 rounded-xl bg-surface-low text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
                              aria-label="Editar"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(product)}
                              className="p-2 rounded-xl bg-red-50 text-error hover:bg-red-100 cursor-pointer"
                              aria-label="Eliminar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {hasVariants && isExpanded && (
                        <tr className="bg-surface-low/30">
                          <td colSpan="7" className="px-4 py-3">
                            <QuickVariantsPanel
                              product={product}
                              layout="table"
                              busyKey={busyKey}
                              editingPriceKey={editingPriceKey}
                              setEditingPriceKey={setEditingPriceKey}
                              editingStockKey={editingStockKey}
                              setEditingStockKey={setEditingStockKey}
                              onSetVariantStock={saveVariantStock}
                              onSaveVariantPrice={saveVariantPrice}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <nav
          aria-label="Paginación de productos"
          className="rounded-2xl bg-white border border-outline-variant px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3"
        >
          <span className="text-xs font-medium text-on-surface-variant tabular-nums">
            Página <strong className="text-capitana-navy">{safePage}</strong> de{' '}
            <strong className="text-capitana-navy">{totalPages}</strong> • Mostrando{' '}
            {pageStartIndex + 1}–{pageEndIndex} de {filtered.length} productos
          </span>

          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => goToPage(safePage - 1)}
              aria-label="Página anterior"
              className="inline-flex items-center gap-1 min-h-10 rounded-full border border-outline-variant bg-surface-low px-3.5 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Anterior</span>
            </button>

            {paginationItems.map((item) =>
              typeof item === 'string' ? (
                <span
                  key={item}
                  aria-hidden="true"
                  className="px-1.5 text-xs font-bold text-on-surface-variant select-none"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => goToPage(item)}
                  aria-label={`Ir a página ${item}`}
                  aria-current={item === safePage ? 'page' : undefined}
                  className={`min-w-10 h-10 rounded-full px-2.5 text-xs font-display font-bold tabular-nums active:scale-95 transition-all cursor-pointer ${
                    item === safePage
                      ? 'bg-capitana-purple text-white shadow-xs'
                      : 'bg-surface-low border border-outline-variant/70 text-capitana-navy hover:bg-capitana-lilac'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => goToPage(safePage + 1)}
              aria-label="Página siguiente"
              className="inline-flex items-center gap-1 min-h-10 rounded-full border border-outline-variant bg-surface-low px-3.5 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
            >
              <span className="hidden sm:inline">Siguiente</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}

      {modalState.open && (
        <ProductFormModal
          initialForm={modalState.initialForm}
          initialVariants={modalState.initialVariants}
          clonedFromName={modalState.clonedFromName}
          products={products}
          parentCategories={parentCategories}
          childrenByParentId={childrenByParentId}
          onClose={closeModal}
          onSaved={async ({ keepOpen = false, message = '' } = {}) => {
            if (!keepOpen) closeModal()
            if (message) setToastMsg(message)
            await onRefresh()
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(productToDelete)}
        tone="danger"
        loading={deletingProduct}
        title="¿Eliminar producto?"
        description={
          productToDelete
            ? `Se eliminará "${productToDelete.name}" junto con todas sus variantes. Esta acción no se puede deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        onCancel={() => setProductToDelete(null)}
        onConfirm={confirmDeleteProduct}
      />

      <BarcodeScannerModal
        open={showSearchScanner}
        title="Buscar por código de barras"
        subtitle="Escanea un producto para encontrarlo o registrarlo."
        onDetected={(code) => {
          setShowSearchScanner(false)
          handleBarcodeScanned(code)
        }}
        onClose={() => setShowSearchScanner(false)}
      />
    </div>
  )
}
