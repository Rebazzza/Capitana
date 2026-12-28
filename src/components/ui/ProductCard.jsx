import { BadgeCheck, Check, MessageCircle, ShoppingBag, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { VARIANT_TYPE_LABELS } from '../../config/storeInfo'
import {
  getProductDisplayImage,
  getProductStock,
  isProductOutOfStock,
  isVariantOutOfStock,
} from '../../lib/catalogService'
import { useCartStore } from '../../store/useCartStore'
import { buildProductConsultWhatsAppUrl, formatSoles } from '../../utils/whatsapp'

export function ProductCard({ product, mobileLayout = 'grid' }) {
  const addItem = useCartStore((state) => state.addItem)

  const variants = product.product_variants || []
  const hasVariants = variants.length > 0
  const firstAvailableVariant =
    variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
  const [selectedVariantId, setSelectedVariantId] = useState(
    firstAvailableVariant ? firstAvailableVariant.id : null
  )
  const [justAdded, setJustAdded] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)
  const [hasHovered, setHasHovered] = useState(false)

  const selectedVariant = hasVariants
    ? variants.find((v) => v.id === selectedVariantId) || firstAvailableVariant
    : null

  const currentStock = getProductStock(product, selectedVariant)
  const outOfStock = isProductOutOfStock(product, selectedVariant)

  const activePrice = Number(selectedVariant ? selectedVariant.price : product.base_price) || 0
  const originalPrice = product.original_price ? Number(product.original_price) : null
  const discountPct =
    originalPrice && originalPrice > activePrice
      ? Math.round(((originalPrice - activePrice) / originalPrice) * 100)
      : 0

  const imageUrl = getProductDisplayImage(product, selectedVariant)
  const hoverImage =
    (Array.isArray(product.gallery_images)
      ? product.gallery_images.find((url) => typeof url === 'string' && url.trim() && url !== imageUrl)
      : null) || null
  const isLicensed = Array.isArray(product.tags) && product.tags.includes('licencia')
  const categoryName = product.categories?.name

  const isMobileList = mobileLayout === 'list'
  const visibleVariants = (() => {
    const base = variants.slice(0, 4)
    if (selectedVariant && !base.some((v) => v.id === selectedVariant.id)) {
      return [...base.slice(0, 3), selectedVariant]
    }
    return base
  })()
  const extraVariantsCount = Math.max(0, variants.length - visibleVariants.length)

  function handleQuickAdd() {
    if (outOfStock) return
    addItem({
      product,
      variant: selectedVariant,
      quantity: 1,
    })
    setJustAdded(true)
    setTimeout(() => setJustAdded(false), 1200)
  }

  return (
    <article
      onMouseEnter={() => {
        if (hoverImage && !hasHovered) setHasHovered(true)
      }}
      className={`group h-full rounded-xl sm:rounded-2xl bg-night-surface border border-night-border hover:border-night-orchid/80 sm:hover:-translate-y-0.5 sm:hover:shadow-[0_18px_36px_-14px_rgba(4,5,18,0.85)] transition-all duration-150 ${
        isMobileList
          ? 'flex flex-row sm:flex-col sm:justify-between gap-3 sm:gap-0 p-2.5 sm:p-4'
          : 'flex flex-col justify-between p-2.5 sm:p-4'
      }`}
    >
      {/* Product Image */}
      <Link
        to={`/producto/${product.id}`}
        className={`block relative rounded-lg sm:rounded-xl overflow-hidden bg-night-surface-elevated shrink-0 ${
          isMobileList
            ? 'w-28 h-28 sm:w-full sm:h-auto sm:aspect-square sm:mb-3'
            : 'aspect-square mb-2 sm:mb-3'
        }`}
      >
        {imageUrl && !imgFailed ? (
          <>
            <img
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className={`w-full h-full object-cover transition-all duration-300 ${
                outOfStock ? 'opacity-65' : ''
              } ${hoverImage ? 'sm:group-hover:opacity-0' : 'sm:group-hover:scale-105'}`}
            />
            {hoverImage && hasHovered && (
              <img
                src={hoverImage}
                alt={`${product.name} vista alternativa`}
                loading="lazy"
                decoding="async"
                className="hidden sm:block absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-night-accent/50 gap-1.5 bg-night-bg-alt">
            <Sparkles className="w-6 h-6 sm:w-8 sm:h-8" />
            <span className="text-[11px] sm:text-xs font-medium">Capitana</span>
          </div>
        )}

        {discountPct > 0 && !outOfStock && (
          <span className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 rounded-full bg-night-orchid text-white px-2 sm:px-2.5 py-0.5 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider shadow-sm">
            -{discountPct}%
          </span>
        )}

        {outOfStock && (
          <span className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 rounded-full bg-night-deep/90 text-night-text border border-night-border px-2 sm:px-2.5 py-0.5 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider">
            Sin stock
          </span>
        )}

        {(isLicensed || product.gender === 'hombre') && (
          <div className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 flex flex-col items-end gap-1">
            {isLicensed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-night-deep/90 text-amber-200 border border-amber-300/45 px-2 sm:px-2.5 py-0.5 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider shadow-xs">
                <BadgeCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Licencia</span>
              </span>
            )}
            {product.gender === 'hombre' && (
              <span className="rounded-full bg-night-deep/90 text-capitana-lilac border border-night-border-strong px-2 sm:px-2.5 py-0.5 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider">
                Para Él
              </span>
            )}
          </div>
        )}
      </Link>

      {/* Content + Footer Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          {/* Category + Title */}
          {categoryName && (
            <span className="block font-display text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-night-accent truncate">
              {categoryName}
            </span>
          )}

          <Link to={`/producto/${product.id}`} className="block mt-0.5">
            <h3
              className={`font-body font-bold text-night-text group-hover:text-night-accent transition-colors line-clamp-2 leading-snug ${
                isMobileList
                  ? 'text-sm sm:text-base'
                  : 'text-[13px] sm:text-sm md:text-base min-h-[2.25rem] sm:min-h-[2.5rem]'
              }`}
            >
              {product.name}
            </h3>
          </Link>

          {/* Compact Inline Variant Swatches */}
          {hasVariants ? (
            <div className="flex flex-col gap-1.5 mt-1.5 sm:mt-2 min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-[11px] sm:text-xs text-night-muted truncate">
                  <span>{VARIANT_TYPE_LABELS[selectedVariant.variant_type] || 'Opción'}: </span>
                  <strong className="text-night-text font-semibold">
                    {selectedVariant.name}
                  </strong>
                </span>
                {variants.length > 1 && (
                  <span className="text-[10px] font-display font-bold text-night-muted shrink-0 tabular-nums">
                    {variants.length} opc.
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {visibleVariants.map((variant) => {
                  const isSelected = variant.id === selectedVariant.id
                  const variantOut = isVariantOutOfStock(variant)
                  if (variant.color_hex) {
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.id)
                          setImgFailed(false)
                        }}
                        title={`${variant.name} — ${formatSoles(variant.price)}${variantOut ? ' (Sin stock)' : ''}`}
                        aria-label={`Seleccionar ${variant.name}${variantOut ? ' (Sin stock)' : ''}`}
                        aria-pressed={isSelected}
                        className="w-7 h-7 sm:w-6 sm:h-6 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0"
                      >
                        <span
                          className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full border border-night-text/25 transition-transform ${
                            isSelected
                              ? 'ring-2 ring-night-accent ring-offset-1 ring-offset-night-surface scale-105'
                              : 'hover:scale-105'
                          } ${variantOut ? 'opacity-40' : ''}`}
                          style={{ backgroundColor: variant.color_hex }}
                        />
                      </button>
                    )
                  }
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id)
                        setImgFailed(false)
                      }}
                      title={`${variant.name} — ${formatSoles(variant.price)}${variantOut ? ' (Sin stock)' : ''}`}
                      aria-pressed={isSelected}
                      className={`px-2 min-h-[26px] py-0.5 rounded-md text-[10px] font-display font-bold max-w-[calc(50%-0.25rem)] sm:max-w-[7.5rem] truncate transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-night-orchid text-white'
                          : 'bg-night-pill text-night-on-pill hover:bg-night-pill-hover'
                      } ${variantOut ? 'opacity-50 line-through' : ''}`}
                    >
                      {variant.name}
                    </button>
                  )
                })}
                {extraVariantsCount > 0 && (
                  <Link
                    to={`/producto/${product.id}`}
                    className="inline-flex items-center justify-center min-w-[26px] min-h-[26px] px-1.5 rounded-md bg-night-pill/60 text-[10px] font-display font-bold text-night-accent hover:bg-night-pill hover:underline shrink-0"
                    aria-label={`Ver ${extraVariantsCount} opciones más`}
                  >
                    +{extraVariantsCount}
                  </Link>
                )}
              </div>
            </div>
          ) : (
            product.description && (
              <p
                className={`text-xs text-night-muted mt-1 ${
                  isMobileList ? 'line-clamp-1 sm:line-clamp-2' : 'hidden sm:line-clamp-2'
                }`}
              >
                {product.description}
              </p>
            )
          )}
        </div>

        {/* Price & Stock / CTA */}
        <footer
          className={`flex flex-col gap-1.5 sm:gap-2 border-t border-night-border ${
            isMobileList ? 'pt-2 mt-2 sm:pt-3 sm:mt-3' : 'pt-2 mt-2 sm:pt-3 sm:mt-3'
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span className="font-display text-sm sm:text-lg font-extrabold text-night-text tabular-nums">
                {formatSoles(activePrice)}
              </span>
              {originalPrice && originalPrice > activePrice && (
                <span className="text-[11px] sm:text-xs text-night-muted line-through tabular-nums">
                  {formatSoles(originalPrice)}
                </span>
              )}
            </div>

            {!outOfStock && currentStock !== null && (
              <span
                className={`text-[10px] sm:text-[11px] font-display font-bold tabular-nums ${
                  currentStock <= 3 ? 'text-night-status-amber' : 'text-night-muted'
                }`}
              >
                {currentStock === 1
                  ? 'Última'
                  : currentStock <= 3
                    ? `Quedan ${currentStock}`
                    : `Stock: ${currentStock}`}
              </span>
            )}
          </div>

          {outOfStock ? (
            <>
              <p className="hidden sm:block text-[11px] font-medium night-badge-amber bg-amber-500/15 border border-amber-400/35 text-amber-200 rounded-lg px-2.5 py-1 leading-snug">
                Agotado temporalmente
              </p>
              <a
                href={buildProductConsultWhatsAppUrl({
                  productName: product.name,
                  variantName: selectedVariant?.name,
                  isOutOfStock: true,
                })}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-night-pill border border-night-accent/50 text-night-on-pill px-2.5 sm:px-4 min-h-[42px] sm:min-h-[40px] py-2 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-night-orchid hover:border-night-orchid hover:text-white active:scale-[0.98] transition-all"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Consultar</span>
                <span className="hidden sm:inline">Consultar por WhatsApp</span>
              </a>
            </>
          ) : (
            <button
              type="button"
              onClick={handleQuickAdd}
              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 sm:px-4 min-h-[42px] sm:min-h-[40px] py-2 font-display text-[11px] font-bold uppercase tracking-wider active:scale-[0.98] transition-all cursor-pointer ${
                justAdded
                  ? 'bg-success text-white border border-emerald-400/40'
                  : 'bg-night-pill border border-night-orchid/40 text-night-on-pill hover:bg-night-orchid hover:border-night-orchid hover:text-white'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Agregado</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">Agregar</span>
                  <span className="hidden sm:inline">Agregar a la Bolsa</span>
                </>
              )}
            </button>
          )}
        </footer>
      </div>
    </article>
  )
}
