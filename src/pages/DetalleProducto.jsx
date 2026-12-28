import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductCard } from '../components/ui/ProductCard'
import { GENDER_LABELS, STORE_INFO, VARIANT_TYPE_LABELS } from '../config/storeInfo'
import {
  fetchProductById,
  fetchRelatedProducts,
  getProductDisplayImage,
  getProductStock,
  getVariantStock,
  isProductOutOfStock,
  isVariantOutOfStock,
} from '../lib/catalogService'
import { useCartStore } from '../store/useCartStore'
import { buildProductConsultWhatsAppUrl, formatSoles } from '../utils/whatsapp'

function getCleanVariantName(variantName = '', productName = '') {
  const raw = String(variantName || '').trim()
  const prod = String(productName || '').trim()
  if (!raw || !prod) return raw
  if (raw.toLowerCase().startsWith(prod.toLowerCase())) {
    const rest = raw.slice(prod.length).replace(/^[\s\-–—:/•]+/, '').trim()
    if (rest.length >= 2) {
      return rest.charAt(0).toUpperCase() + rest.slice(1)
    }
  }
  return raw
}

export function DetalleProducto() {
  const { id } = useParams()
  const addItem = useCartStore((state) => state.addItem)

  const [product, setProduct] = useState(null)
  const [related, setRelated] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedVariantId, setSelectedVariantId] = useState(null)
  const [activeImage, setActiveImage] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      setQuantity(1)
      const prod = await fetchProductById(id)
      if (!mounted) return

      setProduct(prod)

      if (prod) {
        const variants = prod.product_variants || []
        const firstAvail = variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
        setSelectedVariantId(firstAvail?.id || null)
        setActiveImage(getProductDisplayImage(prod, firstAvail))

        const others = await fetchRelatedProducts(prod.id, prod.category_id, 4)
        if (!mounted) return
        setRelated(others)
      } else {
        setRelated([])
      }

      setLoading(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [id])

  const variants = product?.product_variants || []
  const selectedVariant = variants.find((v) => v.id === selectedVariantId) || null

  useEffect(() => {
    const prevTitle = document.title
    if (product?.name) {
      document.title = `${product.name} | ${STORE_INFO.brandName}`
    } else if (!loading) {
      document.title = `Producto no encontrado | ${STORE_INFO.brandName}`
    }

    const scriptId = 'capitana-product-jsonld'
    const existing = document.getElementById(scriptId)
    if (existing) existing.remove()

    if (product?.name) {
      const priceValue = Number(selectedVariant ? selectedVariant.price : product.base_price) || 0
      const imageValue = getProductDisplayImage(product, selectedVariant)
      const outOfStock = isProductOutOfStock(product, selectedVariant)
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description || `${product.name} en ${STORE_INFO.brandName}, ${STORE_INFO.city}.`,
        ...(imageValue ? { image: [imageValue] } : {}),
        brand: {
          '@type': 'Brand',
          name: STORE_INFO.brandName,
        },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'PEN',
          price: priceValue.toFixed(2),
          availability: outOfStock
            ? 'https://schema.org/OutOfStock'
            : 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: {
            '@type': 'Organization',
            name: STORE_INFO.brandName,
          },
        },
      }
      const script = document.createElement('script')
      script.id = scriptId
      script.type = 'application/ld+json'
      script.textContent = JSON.stringify(schema)
      document.head.appendChild(script)
    }

    return () => {
      document.title = prevTitle
      document.getElementById(scriptId)?.remove()
    }
  }, [product, selectedVariant, loading])
  const allVariantsHaveOwnImage =
    variants.length >= 2 && variants.every((v) => Boolean(v.image_url?.trim()))

  const galleryImages = useMemo(() => {
    if (!product) return []
    const urls = []
    const productVariants = product.product_variants || []
    const onlyVariantPhotos =
      productVariants.length >= 2 &&
      productVariants.every((v) => Boolean(v.image_url?.trim()))

    if (onlyVariantPhotos) {
      productVariants.forEach((v) => {
        const cleanUrl = v.image_url.trim()
        const cleanLabel = getCleanVariantName(v.name, product.name)
        if (!urls.some((u) => u.url === cleanUrl)) {
          urls.push({ url: cleanUrl, label: cleanLabel, variantId: v.id })
        }
      })
    } else if (product.image_url) {
      urls.push({ url: product.image_url, label: 'Vista principal', variantId: null })
    }

    if (Array.isArray(product.gallery_images)) {
      product.gallery_images.forEach((rawUrl, idx) => {
        const cleanUrl = typeof rawUrl === 'string' ? rawUrl.trim() : ''
        if (cleanUrl && !urls.some((u) => u.url === cleanUrl)) {
          urls.push({ url: cleanUrl, label: `Foto ${idx + 2}`, variantId: null })
        }
      })
    }

    if (!onlyVariantPhotos) {
      productVariants.forEach((v) => {
        if (!v.image_url) return
        const cleanLabel = getCleanVariantName(v.name, product.name)
        const existing = urls.find((u) => u.url === v.image_url)
        if (existing) {
          if (!existing.variantId) {
            existing.variantId = v.id
            existing.label = cleanLabel
          }
        } else {
          urls.push({ url: v.image_url, label: cleanLabel, variantId: v.id })
        }
      })
    }
    return urls
  }, [product])

  function handleClearVariant() {
    if (allVariantsHaveOwnImage) return
    setSelectedVariantId(null)
    setQuantity(1)
    if (product?.image_url) {
      setActiveImage(product.image_url)
    } else if (galleryImages[0]?.url) {
      setActiveImage(galleryImages[0].url)
    }
  }

  function handleSelectVariant(variant) {
    if (selectedVariantId === variant.id) {
      if (!allVariantsHaveOwnImage) {
        handleClearVariant()
      }
      return
    }
    setSelectedVariantId(variant.id)
    setQuantity(1)
    if (variant.image_url) {
      setActiveImage(variant.image_url)
    } else if (product?.image_url) {
      setActiveImage(product.image_url)
    }
  }

  function handleAddToBag() {
    if (!product) return
    if (isProductOutOfStock(product, selectedVariant)) return
    addItem({
      product,
      variant: selectedVariant,
      quantity,
    })
    setJustAdded(true)
    setTimeout(() => setJustAdded(false), 1200)
  }

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
          <div className="lg:col-span-6 w-full max-w-[460px] mx-auto">
            <div className="aspect-square rounded-3xl bg-night-surface border border-night-border animate-pulse" />
          </div>
          <div className="lg:col-span-6 h-[480px] rounded-3xl bg-night-surface border border-night-border animate-pulse" />
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center flex flex-col items-center gap-4">
        <Sparkles className="w-10 h-10 text-night-accent" />
        <h1 className="font-display text-2xl font-extrabold text-night-text">
          Producto no encontrado
        </h1>
        <p className="text-sm text-night-muted">
          Es posible que este producto ya no esté disponible en el catálogo.
        </p>
        <Link
          to="/catalogo"
          className="inline-flex items-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-6 py-3 font-display text-xs font-bold uppercase tracking-wider"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al Catálogo</span>
        </Link>
      </div>
    )
  }

  const activePrice = Number(selectedVariant ? selectedVariant.price : product.base_price) || 0
  const originalPrice = product.original_price ? Number(product.original_price) : null
  const savings =
    originalPrice && originalPrice > activePrice ? originalPrice - activePrice : 0
  const discountPct =
    originalPrice && originalPrice > activePrice
      ? Math.round(((originalPrice - activePrice) / originalPrice) * 100)
      : 0
  const currentStock = getProductStock(product, selectedVariant)
  const isSelectedOutOfStock = isProductOutOfStock(product, selectedVariant)
  const maxOrderQty = currentStock !== null && currentStock > 0 ? currentStock : null

  const variantTypeLabel = selectedVariant
    ? VARIANT_TYPE_LABELS[selectedVariant.variant_type] || 'Opción'
    : VARIANT_TYPE_LABELS[variants[0]?.variant_type] || 'Opción'
  const selectedCleanVariantName = selectedVariant
    ? getCleanVariantName(selectedVariant.name, product.name)
    : ''
  const hasVariantImages = variants.some((v) => Boolean(v.image_url))
  const useWideVariantCards =
    variants.length === 1 ||
    hasVariantImages ||
    variants.some((v) => getCleanVariantName(v.name, product.name).length > 14)

  const hasMultipleImages = galleryImages.length > 1
  const currentImageIndex = Math.max(
    0,
    galleryImages.findIndex((img) => img.url === activeImage)
  )
  const currentImageEntry = galleryImages[currentImageIndex] || null
  const displayImageUrl = activeImage || galleryImages[0]?.url || ''

  function selectGalleryImage(entry) {
    if (!entry) return
    setActiveImage(entry.url)
    if (entry.variantId) {
      if (entry.variantId !== selectedVariantId) {
        setSelectedVariantId(entry.variantId)
        setQuantity(1)
      }
    } else if (selectedVariantId !== null) {
      setSelectedVariantId(null)
      setQuantity(1)
    }
  }

  function handleStepImage(delta) {
    if (!hasMultipleImages) return
    const nextIdx = (currentImageIndex + delta + galleryImages.length) % galleryImages.length
    selectGalleryImage(galleryImages[nextIdx])
  }

  return (
    <div className="flex flex-col pb-24 lg:pb-0">
      {/* Breadcrumb */}
      <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <nav aria-label="Ruta de navegación">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-night-muted">
            <li>
              <Link to="/" className="hover:text-capitana-lilac transition-colors">
                Inicio
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/catalogo" className="hover:text-capitana-lilac transition-colors">
                Catálogo
              </Link>
            </li>
            {product.categories?.name && (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  <Link
                    to={`/catalogo?categoria=${product.categories.slug}`}
                    className="hover:text-capitana-lilac transition-colors"
                  >
                    {product.categories.name}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li className="text-night-accent font-semibold" aria-current="page">
              {product.name}
            </li>
          </ol>
        </nav>
      </div>

      {/* BENTO PDP HERO: PHOTO GALLERY (6 COLS) + STICKY NIGHT PURCHASE BENTO (6 COLS) */}
      <section className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          {/* Left 6 Cols: Product Photo Viewer */}
          <div className="lg:col-span-6 flex flex-col items-center gap-3.5">
            <div className="relative w-full max-w-[600px] mx-auto rounded-3xl overflow-hidden bg-night-surface-elevated border border-night-border flex items-center justify-center min-h-[260px] sm:min-h-[340px]">
              {displayImageUrl ? (
                <img
                  src={displayImageUrl}
                  alt={
                    hasMultipleImages && currentImageEntry?.label
                      ? `${product.name} — ${currentImageEntry.label}`
                      : product.name
                  }
                  className="w-full h-auto max-h-[540px] object-contain"
                />
              ) : (
                <div className="w-full aspect-square bg-night-bg-alt flex flex-col items-center justify-center text-night-accent/50 gap-2">
                  <Sparkles className="w-12 h-12" />
                  <span className="font-display text-sm font-bold">Capitana</span>
                </div>
              )}

              {discountPct > 0 && (
                <span className="absolute top-4 left-4 rounded-full bg-night-orchid text-white px-3 py-1 font-display text-xs font-bold uppercase tracking-wider shadow-sm">
                  -{discountPct}%
                </span>
              )}

              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    onClick={() => handleStepImage(-1)}
                    aria-label="Foto anterior"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-night-deep/85 hover:bg-night-surface text-night-text border border-night-border-strong shadow-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepImage(1)}
                    aria-label="Foto siguiente"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-night-deep/85 hover:bg-night-surface text-night-text border border-night-border-strong shadow-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  {currentImageEntry?.variantId ? (
                    <span className="absolute bottom-3 left-3 max-w-[70%] truncate rounded-full bg-night-deep/90 border border-night-border text-capitana-lilac px-3 py-1 font-display text-[11px] font-bold">
                      {variantTypeLabel}: {currentImageEntry.label}
                    </span>
                  ) : variants.length > 1 ? (
                    <span className="absolute bottom-3 left-3 rounded-full bg-night-deep/85 text-night-text border border-night-border px-3 py-1 font-display text-[11px] font-bold">
                      Vista general
                    </span>
                  ) : null}

                  <span className="absolute bottom-3 right-3 rounded-full bg-night-deep/85 border border-night-border text-night-text px-3 py-1 font-display text-[11px] font-bold tabular-nums">
                    {currentImageIndex + 1} / {galleryImages.length}
                  </span>
                </>
              )}
            </div>

            {hasMultipleImages && (
              <div className="w-full max-w-[600px] mx-auto grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                {galleryImages.map((img, idx) => {
                  const isCurrent = displayImageUrl === img.url
                  return (
                    <button
                      key={img.url}
                      type="button"
                      title={img.label}
                      onClick={() => selectGalleryImage(img)}
                      aria-label={`Ver ${img.label || `foto ${idx + 1}`}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`relative rounded-2xl overflow-hidden aspect-square bg-night-surface-elevated p-1 flex items-center justify-center transition-all cursor-pointer ${
                        isCurrent
                          ? 'ring-2 ring-night-orchid border border-night-orchid'
                          : 'border border-night-border opacity-75 hover:opacity-100 hover:border-night-orchid/60'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={`${product.name} — ${img.label}`}
                        className="w-full h-full object-contain"
                      />
                      {img.variantId && variants.length > 1 && (
                        <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-night-deep/85 text-night-text px-1 py-0.5 font-display text-[9px] font-bold leading-tight">
                          {img.label}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right 6 Cols: Sticky Medianoche Capitana Purchase Bento Card */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 rounded-3xl bg-night-surface border border-night-border p-6 lg:p-8 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="rounded-full bg-night-pill border border-night-border-strong text-night-on-pill px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider">
                {product.categories?.name || 'Capitana'} •{' '}
                {GENDER_LABELS[product.gender] || 'Boutique'}
              </span>
              {savings > 0 && (
                <span className="rounded-full night-badge-emerald bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 px-3 py-1 font-display text-[11px] font-bold">
                  Ahorras {formatSoles(savings)}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-night-heading leading-tight text-balance">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="font-display text-3xl sm:text-4xl font-extrabold text-night-price tabular-nums">
                {formatSoles(activePrice)}
              </span>
              {originalPrice && originalPrice > activePrice && (
                <span className="text-base text-night-muted line-through tabular-nums">
                  {formatSoles(originalPrice)}
                </span>
              )}
            </div>

            {/* Stock Status Indicator */}
            {isSelectedOutOfStock ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl night-badge-amber bg-amber-500/15 border border-amber-400/35 px-4 py-3 text-xs text-amber-100"
              >
                <AlertCircle className="w-4 h-4 text-night-status-amber mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-display font-bold">
                    Agotado temporalmente
                  </p>
                  <p className="opacity-90 mt-0.5 leading-relaxed">
                    Este {selectedVariant ? 'modelo/opción' : 'producto'} se agotó por ahora, pero
                    puedes consultarnos por WhatsApp si ya volvió a ingresar o reservar tu reposición.
                  </p>
                </div>
              </div>
            ) : (
              currentStock !== null && (
                <div className="inline-flex items-center gap-2 self-start rounded-full bg-night-bg-alt border border-night-border px-3.5 py-1.5 text-xs font-display font-bold text-night-text">
                  <PackageCheck
                    className={`w-4 h-4 shrink-0 ${
                      currentStock <= 3 ? 'text-night-status-amber' : 'text-night-status-emerald'
                    }`}
                  />
                  <span>
                    {currentStock === 1
                      ? '¡Última unidad en inventario!'
                      : `Stock en inventario: ${currentStock} unidades`}
                  </span>
                </div>
              )
            )}

            {product.description && (
              <p className="text-sm text-night-muted leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            )}

            {/* Variants Selector inside Elevated Bento Card */}
            {variants.length > 0 && (
              <div
                id="selector-variantes"
                className="rounded-2xl bg-night-bg-alt border border-night-border p-4 flex flex-col gap-3 scroll-mt-24"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-night-text">
                      {variants.length > 1
                        ? `Elige ${variantTypeLabel.toLowerCase()}`
                        : `${variantTypeLabel}:`}
                    </span>
                    {variants.length > 1 && (
                      <span className="rounded-full bg-night-pill border border-night-border text-night-on-pill px-2.5 py-0.5 font-display text-[10px] font-bold">
                        {variants.length} opciones
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedCleanVariantName ? (
                      <>
                        <span className="font-display text-xs font-bold text-night-accent">
                          {selectedCleanVariantName}
                          {isSelectedOutOfStock ? ' (Sin stock)' : ''}
                        </span>
                        {!allVariantsHaveOwnImage && (
                          <button
                            type="button"
                            onClick={handleClearVariant}
                            aria-label="Quitar selección de variante"
                            className="inline-flex items-center gap-1 rounded-full bg-night-surface border border-night-border px-2 py-0.5 font-display text-[10px] font-bold text-night-muted hover:text-night-text hover:border-night-orchid transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                            <span>Quitar</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-medium text-night-muted">
                        Modelo principal
                      </span>
                    )}
                  </div>
                </div>

                <div
                  role="radiogroup"
                  aria-label={`Seleccionar ${variantTypeLabel.toLowerCase()}`}
                  className={`grid gap-2.5 ${
                    variants.length === 1
                      ? 'grid-cols-1'
                      : useWideVariantCards
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {variants.map((variant) => {
                    const isSelected = variant.id === selectedVariant?.id
                    const outOfStock = isVariantOutOfStock(variant)
                    const vStock = getVariantStock(variant)
                    const cleanName = getCleanVariantName(variant.name, product.name)

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        title={
                          isSelected && !allVariantsHaveOwnImage
                            ? `${variant.name} (clic para deseleccionar)`
                            : variant.name
                        }
                        onClick={() => handleSelectVariant(variant)}
                        className={`group relative flex items-center gap-3 rounded-2xl p-2.5 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-2 border-night-orchid bg-night-pill shadow-xs ring-2 ring-night-orchid/25'
                            : outOfStock
                              ? 'border border-night-border bg-night-surface/50 opacity-65 hover:opacity-95 hover:border-night-orchid/50'
                              : 'border border-night-border bg-night-surface hover:bg-night-surface-elevated hover:border-night-orchid/70'
                        }`}
                      >
                        {variant.image_url ? (
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-night-surface-elevated border border-night-border shrink-0 flex items-center justify-center p-0.5">
                            <img
                              src={variant.image_url}
                              alt={cleanName}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        ) : variant.color_hex ? (
                          <span
                            className="w-7 h-7 rounded-full border-2 border-night-text/80 ring-1 ring-white/20 shadow-xs shrink-0 ml-0.5"
                            style={{ backgroundColor: variant.color_hex }}
                          />
                        ) : null}

                        <div className="min-w-0 flex-1">
                          <span className="block font-display text-xs sm:text-[13px] font-bold text-night-text leading-snug line-clamp-2">
                            {cleanName}
                          </span>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="font-display text-xs font-extrabold text-night-price tabular-nums">
                              {formatSoles(variant.price)}
                            </span>
                            {outOfStock ? (
                              <span className="rounded-full night-badge-rose bg-rose-500/20 text-rose-200 border border-rose-400/35 px-1.5 py-0.2 font-display text-[9px] font-bold uppercase">
                                Agotado
                              </span>
                            ) : vStock === 1 ? (
                              <span className="rounded-full night-badge-amber bg-amber-500/20 text-amber-200 border border-amber-400/35 px-1.5 py-0.2 font-display text-[9px] font-bold">
                                ¡Última!
                              </span>
                            ) : vStock !== null && vStock > 1 ? (
                              <span className="text-[10px] font-medium text-night-status-emerald tabular-nums">
                                • {vStock} disp.
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-night-orchid text-white'
                              : 'border-2 border-night-border-strong bg-night-bg-alt group-hover:border-night-orchid/70'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Primary CTA */}
            {!isSelectedOutOfStock && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="inline-flex items-center justify-between rounded-full border border-night-border-strong bg-night-bg-alt px-2 min-h-[46px] sm:w-36">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-night-text hover:bg-night-pill transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="font-display text-sm font-bold text-night-text tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={maxOrderQty !== null && quantity >= maxOrderQty}
                    onClick={() =>
                      setQuantity((q) =>
                        maxOrderQty !== null ? Math.min(maxOrderQty, q + 1) : q + 1
                      )
                    }
                    aria-label="Aumentar cantidad"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-night-text hover:bg-night-pill disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToBag}
                  className={`flex-1 inline-flex items-center justify-center gap-2 rounded-full px-6 min-h-[48px] py-3.5 font-display text-xs font-bold uppercase tracking-wider active:scale-[0.98] transition-all cursor-pointer ${
                    justAdded
                      ? 'bg-success text-white'
                      : 'bg-night-orchid hover:bg-night-orchid-hover text-white shadow-[0_12px_28px_-10px_rgba(157,78,221,0.7)]'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Agregado a tu bolsa</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                      <span>Agregar a la Bolsa</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Direct WhatsApp Question */}
            <a
              href={buildProductConsultWhatsAppUrl({
                productName: product.name,
                variantName: selectedVariant?.name,
                isOutOfStock: isSelectedOutOfStock,
              })}
              target="_blank"
              rel="noreferrer"
              className={
                isSelectedOutOfStock
                  ? 'w-full inline-flex items-center justify-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white min-h-[48px] py-3.5 px-6 font-display text-xs font-bold uppercase tracking-wider active:scale-[0.98] transition-all'
                  : 'inline-flex items-center justify-center gap-2 rounded-full bg-night-bg-alt border border-night-border-strong min-h-[44px] py-2.5 px-4 font-display text-xs font-bold text-night-accent hover:border-night-orchid hover:bg-night-pill hover:text-night-on-pill transition-colors'
              }
            >
              <MessageCircle
                className={`w-4 h-4 ${isSelectedOutOfStock ? 'text-white' : 'text-night-accent'}`}
                aria-hidden="true"
              />
              <span>
                {isSelectedOutOfStock
                  ? 'Consultar reposición por WhatsApp'
                  : 'Consultar disponibilidad por WhatsApp'}
              </span>
            </a>

            {/* Logistics & Payment Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-night-border text-xs">
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-night-bg-alt border border-night-border">
                <Store className="w-4 h-4 text-night-accent mt-0.5 shrink-0" />
                <div>
                  <p className="font-display font-bold text-night-text">
                    Recojo Gratis en Tienda
                  </p>
                  <p className="text-night-muted mt-0.5">{STORE_INFO.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-night-bg-alt border border-night-border">
                <Truck className="w-4 h-4 text-night-accent mt-0.5 shrink-0" />
                <div>
                  <p className="font-display font-bold text-night-text">
                    Delivery y Agencia a Coordinar
                  </p>
                  <p className="text-night-muted mt-0.5">
                    Cajamarca, Baños del Inca y envíos a provincias por agencia a coordinar.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BELOW THE FOLD: Related Products Bento Strip */}
      {related.length > 0 && (
        <section className="py-10 lg:py-12 bg-night-bg-alt border-t border-night-border">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-xl lg:text-2xl font-extrabold text-night-text mb-6">
              También te puede gustar
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* MOBILE STICKY BOTTOM PURCHASE BAR (Thumb Zone) */}
      <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-night-bg/95 backdrop-blur-md border-t border-night-border px-4 pt-2.5 pb-safe shadow-[0_-12px_28px_-10px_rgba(4,5,18,0.85)]">
        <div className="flex items-center gap-3">
          <div className="min-w-0 shrink-0">
            <p className="font-display text-lg font-extrabold text-night-price tabular-nums leading-tight">
              {formatSoles(activePrice)}
            </p>
            {selectedVariant?.name && (
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('selector-variantes')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
                className="text-[11px] text-night-muted hover:text-night-accent truncate max-w-[140px] text-left block cursor-pointer"
              >
                {selectedCleanVariantName}
                {variants.length > 1 ? ' ▾' : ''}
              </button>
            )}
          </div>

          {isSelectedOutOfStock ? (
            <a
              href={buildProductConsultWhatsAppUrl({
                productName: product.name,
                variantName: selectedVariant?.name,
                isOutOfStock: true,
              })}
              target="_blank"
              rel="noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-night-orchid hover:bg-night-orchid-hover text-white px-4 min-h-[46px] font-display text-xs font-bold uppercase tracking-wider active:scale-[0.98] transition-all"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Consultar por WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleAddToBag}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-full px-4 min-h-[46px] font-display text-xs font-bold uppercase tracking-wider active:scale-[0.98] transition-all cursor-pointer ${
                justAdded ? 'bg-success text-white' : 'bg-night-orchid hover:bg-night-orchid-hover text-white'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Agregado</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Agregar a la Bolsa</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
