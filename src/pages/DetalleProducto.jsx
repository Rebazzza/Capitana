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
  isProductOutOfStock,
  isVariantOutOfStock,
} from '../lib/catalogService'
import { useCartStore } from '../store/useCartStore'
import { buildProductConsultWhatsAppUrl, formatSoles } from '../utils/whatsapp'

export function DetalleProducto() {
  const { id } = useParams()
  const addItem = useCartStore((state) => state.addItem)

  const [product, setProduct] = useState(null)
  const [related, setRelated] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedVariantId, setSelectedVariantId] = useState(null)
  const [activeImage, setActiveImage] = useState('')
  const [quantity, setQuantity] = useState(1)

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

  const galleryImages = useMemo(() => {
    if (!product) return []
    const urls = []
    if (product.image_url) {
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
    ;(product.product_variants || []).forEach((v) => {
      if (v.image_url && !urls.some((u) => u.url === v.image_url)) {
        urls.push({ url: v.image_url, label: v.name, variantId: v.id })
      }
    })
    return urls
  }, [product])

  function handleSelectVariant(variant) {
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
  }

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
          <div className="lg:col-span-6 w-full max-w-[460px] mx-auto">
            <div className="aspect-square rounded-3xl bg-capitana-lilac/40 animate-pulse" />
          </div>
          <div className="lg:col-span-6 h-[480px] rounded-3xl bg-capitana-lilac/50 border border-outline-variant animate-pulse" />
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center flex flex-col items-center gap-4">
        <Sparkles className="w-10 h-10 text-capitana-purple" />
        <h1 className="font-display text-2xl font-extrabold text-capitana-navy">
          Producto no encontrado
        </h1>
        <p className="text-sm text-on-surface-variant">
          Es posible que este producto ya no esté disponible en el catálogo.
        </p>
        <Link
          to="/catalogo"
          className="inline-flex items-center gap-2 rounded-full bg-capitana-purple text-white px-6 py-3 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple"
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
    : 'Opción'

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
    if (entry.variantId) setSelectedVariantId(entry.variantId)
  }

  function handleStepImage(delta) {
    if (!hasMultipleImages) return
    const nextIdx = (currentImageIndex + delta + galleryImages.length) % galleryImages.length
    selectGalleryImage(galleryImages[nextIdx])
  }

  return (
    <div className="flex flex-col">
      {/* Breadcrumb */}
      <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <nav aria-label="Ruta de navegación">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
            <li>
              <Link to="/" className="hover:text-capitana-purple transition-colors">
                Inicio
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/catalogo" className="hover:text-capitana-purple transition-colors">
                Catálogo
              </Link>
            </li>
            {product.categories?.name && (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  <Link
                    to={`/catalogo?categoria=${product.categories.slug}`}
                    className="hover:text-capitana-purple transition-colors"
                  >
                    {product.categories.name}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li className="text-capitana-purple font-semibold" aria-current="page">
              {product.name}
            </li>
          </ol>
        </nav>
      </div>

      {/* BENTO PDP HERO: PHOTO GALLERY (6 COLS) + STICKY LILAC PURCHASE BENTO (6 COLS) */}
      <section className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          {/* Left 6 Cols: Product Photo Viewer (single static photo if 1, interactive gallery if 2+) */}
          <div className="lg:col-span-6 flex flex-col items-center gap-3.5">
            <div className="relative w-full max-w-[460px] mx-auto rounded-3xl overflow-hidden bg-capitana-lilac/50 border border-outline-variant aspect-square">
              {displayImageUrl ? (
                <img
                  src={displayImageUrl}
                  alt={
                    hasMultipleImages && currentImageEntry?.label
                      ? `${product.name} — ${currentImageEntry.label}`
                      : product.name
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-capitana-purple/40 gap-2">
                  <Sparkles className="w-12 h-12" />
                  <span className="font-display text-sm font-bold">Capitana</span>
                </div>
              )}

              {discountPct > 0 && (
                <span className="absolute top-4 left-4 rounded-full bg-capitana-purple text-white px-3 py-1 font-display text-xs font-bold uppercase tracking-wider">
                  -{discountPct}%
                </span>
              )}

              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    onClick={() => handleStepImage(-1)}
                    aria-label="Foto anterior"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-capitana-navy border border-outline-variant shadow-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepImage(1)}
                    aria-label="Foto siguiente"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-capitana-navy border border-outline-variant shadow-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  {currentImageEntry?.variantId && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-capitana-navy/90 text-capitana-surface px-3 py-1 font-display text-[11px] font-bold">
                      {currentImageEntry.label}
                    </span>
                  )}

                  <span className="absolute bottom-3 right-3 rounded-full bg-capitana-navy/85 text-white px-3 py-1 font-display text-[11px] font-bold tabular-nums">
                    {currentImageIndex + 1} / {galleryImages.length}
                  </span>
                </>
              )}
            </div>

            {hasMultipleImages && (
              <div className="w-full max-w-[460px] mx-auto grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                {galleryImages.map((img, idx) => {
                  const isCurrent = displayImageUrl === img.url
                  return (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => selectGalleryImage(img)}
                      aria-label={`Ver ${img.label || `foto ${idx + 1}`}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`rounded-2xl overflow-hidden aspect-square bg-capitana-lilac/40 transition-all cursor-pointer ${
                        isCurrent
                          ? 'ring-2 ring-capitana-purple border border-capitana-purple'
                          : 'border border-outline-variant opacity-80 hover:opacity-100 hover:border-capitana-purple/60'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={`${product.name} — ${img.label}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right 6 Cols: Stitch v2 Sticky Pastel Lilac Purchase Bento Card */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 rounded-3xl bg-capitana-lilac border border-outline-variant p-6 lg:p-8 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="rounded-full bg-capitana-navy text-capitana-surface px-3 py-1 font-display text-[10px] font-bold uppercase tracking-wider">
                {product.categories?.name || 'Capitana'} •{' '}
                {GENDER_LABELS[product.gender] || 'Boutique'}
              </span>
              {savings > 0 && (
                <span className="rounded-full bg-white text-capitana-purple px-3 py-1 font-display text-[11px] font-bold">
                  Ahorras {formatSoles(savings)}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-navy leading-tight text-balance">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="font-display text-3xl sm:text-4xl font-extrabold text-capitana-purple tabular-nums">
                {formatSoles(activePrice)}
              </span>
              {originalPrice && originalPrice > activePrice && (
                <span className="text-base text-on-surface-variant line-through tabular-nums">
                  {formatSoles(originalPrice)}
                </span>
              )}
            </div>

            {/* Stock Status Indicator */}
            {isSelectedOutOfStock ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950"
              >
                <AlertCircle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <p className="font-display font-bold text-amber-950">
                    Sin stock según el inventario de la aplicación
                  </p>
                  <p className="text-amber-900/90 mt-0.5 leading-relaxed">
                    Este {selectedVariant ? 'modelo/opción' : 'producto'} figura agotado en nuestro
                    inventario actual, pero igual puedes consultarnos por WhatsApp para verificar si
                    hubo reposición o cuándo volverá a ingresar.
                  </p>
                </div>
              </div>
            ) : (
              currentStock !== null && (
                <div className="inline-flex items-center gap-2 self-start rounded-full bg-white border border-outline-variant px-3.5 py-1.5 text-xs font-display font-bold text-capitana-navy">
                  <PackageCheck
                    className={`w-4 h-4 shrink-0 ${
                      currentStock <= 3 ? 'text-amber-600' : 'text-emerald-600'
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
              <p className="text-sm text-capitana-navy/90 leading-relaxed">
                {product.description}
              </p>
            )}

            {/* Variants Selector inside Crisp White Bento Card */}
            {variants.length > 0 && (
              <div className="rounded-2xl bg-white border border-outline-variant p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy">
                    {variantTypeLabel}:
                  </span>
                  <span className="font-display text-xs font-bold text-capitana-purple">
                    {selectedVariant?.name}{' '}
                    {isSelectedOutOfStock ? '(Sin stock)' : ''}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => {
                    const isSelected = variant.id === selectedVariant?.id
                    const outOfStock = isVariantOutOfStock(variant)

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => handleSelectVariant(variant)}
                        className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-display font-bold transition-all cursor-pointer border ${
                          isSelected
                            ? 'border-capitana-purple bg-capitana-lilac text-capitana-navy ring-2 ring-capitana-purple/30'
                            : 'border-outline-variant bg-surface-low text-capitana-navy hover:border-capitana-purple/60'
                        } ${outOfStock ? 'opacity-50 line-through' : ''}`}
                      >
                        {variant.color_hex && (
                          <span
                            className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: variant.color_hex }}
                          />
                        )}
                        <span>{variant.name}</span>
                        <span className="text-[11px] text-capitana-purple tabular-nums">
                          {formatSoles(variant.price)}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-capitana-purple" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Primary CTA */}
            {!isSelectedOutOfStock && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="inline-flex items-center justify-between rounded-full border border-outline-variant bg-white px-3 py-2 sm:w-32">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-display text-sm font-bold text-capitana-navy tabular-nums">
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
                    className="w-7 h-7 rounded-full flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToBag}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white px-6 py-3.5 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Agregar a la Bolsa</span>
                </button>
              </div>
            )}

            {/* Direct WhatsApp Question (Always available — promoted as primary CTA when out of stock) */}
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
                  ? 'w-full inline-flex items-center justify-center gap-2 rounded-full bg-capitana-purple text-white py-3.5 px-6 font-display text-xs font-bold uppercase tracking-wider hover:bg-secondary-purple active:scale-[0.98] transition-all'
                  : 'inline-flex items-center justify-center gap-2 rounded-full bg-white border border-outline-variant py-2.5 px-4 font-display text-xs font-bold text-capitana-navy hover:border-capitana-purple hover:bg-surface-low transition-colors'
              }
            >
              <MessageCircle
                className={`w-4 h-4 ${isSelectedOutOfStock ? 'text-white' : 'text-capitana-purple'}`}
              />
              <span>
                {isSelectedOutOfStock
                  ? 'Consultar por WhatsApp (sin stock en app)'
                  : 'Consultar disponibilidad por WhatsApp'}
              </span>
            </a>

            {/* Logistics & Payment Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-outline-variant text-xs">
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-white border border-outline-variant/80">
                <Store className="w-4 h-4 text-capitana-purple mt-0.5 shrink-0" />
                <div>
                  <p className="font-display font-bold text-capitana-navy">
                    Recojo Gratis en Tienda
                  </p>
                  <p className="text-on-surface-variant mt-0.5">{STORE_INFO.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-white border border-outline-variant/80">
                <Truck className="w-4 h-4 text-capitana-purple mt-0.5 shrink-0" />
                <div>
                  <p className="font-display font-bold text-capitana-navy">
                    Delivery y Agencia a Coordinar
                  </p>
                  <p className="text-on-surface-variant mt-0.5">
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
        <section className="py-10 lg:py-12 bg-surface-low border-t border-outline-variant">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-xl lg:text-2xl font-extrabold text-capitana-navy mb-6">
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
    </div>
  )
}
