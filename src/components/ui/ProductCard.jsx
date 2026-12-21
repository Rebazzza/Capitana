import { MessageCircle, ShoppingBag, Sparkles } from 'lucide-react'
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

export function ProductCard({ product }) {
  const addItem = useCartStore((state) => state.addItem)

  const variants = product.product_variants || []
  const hasVariants = variants.length > 0
  const firstAvailableVariant = variants.find((v) => !isVariantOutOfStock(v)) || variants[0] || null
  const [selectedVariantId, setSelectedVariantId] = useState(
    firstAvailableVariant ? firstAvailableVariant.id : null
  )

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
    variants.find((v) => v.image_url && v.image_url !== imageUrl)?.image_url || null
  const categoryName = product.categories?.name

  function handleQuickAdd() {
    if (outOfStock) return
    addItem({
      product,
      variant: selectedVariant,
      quantity: 1,
    })
  }

  return (
    <article className="group h-full flex flex-col justify-between rounded-2xl bg-white p-4 border border-outline-variant hover:border-capitana-purple/70 hover:-translate-y-0.5 transition-all duration-150">
      <div>
        {/* Product Image (Stitch v2 clean lilac frame + secondary hover crossfade) */}
        <Link
          to={`/producto/${product.id}`}
          className="block relative rounded-xl overflow-hidden bg-capitana-lilac/40 aspect-square mb-3"
        >
          {imageUrl ? (
            <>
              <img
                src={imageUrl}
                alt={product.name}
                loading="lazy"
                className={`w-full h-full object-cover transition-all duration-300 ${
                  outOfStock ? 'opacity-75' : ''
                } ${
                  hoverImage
                    ? 'group-hover:opacity-0'
                    : 'group-hover:scale-105'
                }`}
              />
              {hoverImage && (
                <img
                  src={hoverImage}
                  alt={`${product.name} vista alternativa`}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                />
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-capitana-purple/40 gap-2 bg-surface-low">
              <Sparkles className="w-8 h-8" />
              <span className="text-xs font-medium">Capitana</span>
            </div>
          )}

          {discountPct > 0 && !outOfStock && (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-capitana-purple text-white px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider">
              -{discountPct}%
            </span>
          )}

          {outOfStock && (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-capitana-navy/90 text-white px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider">
              Sin stock
            </span>
          )}

          {product.gender === 'hombre' && (
            <span className="absolute top-2.5 right-2.5 rounded-full bg-capitana-navy text-capitana-surface px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider">
              Para Él
            </span>
          )}
        </Link>

        {/* Category + Title */}
        {categoryName && (
          <span className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-purple">
            {categoryName}
          </span>
        )}

        <Link to={`/producto/${product.id}`} className="block mt-0.5">
          <h3 className="font-body text-sm sm:text-base font-bold text-capitana-navy group-hover:text-capitana-purple transition-colors line-clamp-2 leading-snug">
            {product.name}
          </h3>
        </Link>

        {/* Compact Inline Variant Swatches (no heavy nested container) */}
        {hasVariants ? (
          <div className="flex items-center justify-between gap-2 mt-2">
            <span className="text-xs text-on-surface-variant truncate">
              {VARIANT_TYPE_LABELS[selectedVariant.variant_type] || 'Opción'}:{' '}
              <strong className="text-capitana-navy font-semibold">{selectedVariant.name}</strong>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {variants.slice(0, 5).map((variant) => {
                const isSelected = variant.id === selectedVariant.id
                const variantOut = isVariantOutOfStock(variant)
                if (variant.color_hex) {
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}
                      title={`${variant.name} — ${formatSoles(variant.price)}${variantOut ? ' (Sin stock)' : ''}`}
                      aria-label={`Seleccionar ${variant.name}${variantOut ? ' (Sin stock)' : ''}`}
                      className={`w-4 h-4 rounded-full border border-black/20 transition-transform cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-capitana-navy ring-offset-1 scale-110'
                          : 'hover:scale-105'
                      } ${variantOut ? 'opacity-40' : ''}`}
                      style={{ backgroundColor: variant.color_hex }}
                    />
                  )
                }
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    title={`${variant.name} — ${formatSoles(variant.price)}${variantOut ? ' (Sin stock)' : ''}`}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-display font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-capitana-purple text-white'
                        : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                    } ${variantOut ? 'opacity-50 line-through' : ''}`}
                  >
                    {variant.name.slice(0, 8)}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          product.description && (
            <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
              {product.description}
            </p>
          )
        )}
      </div>

      {/* Price & Stock / CTA */}
      <footer className="flex flex-col gap-2 pt-3 mt-3 border-t border-outline-variant">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-base sm:text-lg font-extrabold text-capitana-navy tabular-nums">
              {formatSoles(activePrice)}
            </span>
            {originalPrice && originalPrice > activePrice && (
              <span className="text-xs text-on-surface-variant line-through tabular-nums">
                {formatSoles(originalPrice)}
              </span>
            )}
          </div>

          {!outOfStock && currentStock !== null && (
            <span
              className={`text-[11px] font-display font-bold tabular-nums ${
                currentStock <= 3 ? 'text-amber-700' : 'text-on-surface-variant'
              }`}
            >
              {currentStock === 1
                ? 'Última unidad'
                : currentStock <= 3
                  ? `Quedan ${currentStock}`
                  : `Stock: ${currentStock}`}
            </span>
          )}
        </div>

        {outOfStock ? (
          <>
            <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 leading-snug">
              Sin stock según el inventario de la app
            </p>
            <a
              href={buildProductConsultWhatsAppUrl({
                productName: product.name,
                variantName: selectedVariant?.name,
                isOutOfStock: true,
              })}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-capitana-purple text-capitana-purple px-4 py-2.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-capitana-purple hover:text-white active:scale-[0.98] transition-all"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Consultar por WhatsApp</span>
            </a>
          </>
        ) : (
          <button
            type="button"
            onClick={handleQuickAdd}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-capitana-lilac text-capitana-navy px-4 py-2.5 font-display text-[11px] font-bold uppercase tracking-wider hover:bg-capitana-purple hover:text-white active:scale-[0.98] transition-all cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Agregar a la Bolsa</span>
          </button>
        )}
      </footer>
    </article>
  )
}
