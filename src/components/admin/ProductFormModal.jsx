import {
  BadgeCheck,
  Barcode,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Loader2,
  Minus,
  Palette,
  Plus,
  ScanBarcode,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  COLLECTION_TAGS,
  DEFAULT_VARIANT_COLOR,
  GENDER_LABELS,
  VARIANT_TYPE_LABELS,
} from '../../config/storeInfo'
import { useBarcodeHardwareScanner } from '../../hooks/useBarcodeHardwareScanner'
import { uploadImageToCloudinary } from '../../lib/cloudinary'
import { supabase } from '../../lib/supabase'
import { formatSoles } from '../../utils/whatsapp'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { BarcodeScannerModal } from './BarcodeScannerModal'
import { CategorySearchSelect } from './CategorySearchSelect'
import { saveLastProductDefaults } from './productEditorDefaults'

const QUICK_STOCK_VALUES = [0, 1, 3, 5, 10]
let pendingHistoryBackTimer = null

const PRESET_SWATCHES = [
  { label: 'Nude', hex: '#D8A48F' },
  { label: 'Rosa', hex: '#E88D9E' },
  { label: 'Rojo', hex: '#B91C1C' },
  { label: 'Lila', hex: '#9D4EDD' },
  { label: 'Dorado', hex: '#D4AF37' },
  { label: 'Plateado', hex: '#B8C0CC' },
  { label: 'Café', hex: '#78350F' },
  { label: 'Negro', hex: '#1F2937' },
]

function createEmptyVariant(basePrice = '', variantType = 'tono', name = '', costPrice = '') {
  return {
    id: null,
    tempId: crypto.randomUUID(),
    variant_type: variantType,
    name,
    color_hex: variantType === 'tono' ? DEFAULT_VARIANT_COLOR : '',
    price: basePrice,
    cost_price: costPrice,
    barcode: '',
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
  const isEditing = Boolean(initialForm.id)

  const [form, setForm] = useState(() => ({
    ...initialForm,
    cost_price: initialForm.cost_price ?? '',
    barcode: initialForm.barcode || '',
    gallery_images: Array.isArray(initialForm.gallery_images)
      ? initialForm.gallery_images.filter(Boolean)
      : [],
  }))
  const [variants, setVariants] = useState(initialVariants)
  const [deletedVariantIds, setDeletedVariantIds] = useState([])
  const [savingMode, setSavingMode] = useState(null) // 'close' | 'another' | null
  const [uploadingField, setUploadingField] = useState(null)
  const [uploadingGalleryCount, setUploadingGalleryCount] = useState(0)
  const [errorMsg, setErrorMsg] = useState('')
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false)
  const [showImageUrlInput, setShowImageUrlInput] = useState(false)
  const [quickVariantInput, setQuickVariantInput] = useState('')
  const [activeVariantType, setActiveVariantType] = useState(
    () => initialVariants[0]?.variant_type || 'tono'
  )
  const [expandedColorIds, setExpandedColorIds] = useState(() => new Set())
  const [showMoreDetails, setShowMoreDetails] = useState(() =>
    Boolean(
      initialForm.description?.trim() ||
        initialForm.original_price ||
        (initialForm.tags && initialForm.tags.length > 0)
    )
  )
  const [savedBatchCount, setSavedBatchCount] = useState(0)
  const [isDirty, setIsDirty] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [barcodeScanTarget, setBarcodeScanTarget] = useState(null) // null | 'product' | variant.tempId
  const showBarcodeScanner = barcodeScanTarget !== null

  const nameInputRef = useRef(null)
  const scrollContainerRef = useRef(null)
  const isDirtyRef = useRef(false)
  const savingRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const hasHistoryGuardRef = useRef(false)
  const saving = savingMode !== null

  useEffect(() => {
    isDirtyRef.current = isDirty
  }, [isDirty])

  useEffect(() => {
    savingRef.current = saving
  }, [saving])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Intercept native mobile/tablet Back button when the product editor is open
  useEffect(() => {
    if (pendingHistoryBackTimer !== null) {
      clearTimeout(pendingHistoryBackTimer)
      pendingHistoryBackTimer = null
    }

    if (!window.history.state?.capitanaProductModal) {
      window.history.pushState(
        { ...(window.history.state || {}), capitanaProductModal: true },
        '',
        window.location.href
      )
    }
    hasHistoryGuardRef.current = true

    function handlePopState() {
      hasHistoryGuardRef.current = false
      if (savingRef.current) {
        window.history.pushState(
          { ...(window.history.state || {}), capitanaProductModal: true },
          '',
          window.location.href
        )
        hasHistoryGuardRef.current = true
        return
      }
      if (isDirtyRef.current) {
        window.history.pushState(
          { ...(window.history.state || {}), capitanaProductModal: true },
          '',
          window.location.href
        )
        hasHistoryGuardRef.current = true
        setShowDiscardConfirm(true)
        return
      }
      onCloseRef.current()
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      if (hasHistoryGuardRef.current && window.history.state?.capitanaProductModal) {
        hasHistoryGuardRef.current = false
        // Defer history.back() so React StrictMode's immediate remount cancels it
        // instead of firing a stale popstate that closes the newly opened modal.
        pendingHistoryBackTimer = setTimeout(() => {
          pendingHistoryBackTimer = null
          if (window.history.state?.capitanaProductModal) {
            window.history.back()
          }
        }, 0)
      }
    }
  }, [])

  // Warn before accidental browser refresh/close when there are unsaved changes
  useEffect(() => {
    if (!isDirty) return
    function handleBeforeUnload(e) {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  const updateForm = useCallback((updater) => {
    setIsDirty(true)
    setForm((prev) => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }))
  }, [])

  const updateVariants = useCallback((updater) => {
    setIsDirty(true)
    setVariants(updater)
  }, [])

  // Focus name input only on desktop/fine-pointer devices so tablet virtual keyboard doesn't cover the photo button
  useEffect(() => {
    if (!isEditing && window.matchMedia?.('(pointer: fine)').matches) {
      const timer = setTimeout(() => {
        nameInputRef.current?.focus()
        if (clonedFromName) {
          nameInputRef.current?.select()
        }
      }, 60)
      return () => clearTimeout(timer)
    }
  }, [isEditing, clonedFromName, savedBatchCount])

  const requestClose = useCallback(() => {
    if (saving) return
    if (isDirty) {
      setShowDiscardConfirm(true)
      return
    }
    onClose()
  }, [saving, isDirty, onClose])

  // Lock body scroll
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Upload single image helper (for main photo or a variant)
  const uploadFileToTarget = useCallback(
    async (file, target) => {
      if (!file) return
      setUploadingField(target)
      setErrorMsg('')
      try {
        const url = await uploadImageToCloudinary(file)
        if (target === 'product') {
          updateForm({ image_url: url })
        } else {
          updateVariants((prev) =>
            prev.map((v) => (v.tempId === target ? { ...v, image_url: url } : v))
          )
        }
      } catch (err) {
        setErrorMsg(err.message || 'No se pudo subir la imagen.')
      } finally {
        setUploadingField(null)
      }
    },
    [updateForm, updateVariants]
  )

  // Upload one or multiple gallery images at once (fills main photo first if empty)
  const uploadGalleryFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []).filter((f) => f && f.type?.startsWith('image/'))
      if (files.length === 0) return

      setUploadingGalleryCount(files.length)
      setErrorMsg('')
      try {
        const uploadedUrls = []
        for (const file of files) {
          const url = await uploadImageToCloudinary(file)
          uploadedUrls.push(url)
        }

        updateForm((prev) => {
          const existingGallery = Array.isArray(prev.gallery_images) ? prev.gallery_images : []
          let nextMain = prev.image_url?.trim() || ''
          const rest = []

          for (const url of uploadedUrls) {
            if (!nextMain) {
              nextMain = url
            } else if (url !== nextMain && !existingGallery.includes(url)) {
              rest.push(url)
            }
          }

          return {
            ...prev,
            image_url: nextMain,
            gallery_images: [...existingGallery, ...rest],
          }
        })
      } catch (err) {
        setErrorMsg(err.message || 'No se pudieron subir las imágenes.')
      } finally {
        setUploadingGalleryCount(0)
      }
    },
    [updateForm]
  )

  // Clipboard paste support (Ctrl+V an image: sets main photo if empty, else adds to gallery)
  useEffect(() => {
    function handlePaste(e) {
      const items = e.clipboardData?.items
      if (!items) return
      const imageFiles = []
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) imageFiles.push(file)
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault()
        uploadGalleryFiles(imageFiles)
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [uploadGalleryFiles])

  // Quick-pick top 4 most-used categories
  const quickCategories = useMemo(() => {
    const counts = new Map()
    for (const p of products) {
      if (p.category_id) {
        counts.set(p.category_id, (counts.get(p.category_id) || 0) + 1)
      }
    }
    const allFlat = []
    for (const parent of parentCategories) {
      allFlat.push(parent)
      const subs = childrenByParentId.get(parent.id) || []
      for (const sub of subs) {
        allFlat.push(sub)
      }
    }
    return allFlat
      .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0))
      .slice(0, 4)
  }, [products, parentCategories, childrenByParentId])

  // Hardware barcode gun support while modal is open (when not focused in another field)
  useBarcodeHardwareScanner({
    enabled: !showBarcodeScanner && !showDiscardConfirm && !saving,
    onScan: (code) => {
      updateForm({ barcode: code })
    },
  })

  // Real-time duplicate name check
  const duplicateNameProduct = useMemo(() => {
    const clean = form.name.trim().toLowerCase()
    if (!clean) return null
    return products.find(
      (p) => p.id !== form.id && (p.name || '').trim().toLowerCase() === clean
    )
  }, [form.name, form.id, products])

  // Real-time duplicate barcode check
  const duplicateBarcodeProduct = useMemo(() => {
    const clean = (form.barcode || '').trim().toLowerCase()
    if (!clean) return null
    return products.find(
      (p) => p.id !== form.id && (p.barcode || '').trim().toLowerCase() === clean
    )
  }, [form.barcode, form.id, products])

  // Computed discount percentage
  const discountPercent = useMemo(() => {
    const base = Number(form.base_price)
    const orig = Number(form.original_price)
    if (!base || !orig || orig <= base) return null
    return Math.round(((orig - base) / orig) * 100)
  }, [form.base_price, form.original_price])

  // Computed unit profit & margin when cost price is set
  const profitInfo = useMemo(() => {
    const sale = Number(form.base_price)
    const hasCost =
      form.cost_price !== '' && form.cost_price !== null && form.cost_price !== undefined
    if (!hasCost || Number.isNaN(sale) || sale <= 0) return null
    const cost = Number(form.cost_price)
    if (Number.isNaN(cost) || cost < 0) return null
    const profit = sale - cost
    const marginPct = Math.round((profit / sale) * 100)
    return { profit, marginPct, isPositive: profit > 0 }
  }, [form.base_price, form.cost_price])

  const hasNamedVariants = variants.some((v) => v.name.trim())
  const totalVariantsStock = useMemo(
    () =>
      variants.reduce(
        (sum, v) =>
          sum +
          (v.name.trim() && v.is_available ? Math.max(0, parseInt(v.stock, 10) || 0) : 0),
        0
      ),
    [variants]
  )

  function handleFileInputChange(e, target) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) uploadFileToTarget(file, target)
  }

  function handlePhotoDrop(e) {
    e.preventDefault()
    setIsDraggingPhoto(false)
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type?.startsWith('image/')
    )
    if (files.length === 1 && !form.image_url) {
      uploadFileToTarget(files[0], 'product')
    } else if (files.length > 0) {
      uploadGalleryFiles(files)
    }
  }

  function handleGalleryInputChange(e) {
    const files = e.target.files
    if (files && files.length > 0) {
      uploadGalleryFiles(files)
    }
    e.target.value = ''
  }

  function handleRemoveGalleryImage(urlToRemove) {
    updateForm((prev) => ({
      ...prev,
      gallery_images: (prev.gallery_images || []).filter((u) => u !== urlToRemove),
    }))
  }

  function handlePromoteGalleryImageToMain(urlToPromote) {
    updateForm((prev) => {
      const currentMain = prev.image_url?.trim() || ''
      const nextGallery = (prev.gallery_images || []).filter((u) => u !== urlToPromote)
      if (currentMain && currentMain !== urlToPromote && !nextGallery.includes(currentMain)) {
        nextGallery.unshift(currentMain)
      }
      return {
        ...prev,
        image_url: urlToPromote,
        gallery_images: nextGallery,
      }
    })
  }

  function handleRemoveVariant(variant) {
    if (variant.id) {
      setDeletedVariantIds((prev) => [...prev, variant.id])
    }
    updateVariants((prev) => prev.filter((v) => v.tempId !== variant.tempId))
  }

  function handleDuplicateVariant(variant) {
    const copy = {
      ...variant,
      id: null,
      tempId: crypto.randomUUID(),
      name: variant.name ? `${variant.name} (copia)` : '',
      barcode: '',
      image_url: '',
    }
    updateVariants((prev) => {
      const idx = prev.findIndex((v) => v.tempId === variant.tempId)
      const next = [...prev]
      next.splice(idx + 1, 0, copy)
      return next
    })
  }

  function handleVariantChange(tempId, field, value) {
    updateVariants((prev) =>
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

  function handleQuickAddVariants() {
    const raw = quickVariantInput.trim()
    if (!raw) {
      updateVariants((prev) => [
        ...prev,
        createEmptyVariant(form.base_price, activeVariantType, '', form.cost_price),
      ])
      return
    }

    const names = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (names.length === 0) return

    const created = names.map((name) =>
      createEmptyVariant(form.base_price, activeVariantType, name, form.cost_price)
    )
    updateVariants((prev) => [...prev, ...created])
    setQuickVariantInput('')
  }

  function handleApplyBasePriceToVariants() {
    if (!form.base_price) return
    updateVariants((prev) => prev.map((v) => ({ ...v, price: form.base_price })))
  }

  function handleApplyCostPriceToVariants() {
    if (form.cost_price === '' || form.cost_price === null || form.cost_price === undefined) return
    updateVariants((prev) => prev.map((v) => ({ ...v, cost_price: form.cost_price })))
  }

  const persistProduct = useCallback(
    async (mode = 'close') => {
      const cleanName = form.name.trim()
      const cleanImageUrl = form.image_url.trim()

      if (!cleanName || !form.base_price) {
        setErrorMsg('El nombre y el precio base son obligatorios.')
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }

      if (duplicateNameProduct) {
        setErrorMsg(
          `Ya existe un producto con el nombre "${duplicateNameProduct.name}". Usa un nombre diferente.`
        )
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }

      const cleanBarcode = (form.barcode || '').trim()
      if (duplicateBarcodeProduct) {
        setErrorMsg(
          `El código de barras "${cleanBarcode}" ya está asignado a "${duplicateBarcodeProduct.name}".`
        )
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }

      const otherProducts = products.filter((p) => p.id !== form.id)
      const cleanGalleryImages = Array.from(
        new Set(
          (Array.isArray(form.gallery_images) ? form.gallery_images : [])
            .map((u) => (typeof u === 'string' ? u.trim() : ''))
            .filter((u) => u && u !== cleanImageUrl)
        )
      )
      const candidateUrls = [
        cleanImageUrl,
        ...cleanGalleryImages,
        ...variants.map((v) => (v.image_url || '').trim()),
      ].filter(Boolean)

      if (candidateUrls.length > 0) {
        for (const other of otherProducts) {
          const otherUrls = new Set(
            [
              (other.image_url || '').trim(),
              ...(Array.isArray(other.gallery_images) ? other.gallery_images : []).map((u) =>
                (u || '').trim()
              ),
              ...(other.product_variants || []).map((v) => (v.image_url || '').trim()),
            ].filter(Boolean)
          )
          const duplicatedUrl = candidateUrls.find((url) => otherUrls.has(url))
          if (duplicatedUrl) {
            setErrorMsg(
              `El enlace de la foto ya está registrado en "${other.name}". Sube o usa una imagen diferente.`
            )
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
            return
          }
        }
      }

      setSavingMode(mode)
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

        const firstVariantImageUrl =
          validVariants.find((v) => v.image_url?.trim())?.image_url?.trim() || ''

        const parsedCostPrice =
          form.cost_price !== '' && form.cost_price !== null && form.cost_price !== undefined
            ? Number(form.cost_price)
            : null

        if (parsedCostPrice !== null && (Number.isNaN(parsedCostPrice) || parsedCostPrice < 0)) {
          setErrorMsg('El precio de costo debe ser un número mayor o igual a 0.')
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          setSavingMode(null)
          return
        }

        const productPayload = {
          name: cleanName,
          category_id: form.category_id || null,
          description: form.description.trim() || null,
          base_price: Number(form.base_price),
          original_price: form.original_price ? Number(form.original_price) : null,
          cost_price: parsedCostPrice,
          stock: computedStock,
          barcode: cleanBarcode || null,
          gender: form.gender,
          tags: Array.isArray(form.tags) ? form.tags : [],
          is_featured: form.is_featured,
          is_active: form.is_active,
          image_url: cleanImageUrl || firstVariantImageUrl || null,
          gallery_images: cleanGalleryImages,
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
          const parsedVariantCost =
            variant.cost_price !== '' &&
            variant.cost_price !== null &&
            variant.cost_price !== undefined
              ? Number(variant.cost_price)
              : null
          const payload = {
            product_id: productId,
            variant_type: variant.variant_type,
            name: variant.name.trim(),
            color_hex: variant.color_hex?.trim() || null,
            price: Number(variant.price || form.base_price),
            cost_price:
              parsedVariantCost !== null && !Number.isNaN(parsedVariantCost) && parsedVariantCost >= 0
                ? parsedVariantCost
                : null,
            barcode: variant.barcode?.trim() || null,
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

        saveLastProductDefaults({ category_id: form.category_id, gender: form.gender })

        if (mode === 'another') {
          setSavedBatchCount((c) => c + 1)
          setForm({
            id: null,
            name: '',
            category_id: form.category_id,
            description: '',
            base_price: '',
            original_price: '',
            cost_price: '',
            stock: 1,
            barcode: '',
            gender: form.gender,
            tags: [],
            is_featured: false,
            is_active: true,
            image_url: '',
            gallery_images: [],
          })
          setVariants([])
          setDeletedVariantIds([])
          setQuickVariantInput('')
          setShowImageUrlInput(false)
          setIsDirty(false)
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          await onSaved({
            keepOpen: true,
            message: `"${cleanName}" guardado. Listo para el siguiente.`,
          })
        } else {
          setIsDirty(false)
          await onSaved({
            keepOpen: false,
            message: isEditing
              ? `Cambios guardados en "${cleanName}".`
              : `"${cleanName}" agregado al catálogo.`,
          })
        }
      } catch (err) {
        const msg = String(err?.message || '')
        if (err?.code === '23505' && msg.toLowerCase().includes('barcode')) {
          setErrorMsg('Ese código de barras ya está registrado en otro producto.')
        } else {
          setErrorMsg(msg || 'Error al guardar el producto')
        }
      } finally {
        setSavingMode(null)
      }
    },
    [
      form,
      variants,
      deletedVariantIds,
      duplicateNameProduct,
      duplicateBarcodeProduct,
      products,
      isEditing,
      onSaved,
    ]
  )

  // Keyboard shortcuts: Esc to close, Ctrl+S to save, Ctrl+Enter to save & add another
  useEffect(() => {
    function handleKeyDown(e) {
      if (showBarcodeScanner) return
      if (e.key === 'Escape') {
        e.preventDefault()
        requestClose()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!saving) persistProduct('close')
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isEditing) {
        e.preventDefault()
        if (!saving) persistProduct('another')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showBarcodeScanner, requestClose, saving, persistProduct, isEditing])

  function handleFormSubmit(e) {
    e.preventDefault()
    persistProduct('close')
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-capitana-navy/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Editar Producto' : 'Nuevo Producto'}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
    >
      <div className="w-full max-w-2xl lg:max-w-3xl bg-white h-dvh flex flex-col shadow-2xl border-l border-outline-variant animate-sheet-up">
        {/* Clean Sticky Header */}
        <div className="px-5 sm:px-6 py-4 bg-white border-b border-outline-variant flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-lg font-extrabold text-capitana-navy leading-tight">
                {isEditing
                  ? 'Editar producto'
                  : clonedFromName
                    ? 'Clonar producto'
                    : 'Nuevo producto'}
              </h2>
              {savedBatchCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                  <Check className="w-3 h-3" />
                  {savedBatchCount} {savedBatchCount === 1 ? 'guardado' : 'guardados'}
                </span>
              )}
            </div>
            <p className="text-xs text-on-surface-variant mt-0.5 truncate">
              {clonedFromName
                ? `Basado en "${clonedFromName}" — cambia el nombre y sube su foto.`
                : 'Completa foto, nombre y precio para publicar en segundos.'}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Cerrar editor"
            className="w-10 h-10 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 shrink-0 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col">
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 flex flex-col gap-5"
          >
            {errorMsg && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-error flex items-start justify-between gap-2">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg('')}
                  aria-label="Cerrar error"
                  className="p-0.5 text-error hover:opacity-75 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* BLOCK 1: Photo + Core Identity */}
            <div className="flex flex-col sm:flex-row gap-4 items-stretch">
              {/* Interactive Photo Dropzone */}
              <div className="sm:w-44 shrink-0 flex flex-col gap-1.5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDraggingPhoto(true)
                  }}
                  onDragLeave={() => setIsDraggingPhoto(false)}
                  onDrop={handlePhotoDrop}
                  className={`relative aspect-square sm:w-44 sm:h-44 max-w-[200px] w-full mx-auto rounded-2xl border-2 border-dashed overflow-hidden flex flex-col items-center justify-center text-center transition-all ${
                    isDraggingPhoto
                      ? 'border-capitana-purple bg-capitana-lilac/60 scale-[1.02]'
                      : form.image_url
                        ? 'border-outline-variant bg-surface-low'
                        : 'border-capitana-purple/40 bg-surface-low/80 hover:border-capitana-purple hover:bg-capitana-lilac/35'
                  }`}
                >
                  {uploadingField === 'product' ? (
                    <div className="flex flex-col items-center gap-2 text-capitana-purple p-3">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <span className="text-xs font-bold">Subiendo...</span>
                    </div>
                  ) : form.image_url ? (
                    <>
                      <img
                        src={form.image_url}
                        alt={form.name || 'Vista previa'}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => updateForm({ image_url: '' })}
                        aria-label="Quitar foto principal"
                        className="absolute top-2 right-2 w-8 h-8 rounded-xl bg-capitana-navy/85 text-white hover:bg-error active:scale-95 flex items-center justify-center cursor-pointer transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <label className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 cursor-pointer">
                      <div className="w-11 h-11 rounded-full bg-capitana-lilac text-capitana-purple flex items-center justify-center">
                        <ImagePlus className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-capitana-navy leading-tight">
                        Foto principal
                      </span>
                      <span className="text-[11px] text-on-surface-variant leading-tight">
                        {variants.some((v) => v.image_url?.trim())
                          ? 'Opcional (usará foto de variante)'
                          : 'Toma una foto o elige de galería'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => handleFileInputChange(e, 'product')}
                      />
                    </label>
                  )}
                </div>

                {/* Explicit Camera vs Gallery 1-tap buttons */}
                <div className="grid grid-cols-2 gap-1.5 max-w-[200px] sm:max-w-none w-full mx-auto">
                  <label className="inline-flex items-center justify-center gap-1 min-h-9 rounded-xl bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 px-2 py-1.5 text-[11px] font-bold transition-all cursor-pointer">
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>Cámara</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      disabled={uploadingField === 'product'}
                      onChange={(e) => handleFileInputChange(e, 'product')}
                    />
                  </label>
                  <label className="inline-flex items-center justify-center gap-1 min-h-9 rounded-xl bg-capitana-lilac text-capitana-purple hover:bg-surface-high active:scale-95 px-2 py-1.5 text-[11px] font-bold transition-all cursor-pointer">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>Galería</span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingField === 'product'}
                      onChange={(e) => handleFileInputChange(e, 'product')}
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setShowImageUrlInput((v) => !v)}
                  className="inline-flex items-center justify-center gap-1 min-h-9 text-xs font-medium text-on-surface-variant hover:text-capitana-purple cursor-pointer py-1"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{showImageUrlInput ? 'Ocultar enlace' : 'Pegar enlace URL'}</span>
                </button>
              </div>

              {/* Name + Price + Stock */}
              <div className="flex-1 flex flex-col gap-3.5 min-w-0">
                <div>
                  <label
                    htmlFor="product-name-input"
                    className="block text-xs font-bold text-capitana-navy mb-1"
                  >
                    Nombre del producto *
                  </label>
                  <input
                    id="product-name-input"
                    ref={nameInputRef}
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => updateForm({ name: e.target.value })}
                    placeholder="Ej. Gloss Capitana Shine"
                    className={`w-full min-h-11 rounded-xl border bg-surface-low px-3.5 py-2.5 text-base sm:text-sm font-medium text-capitana-navy focus:outline-none transition-colors ${
                      duplicateNameProduct
                        ? 'border-error focus:border-error bg-red-50/40'
                        : 'border-outline-variant focus:border-capitana-purple focus:bg-white'
                    }`}
                  />
                  {duplicateNameProduct && (
                    <p className="text-[11px] text-error font-medium mt-1">
                      Ya existe “{duplicateNameProduct.name}”. Usa otro nombre para diferenciarlo.
                    </p>
                  )}
                </div>

                {/* Price + Cost Price + Original Price (Offer) + Stock */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="product-price-input"
                      className="block text-xs font-bold text-capitana-navy mb-1"
                    >
                      Precio venta (S/) *
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                        S/
                      </span>
                      <input
                        id="product-price-input"
                        type="number"
                        inputMode="decimal"
                        step="0.10"
                        min="0"
                        required
                        value={form.base_price}
                        onChange={(e) => updateForm({ base_price: e.target.value })}
                        placeholder="29.90"
                        className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low pl-9 pr-3 py-2.5 text-base sm:text-sm font-bold text-capitana-purple tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label
                        htmlFor="product-cost-price-input"
                        className="text-xs font-bold text-capitana-navy truncate"
                      >
                        Precio costo (S/)
                      </label>
                      {profitInfo && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold shrink-0 tabular-nums ${
                            profitInfo.isPositive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                          title="Ganancia unitaria estimada y margen sobre precio de venta"
                        >
                          {profitInfo.profit >= 0 ? '+' : ''}
                          {formatSoles(profitInfo.profit)} ({profitInfo.marginPct}%)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                        S/
                      </span>
                      <input
                        id="product-cost-price-input"
                        type="number"
                        inputMode="decimal"
                        step="0.10"
                        min="0"
                        value={form.cost_price}
                        onChange={(e) => updateForm({ cost_price: e.target.value })}
                        placeholder="Interno (opcional)"
                        className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low pl-9 pr-3 py-2.5 text-base sm:text-sm font-semibold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label
                        htmlFor="product-original-price"
                        className="text-xs font-bold text-capitana-navy truncate"
                      >
                        Precio anterior
                      </label>
                      {discountPercent !== null && (
                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold shrink-0">
                          -{discountPercent}%
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                        S/
                      </span>
                      <input
                        id="product-original-price"
                        type="number"
                        inputMode="decimal"
                        step="0.10"
                        min="0"
                        value={form.original_price}
                        onChange={(e) => updateForm({ original_price: e.target.value })}
                        placeholder="Oferta (tachado)"
                        className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low pl-9 pr-3 py-2.5 text-base sm:text-sm text-on-surface-variant tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-capitana-navy mb-1">
                      Stock
                    </label>
                    {hasNamedVariants ? (
                      <div className="min-h-11 flex items-center justify-between rounded-xl border border-outline-variant bg-surface-low/70 px-3 py-2 text-sm font-bold text-capitana-navy tabular-nums">
                        <span>{totalVariantsStock} uds.</span>
                        <span className="text-[10px] font-medium text-on-surface-variant">
                          por variantes
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center min-h-11 rounded-xl border border-outline-variant bg-surface-low overflow-hidden focus-within:border-capitana-purple focus-within:bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateForm({
                              stock: Math.max(0, (parseInt(form.stock, 10) || 0) - 1),
                            })
                          }
                          aria-label="Restar 1 al stock"
                          className="w-10 h-11 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-colors cursor-pointer shrink-0"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          step="1"
                          min="0"
                          aria-label="Stock disponible"
                          value={form.stock}
                          onChange={(e) =>
                            updateForm({
                              stock:
                                e.target.value === ''
                                  ? ''
                                  : Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="w-full bg-transparent text-center text-base sm:text-sm font-bold text-capitana-navy tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateForm({
                              stock: (parseInt(form.stock, 10) || 0) + 1,
                            })
                          }
                          aria-label="Sumar 1 al stock"
                          className="w-10 h-11 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Stock Chips (only when simple product) */}
                {!hasNamedVariants && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs text-on-surface-variant mr-0.5">Rápido:</span>
                    {QUICK_STOCK_VALUES.map((val) => {
                      const active = Number(form.stock) === val
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateForm({ stock: val })}
                          className={`min-w-10 min-h-9 rounded-full px-3 text-xs font-bold tabular-nums active:scale-95 transition-all cursor-pointer ${
                            active
                              ? 'bg-capitana-purple text-white'
                              : 'bg-surface-low border border-outline-variant/80 text-capitana-navy hover:bg-capitana-lilac'
                          }`}
                        >
                          {val === 0 ? 'Sin stock' : val}
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Barcode Input (Camera + USB/Bluetooth Gun) */}
                <div>
                  <label
                    htmlFor="product-barcode-input"
                    className="block text-xs font-bold text-capitana-navy mb-1"
                  >
                    Código de barras <span className="font-normal text-on-surface-variant">(opcional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex-1 flex items-center min-h-11 rounded-xl border px-3 transition-colors ${
                        duplicateBarcodeProduct
                          ? 'border-error bg-red-50/40'
                          : 'border-outline-variant bg-surface-low focus-within:border-capitana-purple focus-within:bg-white'
                      }`}
                    >
                      <Barcode className="w-4 h-4 text-capitana-purple mr-2 shrink-0" />
                      <input
                        id="product-barcode-input"
                        type="text"
                        inputMode="text"
                        autoComplete="off"
                        value={form.barcode || ''}
                        onChange={(e) => updateForm({ barcode: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                          }
                        }}
                        placeholder="Escanea con pistola/cámara o escríbelo"
                        className="w-full bg-transparent text-base sm:text-sm font-mono font-medium text-capitana-navy focus:outline-none"
                      />
                      {form.barcode && (
                        <button
                          type="button"
                          onClick={() => updateForm({ barcode: '' })}
                          aria-label="Limpiar código de barras"
                          className="p-1 -mr-1 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setBarcodeScanTarget('product')}
                      title="Escanear código de barras con cámara"
                      className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-capitana-lilac text-capitana-purple hover:bg-surface-high active:scale-95 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer shrink-0"
                    >
                      <ScanBarcode className="w-4 h-4 shrink-0" />
                      <span>Escanear</span>
                    </button>
                  </div>
                  {duplicateBarcodeProduct && (
                    <p className="text-[11px] text-error font-medium mt-1">
                      Este código ya pertenece a “{duplicateBarcodeProduct.name}”.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Product Description (Always visible in main form) */}
            <div>
              <label
                htmlFor="product-description"
                className="block text-xs font-bold text-capitana-navy mb-1"
              >
                Descripción del producto
              </label>
              <textarea
                id="product-description"
                rows="3"
                value={form.description}
                onChange={(e) => updateForm({ description: e.target.value })}
                placeholder="Materiales, medidas, acabado, presentación o detalles importantes..."
                className="w-full rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2.5 text-base lg:text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
              />
            </div>

            {showImageUrlInput && (
              <div>
                <label className="block text-xs font-bold text-capitana-navy mb-1">
                  Enlace de foto principal (URL)
                </label>
                <input
                  type="url"
                  value={form.image_url}
                  onChange={(e) => updateForm({ image_url: e.target.value })}
                  placeholder="https://res.cloudinary.com/..."
                  className="w-full min-h-11 rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2 text-base lg:text-xs focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
              </div>
            )}

            {/* Additional Product Gallery Photos (multi-select for tablet) */}
            <div className="rounded-2xl bg-surface-low/55 border border-outline-variant/80 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy">
                      Más fotos del producto
                    </span>
                    {(form.gallery_images?.length || 0) > 0 && (
                      <span className="rounded-full bg-capitana-lilac text-capitana-purple px-2 py-0.5 text-[11px] font-bold tabular-nums">
                        +{form.gallery_images.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Otros ángulos, detalles o presentación. Puedes elegir varias fotos a la vez.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <label className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white hover:bg-secondary-purple active:scale-95 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer shrink-0">
                    {uploadingGalleryCount > 0 ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span>Tomar foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      disabled={uploadingGalleryCount > 0}
                      onChange={handleGalleryInputChange}
                    />
                  </label>

                  <label className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-full bg-capitana-lilac text-capitana-purple hover:bg-surface-high active:scale-95 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer shrink-0">
                    {uploadingGalleryCount > 0 ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          Subiendo {uploadingGalleryCount}{' '}
                          {uploadingGalleryCount === 1 ? 'foto' : 'fotos'}...
                        </span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-4 h-4" />
                        <span>Galería</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      disabled={uploadingGalleryCount > 0}
                      onChange={handleGalleryInputChange}
                    />
                  </label>
                </div>
              </div>

              {(form.gallery_images?.length || 0) > 0 && (
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pt-1 pb-0.5">
                  {form.gallery_images.map((url, idx) => (
                    <div key={url} className="relative w-24 h-24 shrink-0">
                      <div className="w-24 h-24 rounded-2xl overflow-hidden border border-outline-variant bg-white">
                        <img
                          src={url}
                          alt={`Foto adicional ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveGalleryImage(url)}
                        aria-label={`Quitar foto adicional ${idx + 1}`}
                        className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-capitana-navy text-white shadow flex items-center justify-center active:scale-90 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePromoteGalleryImageToMain(url)}
                        title="Usar como foto principal"
                        className="absolute inset-x-1.5 bottom-1.5 min-h-7 rounded-lg bg-capitana-navy/85 text-white hover:bg-capitana-purple active:scale-95 px-1.5 py-0.5 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Star className="w-3 h-3" />
                        <span>Principal</span>
                      </button>
                    </div>
                  ))}

                  <label className="w-24 h-24 rounded-2xl border-2 border-dashed border-capitana-purple/35 bg-white hover:border-capitana-purple hover:bg-capitana-lilac/30 flex flex-col items-center justify-center gap-1 text-capitana-purple cursor-pointer shrink-0 transition-colors">
                    <Plus className="w-5 h-5" />
                    <span className="text-[11px] font-bold">Añadir</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      disabled={uploadingGalleryCount > 0}
                      onChange={handleGalleryInputChange}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* BLOCK 2: Category & Gender (1-tap controls) */}
            <div className="rounded-2xl bg-surface-low/60 border border-outline-variant/80 p-4 flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="product-category-select"
                  className="block text-xs font-bold text-capitana-navy mb-1.5"
                >
                  Categoría
                </label>
                {quickCategories.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {quickCategories.map((cat) => {
                      const selected = form.category_id === cat.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => updateForm({ category_id: cat.id })}
                          className={`min-h-10 rounded-full px-3.5 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer ${
                            selected
                              ? 'bg-capitana-purple text-white'
                              : 'bg-white border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                          }`}
                        >
                          {cat.name}
                        </button>
                      )
                    })}
                  </div>
                )}
                <CategorySearchSelect
                  value={form.category_id}
                  onChange={(val) => updateForm({ category_id: val })}
                  parentCategories={parentCategories}
                  childrenByParentId={childrenByParentId}
                  emptyOptionLabel="Sin categoría"
                  emptyOptionValue=""
                  parentWithChildrenSuffix="(General)"
                  placeholder="Escribir para buscar categoría..."
                  ariaLabel="Seleccionar categoría del producto"
                />
              </div>

              <div className="flex flex-col gap-3">
                <div>
                  <span className="block text-xs font-bold text-capitana-navy mb-1.5">
                    Sección
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-white border border-outline-variant p-1">
                    {Object.entries(GENDER_LABELS).map(([key, label]) => {
                      const active = form.gender === key
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => updateForm({ gender: key })}
                          className={`min-h-9 rounded-lg px-2 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-capitana-purple text-white shadow-xs'
                              : 'text-capitana-navy hover:bg-surface-low'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Visibility, Featured & License 1-tap toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    aria-pressed={form.is_active}
                    onClick={() => updateForm({ is_active: !form.is_active })}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      form.is_active
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-outline-variant text-on-surface-variant'
                    }`}
                  >
                    {form.is_active ? (
                      <Eye className="w-4 h-4 shrink-0" />
                    ) : (
                      <EyeOff className="w-4 h-4 shrink-0" />
                    )}
                    <span>{form.is_active ? 'Visible' : 'Oculto'}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={form.is_featured}
                    onClick={() => updateForm({ is_featured: !form.is_featured })}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      form.is_featured
                        ? 'bg-capitana-lilac border-capitana-purple text-capitana-purple'
                        : 'bg-white border-outline-variant text-on-surface-variant'
                    }`}
                  >
                    <Star
                      className="w-4 h-4 shrink-0"
                      fill={form.is_featured ? 'currentColor' : 'none'}
                    />
                    <span>{form.is_featured ? 'Destacado' : 'Destacar'}</span>
                  </button>

                  {(() => {
                    const isLicensed = (form.tags || []).includes('licencia')
                    return (
                      <button
                        type="button"
                        aria-pressed={isLicensed}
                        onClick={() => {
                          const current = form.tags || []
                          const next = isLicensed
                            ? current.filter((t) => t !== 'licencia')
                            : [...current, 'licencia']
                          updateForm({ tags: next })
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                          isLicensed
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-white border-outline-variant text-on-surface-variant'
                        }`}
                      >
                        <BadgeCheck className="w-4 h-4 shrink-0" />
                        <span>{isLicensed ? 'Con licencia' : 'Sin licencia'}</span>
                      </button>
                    )
                  })()}
                </div>
              </div>
            </div>

            {/* BLOCK 3: Smart Variants Section */}
            <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-extrabold text-capitana-navy">
                      Variantes
                    </h3>
                    {variants.length > 0 && (
                      <span className="rounded-full bg-capitana-lilac text-capitana-purple px-2 py-0.5 text-[11px] font-bold tabular-nums">
                        {variants.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Agrega tonos, modelos, aromas o tallas. Puedes escribir varios separados por coma.
                  </p>
                </div>

                {variants.length > 1 && (form.base_price || form.cost_price !== '') && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {form.base_price && (
                      <button
                        type="button"
                        onClick={handleApplyBasePriceToVariants}
                        className="inline-flex items-center gap-1 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-[11px] font-bold text-capitana-purple hover:bg-capitana-lilac cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Venta {formatSoles(form.base_price)} a todas</span>
                      </button>
                    )}
                    {form.cost_price !== '' && form.cost_price !== null && (
                      <button
                        type="button"
                        onClick={handleApplyCostPriceToVariants}
                        className="inline-flex items-center gap-1 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-[11px] font-bold text-capitana-navy hover:bg-capitana-lilac cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-capitana-purple" />
                        <span>Costo {formatSoles(form.cost_price)} a todas</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Default Variant Type Pills + Quick-Add Input */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  {Object.entries(VARIANT_TYPE_LABELS).map(([key, label]) => {
                    const active = activeVariantType === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveVariantType(key)}
                        className={`min-h-10 rounded-full px-3.5 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer ${
                          active
                            ? 'bg-capitana-navy text-white'
                            : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickVariantInput}
                    onChange={(e) => setQuickVariantInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleQuickAddVariants()
                      }
                    }}
                    placeholder={`Ej. ${
                      activeVariantType === 'tono'
                        ? 'Rosa Nude, Coral, Rojo'
                        : activeVariantType === 'talla'
                          ? 'Talla 6, Talla 7, Talla 8'
                          : activeVariantType === 'aroma'
                            ? 'Vainilla, Coco, Floral'
                            : 'Negro, Crema, Lila'
                    }`}
                    className="flex-1 min-h-11 rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2 text-base lg:text-sm focus:outline-none focus:border-capitana-purple focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddVariants}
                    className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Agregar</span>
                  </button>
                </div>
              </div>

              {/* Compact Variant Cards */}
              {variants.length > 0 && (
                <div className="flex flex-col gap-3 pt-1">
                  {variants.map((variant, index) => {
                    const hasColor = Boolean(variant.color_hex?.trim())
                    const showColorPicker =
                      variant.variant_type === 'tono' ||
                      hasColor ||
                      expandedColorIds.has(variant.tempId)

                    return (
                      <div
                        key={variant.tempId}
                        className={`rounded-2xl border p-3.5 flex flex-col gap-3 transition-colors ${
                          variant.is_available
                            ? 'bg-surface-low/65 border-outline-variant'
                            : 'bg-gray-50 border-gray-200 opacity-80'
                        }`}
                      >
                        {/* Top Compact Row: Photo + Name + Actions */}
                        <div className="flex items-center gap-2.5">
                          {/* Touch-friendly Photo Upload Thumbnail (no hover-only controls) */}
                          <div className="relative w-12 h-12 shrink-0">
                            <div className="w-12 h-12 rounded-xl border border-outline-variant bg-white overflow-hidden">
                              {uploadingField === variant.tempId ? (
                                <div className="w-full h-full flex items-center justify-center text-capitana-purple">
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                </div>
                              ) : variant.image_url ? (
                                <label
                                  title="Toca para cambiar la foto de esta variante"
                                  className="block w-full h-full cursor-pointer"
                                >
                                  <img
                                    src={variant.image_url}
                                    alt={variant.name || `Variante ${index + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    hidden
                                    onChange={(e) => handleFileInputChange(e, variant.tempId)}
                                  />
                                </label>
                              ) : (
                                <label
                                  title="Subir foto de esta variante"
                                  className="w-full h-full flex items-center justify-center text-capitana-purple hover:bg-capitana-lilac/50 cursor-pointer transition-colors"
                                >
                                  <ImagePlus className="w-5 h-5" />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    hidden
                                    onChange={(e) => handleFileInputChange(e, variant.tempId)}
                                  />
                                </label>
                              )}
                            </div>
                            {variant.image_url && uploadingField !== variant.tempId && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleVariantChange(variant.tempId, 'image_url', '')
                                }
                                aria-label="Quitar foto de variante"
                                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-capitana-navy text-white shadow flex items-center justify-center active:scale-90 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <label
                            title="Tomar foto con cámara"
                            aria-label={`Tomar foto de ${variant.name || `variante ${index + 1}`} con cámara`}
                            className="w-10 h-11 rounded-xl bg-capitana-lilac/70 text-capitana-purple hover:bg-capitana-lilac active:scale-95 flex items-center justify-center shrink-0 cursor-pointer transition-all"
                          >
                            <Camera className="w-4 h-4" />
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              hidden
                              disabled={uploadingField === variant.tempId}
                              onChange={(e) => handleFileInputChange(e, variant.tempId)}
                            />
                          </label>

                          <input
                            type="text"
                            value={variant.name}
                            onChange={(e) =>
                              handleVariantChange(variant.tempId, 'name', e.target.value)
                            }
                            placeholder={`Nombre de ${VARIANT_TYPE_LABELS[variant.variant_type]?.toLowerCase() || 'variante'}`}
                            className="flex-1 min-w-0 min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-base lg:text-sm font-medium text-capitana-navy focus:outline-none focus:border-capitana-purple"
                          />

                          <div className="flex items-center gap-1.5 shrink-0">
                            {variant.variant_type !== 'tono' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedColorIds((prev) => {
                                    const next = new Set(prev)
                                    if (next.has(variant.tempId)) next.delete(variant.tempId)
                                    else next.add(variant.tempId)
                                    return next
                                  })
                                }
                                title="Elegir color"
                                aria-label="Elegir color"
                                className={`w-10 h-10 rounded-xl border flex items-center justify-center active:scale-95 cursor-pointer transition-all ${
                                  showColorPicker
                                    ? 'bg-capitana-lilac border-capitana-purple text-capitana-purple'
                                    : 'bg-white border-outline-variant text-on-surface-variant hover:text-capitana-purple'
                                }`}
                              >
                                <Palette className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDuplicateVariant(variant)}
                              title="Duplicar variante"
                              aria-label="Duplicar variante"
                              className="w-10 h-10 rounded-xl bg-white border border-outline-variant text-capitana-purple hover:bg-capitana-lilac active:scale-95 flex items-center justify-center cursor-pointer transition-all"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveVariant(variant)}
                              title="Eliminar variante"
                              aria-label="Eliminar variante"
                              className="w-10 h-10 rounded-xl bg-red-50 text-error hover:bg-red-100 active:scale-95 flex items-center justify-center cursor-pointer transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Second Compact Row: Type + Sale Price + Cost Price + Stock Stepper */}
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-6 sm:col-span-3">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                              Tipo
                            </span>
                            <select
                              value={variant.variant_type}
                              onChange={(e) =>
                                handleVariantChange(variant.tempId, 'variant_type', e.target.value)
                              }
                              aria-label="Tipo de variante"
                              className="w-full min-h-11 rounded-xl border border-outline-variant bg-white px-2.5 py-2 text-base lg:text-xs font-semibold text-capitana-navy"
                            >
                              {Object.entries(VARIANT_TYPE_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-6 sm:col-span-3">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                              Venta (S/)
                            </span>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                                S/
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.10"
                                min="0"
                                aria-label="Precio de venta de variante"
                                value={variant.price}
                                onChange={(e) =>
                                  handleVariantChange(variant.tempId, 'price', e.target.value)
                                }
                                className="w-full min-h-11 rounded-xl border border-outline-variant bg-white pl-8 pr-2 py-2 text-base lg:text-sm font-bold text-capitana-purple tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="col-span-6 sm:col-span-3">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                              Costo (S/)
                            </span>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                                S/
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.10"
                                min="0"
                                aria-label="Precio de costo de variante"
                                placeholder="Opcional"
                                value={variant.cost_price ?? ''}
                                onChange={(e) =>
                                  handleVariantChange(variant.tempId, 'cost_price', e.target.value)
                                }
                                className="w-full min-h-11 rounded-xl border border-outline-variant bg-white pl-8 pr-2 py-2 text-base lg:text-sm font-semibold text-capitana-navy tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="col-span-6 sm:col-span-3">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                              Stock
                            </span>
                            <div className="flex items-center min-h-11 rounded-xl border border-outline-variant bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  handleVariantChange(
                                    variant.tempId,
                                    'stock',
                                    Math.max(0, (parseInt(variant.stock, 10) || 0) - 1)
                                  )
                                }
                                aria-label="Restar stock variante"
                                className="w-9 h-11 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 cursor-pointer shrink-0"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                step="1"
                                min="0"
                                aria-label="Stock de variante"
                                value={variant.stock}
                                onChange={(e) =>
                                  handleVariantChange(variant.tempId, 'stock', e.target.value)
                                }
                                className="w-full bg-transparent text-center text-base lg:text-sm font-bold text-capitana-navy tabular-nums focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleVariantChange(
                                    variant.tempId,
                                    'stock',
                                    (parseInt(variant.stock, 10) || 0) + 1
                                  )
                                }
                                aria-label="Sumar stock variante"
                                className="w-9 h-11 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 cursor-pointer shrink-0"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Optional Variant Barcode Row */}
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 flex items-center min-h-9 rounded-xl border border-outline-variant bg-white px-2.5 focus-within:border-capitana-purple">
                            <Barcode className="w-3.5 h-3.5 text-capitana-purple mr-1.5 shrink-0" />
                            <input
                              type="text"
                              inputMode="text"
                              autoComplete="off"
                              value={variant.barcode || ''}
                              onChange={(e) =>
                                handleVariantChange(variant.tempId, 'barcode', e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') e.preventDefault()
                              }}
                              placeholder="Código de barras propio de esta variante (opcional)"
                              aria-label="Código de barras de variante"
                              className="w-full bg-transparent text-xs font-mono text-capitana-navy focus:outline-none"
                            />
                            {variant.barcode && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleVariantChange(variant.tempId, 'barcode', '')
                                }
                                aria-label="Limpiar código de variante"
                                className="p-0.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setBarcodeScanTarget(variant.tempId)}
                            title="Escanear código de esta variante"
                            aria-label="Escanear código de variante"
                            className="inline-flex items-center gap-1 min-h-9 rounded-xl bg-capitana-lilac/75 text-capitana-purple hover:bg-capitana-lilac active:scale-95 px-2.5 py-1.5 text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            <ScanBarcode className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Escanear</span>
                          </button>
                        </div>

                        {/* Optional Color Swatches (visible for Tono, when a color is set, or when toggled) */}
                        {showColorPicker && (
                          <div className="flex items-center gap-2 flex-wrap pt-0.5">
                            <button
                              type="button"
                              title="Sin color"
                              aria-label="Sin color"
                              aria-pressed={!hasColor}
                              onClick={() => {
                                handleVariantChange(variant.tempId, 'color_hex', '')
                                if (variant.variant_type !== 'tono') {
                                  setExpandedColorIds((prev) => {
                                    const next = new Set(prev)
                                    next.delete(variant.tempId)
                                    return next
                                  })
                                }
                              }}
                              className={`inline-flex items-center gap-1 min-h-8 rounded-full px-2.5 py-1 text-xs font-bold active:scale-95 transition-all cursor-pointer border ${
                                !hasColor
                                  ? 'bg-capitana-navy text-white border-capitana-navy'
                                  : 'bg-white border-outline-variant text-on-surface-variant hover:border-error hover:text-error'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Sin color</span>
                            </button>

                            {PRESET_SWATCHES.map((swatch) => {
                              const active =
                                (variant.color_hex || '').toLowerCase() ===
                                swatch.hex.toLowerCase()
                              return (
                                <button
                                  key={swatch.hex}
                                  type="button"
                                  title={active ? `${swatch.label} (clic para quitar)` : swatch.label}
                                  aria-label={`Color ${swatch.label}`}
                                  onClick={() =>
                                    handleVariantChange(
                                      variant.tempId,
                                      'color_hex',
                                      active ? '' : swatch.hex
                                    )
                                  }
                                  style={{ backgroundColor: swatch.hex }}
                                  className={`w-8 h-8 rounded-full border transition-transform active:scale-95 cursor-pointer ${
                                    active
                                      ? 'ring-2 ring-capitana-purple ring-offset-2 scale-105 border-white'
                                      : 'border-black/15 hover:scale-105'
                                  }`}
                                />
                              )
                            })}
                            <label
                              title="Otro color"
                              className="inline-flex items-center gap-1.5 min-h-8 rounded-full bg-white border border-outline-variant pl-1.5 pr-3 py-1 text-xs font-medium text-on-surface-variant cursor-pointer hover:border-capitana-purple"
                            >
                              <input
                                type="color"
                                value={variant.color_hex || DEFAULT_VARIANT_COLOR}
                                onChange={(e) =>
                                  handleVariantChange(
                                    variant.tempId,
                                    'color_hex',
                                    e.target.value
                                  )
                                }
                                className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent p-0"
                              />
                              <span>Otro</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* BLOCK 4: Collapsible Optional Details */}
            <div className="rounded-2xl border border-outline-variant bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setShowMoreDetails((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-surface-low/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy">
                    Más detalles (opcional)
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    Colecciones y etiquetas
                  </span>
                </div>
                {showMoreDetails ? (
                  <ChevronUp className="w-4 h-4 text-on-surface-variant shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
                )}
              </button>

              {showMoreDetails && (
                <div className="px-4 pb-4 pt-2 border-t border-outline-variant/60 flex flex-col gap-4">
                  {/* Collections / Tags */}
                  <div>
                    <span className="block text-xs font-bold text-capitana-navy mb-1.5">
                      Colecciones / Etiquetas
                    </span>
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
                              updateForm({ tags: next })
                            }}
                            className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer ${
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
                </div>
              )}
            </div>
          </div>

          {/* Sticky Action Footer */}
          <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-outline-variant flex flex-wrap items-center justify-between gap-2.5 shrink-0 pb-safe">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="min-h-11 rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-capitana-navy hover:bg-surface-low active:scale-95 transition-all cursor-pointer"
            >
              Cancelar
            </button>

            <div className="flex items-center gap-2 ml-auto">
              {!isEditing && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persistProduct('another')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full bg-capitana-lilac text-capitana-purple px-4 py-2 text-xs font-bold hover:bg-surface-high active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
                >
                  {savingMode === 'another' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Guardar y otro</span>
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full bg-capitana-purple text-white px-5 sm:px-6 py-2 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
              >
                {savingMode === 'close' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <span>{isEditing ? 'Guardar cambios' : 'Guardar producto'}</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={showDiscardConfirm}
        tone="warning"
        title="¿Descartar cambios sin guardar?"
        description="Si cierras el editor ahora, perderás lo que escribiste en este producto."
        confirmLabel="Descartar y cerrar"
        cancelLabel="Seguir editando"
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false)
          onClose()
        }}
      />

      <BarcodeScannerModal
        open={showBarcodeScanner}
        title={
          barcodeScanTarget === 'product'
            ? 'Escanear código del producto'
            : 'Escanear código de la variante'
        }
        subtitle="Apunta al código de barras para registrarlo automáticamente."
        onDetected={(code) => {
          if (barcodeScanTarget === 'product') {
            updateForm({ barcode: code })
          } else if (barcodeScanTarget) {
            handleVariantChange(barcodeScanTarget, 'barcode', code)
          }
          setBarcodeScanTarget(null)
        }}
        onClose={() => setBarcodeScanTarget(null)}
      />
    </div>
  )
}
