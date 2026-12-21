import { ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  COLLECTION_TAGS,
  DEFAULT_VARIANT_COLOR,
  VARIANT_TYPE_LABELS,
} from '../../config/storeInfo'
import { uploadImageToCloudinary } from '../../lib/cloudinary'
import { supabase } from '../../lib/supabase'

function createEmptyVariant(basePrice = '') {
  return {
    id: null,
    tempId: crypto.randomUUID(),
    variant_type: 'tono',
    name: '',
    color_hex: DEFAULT_VARIANT_COLOR,
    price: basePrice,
    stock: 1,
    image_url: '',
    is_available: true,
  }
}

export function ProductFormModal({
  initialForm,
  initialVariants,
  clonedFromName,
  products,
  parentCategories,
  childrenByParentId,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(initialForm)
  const [variants, setVariants] = useState(initialVariants)
  const [deletedVariantIds, setDeletedVariantIds] = useState([])
  const [saving, setSaving] = useState(false)
  const [uploadingField, setUploadingField] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, saving])

  async function handleImageUpload(e, target) {
    const file = e.target.files?.[0]
    e.target.value = ''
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
              (sum, v) =>
                sum + (v.is_available ? Math.max(0, parseInt(v.stock, 10) || 0) : 0),
              0
            )
          : Math.max(0, parseInt(form.stock, 10) || 0)

      const productPayload = {
        name: cleanName,
        category_id: form.category_id || null,
        description: form.description.trim() || null,
        base_price: Number(form.base_price),
        original_price: form.original_price ? Number(form.original_price) : null,
        stock: computedStock,
        gender: form.gender,
        tags: Array.isArray(form.tags) ? form.tags : [],
        is_featured: form.is_featured,
        is_active: form.is_active,
        image_url: cleanImageUrl || null,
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

      const toInsert = []
      const toUpdate = []

      for (const variant of validVariants) {
        const variantStock = variant.is_available
          ? Math.max(0, parseInt(variant.stock, 10) || 0)
          : 0
        const payload = {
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
          toUpdate.push({ id: variant.id, payload })
        } else {
          toInsert.push(payload)
        }
      }

      const variantOps = []
      if (toInsert.length > 0) {
        variantOps.push(supabase.from('product_variants').insert(toInsert))
      }
      for (const item of toUpdate) {
        variantOps.push(
          supabase.from('product_variants').update(item.payload).eq('id', item.id)
        )
      }

      if (variantOps.length > 0) {
        const results = await Promise.all(variantOps)
        const failed = results.find((r) => r.error)
        if (failed?.error) throw failed.error
      }

      await onSaved()
    } catch (err) {
      setErrorMsg(err.message || 'Error al guardar el producto')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-capitana-navy/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={form.id ? 'Editar Producto' : 'Nuevo Producto'}
    >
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
            onClick={onClose}
            disabled={saving}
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
                        sum +
                        (v.name.trim() && v.is_available
                          ? Math.max(0, parseInt(v.stock, 10) || 0)
                          : 0),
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
                        stock:
                          e.target.value === ''
                            ? ''
                            : Math.max(0, parseInt(e.target.value, 10) || 0),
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
                      onChange={(e) => handleImageUpload(e, 'product')}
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
                            handleVariantChange(variant.tempId, 'is_available', e.target.checked)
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
                          value={variant.color_hex || DEFAULT_VARIANT_COLOR}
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
                          placeholder={DEFAULT_VARIANT_COLOR}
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
                        onChange={(e) => handleImageUpload(e, variant.tempId)}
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
              onClick={onClose}
              disabled={saving}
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
  )
}
