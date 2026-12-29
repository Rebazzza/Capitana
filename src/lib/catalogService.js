import { MOCK_CATEGORIES, MOCK_PRODUCTS } from '../data/mockProducts'
import { isSupabaseConfigured, supabase } from './supabase'

const CATEGORIES_CACHE_TTL_MS = 60_000
const PRODUCTS_CACHE_TTL_MS = 60_000

// Columnas públicas explícitas: nunca exponer `cost_price` en la tienda pública
const PUBLIC_PRODUCT_SELECT = `
  id,
  category_id,
  name,
  description,
  base_price,
  original_price,
  gender,
  tags,
  is_featured,
  is_active,
  image_url,
  gallery_images,
  stock,
  created_at,
  categories ( id, name, slug ),
  product_variants (
    id,
    product_id,
    variant_type,
    name,
    color_hex,
    price,
    image_url,
    stock,
    is_available,
    created_at
  )
`
let categoriesCache = null
let categoriesCacheAt = 0
let categoriesInflight = null
let productsCache = null
let productsCacheAt = 0
let productsInflight = null

export function invalidateCategoriesCache() {
  categoriesCache = null
  categoriesCacheAt = 0
  categoriesInflight = null
}

export function invalidateProductsCache() {
  productsCache = null
  productsCacheAt = 0
  productsInflight = null
}

export async function fetchCategories({ forceRefresh = false } = {}) {
  if (!isSupabaseConfigured) return MOCK_CATEGORIES

  const now = Date.now()
  if (!forceRefresh && categoriesCache && now - categoriesCacheAt < CATEGORIES_CACHE_TTL_MS) {
    return categoriesCache
  }

  if (!forceRefresh && categoriesInflight) {
    return categoriesInflight
  }

  categoriesInflight = supabase
    .from('categories')
    .select('*')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true })
    .then(({ data, error }) => {
      categoriesInflight = null
      if (error) {
        console.error('Error cargando categorías:', error)
        return import.meta.env.PROD ? [] : MOCK_CATEGORIES
      }
      categoriesCache = data || []
      categoriesCacheAt = Date.now()
      return categoriesCache
    })

  return categoriesInflight
}

export async function fetchPublicProducts({ featuredOnly = false, forceRefresh = false } = {}) {
  if (!isSupabaseConfigured) {
    return {
      products: featuredOnly
        ? MOCK_PRODUCTS.filter((p) => p.is_featured)
        : MOCK_PRODUCTS,
      isMock: true,
    }
  }

  const now = Date.now()
  if (!forceRefresh && productsCache && now - productsCacheAt < PRODUCTS_CACHE_TTL_MS) {
    return {
      products: featuredOnly ? productsCache.filter((p) => p.is_featured) : productsCache,
      isMock: false,
    }
  }

  if (!forceRefresh && productsInflight) {
    const result = await productsInflight
    if (result.error) return result
    return {
      products: featuredOnly ? result.products.filter((p) => p.is_featured) : result.products,
      isMock: false,
    }
  }

  productsInflight = supabase
    .from('products')
    .select(PUBLIC_PRODUCT_SELECT)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .then(({ data, error }) => {
      productsInflight = null
      if (error) {
        console.error('Error cargando productos:', error)
        return { products: [], isMock: false, error }
      }
      productsCache = data || []
      productsCacheAt = Date.now()
      return { products: productsCache, isMock: false }
    })

  const result = await productsInflight
  if (result.error) return result
  return {
    products: featuredOnly ? result.products.filter((p) => p.is_featured) : result.products,
    isMock: false,
  }
}

export async function fetchProductById(productId) {
  if (!isSupabaseConfigured || productId.startsWith('mock-')) {
    return MOCK_PRODUCTS.find((p) => p.id === productId) || null
  }

  if (productsCache && Date.now() - productsCacheAt < PRODUCTS_CACHE_TTL_MS) {
    const cached = productsCache.find((p) => String(p.id) === String(productId))
    if (cached) return cached
  }

  const { data, error } = await supabase
    .from('products')
    .select(PUBLIC_PRODUCT_SELECT)
    .eq('id', productId)
    .single()

  if (error) {
    console.error('Error cargando detalle de producto:', error)
    return null
  }

  return data
}

export async function fetchRelatedProducts(productId, categoryId = null, limit = 4) {
  if (!isSupabaseConfigured || String(productId).startsWith('mock-')) {
    return MOCK_PRODUCTS.filter((p) => p.id !== productId)
      .sort((a, b) => Number(b.category_id === categoryId) - Number(a.category_id === categoryId))
      .slice(0, limit)
  }

  const selectClause = PUBLIC_PRODUCT_SELECT

  let results = []

  if (categoryId) {
    const { data, error } = await supabase
      .from('products')
      .select(selectClause)
      .eq('is_active', true)
      .eq('category_id', categoryId)
      .neq('id', productId)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit)

    if (!error && data) {
      results = data
    }
  }

  if (results.length < limit) {
    const excludeIds = [productId, ...results.map((p) => p.id)]
    const remaining = limit - results.length
    const { data, error } = await supabase
      .from('products')
      .select(selectClause)
      .eq('is_active', true)
      .not('id', 'in', `(${excludeIds.join(',')})`)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(remaining)

    if (!error && data) {
      results = [...results, ...data]
    }
  }

  return results
}

export async function createWhatsAppOrder({
  customerName,
  customerAddress,
  deliveryZone,
  estimatedShipping,
  subtotal,
  items,
}) {
  if (!isSupabaseConfigured) return { ok: false, skipped: true }
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: new Error('La bolsa está vacía') }
  }

  const sanitizedItems = items.slice(0, 50).map((item) => ({
    product_id: item.productId,
    product_name: String(item.productName || '').slice(0, 150),
    variant_id: item.variantId || null,
    variant_type: item.variantType ? String(item.variantType).slice(0, 30) : null,
    variant_name: item.variantName ? String(item.variantName).slice(0, 100) : null,
    unit_price: Math.max(0, Number(item.unitPrice) || 0),
    quantity: Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1))),
  }))

  const payload = {
    customer_name: (customerName?.trim() || 'Cliente Web').slice(0, 150),
    customer_address: customerAddress?.trim() ? customerAddress.trim().slice(0, 300) : null,
    delivery_zone: deliveryZone,
    estimated_shipping: Math.max(0, Math.min(1000, Number(estimatedShipping) || 0)),
    subtotal: Math.max(0, Math.min(50000, Number(subtotal) || 0)),
    items_json: sanitizedItems,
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
  if (Array.isArray(product?.gallery_images) && product.gallery_images[0]) {
    return product.gallery_images[0]
  }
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
