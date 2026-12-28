import { CornerDownRight, Edit3, ImagePlus, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { buildCategoryTree, invalidateCategoriesCache } from '../../lib/catalogService'
import { uploadImageToCloudinary } from '../../lib/cloudinary'
import { supabase } from '../../lib/supabase'
import { ConfirmDialog } from '../common/ConfirmDialog'

function slugify(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function AdminCategoriesTab({ categories, onRefresh }) {
  const [form, setForm] = useState({
    id: null,
    parent_id: '',
    name: '',
    slug: '',
    display_order: 0,
    image_url: '',
  })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [categoryToDelete, setCategoryToDelete] = useState(null)
  const [deletingCategory, setDeletingCategory] = useState(false)
  const formRef = useRef(null)

  const { parents, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const orderedTreeRows = useMemo(() => {
    const rows = []
    parents.forEach((parent) => {
      rows.push({ ...parent, isSubcategory: false })
      const children = childrenByParentId.get(parent.id) || []
      children.forEach((child) => {
        rows.push({ ...child, isSubcategory: true, parentName: parent.name })
      })
    })
    return rows
  }, [parents, childrenByParentId])

  function handleNameChange(name) {
    setForm((prev) => ({
      ...prev,
      name,
      slug: prev.id ? prev.slug : slugify(name),
    }))
  }

  function startEdit(cat) {
    setForm({
      id: cat.id,
      parent_id: cat.parent_id || '',
      name: cat.name,
      slug: cat.slug,
      display_order: cat.display_order || 0,
      image_url: cat.image_url || '',
    })
    setErrorMsg('')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function resetForm() {
    setForm({ id: null, parent_id: '', name: '', slug: '', display_order: 0, image_url: '' })
    setErrorMsg('')
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setErrorMsg('')
    try {
      const url = await uploadImageToCloudinary(file, { preset: 'category' })
      setForm((prev) => ({ ...prev, image_url: url }))
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.slug.trim()) return

    setSaving(true)
    setErrorMsg('')
    try {
      const payload = {
        parent_id: form.parent_id || null,
        name: form.name.trim(),
        slug: slugify(form.slug),
        display_order: Number(form.display_order) || 0,
        image_url: form.image_url.trim() || null,
      }

      if (form.id) {
        const { error } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', form.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('categories').insert(payload)
        if (error) throw error
      }

      invalidateCategoriesCache()
      resetForm()
      await onRefresh()
    } catch (err) {
      setErrorMsg(err.message || 'Error al guardar categoría')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete(cat) {
    setCategoryToDelete(cat)
  }

  async function confirmDeleteCategory() {
    if (!categoryToDelete) return
    setDeletingCategory(true)
    setErrorMsg('')
    const { error } = await supabase.from('categories').delete().eq('id', categoryToDelete.id)
    setDeletingCategory(false)
    if (error) {
      setErrorMsg(error.message || 'No se pudo eliminar la categoría.')
      setCategoryToDelete(null)
      return
    }
    setCategoryToDelete(null)
    invalidateCategoriesCache()
    await onRefresh()
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Form Bento Card */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="lg:col-span-5 scroll-mt-24 rounded-3xl bg-white border border-outline-variant overflow-hidden"
      >
        <div className="px-6 py-4 bg-capitana-lilac border-b border-outline-variant">
          <h2 className="font-display text-base font-extrabold text-capitana-navy">
            {form.id ? 'Editar Categoría' : 'Nueva Categoría o Subcategoría'}
          </h2>
          <p className="text-xs text-capitana-navy/75 mt-0.5">
            Las Categorías Madre aparecen en el inicio y menú; las Subcategorías se despliegan
            dentro de ellas.
          </p>
        </div>

        <div className="p-6 flex flex-col gap-4">
          {errorMsg && (
            <p className="text-xs text-error bg-red-50 border border-red-200 rounded-xl p-3">
              {errorMsg}
            </p>
          )}

          <div>
            <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
              Departamento / Categoría Madre
            </label>
            <select
              value={form.parent_id}
              onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
              className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
            >
              <option value="">Ninguna — Es Categoría Madre (Nivel 1)</option>
              {parents
                .filter((p) => p.id !== form.id)
                .map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    Subcategoría de: {parent.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
              Nombre *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={form.parent_id ? 'Ej. Tomatodos' : 'Ej. Termos y Loncheras'}
              className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:border-capitana-purple"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
                Slug *
              </label>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="tomatodo"
                className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm font-mono focus:outline-none focus:border-capitana-purple"
              />
            </div>
            <div>
              <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
                Orden
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={form.display_order}
                onChange={(e) => setForm({ ...form, display_order: e.target.value })}
                className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-base sm:text-sm tabular-nums focus:outline-none focus:border-capitana-purple"
              />
            </div>
          </div>

          <div>
            <label className="block font-display text-xs font-bold uppercase text-capitana-navy mb-1">
              Imagen de portada (opcional)
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              {form.image_url && (
                <img
                  src={form.image_url}
                  alt={form.name || 'Vista previa'}
                  className="w-11 h-11 rounded-xl object-cover border border-outline-variant shrink-0"
                />
              )}
              <input
                type="url"
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                placeholder="URL de imagen"
                className="flex-1 min-w-0 min-h-11 rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2 text-base sm:text-xs focus:outline-none focus:border-capitana-purple"
              />
              <label className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-capitana-lilac text-capitana-purple px-4 py-2 text-xs font-display font-bold cursor-pointer hover:bg-surface-high active:scale-95 transition-all shrink-0">
                <ImagePlus className="w-4 h-4" />
                <span>{uploading ? '...' : 'Subir'}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleUpload}
                />
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-12 rounded-full bg-capitana-purple text-white py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Guardando...' : form.id ? 'Actualizar' : 'Crear Categoría'}</span>
            </button>
            {form.id && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-12 rounded-full border border-outline-variant px-5 py-3 text-xs font-display font-bold active:scale-95 transition-all cursor-pointer hover:bg-surface-low"
              >
                Cancelar
              </button>
            )}
          </div>
        </div>
      </form>

      {/* List Bento Table (Grouped by Parent -> Subcategory) */}
      <div className="lg:col-span-7 rounded-3xl bg-white border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-low border-b border-outline-variant text-[11px] font-display uppercase tracking-wider text-on-surface-variant">
                <th className="py-3.5 px-4">Orden</th>
                <th className="py-3.5 px-4">Categoría / Subcategoría</th>
                <th className="hidden md:table-cell py-3.5 px-4">Slug</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm">
              {orderedTreeRows.map((cat) => (
                <tr
                  key={cat.id}
                  className={
                    cat.isSubcategory
                      ? 'hover:bg-surface-low/50 bg-white'
                      : 'hover:bg-capitana-lilac/30 bg-capitana-lilac/15'
                  }
                >
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-on-surface-variant">
                    {cat.display_order}
                  </td>
                  <td className="py-3 px-4">
                    <div
                      className={`flex items-center gap-3 ${
                        cat.isSubcategory ? 'pl-6' : ''
                      }`}
                    >
                      {cat.isSubcategory ? (
                        <CornerDownRight className="w-4 h-4 text-capitana-purple/60 shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-capitana-lilac/60 border border-outline-variant overflow-hidden flex items-center justify-center shrink-0">
                          {cat.image_url ? (
                            <img
                              src={cat.image_url}
                              alt={cat.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Sparkles className="w-4 h-4 text-capitana-purple/60" />
                          )}
                        </div>
                      )}
                      <div className="flex flex-col">
                        <span
                          className={
                            cat.isSubcategory
                              ? 'font-medium text-capitana-navy text-xs sm:text-sm'
                              : 'font-extrabold text-capitana-navy'
                          }
                        >
                          {cat.name}
                        </span>
                        {!cat.isSubcategory && (
                          <span className="text-[10px] font-display font-bold uppercase tracking-wider text-capitana-purple">
                            Departamento principal
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden md:table-cell py-3 px-4 font-mono text-xs text-on-surface-variant">
                    {cat.slug}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        className="w-11 h-11 rounded-xl bg-surface-low hover:bg-capitana-lilac active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                        aria-label="Editar"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat)}
                        className="w-11 h-11 rounded-xl bg-red-50 text-error hover:bg-red-100 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
                        aria-label="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(categoryToDelete)}
        tone="danger"
        loading={deletingCategory}
        title="¿Eliminar categoría?"
        description={
          categoryToDelete
            ? `Se eliminará la categoría "${categoryToDelete.name}". Esta acción no se puede deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        onCancel={() => setCategoryToDelete(null)}
        onConfirm={confirmDeleteCategory}
      />
    </div>
  )
}
