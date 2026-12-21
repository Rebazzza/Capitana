import {
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { COLLECTION_TAGS, GENDER_LABELS, VARIANT_TYPE_LABELS } from '../../config/storeInfo'
import {
  buildCategoryTree,
  getProductPriceSummary,
  getProductStock,
  isProductOutOfStock,
} from '../../lib/catalogService'
import { uploadImageToCloudinary } from '../../lib/cloudinary'
import { supabase } from '../../lib/supabase'
import { formatSoles } from '../../utils/whatsapp'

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

function createEmptyVariant(basePrice = '') {
  return {
    id: null,
    tempId: crypto.randomUUID(),
    variant_type: 'tono',
    name: '',
    color_hex: '#5B1B82',
    price: basePrice,
    stock: 1,
    image_url: '',
    is_available: true,
  }
}

export function AdminProductsTab({ products, categories, onRefresh, defaultOpenNew = false }) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [isModalOpen, setIsModalOpen] = useState(defaultOpenNew)
  const [form, setForm] = useState(() => ({
    ...EMPTY_PRODUCT,
    category_id: categories[0]?.id || '',
  }))
  const [variants, setVariants] = useState([])
  const [deletedVariantIds, setDeletedVariantIds] = useState([])
  const [saving, setSaving] = useState(false)
  const [uploadingField, setUploadingField] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [clonedFromName, setClonedFromName] = useState(null)

  const { parents: parentCategories, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const filtered = products.filter((p) => {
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

    const q = search.trim().toLowerCase()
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

  function openNewModal() {
    setForm({
      ...EMPTY_PRODUCT,
      category_id: categories[0]?.id || '',
    })
    setVariants([])
    setDeletedVariantIds([])
    setClonedFromName(null)
    setErrorMsg('')
    setIsModalOpen(true)
  }

  function openCloneModal(product) {
    setForm({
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
    })
    setVariants(
      (product.product_variants || []).map((v) => ({
        id: null,
        tempId: crypto.randomUUID(),
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
        stock: v.stock ?? (v.is_available === false ? 0 : 1),
        image_url: '',
        is_available: v.is_available !== false && (v.stock === undefined || Number(v.stock) > 0),
      }))
    )
    setDeletedVariantIds([])
    setClonedFromName(product.name || 'producto')
    setErrorMsg('')
    setIsModalOpen(true)
  }

  function openEditModal(product) {
    setClonedFromName(null)
    setForm({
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
    })
    setVariants(
      (product.product_variants || []).map((v) => ({
        id: v.id,
        tempId: v.id,
        variant_type: v.variant_type || 'tono',
        name: v.name || '',
        color_hex: v.color_hex || '',
        price: v.price ?? '',
        stock: v.stock ?? (v.is_available === false ? 0 : 1),
        image_url: v.image_url || '',
        is_available: v.is_available !== false && (v.stock === undefined || Number(v.stock) > 0),
      }))
    )
    setDeletedVariantIds([])
    setErrorMsg('')
    setIsModalOpen(true)
  }

  async function handleImageUpload(file, target) {
    if (!file) return
    setUploadingField(target)
    setErrorMsg('')
    try {
      const url = await uploadImageToCloudinary(file)
      if (target === 'product') {
        setForm((prev) => ({ ...prev, image_url: url }))
      } else {
        setVariants((prev) =>
          prev.map((v) => (v.tempId === target ? { ...v, image_url: url } : v))
        )
      }
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setUploadingField(null)
    }
  }

  function handleRemoveVariant(variant) {
    if (variant.id) {
      setDeletedVariantIds((prev) => [...prev, variant.id])
    }
    setVariants((prev) => prev.filter((v) => v.tempId !== variant.tempId))
  }

  function handleVariantChange(tempId, field, value) {
    setVariants((prev) =>
      prev.map((v) => {
        if (v.tempId !== tempId) return v
        if (field === 'stock') {
          const parsed = value === '' ? '' : Math.max(0, parseInt(value, 10) || 0)
          return {
            ...v,
            stock: parsed,
            is_available: parsed === '' ? v.is_available : parsed > 0,
          }
        }
        if (field === 'is_available') {
          const currentStock = parseInt(v.stock, 10) || 0
          return {
            ...v,
            is_available: value,
            stock: value ? (currentStock > 0 ? currentStock : 1) : 0,
          }
        }
        return { ...v, [field]: value }
      })
    )
  }

  async function handleSave(e) {
    e.preventDefault()
    const cleanName = form.name.trim()
    const cleanImageUrl = form.image_url.trim()

    if (!cleanName || !form.base_price) {
      setErrorMsg('El nombre y el precio base son obligatorios.')
      return
    }

    const otherProducts = products.filter((p) => p.id !== form.id)
    const normalizedName = cleanName.toLowerCase()
    const duplicateNameProduct = otherProducts.find(
      (p) => (p.name || '').trim().toLowerCase() === normalizedName
    )
    if (duplicateNameProduct) {
      setErrorMsg(
        `Ya existe un producto con el nombre "${duplicateNameProduct.name}". Usa un nombre diferente.`
      )
      return
    }

    const candidateUrls = [
      cleanImageUrl,
      ...variants.map((v) => (v.image_url || '').trim()),
    ].filter(Boolean)

    if (candidateUrls.length > 0) {
      for (const other of otherProducts) {
        const otherUrls = new Set(
          [
            (other.image_url || '').trim(),
            ...(other.product_variants || []).map((v) => (v.image_url || '').trim()),
          ].filter(Boolean)
        )
        const duplicatedUrl = candidateUrls.find((url) => otherUrls.has(url))
        if (duplicatedUrl) {
          setErrorMsg(
            `El enlace de la foto ya está registrado en el producto "${other.name}". Sube o usa una imagen diferente.`
          )
          return
        }
      }
    }

    setSaving(true)
    setErrorMsg('')

    try {
      const validVariants = variants.filter((v) => v.name.trim())
      const computedStock =
        validVariants.length > 0
          ? validVariants.reduce(
              (sum, v) => sum + (v.is_available ? Math.max(0, parseInt(v.stock, 10) || 0) : 0),
              0
            )
          : Math.max(0, parseInt(form.stock, 10) || 0)

      const productPayload = {
        name: form.name.trim(),
        category_id: form.category_id || null,
        description: form.description.trim() || null,
        base_price: Number(form.base_price),
        original_price: form.original_price ? Number(form.original_price) : null,
        stock: computedStock,
        gender: form.gender,
        tags: Array.isArray(form.tags) ? form.tags : [],
        is_featured: form.is_featured,
        is_active: form.is_active,
        image_url: form.image_url.trim() || null,
      }

      let productId = form.id

      if (productId) {
        const { error } = await supabase
          .from('products')
          .update(productPayload)
          .eq('id', productId)
        if (error) throw error
      } else {
        const { data, error } = await supabase
          .from('products')
          .insert(productPayload)
          .select('id')
          .single()
        if (error) throw error
        productId = data.id
      }

      if (deletedVariantIds.length > 0) {
        const { error } = await supabase
          .from('product_variants')
          .delete()
          .in('id', deletedVariantIds)
        if (error) throw error
      }

      for (const variant of validVariants) {
        const variantStock = variant.is_available
          ? Math.max(0, parseInt(variant.stock, 10) || 0)
          : 0
        const variantPayload = {
          product_id: productId,
          variant_type: variant.variant_type,
          name: variant.name.trim(),
          color_hex: variant.color_hex?.trim() || null,
          price: Number(variant.price || form.base_price),
          stock: variantStock,
          image_url: variant.image_url?.trim() || null,
          is_available: variantStock > 0 && variant.is_available,
        }

        if (variant.id) {
          const { error } = await supabase
            .from('product_variants')
            .update(variantPayload)
            .eq('id', variant.id)
          if (error) throw error
        } else {
          const { error } = await supabase
            .from('product_variants')
            .insert(variantPayload)
          if (error) throw error
        }
      }

      setIsModalOpen(false)
      await onRefresh()
    } catch (err) {
      setErrorMsg(err.message || 'Error al guardar el producto')
    } finally {
      setSaving(false)
    }
  }

  async function toggleField(product, field) {
    const { error } = await supabase
      .from('products')
      .update({ [field]: !product[field] })
      .eq('id', product.id)
    if (!error) await onRefresh()
  }

  async function adjustSimpleStock(product, delta) {
    const current = getProductStock(product) ?? 0
    const nextStock = Math.max(0, current + delta)
    const { error } = await supabase
      .from('products')
      .update({ stock: nextStock })
      .eq('id', product.id)
    if (!error) await onRefresh()
  }

  async function handleDelete(product) {
    if (!window.confirm(`¿Eliminar "${product.name}" y todas sus variantes?`)) return
    const { error } = await supabase.from('products').delete().eq('id', product.id)
    if (!error) await onRefresh()
  }

  return (
    <div className="flex flex-col gap-5">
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
              const thumb =
                product.image_url ||
                product.product_variants?.find((v) => v.image_url)?.image_url
              const priceSummary = getProductPriceSummary(product)
              const priceLabel = priceSummary.hasRange
                ? `${formatSoles(priceSummary.min)} – ${formatSoles(priceSummary.max)}`
                : formatSoles(priceSummary.min)
              const productStock = getProductStock(product)
              const hasVariants = (product.product_variants?.length || 0) > 0

              return (
                <article
                  key={product.id}
                  className="rounded-3xl bg-white border border-outline-variant p-4 flex flex-col justify-between gap-3.5 shadow-xs"
                >
                  {/* Top Info Row */}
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
                          aria-label={product.is_featured ? 'Quitar de destacados' : 'Destacar en portada'}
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

                  {/* Middle Row: Touch Stock Stepper + Visibility Toggle */}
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
                        className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-display font-bold tabular-nums ${
                          productStock === 0
                            ? 'bg-red-100 text-red-800'
                            : productStock !== null && productStock <= 3
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {productStock === null
                          ? '—'
                          : productStock === 0
                            ? 'Sin stock (0)'
                            : `${productStock} uds.`}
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

                  {/* Bottom Touch Action Bar */}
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
                  const thumb =
                    product.image_url ||
                    product.product_variants?.find((v) => v.image_url)?.image_url
                  const priceSummary = getProductPriceSummary(product)
                  const priceLabel = priceSummary.hasRange
                    ? `${formatSoles(priceSummary.min)} – ${formatSoles(priceSummary.max)}`
                    : formatSoles(priceSummary.min)
                  const productStock = getProductStock(product)
                  const hasVariants = (product.product_variants?.length || 0) > 0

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
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums ${
                              productStock === 0
                                ? 'bg-red-100 text-red-800'
                                : productStock !== null && productStock <= 3
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {productStock === null
                              ? '—'
                              : productStock === 0
                                ? 'Sin stock (0)'
                                : `${productStock} uds.`}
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

      {/* Product Modal (Stitch v2 Lilac Header — Tablet-Optimized) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-capitana-navy/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-3xl lg:max-w-4xl bg-white rounded-3xl border border-outline-variant shadow-2xl max-h-[94dvh] flex flex-col overflow-hidden">
            <div className="px-5 sm:px-6 py-4 bg-capitana-lilac border-b border-outline-variant flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-capitana-navy">
                  {form.id
                    ? 'Editar Producto'
                    : clonedFromName
                      ? 'Clonar Producto'
                      : 'Nuevo Producto'}
                </h2>
                <p className="text-xs text-capitana-navy/75 mt-0.5">
                  {clonedFromName
                    ? `Copiado de "${clonedFromName}". Completa el nuevo nombre y sube su foto.`
                    : 'Configura foto, precios en Soles y variantes por tono, modelo, aroma o talla.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Cerrar editor"
                className="w-11 h-11 rounded-full bg-white border border-outline-variant flex items-center justify-center text-capitana-navy hover:bg-surface-low active:scale-95 shrink-0 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">
                {errorMsg && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-error">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Nombre del producto *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Ej. Gloss Capitana Shine"
                      className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
                    />
                  </div>

                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Categoría
                    </label>
                    <select
                      value={form.category_id}
                      onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                      className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
                    >
                      <option value="">Sin categoría</option>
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
                            <option value={parent.id}>{parent.name} (General)</option>
                            {subs.map((sub) => (
                              <option key={sub.id} value={sub.id}>
                                {sub.name}
                              </option>
                            ))}
                          </optgroup>
                        )
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Sección / Género
                    </label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
                    >
                      <option value="mujer">Para Ella (mujer)</option>
                      <option value="hombre">Para Él (hombre)</option>
                      <option value="unisex">Unisex</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Precio base (S/) *
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.10"
                      min="0"
                      required
                      value={form.base_price}
                      onChange={(e) => setForm({ ...form, base_price: e.target.value })}
                      placeholder="29.90"
                      className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm tabular-nums focus:outline-none focus:border-capitana-purple"
                    />
                  </div>

                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Precio anterior / tachado (opcional)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.10"
                      min="0"
                      value={form.original_price}
                      onChange={(e) => setForm({ ...form, original_price: e.target.value })}
                      placeholder="39.90"
                      className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm tabular-nums focus:outline-none focus:border-capitana-purple"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Stock disponible (unidades)
                    </label>
                    {variants.some((v) => v.name.trim()) ? (
                      <div className="min-h-11 flex items-center rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-sm font-display font-bold text-capitana-navy tabular-nums">
                        {variants.reduce(
                          (sum, v) =>
                            sum + (v.name.trim() && v.is_available ? Math.max(0, parseInt(v.stock, 10) || 0) : 0),
                          0
                        )}{' '}
                        <span className="text-xs font-normal text-on-surface-variant ml-1.5">
                          (calculado según variantes)
                        </span>
                      </div>
                    ) : (
                      <input
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="0"
                        value={form.stock}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            stock: e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        placeholder="0"
                        className="w-full sm:w-48 min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm tabular-nums focus:outline-none focus:border-capitana-purple"
                      />
                    )}
                    <p className="text-[11px] text-on-surface-variant mt-1">
                      Si el stock es 0, el producto seguirá visible para consulta por WhatsApp aclarando
                      que no hay stock en inventario.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Descripción
                    </label>
                    <textarea
                      rows="3"
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Describe materiales, acabado o presentación..."
                      className="w-full rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
                    />
                  </div>

                  {/* Main Image Upload + Live Preview */}
                  <div className="sm:col-span-2">
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1.5">
                      Foto principal del producto
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      {form.image_url && (
                        <div className="relative w-16 h-16 shrink-0">
                          <img
                            src={form.image_url}
                            alt={form.name || 'Vista previa'}
                            className="w-16 h-16 rounded-2xl object-cover border border-outline-variant"
                          />
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, image_url: '' })}
                            aria-label="Quitar foto principal"
                            className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-capitana-navy text-white flex items-center justify-center shadow cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <input
                        type="url"
                        value={form.image_url}
                        onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                        placeholder="https://res.cloudinary.com/..."
                        className="flex-1 min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-xs focus:outline-none focus:border-capitana-purple"
                      />
                      <label className="inline-flex items-center justify-center gap-2 min-h-11 rounded-xl bg-capitana-lilac text-capitana-purple px-5 py-2.5 font-display text-xs font-bold cursor-pointer hover:bg-surface-high active:scale-95 transition-all shrink-0">
                        <ImagePlus className="w-4 h-4" />
                        <span>
                          {uploadingField === 'product' ? 'Subiendo...' : 'Subir / Tomar foto'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) =>
                            handleImageUpload(e.target.files?.[0], 'product')
                          }
                        />
                      </label>
                    </div>
                  </div>

                  {/* Collections / Tags */}
                  <div className="sm:col-span-2">
                    <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-2">
                      Colecciones / Etiquetas (opcional)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COLLECTION_TAGS.map((tag) => {
                        const active = (form.tags || []).includes(tag.slug)
                        return (
                          <button
                            key={tag.slug}
                            type="button"
                            onClick={() => {
                              const current = form.tags || []
                              const next = active
                                ? current.filter((t) => t !== tag.slug)
                                : [...current, tag.slug]
                              setForm({ ...form, tags: next })
                            }}
                            className={`min-h-10 rounded-full px-4 py-2 font-display text-xs font-bold active:scale-95 transition-all cursor-pointer ${
                              active
                                ? 'bg-capitana-purple text-white'
                                : 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                            }`}
                          >
                            {tag.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Flags */}
                  <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
                    <label className="inline-flex items-center gap-2.5 min-h-11 rounded-2xl bg-surface-low border border-outline-variant px-4 py-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                        className="accent-capitana-purple w-5 h-5"
                      />
                      <span>Visible en tienda</span>
                    </label>
                    <label className="inline-flex items-center gap-2.5 min-h-11 rounded-2xl bg-surface-low border border-outline-variant px-4 py-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_featured}
                        onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                        className="accent-capitana-purple w-5 h-5"
                      />
                      <span>Destacar en portada (Home)</span>
                    </label>
                  </div>
                </div>

                {/* Variants Section */}
                <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-capitana-navy">
                        Variantes (opcional)
                      </h3>
                      <p className="text-xs text-on-surface-variant">
                        Si el producto tiene tonos, modelos, aromas o tallas con precios distintos,
                        agrégalos aquí.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setVariants((prev) => [...prev, createEmptyVariant(form.base_price)])
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full bg-capitana-lilac text-capitana-purple px-4 py-2 font-display text-xs font-bold hover:bg-surface-high active:scale-95 transition-all cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar variante</span>
                    </button>
                  </div>

                  {variants.map((variant, index) => (
                    <div
                      key={variant.tempId}
                      className="rounded-2xl bg-surface-low border border-outline-variant p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant/60">
                        <span className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-purple">
                          Variante #{index + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-2 min-h-9 rounded-full bg-white border border-outline-variant px-3 py-1 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={variant.is_available}
                              onChange={(e) =>
                                handleVariantChange(
                                  variant.tempId,
                                  'is_available',
                                  e.target.checked
                                )
                              }
                              className="accent-capitana-purple w-4 h-4"
                            />
                            <span>Disponible</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveVariant(variant)}
                            className="w-10 h-10 rounded-xl bg-red-50 text-error hover:bg-red-100 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                            aria-label="Eliminar variante"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                        <div className="col-span-1 md:col-span-2">
                          <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                            Tipo
                          </label>
                          <select
                            value={variant.variant_type}
                            onChange={(e) =>
                              handleVariantChange(variant.tempId, 'variant_type', e.target.value)
                            }
                            className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base sm:text-sm"
                          >
                            {Object.entries(VARIANT_TYPE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-1 md:col-span-4">
                          <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                            Nombre *
                          </label>
                          <input
                            type="text"
                            value={variant.name}
                            onChange={(e) =>
                              handleVariantChange(variant.tempId, 'name', e.target.value)
                            }
                            placeholder="Ej. Tono Rosa Nude"
                            className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base sm:text-sm"
                          />
                        </div>

                        <div className="col-span-1 md:col-span-2">
                          <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                            Precio (S/) *
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.10"
                            min="0"
                            value={variant.price}
                            onChange={(e) =>
                              handleVariantChange(variant.tempId, 'price', e.target.value)
                            }
                            className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base sm:text-sm tabular-nums"
                          />
                        </div>

                        <div className="col-span-1 md:col-span-2">
                          <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                            Stock
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            step="1"
                            min="0"
                            value={variant.stock}
                            onChange={(e) =>
                              handleVariantChange(variant.tempId, 'stock', e.target.value)
                            }
                            className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base sm:text-sm tabular-nums"
                          />
                        </div>

                        <div className="col-span-2 md:col-span-2">
                          <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                            Color HEX
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={variant.color_hex || '#5B1B82'}
                              onChange={(e) =>
                                handleVariantChange(variant.tempId, 'color_hex', e.target.value)
                              }
                              className="w-11 h-11 rounded-xl cursor-pointer border border-outline-variant bg-white p-1 shrink-0"
                            />
                            <input
                              type="text"
                              value={variant.color_hex}
                              onChange={(e) =>
                                handleVariantChange(variant.tempId, 'color_hex', e.target.value)
                              }
                              placeholder="#5B1B82"
                              className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm font-mono"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                        {variant.image_url && (
                          <img
                            src={variant.image_url}
                            alt={variant.name || 'Variante'}
                            className="w-11 h-11 rounded-xl object-cover border border-outline-variant shrink-0"
                          />
                        )}
                        <input
                          type="url"
                          value={variant.image_url}
                          onChange={(e) =>
                            handleVariantChange(variant.tempId, 'image_url', e.target.value)
                          }
                          placeholder="URL de foto para esta variante (opcional)"
                          className="flex-1 min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base sm:text-xs"
                        />
                        <label className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-white border border-outline-variant px-4 py-2 text-xs font-bold text-capitana-purple cursor-pointer hover:bg-capitana-lilac active:scale-95 transition-all shrink-0">
                          <ImagePlus className="w-4 h-4" />
                          <span>
                            {uploadingField === variant.tempId ? 'Subiendo...' : 'Subir foto'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) =>
                              handleImageUpload(e.target.files?.[0], variant.tempId)
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sticky Modal Footer */}
              <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-outline-variant flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-11 rounded-full border border-outline-variant px-5 py-2.5 font-display text-xs font-bold uppercase text-capitana-navy hover:bg-surface-low active:scale-95 transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 rounded-full bg-capitana-purple text-white px-6 py-2.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
