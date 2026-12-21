import {
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GENDER_LABELS } from '../../config/storeInfo'
import {
  buildCategoryTree,
  getProductPriceSummary,
  getProductStock,
  isProductOutOfStock,
} from '../../lib/catalogService'
import { supabase } from '../../lib/supabase'
import { formatSoles } from '../../utils/whatsapp'
import { ProductFormModal } from './ProductFormModal'

const EMPTY_PRODUCT = {
  id: null,
  name: '',
  category_id: '',
  description: '',
  base_price: '',
  original_price: '',
  stock: 1,
  gender: 'mujer',
  tags: [],
  is_featured: false,
  is_active: true,
  image_url: '',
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

function getProductRowMeta(product) {
  const thumb =
    product.image_url ||
    product.product_variants?.find((v) => v.image_url)?.image_url ||
    ''
  const priceSummary = getProductPriceSummary(product)
  const priceLabel = priceSummary.hasRange
    ? `${formatSoles(priceSummary.min)} – ${formatSoles(priceSummary.max)}`
    : formatSoles(priceSummary.min)
  const productStock = getProductStock(product)
  const hasVariants = (product.product_variants?.length || 0) > 0
  return { thumb, priceLabel, productStock, hasVariants }
}

export function AdminProductsTab({ products, categories, onRefresh, defaultOpenNew = false }) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [actionError, setActionError] = useState('')

  const [modalState, setModalState] = useState(() =>
    defaultOpenNew
      ? {
          open: true,
          initialForm: { ...EMPTY_PRODUCT, category_id: categories[0]?.id || '' },
          initialVariants: [],
          clonedFromName: null,
        }
      : { open: false, initialForm: null, initialVariants: [], clonedFromName: null }
  )

  const { parents: parentCategories, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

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
      const inVariants = (p.product_variants || []).some((v) =>
        v.name?.toLowerCase().includes(q)
      )
      return (
        p.name?.toLowerCase().includes(q) ||
        p.categories?.name?.toLowerCase().includes(q) ||
        inVariants
      )
    })
  }, [products, categoryFilter, childrenByParentId, statusFilter, search])

  function openNewModal() {
    setModalState({
      open: true,
      initialForm: { ...EMPTY_PRODUCT, category_id: categories[0]?.id || '' },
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
        stock: product.stock ?? 1,
        gender: product.gender || 'mujer',
        tags: Array.isArray(product.tags) ? [...product.tags] : [],
        is_featured: Boolean(product.is_featured),
        is_active: product.is_active !== false,
        image_url: '',
      },
      initialVariants: (product.product_variants || []).map((v) => ({
        id: null,
        tempId: crypto.randomUUID(),
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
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
        stock: product.stock ?? 1,
        gender: product.gender || 'mujer',
        tags: Array.isArray(product.tags) ? product.tags : [],
        is_featured: Boolean(product.is_featured),
        is_active: product.is_active !== false,
        image_url: product.image_url || '',
      },
      initialVariants: (product.product_variants || []).map((v) => ({
        id: v.id,
        tempId: v.id,
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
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

  async function toggleField(product, field) {
    setActionError('')
    const { error } = await supabase
      .from('products')
      .update({ [field]: !product[field] })
      .eq('id', product.id)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el producto.')
      return
    }
    await onRefresh()
  }

  async function adjustSimpleStock(product, delta) {
    setActionError('')
    const current = getProductStock(product) ?? 0
    const nextStock = Math.max(0, current + delta)
    const { error } = await supabase
      .from('products')
      .update({ stock: nextStock })
      .eq('id', product.id)
    if (error) {
      setActionError(error.message || 'No se pudo actualizar el stock.')
      return
    }
    await onRefresh()
  }

  async function handleDelete(product) {
    if (!window.confirm(`¿Eliminar "${product.name}" y todas sus variantes?`)) return
    setActionError('')
    const { error } = await supabase.from('products').delete().eq('id', product.id)
    if (error) {
      setActionError(error.message || 'No se pudo eliminar el producto.')
      return
    }
    await onRefresh()
  }

  return (
    <div className="flex flex-col gap-5">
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

      {/* Filter & Actions Bento Bar */}
      <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-wrap items-center gap-2.5">
          <div className="sm:col-span-2 flex items-center min-h-11 rounded-full bg-surface-low border border-outline-variant px-4 py-2 xl:w-72 focus-within:border-capitana-purple">
            <Search className="w-4 h-4 text-capitana-purple mr-2 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto o variante..."
              className="w-full bg-transparent text-base sm:text-sm text-capitana-navy focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="p-1.5 -mr-1.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por categoría"
            className="min-h-11 rounded-full bg-surface-low border border-outline-variant px-4 py-2 text-base sm:text-sm font-medium text-capitana-navy focus:outline-none focus:border-capitana-purple cursor-pointer"
          >
            <option value="all">Todas las categorías</option>
            {parentCategories.map((parent) => {
              const subs = childrenByParentId.get(parent.id) || []
              if (subs.length === 0) {
                return (
                  <option key={parent.id} value={parent.id}>
                    {parent.name}
                  </option>
                )
              }
              return (
                <optgroup key={parent.id} label={parent.name}>
                  <option value={parent.id}>Todo {parent.name}</option>
                  {subs.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </optgroup>
              )
            })}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrar por estado"
            className="min-h-11 rounded-full bg-surface-low border border-outline-variant px-4 py-2 text-base sm:text-sm font-medium text-capitana-navy focus:outline-none focus:border-capitana-purple cursor-pointer"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activos en tienda</option>
            <option value="hidden">Ocultos</option>
            <option value="featured">Destacados en portada</option>
            <option value="out_of_stock">Sin stock (0)</option>
            <option value="low_stock">Stock bajo (1–3)</option>
          </select>

          <div className="sm:col-span-2 xl:ml-auto flex items-center justify-between xl:justify-end gap-3 pt-1 xl:pt-0">
            <span className="text-xs font-medium text-on-surface-variant tabular-nums">
              {filtered.length} de {products.length} productos
            </span>
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center justify-center gap-2 min-h-11 rounded-full bg-capitana-purple text-white px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Producto</span>
            </button>
          </div>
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
            {filtered.map((product) => {
              const { thumb, priceLabel, productStock, hasVariants } = getProductRowMeta(product)

              return (
                <article
                  key={product.id}
                  className="rounded-3xl bg-white border border-outline-variant p-4 flex flex-col justify-between gap-3.5 shadow-xs"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-20 h-20 rounded-2xl bg-capitana-lilac/50 overflow-hidden border border-outline-variant shrink-0">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base text-capitana-navy leading-snug line-clamp-2">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => toggleField(product, 'is_featured')}
                          title="Destacar en portada"
                          aria-label={
                            product.is_featured ? 'Quitar de destacados' : 'Destacar en portada'
                          }
                          className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer ${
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
                      </div>

                      <div className="flex items-baseline justify-between gap-2 pt-0.5">
                        <span className="font-display text-base font-extrabold text-capitana-purple tabular-nums">
                          {priceLabel}
                        </span>
                        <span className="text-xs text-on-surface-variant tabular-nums">
                          {product.product_variants?.length || 0} opciones
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-low/80 border border-outline-variant/60 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {!hasVariants && (
                        <button
                          type="button"
                          disabled={(productStock ?? 0) <= 0}
                          onClick={() => adjustSimpleStock(product, -1)}
                          aria-label="Disminuir stock"
                          className="w-10 h-10 rounded-full border border-outline-variant bg-white flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 disabled:opacity-35 transition-all cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-display font-bold tabular-nums ${getStockBadgeClass(productStock)}`}
                      >
                        {getStockLabel(productStock)}
                      </span>
                      {!hasVariants && (
                        <button
                          type="button"
                          onClick={() => adjustSimpleStock(product, 1)}
                          aria-label="Aumentar stock"
                          className="w-10 h-10 rounded-full border border-outline-variant bg-white flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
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

                  <div className="flex items-center gap-2 pt-1">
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
                <th className="py-3.5 px-4">Precio (S/)</th>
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
                filtered.map((product) => {
                  const { thumb, priceLabel, productStock, hasVariants } =
                    getProductRowMeta(product)

                  return (
                    <tr key={product.id} className="hover:bg-surface-low/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-capitana-lilac/50 overflow-hidden border border-outline-variant shrink-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-capitana-navy leading-snug">
                              {product.name}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              {GENDER_LABELS[product.gender] || product.gender}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant">
                        <span className="rounded-full bg-surface-low border border-outline-variant/70 px-2.5 py-1 font-medium text-capitana-navy">
                          {product.categories?.name || 'Sin categoría'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-display font-bold text-capitana-purple tabular-nums whitespace-nowrap">
                        {priceLabel}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {!hasVariants && (
                            <button
                              type="button"
                              disabled={(productStock ?? 0) <= 0}
                              onClick={() => adjustSimpleStock(product, -1)}
                              aria-label="Disminuir stock"
                              className="w-8 h-8 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums ${getStockBadgeClass(productStock)}`}
                          >
                            {getStockLabel(productStock)}
                          </span>
                          {!hasVariants && (
                            <button
                              type="button"
                              onClick={() => adjustSimpleStock(product, 1)}
                              aria-label="Aumentar stock"
                              className="w-8 h-8 rounded-full border border-outline-variant bg-surface-low flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant tabular-nums">
                        {product.product_variants?.length || 0} opciones
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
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
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalState.open && (
        <ProductFormModal
          initialForm={modalState.initialForm}
          initialVariants={modalState.initialVariants}
          clonedFromName={modalState.clonedFromName}
          products={products}
          parentCategories={parentCategories}
          childrenByParentId={childrenByParentId}
          onClose={closeModal}
          onSaved={async () => {
            closeModal()
            await onRefresh()
          }}
        />
      )}
    </div>
  )
}
