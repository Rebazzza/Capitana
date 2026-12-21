import { MOCK_CATEGORIES, MOCK_PRODUCTS } from '../data/mockProducts'
import { isSupabaseConfigured, supabase } from './supabase'

export async function fetchCategories() {
  if (!isSupabaseConfigured) return MOCK_CATEGORIES

  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true })

  if (error) {
    console.error('Error cargando categorías:', error)
    return MOCK_CATEGORIES
  }

  return data && data.length > 0 ? data : MOCK_CATEGORIES
}

export async function fetchPublicProducts({ featuredOnly = false } = {}) {
  if (!isSupabaseConfigured) {
    return {
      products: featuredOnly
        ? MOCK_PRODUCTS.filter((p) => p.is_featured)
        : MOCK_PRODUCTS,
      isMock: true,
    }
  }

  let query = supabase
    .from('products')
    .select(
      `
      *,
      categories ( id, name, slug ),
      product_variants ( * )
    `
    )
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (featuredOnly) {
    query = query.eq('is_featured', true)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error cargando productos:', error)
    return {
      products: featuredOnly
        ? MOCK_PRODUCTS.filter((p) => p.is_featured)
        : MOCK_PRODUCTS,
      isMock: true,
    }
  }

  if (!data || data.length === 0) {
    return {
      products: featuredOnly
        ? MOCK_PRODUCTS.filter((p) => p.is_featured)
        : MOCK_PRODUCTS,
      isMock: true,
    }
  }

  return { products: data, isMock: false }
}

export async function fetchProductById(productId) {
  if (!isSupabaseConfigured || productId.startsWith('mock-')) {
    return MOCK_PRODUCTS.find((p) => p.id === productId) || null
  }

  const { data, error } = await supabase
    .from('products')
    .select(
      `
      *,
      categories ( id, name, slug ),
      product_variants ( * )
    `
    )
    .eq('id', productId)
    .single()

  if (error) {
    console.error('Error cargando detalle de producto:', error)
    return MOCK_PRODUCTS.find((p) => p.id === productId) || null
  }

  return data
}

export async function createWhatsAppOrder({
  customerName,
  deliveryZone,
  estimatedShipping,
  subtotal,
  items,
}) {
  if (!isSupabaseConfigured) return { ok: false, skipped: true }

  const payload = {
    customer_name: customerName?.trim() || 'Cliente Web',
    delivery_zone: deliveryZone,
    estimated_shipping: Number(estimatedShipping) || 0,
    subtotal: Number(subtotal) || 0,
    items_json: items.map((item) => ({
      product_id: item.productId,
      product_name: item.productName,
      variant_id: item.variantId,
      variant_type: item.variantType,
      variant_name: item.variantName,
      unit_price: item.unitPrice,
      quantity: item.quantity,
    })),
    status: 'consultado',
  }

  const { error } = await supabase.from('whatsapp_orders').insert(payload)
  if (error) {
    console.error('Error registrando pedido en Supabase:', error)
    return { ok: false, error }
  }

  return { ok: true }
}

export function buildCategoryTree(categories = []) {
  const byId = new Map()
  const bySlug = new Map()

  categories.forEach((cat) => {
    byId.set(cat.id, cat)
    if (cat.slug) bySlug.set(cat.slug, cat)
  })

  const sortCats = (a, b) =>
    (a.display_order ?? 0) - (b.display_order ?? 0) ||
    (a.name || '').localeCompare(b.name || '', 'es')

  const parents = categories
    .filter((cat) => !cat.parent_id || !byId.has(cat.parent_id))
    .sort(sortCats)

  const childrenByParentId = new Map()
  parents.forEach((p) => childrenByParentId.set(p.id, []))

  categories.forEach((cat) => {
    if (cat.parent_id && byId.has(cat.parent_id)) {
      const list = childrenByParentId.get(cat.parent_id) || []
      list.push(cat)
      childrenByParentId.set(cat.parent_id, list)
    }
  })

  childrenByParentId.forEach((list, key) => {
    childrenByParentId.set(key, list.sort(sortCats))
  })

  return { parents, childrenByParentId, byId, bySlug }
}

export function resolveCategorySelection(categories = [], selectedSlug = '') {
  const tree = buildCategoryTree(categories)
  if (!selectedSlug) {
    return {
      ...tree,
      selected: null,
      activeParent: null,
      activeSubcategory: null,
      activeSubcategories: [],
      matchingCategoryIds: null,
    }
  }

  const selected = tree.bySlug.get(selectedSlug) || null
  if (!selected) {
    return {
      ...tree,
      selected: null,
      activeParent: null,
      activeSubcategory: null,
      activeSubcategories: [],
      matchingCategoryIds: new Set(),
    }
  }

  const isChild = Boolean(selected.parent_id && tree.byId.has(selected.parent_id))
  const activeParent = isChild ? tree.byId.get(selected.parent_id) : selected
  const activeSubcategory = isChild ? selected : null
  const activeSubcategories = activeParent
    ? tree.childrenByParentId.get(activeParent.id) || []
    : []

  const matchingCategoryIds = new Set()
  if (isChild) {
    matchingCategoryIds.add(selected.id)
  } else {
    matchingCategoryIds.add(selected.id)
    activeSubcategories.forEach((child) => matchingCategoryIds.add(child.id))
  }

  return {
    ...tree,
    selected,
    activeParent,
    activeSubcategory,
    activeSubcategories,
    matchingCategoryIds,
  }
}

export function getProductDisplayImage(product, selectedVariant = null) {
  if (selectedVariant?.image_url) return selectedVariant.image_url
  if (product?.image_url) return product.image_url
  const firstVariantImg = product?.product_variants?.find((v) => v.image_url)?.image_url
  return firstVariantImg || ''
}

export function getVariantStock(variant) {
  if (!variant) return null
  if (variant.is_available === false) return 0
  if (variant.stock !== undefined && variant.stock !== null && variant.stock !== '') {
    const num = Number(variant.stock)
    return Number.isNaN(num) ? null : Math.max(0, Math.floor(num))
  }
  return null
}

export function isVariantOutOfStock(variant) {
  if (!variant) return false
  if (variant.is_available === false) return true
  const stock = getVariantStock(variant)
  return stock !== null && stock <= 0
}

export function getProductStock(product, selectedVariant = null) {
  if (!product) return null
  if (selectedVariant) {
    return getVariantStock(selectedVariant)
  }

  const variants = product.product_variants || []
  if (variants.length > 0) {
    const stocks = variants.map((v) => getVariantStock(v))
    if (stocks.every((s) => s === 0)) return 0
    if (stocks.some((s) => s !== null)) {
      return stocks.reduce((sum, s) => sum + (s || 0), 0)
    }
    return null
  }

  if (product.stock !== undefined && product.stock !== null && product.stock !== '') {
    const num = Number(product.stock)
    return Number.isNaN(num) ? null : Math.max(0, Math.floor(num))
  }
  return null
}

export function isProductOutOfStock(product, selectedVariant = null) {
  if (selectedVariant) return isVariantOutOfStock(selectedVariant)
  const stock = getProductStock(product)
  return stock !== null && stock <= 0
}

export function getProductPriceSummary(product) {
  const allVariants = product?.product_variants || []
  const availableVariants = allVariants.filter((v) => !isVariantOutOfStock(v))
  const variants = availableVariants.length > 0 ? availableVariants : allVariants
  if (variants.length === 0) {
    const base = Number(product?.base_price) || 0
    return { min: base, max: base, hasRange: false }
  }

  const prices = variants.map((v) => Number(v.price)).filter((p) => !Number.isNaN(p))
  if (prices.length === 0) {
    const base = Number(product?.base_price) || 0
    return { min: base, max: base, hasRange: false }
  }

  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return { min, max, hasRange: min !== max }
}
