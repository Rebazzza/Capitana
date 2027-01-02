import {
  AlertTriangle,
  Banknote,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Grid2X2,
  History,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  Pencil,
  Percent,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ScanBarcode,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PAYMENT_METHOD_CONFIG,
  STORE_INFO,
  VARIANT_TYPE_LABELS,
} from '../../config/storeInfo'
import { useBarcodeHardwareScanner } from '../../hooks/useBarcodeHardwareScanner'
import {
  buildCategoryTree,
  getProductDisplayImage,
  getProductPriceSummary,
  getProductStock,
  getVariantStock,
  invalidateProductsCache,
  isVariantOutOfStock,
} from '../../lib/catalogService'
import { supabase } from '../../lib/supabase'
import { usePosStore } from '../../store/usePosStore'
import {
  accumulateOrderByPaymentMethod,
  computeOpenSessionMetrics,
  fetchCashRegisterState,
} from '../../utils/cashRegister'
import {
  buildReceiptWhatsAppText,
  downloadSalesReceiptPng,
  formatPaymentSummary,
  printSalesReceipt,
} from '../../utils/posReceipt'
import { playScanBeep } from '../../utils/scanSound'
import { formatSoles } from '../../utils/whatsapp'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { CashRegisterModal } from './CashRegisterModal'
import { InlineBarcodeScanner } from './InlineBarcodeScanner'
import { PosPaymentQrModal } from './PosPaymentQrModal'

const POS_QR_STORAGE_KEY = 'capitana_pos_payment_qrs_v1'
const DEFAULT_QR_CONFIG = {
  yape: { imageUrl: '', holderName: STORE_INFO.brandName, phone: STORE_INFO.whatsappDisplay },
  plin: { imageUrl: '', holderName: STORE_INFO.brandName, phone: STORE_INFO.whatsappDisplay },
}

function loadLocalQrConfig() {
  try {
    const raw = localStorage.getItem(POS_QR_STORAGE_KEY)
    if (!raw) return DEFAULT_QR_CONFIG
    const parsed = JSON.parse(raw)
    return {
      yape: { ...DEFAULT_QR_CONFIG.yape, ...(parsed?.yape || {}) },
      plin: { ...DEFAULT_QR_CONFIG.plin, ...(parsed?.plin || {}) },
    }
  } catch {
    return DEFAULT_QR_CONFIG
  }
}

function saveLocalQrConfig(config) {
  try {
    localStorage.setItem(POS_QR_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage errors
  }
}

const PAYMENT_OPTIONS = [
  { id: 'efectivo', label: 'Efectivo', icon: Banknote },
  { id: 'yape', label: 'Yape', icon: Smartphone },
  { id: 'plin', label: 'Plin', icon: Smartphone },
  { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
  { id: 'mixto', label: 'Mixto', icon: Wallet },
]

const QUICK_CASH_BILLS = [10, 20, 50, 100]
const QUICK_DISCOUNTS = [1, 2, 5, 10]
const SINGLE_PAYMENT_METHODS = PAYMENT_OPTIONS.filter((p) => p.id !== 'mixto')
const QUICK_MANUAL_PRESETS = ['Bolsa de regalo', 'Caja regalo', 'Accesorio varios', 'Envoltura']

function getUnitCostForVariant(product, variant) {
  if (variant && variant.cost_price !== null && variant.cost_price !== undefined && variant.cost_price !== '') {
    return Number(variant.cost_price)
  }
  if (product && product.cost_price !== null && product.cost_price !== undefined && product.cost_price !== '') {
    return Number(product.cost_price)
  }
  return null
}

function getLocalDateKey(dateLike) {
  if (!dateLike) return ''
  const d = new Date(dateLike)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function AdminPosTab({
  products,
  categories,
  orders,
  currentUser,
  currentProfileName,
  onRefresh,
  onOpenCreateProductWithBarcode,
}) {
  const {
    items,
    paymentMethod,
    mixedPrimaryMethod,
    mixedSecondaryMethod,
    mixedPrimaryAmount,
    discount,
    cashReceived,
    customerName,
    notes,
    addItem,
    incrementItem,
    decrementItem,
    setItemQuantity,
    setItemPrice,
    removeItem,
    setPaymentMethod,
    setMixedPrimaryMethod,
    setMixedSecondaryMethod,
    setMixedPrimaryAmount,
    setDiscount,
    setCashReceived,
    setCustomerName,
    setNotes,
    clearSale,
  } = usePosStore()

  const [todayKey] = useState(() => getLocalDateKey(new Date()))

  const [search, setSearch] = useState('')
  const [showQuickCatalog, setShowQuickCatalog] = useState(false)
  const [showManualItemForm, setShowManualItemForm] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualPrice, setManualPrice] = useState('')
  const [manualCost, setManualCost] = useState('')
  const [catalogCategoryId, setCatalogCategoryId] = useState('all')
  const [variantPickerProduct, setVariantPickerProduct] = useState(null)
  const [scanFeedback, setScanFeedback] = useState(null)
  const [notFoundCode, setNotFoundCode] = useState('')
  const [showDiscountInput, setShowDiscountInput] = useState(() => Number(discount) > 0)
  const [showCustomerInput, setShowCustomerInput] = useState(() =>
    Boolean(customerName?.trim() || notes?.trim())
  )
  const [editingPriceItemKey, setEditingPriceItemKey] = useState(null)
  const [priceDraft, setPriceDraft] = useState('')
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [showMobileCheckout, setShowMobileCheckout] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [completedReceipt, setCompletedReceipt] = useState(null)
  const [lastReceipt, setLastReceipt] = useState(null)
  const [whatsappPhoneInput, setWhatsappPhoneInput] = useState('')
  const [highlightKey, setHighlightKey] = useState(null)
  const [qrConfig, setQrConfig] = useState(() => loadLocalQrConfig())
  const [qrModal, setQrModal] = useState({ open: false, method: 'yape', editMode: false })
  const [cashSessions, setCashSessions] = useState([])
  const [cashMovements, setCashMovements] = useState([])
  const [cashModal, setCashModal] = useState({ open: false, tab: 'turno' })

  const searchInputRef = useRef(null)
  const feedbackTimerRef = useRef(null)
  const highlightTimerRef = useRef(null)

  const triggerScanFeedback = useCallback((payload, durationMs = 2000) => {
    setScanFeedback(payload)
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
    feedbackTimerRef.current = setTimeout(() => setScanFeedback(null), durationMs)
  }, [])

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    }
  }, [])

  // Sync Yape/Plin QR settings from Supabase if table exists
  useEffect(() => {
    let cancelled = false
    supabase
      .from('store_settings')
      .select('value')
      .eq('key', 'pos_payment_qrs')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data?.value) return
        const merged = {
          yape: { ...DEFAULT_QR_CONFIG.yape, ...(data.value?.yape || {}) },
          plin: { ...DEFAULT_QR_CONFIG.plin, ...(data.value?.plin || {}) },
        }
        setQrConfig(merged)
        saveLocalQrConfig(merged)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const loadCashData = useCallback(async () => {
    const result = await fetchCashRegisterState()
    if (!result) return
    setCashSessions(result.sessions)
    setCashMovements(result.movements)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchCashRegisterState().then((result) => {
      if (cancelled || !result) return
      setCashSessions(result.sessions)
      setCashMovements(result.movements)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const openCashSession = useMemo(
    () => cashSessions.find((s) => s.status === 'open') || null,
    [cashSessions]
  )
  const closedCashSessions = useMemo(
    () => cashSessions.filter((s) => s.status === 'closed'),
    [cashSessions]
  )
  const openSessionMetrics = useMemo(
    () => computeOpenSessionMetrics(openCashSession, orders, cashMovements),
    [openCashSession, orders, cashMovements]
  )

  const handleSaveQrConfig = useCallback(async (nextConfig) => {
    const normalized = {
      yape: { ...DEFAULT_QR_CONFIG.yape, ...(nextConfig?.yape || {}) },
      plin: { ...DEFAULT_QR_CONFIG.plin, ...(nextConfig?.plin || {}) },
    }
    setQrConfig(normalized)
    saveLocalQrConfig(normalized)
    const { error } = await supabase.from('store_settings').upsert(
      {
        key: 'pos_payment_qrs',
        value: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )
    // If store_settings migration hasn't been executed yet, keep local copy without blocking UX
    if (error && !String(error.message || '').toLowerCase().includes('store_settings')) {
      throw error
    }
  }, [])

  // Fast barcode lookup indexes (variant-specific barcode takes priority over parent barcode)
  const { productByBarcode, variantByBarcode } = useMemo(() => {
    const pMap = new Map()
    const vMap = new Map()
    for (const p of products) {
      const code = (p.barcode || '').trim().toLowerCase()
      if (code) pMap.set(code, p)
      for (const v of p.product_variants || []) {
        const vCode = (v.barcode || '').trim().toLowerCase()
        if (vCode) vMap.set(vCode, { product: p, variant: v })
      }
    }
    return { productByBarcode: pMap, variantByBarcode: vMap }
  }, [products])

  const { parents: parentCategories, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  const addProductVariantToSale = useCallback(
    (product, variant = null, source = 'manual') => {
      const unitPrice = variant ? Number(variant.price) || 0 : Number(product.base_price) || 0
      const unitCost = getUnitCostForVariant(product, variant)
      const availableStock = variant ? getVariantStock(variant) : getProductStock(product)
      const imageUrl = getProductDisplayImage(product, variant)

      addItem({
        productId: product.id,
        productName: product.name,
        variantId: variant?.id || null,
        variantType: variant?.variant_type || null,
        variantName: variant?.name || null,
        unitPrice,
        unitCost,
        imageUrl,
        barcode: variant?.barcode || product.barcode || '',
        availableStock,
        quantity: 1,
      })

      const itemKey = `${product.id}::${variant?.id || 'base'}`
      setHighlightKey(itemKey)
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
      highlightTimerRef.current = setTimeout(() => setHighlightKey(null), 1300)

      setNotFoundCode('')
      setCheckoutError('')

      const label = variant ? `${product.name} (${variant.name})` : product.name
      if (source !== 'manual') {
        playScanBeep('ok')
      }
      triggerScanFeedback({
        type: 'ok',
        title: `+1 ${label}`,
        subtitle: formatSoles(unitPrice),
      })
    },
    [addItem, triggerScanFeedback]
  )

  const handleSelectProduct = useCallback(
    (product, source = 'manual') => {
      const variants = product.product_variants || []
      if (variants.length === 0) {
        addProductVariantToSale(product, null, source)
        return
      }
      // If there's only 1 variant total (or 1 available), add it immediately for speed
      if (variants.length === 1) {
        addProductVariantToSale(product, variants[0], source)
        return
      }
      const available = variants.filter((v) => !isVariantOutOfStock(v))
      if (available.length === 1) {
        addProductVariantToSale(product, available[0], source)
        return
      }

      // Multiple variants -> open 1-tap picker
      if (source !== 'manual') playScanBeep('ok')
      triggerScanFeedback({
        type: 'variant',
        title: product.name,
        subtitle: 'Elige la variante en pantalla',
      })
      setVariantPickerProduct(product)
    },
    [addProductVariantToSale, triggerScanFeedback]
  )

  const handleBarcodeScanned = useCallback(
    (rawCode, source = 'hardware') => {
      const clean = String(rawCode || '').trim()
      if (!clean) return
      const cleanLower = clean.toLowerCase()

      const variantHit = variantByBarcode.get(cleanLower)
      if (variantHit) {
        addProductVariantToSale(variantHit.product, variantHit.variant, source)
        return
      }

      const match = productByBarcode.get(cleanLower)
      if (match) {
        handleSelectProduct(match, source)
        return
      }

      playScanBeep('error')
      setNotFoundCode(clean)
      triggerScanFeedback(
        {
          type: 'error',
          title: `Código ${clean} no encontrado`,
          subtitle: 'Búscalo manualmente o regístralo',
        },
        2800
      )
    },
    [variantByBarcode, productByBarcode, addProductVariantToSale, handleSelectProduct, triggerScanFeedback]
  )

  const isAnyModalOpen = Boolean(
    variantPickerProduct ||
      completedReceipt ||
      showClearConfirm ||
      showMobileCheckout ||
      qrModal.open ||
      cashModal.open
  )

  // Always listen to USB/Bluetooth barcode guns when no modal is open
  useBarcodeHardwareScanner({
    enabled: !isAnyModalOpen && !submitting,
    onScan: (code) => handleBarcodeScanned(code, 'hardware'),
  })

  // Search results (instant dropdown)
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    return products
      .filter((p) => {
        const inVariants = (p.product_variants || []).some(
          (v) => v.name?.toLowerCase().includes(q) || v.barcode?.toLowerCase().includes(q)
        )
        return (
          p.name?.toLowerCase().includes(q) ||
          p.barcode?.toLowerCase().includes(q) ||
          p.categories?.name?.toLowerCase().includes(q) ||
          inVariants
        )
      })
      .slice(0, 8)
  }, [products, search])

  // Quick catalog filtered products
  const quickCatalogProducts = useMemo(() => {
    if (!showQuickCatalog) return []
    return products
      .filter((p) => {
        if (catalogCategoryId === 'all') return true
        const children = childrenByParentId.get(catalogCategoryId) || []
        const allowed = new Set([catalogCategoryId, ...children.map((c) => c.id)])
        return allowed.has(p.category_id)
      })
      .slice(0, 24)
  }, [products, showQuickCatalog, catalogCategoryId, childrenByParentId])

  // Sale Totals & Profit
  const totalUnits = useMemo(() => items.reduce((s, i) => s + Number(i.quantity || 0), 0), [items])
  const subtotal = useMemo(
    () => items.reduce((s, i) => s + Number(i.unitPrice || 0) * Number(i.quantity || 0), 0),
    [items]
  )
  const parsedDiscount = useMemo(() => {
    const raw = Number(discount)
    if (Number.isNaN(raw) || raw <= 0) return 0
    return Math.min(subtotal, raw)
  }, [discount, subtotal])
  const total = Math.max(0, subtotal - parsedDiscount)

  const estimatedProfit = useMemo(() => {
    let hasAnyCost = false
    let totalCost = 0
    for (const item of items) {
      if (item.unitCost !== null && item.unitCost !== undefined && !Number.isNaN(Number(item.unitCost))) {
        hasAnyCost = true
        totalCost += Number(item.unitCost) * Number(item.quantity || 0)
      }
    }
    if (!hasAnyCost || items.length === 0) return null
    return total - totalCost
  }, [items, total])

  const parsedMixedPrimary = useMemo(() => {
    if (paymentMethod !== 'mixto' || mixedPrimaryAmount === '' || mixedPrimaryAmount === null) {
      return null
    }
    const n = Number(mixedPrimaryAmount)
    return Number.isNaN(n) || n < 0 ? null : Number(n.toFixed(2))
  }, [paymentMethod, mixedPrimaryAmount])

  const mixedSecondaryAmount = useMemo(() => {
    if (paymentMethod !== 'mixto' || parsedMixedPrimary === null) return null
    return Number(Math.max(0, total - parsedMixedPrimary).toFixed(2))
  }, [paymentMethod, parsedMixedPrimary, total])

  const mixedBreakdown = useMemo(() => {
    if (
      paymentMethod !== 'mixto' ||
      parsedMixedPrimary === null ||
      mixedSecondaryAmount === null ||
      parsedMixedPrimary <= 0 ||
      mixedSecondaryAmount <= 0 ||
      mixedPrimaryMethod === mixedSecondaryMethod
    ) {
      return null
    }
    return [
      { method: mixedPrimaryMethod, amount: parsedMixedPrimary },
      { method: mixedSecondaryMethod, amount: mixedSecondaryAmount },
    ]
  }, [paymentMethod, parsedMixedPrimary, mixedSecondaryAmount, mixedPrimaryMethod, mixedSecondaryMethod])

  // Amount to show on the Yape/Plin QR modal (exact mixed leg if mixto, else full total)
  const qrDisplayAmount = useMemo(() => {
    if (paymentMethod === 'mixto' && mixedBreakdown) {
      const qrLeg =
        mixedBreakdown.find((l) => l.method === qrModal.method) ||
        mixedBreakdown.find((l) => l.method === 'yape' || l.method === 'plin')
      if (qrLeg) return qrLeg.amount
    }
    return total
  }, [paymentMethod, mixedBreakdown, qrModal.method, total])

  const parsedCashReceived = useMemo(() => {
    if (paymentMethod !== 'efectivo' || cashReceived === '' || cashReceived === null) return null
    const num = Number(cashReceived)
    return Number.isNaN(num) || num < 0 ? null : num
  }, [paymentMethod, cashReceived])

  const changeDue =
    paymentMethod === 'efectivo' && parsedCashReceived !== null ? parsedCashReceived - total : null

  // Today's POS summary
  const todayStats = useMemo(() => {
    const todayPos = (orders || []).filter(
      (o) => o.channel === 'pos' && o.status !== 'cancelado' && getLocalDateKey(o.created_at) === todayKey
    )
    let totalRevenue = 0
    let totalProfit = 0
    let hasProfit = false
    const byMethod = {}

    for (const o of todayPos) {
      const amount = Number(o.total ?? o.subtotal) || 0
      totalRevenue += amount
      if (o.profit !== null && o.profit !== undefined) {
        totalProfit += Number(o.profit) || 0
        hasProfit = true
      }
      accumulateOrderByPaymentMethod(o, byMethod)
    }

    return {
      count: todayPos.length,
      totalRevenue,
      totalProfit: hasProfit ? totalProfit : null,
      byMethod,
    }
  }, [orders, todayKey])

  const handleCompleteSale = useCallback(async () => {
    if (items.length === 0 || submitting) return
    if (paymentMethod === 'efectivo' && parsedCashReceived !== null && parsedCashReceived < total) {
      setCheckoutError(
        `El efectivo recibido (${formatSoles(parsedCashReceived)}) es menor al total (${formatSoles(total)}).`
      )
      return
    }
    if (paymentMethod === 'mixto') {
      if (mixedPrimaryMethod === mixedSecondaryMethod) {
        setCheckoutError('En pago mixto, elige dos métodos de pago diferentes.')
        return
      }
      if (!mixedBreakdown) {
        setCheckoutError(
          `Ingresa cuánto paga con ${PAYMENT_METHOD_CONFIG[mixedPrimaryMethod]?.label || mixedPrimaryMethod} (mayor a 0 y menor a ${formatSoles(total)}).`
        )
        return
      }
    }

    setSubmitting(true)
    setCheckoutError('')

    const payloadItems = items.map((i) => ({
      product_id: i.productId || null,
      product_name: i.productName,
      variant_id: i.variantId || null,
      variant_type: i.variantType || null,
      variant_name: i.variantName || null,
      unit_price: Number(i.unitPrice) || 0,
      unit_cost: i.unitCost !== null && i.unitCost !== undefined ? Number(i.unitCost) : null,
      quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
    }))

    try {
      const rpcParams = {
        p_items: payloadItems,
        p_payment_method: paymentMethod,
        p_discount: parsedDiscount,
        p_cash_received: paymentMethod === 'efectivo' ? parsedCashReceived : null,
        p_customer_name: customerName.trim() || null,
        p_notes: notes.trim() || null,
        ...(paymentMethod === 'mixto' && mixedBreakdown
          ? { p_payment_breakdown: mixedBreakdown }
          : {}),
      }

      const { data, error } = await supabase.rpc('complete_pos_sale', rpcParams)

      if (error) {
        const msg = String(error.message || '')
        if (msg.toLowerCase().includes('p_payment_breakdown')) {
          setCheckoutError(
            'Falta ejecutar la migración SQL de Fase 2 (202612290005_add_pos_phase2.sql) en Supabase para guardar pagos mixtos desglosados.'
          )
        } else if (msg.toLowerCase().includes('complete_pos_sale')) {
          setCheckoutError(
            'Falta ejecutar la migración SQL del Punto de Venta (202612290002_add_pos_sales.sql) en Supabase.'
          )
        } else {
          setCheckoutError(msg || 'No se pudo registrar la venta.')
        }
        setSubmitting(false)
        return
      }

      const row = Array.isArray(data) ? data[0] : data
      const receipt = {
        id: row?.id || crypto.randomUUID(),
        saleCode: row?.sale_code || 'POS',
        createdAt: row?.created_at || new Date().toISOString(),
        items: payloadItems,
        subtotal: Number(row?.subtotal ?? subtotal),
        discount: Number(row?.discount ?? parsedDiscount),
        total: Number(row?.total ?? total),
        paymentMethod,
        paymentBreakdown: paymentMethod === 'mixto' ? mixedBreakdown : null,
        cashReceived: paymentMethod === 'efectivo' ? parsedCashReceived : null,
        changeGiven:
          paymentMethod === 'efectivo' && parsedCashReceived !== null
            ? Number(row?.change_given ?? Math.max(0, parsedCashReceived - total))
            : null,
        customerName: customerName.trim() || 'Venta en Tienda',
        warnings: Array.isArray(row?.warnings) ? row.warnings : [],
      }

      invalidateProductsCache()
      playScanBeep('ok')
      clearSale()
      setShowDiscountInput(false)
      setShowCustomerInput(false)
      setShowMobileCheckout(false)
      setQrModal((prev) => ({ ...prev, open: false }))
      setWhatsappPhoneInput('')
      setCompletedReceipt(receipt)
      setLastReceipt(receipt)
      await Promise.all([onRefresh(), loadCashData()])
    } catch (err) {
      setCheckoutError(err?.message || 'Error inesperado al registrar la venta.')
    } finally {
      setSubmitting(false)
    }
  }, [
    items,
    submitting,
    paymentMethod,
    mixedPrimaryMethod,
    mixedSecondaryMethod,
    mixedBreakdown,
    parsedCashReceived,
    total,
    parsedDiscount,
    customerName,
    notes,
    subtotal,
    clearSale,
    onRefresh,
    loadCashData,
  ])

  // Keyboard shortcut: F9 or Ctrl+Enter completes sale immediately
  useEffect(() => {
    function handleKeyDown(e) {
      if (isAnyModalOpen || submitting || items.length === 0) return
      if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        e.preventDefault()
        handleCompleteSale()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isAnyModalOpen, submitting, items.length, handleCompleteSale])

  function handleSearchEnter(e) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const clean = search.trim()
    if (!clean) return
    const cleanLower = clean.toLowerCase()
    const exactVariant = variantByBarcode.get(cleanLower)
    if (exactVariant) {
      addProductVariantToSale(exactVariant.product, exactVariant.variant, 'hardware')
      setSearch('')
      return
    }
    const exactBarcode = productByBarcode.get(cleanLower)
    if (exactBarcode) {
      handleSelectProduct(exactBarcode, 'hardware')
      setSearch('')
      return
    }
    if (searchResults.length > 0) {
      handleSelectProduct(searchResults[0], 'manual')
      setSearch('')
      return
    }
    handleBarcodeScanned(clean, 'manual')
  }

  function handleAddManualItem(e) {
    e.preventDefault()
    const cleanName = manualName.trim()
    const parsedPrice = Number(manualPrice)
    if (!cleanName || manualPrice === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) return
    const parsedCost =
      manualCost !== '' && !Number.isNaN(Number(manualCost)) && Number(manualCost) >= 0
        ? Number(manualCost)
        : null
    const manualKey = crypto.randomUUID()

    addItem({
      manualKey,
      isManual: true,
      productId: null,
      productName: cleanName,
      variantId: null,
      variantName: 'Manual',
      unitPrice: parsedPrice,
      unitCost: parsedCost,
      imageUrl: '',
      barcode: '',
      availableStock: null,
      quantity: 1,
    })

    const itemKey = `manual::${manualKey}`
    setHighlightKey(itemKey)
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = setTimeout(() => setHighlightKey(null), 1300)

    setManualName('')
    setManualPrice('')
    setManualCost('')
    setShowManualItemForm(false)
    setCheckoutError('')
  }

  function startEditItemPrice(item) {
    setEditingPriceItemKey(item.key)
    setPriceDraft(String(item.unitPrice))
  }

  function commitEditItemPrice(itemKey) {
    const parsed = Number(priceDraft)
    if (!Number.isNaN(parsed) && parsed >= 0 && priceDraft !== '') {
      setItemPrice(itemKey, parsed)
    }
    setEditingPriceItemKey(null)
  }

  function renderPaymentPanel(isMobileSheet = false) {
    return (
      <div className="flex flex-col gap-3">
        {checkoutError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-error flex items-start justify-between gap-2">
            <span>{checkoutError}</span>
            <button
              type="button"
              onClick={() => setCheckoutError('')}
              aria-label="Cerrar error"
              className="p-0.5 text-error cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Totals + Optional Discount / Customer toggles */}
        <div className="rounded-2xl bg-surface-low/85 border border-outline-variant/80 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>
              Subtotal ({totalUnits} {totalUnits === 1 ? 'ud.' : 'uds.'})
            </span>
            <span className="font-mono font-bold text-capitana-navy tabular-nums">
              {formatSoles(subtotal)}
            </span>
          </div>

          {parsedDiscount > 0 && (
            <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
              <span>Descuento</span>
              <span className="font-mono tabular-nums">-{formatSoles(parsedDiscount)}</span>
            </div>
          )}

          <div className="flex items-baseline justify-between gap-2 pt-1.5 border-t border-outline-variant/70">
            <div className="flex flex-col">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy">
                Total a cobrar
              </span>
              {estimatedProfit !== null && (
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    estimatedProfit >= 0 ? 'text-emerald-700' : 'text-error'
                  }`}
                >
                  Ganancia est.: {estimatedProfit >= 0 ? '+' : ''}
                  {formatSoles(estimatedProfit)}
                </span>
              )}
            </div>
            <span className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-purple tabular-nums leading-none">
              {formatSoles(total)}
            </span>
          </div>

          {/* 1-tap optional drawers for Discount & Customer/Notes */}
          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => setShowDiscountInput((v) => !v)}
              className={`inline-flex items-center gap-1 min-h-8 rounded-full px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                showDiscountInput || parsedDiscount > 0
                  ? 'bg-capitana-lilac text-capitana-purple'
                  : 'bg-white border border-outline-variant text-on-surface-variant hover:text-capitana-navy'
              }`}
            >
              <Percent className="w-3 h-3" />
              <span>{parsedDiscount > 0 ? `Desc. -${formatSoles(parsedDiscount)}` : 'Descuento'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomerInput((v) => !v)}
              className={`inline-flex items-center gap-1 min-h-8 rounded-full px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                showCustomerInput || customerName.trim() || notes.trim()
                  ? 'bg-capitana-lilac text-capitana-purple'
                  : 'bg-white border border-outline-variant text-on-surface-variant hover:text-capitana-navy'
              }`}
            >
              <User className="w-3 h-3" />
              <span>{customerName.trim() ? customerName.trim() : 'Cliente / Nota'}</span>
            </button>
          </div>

          {showDiscountInput && (
            <div className="pt-2 border-t border-outline-variant/60 flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                    S/
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.50"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    placeholder="0.00"
                    aria-label="Descuento en soles"
                    className="w-full h-9 rounded-xl border border-outline-variant bg-white pl-7 pr-2 text-sm font-bold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple"
                  />
                </div>
                {QUICK_DISCOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDiscount(String(amt))}
                    className="h-9 rounded-xl bg-white border border-outline-variant px-2 text-[11px] font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 cursor-pointer tabular-nums"
                  >
                    -{amt}
                  </button>
                ))}
                {discount !== '' && (
                  <button
                    type="button"
                    onClick={() => setDiscount('')}
                    aria-label="Quitar descuento"
                    className="w-9 h-9 rounded-xl bg-white border border-outline-variant text-on-surface-variant hover:text-error flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {showCustomerInput && (
            <div className="pt-2 border-t border-outline-variant/60 flex flex-col gap-1.5">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nombre del cliente (opcional)"
                className="w-full h-9 rounded-xl border border-outline-variant bg-white px-3 text-xs text-capitana-navy focus:outline-none focus:border-capitana-purple"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Nota rápida (ej. pago mixto: S/ 20 efectivo + S/ 15 Yape)"
                className="w-full h-9 rounded-xl border border-outline-variant bg-white px-3 text-xs text-capitana-navy focus:outline-none focus:border-capitana-purple"
              />
            </div>
          )}
        </div>

        {/* Payment Methods (1-tap grid) */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-display font-bold uppercase tracking-wider text-on-surface-variant">
            Método de pago
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-1.5">
            {PAYMENT_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const active = paymentMethod === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(opt.id)
                    setCheckoutError('')
                  }}
                  className={`inline-flex items-center justify-center gap-1 min-h-10 rounded-xl px-2 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer border ${
                    active
                      ? 'bg-capitana-purple text-white border-capitana-purple shadow-xs'
                      : 'bg-surface-low text-capitana-navy border-outline-variant hover:bg-capitana-lilac'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Cash Received & Change Calculator (only for Efectivo) */}
        {paymentMethod === 'efectivo' && (
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={isMobileSheet ? 'pos-cash-mobile' : 'pos-cash-desktop'}
                className="text-xs font-bold text-capitana-navy shrink-0"
              >
                Paga con:
              </label>
              <div className="relative w-32">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                  S/
                </span>
                <input
                  id={isMobileSheet ? 'pos-cash-mobile' : 'pos-cash-desktop'}
                  type="number"
                  inputMode="decimal"
                  step="0.50"
                  min="0"
                  value={cashReceived}
                  onChange={(e) => {
                    setCashReceived(e.target.value)
                    setCheckoutError('')
                  }}
                  placeholder={total.toFixed(2)}
                  className="w-full h-9 rounded-xl border border-emerald-300 bg-white pl-7 pr-2 text-sm font-bold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple"
                />
              </div>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setCashReceived(total > 0 ? total.toFixed(2) : '')}
                className="min-h-8 rounded-full bg-white border border-emerald-300 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 active:scale-95 cursor-pointer"
              >
                Exacto
              </button>
              {QUICK_CASH_BILLS.map((bill) => (
                <button
                  key={bill}
                  type="button"
                  onClick={() => setCashReceived(String(bill))}
                  className="min-h-8 rounded-full bg-white border border-emerald-200 px-2.5 text-[11px] font-bold text-capitana-navy hover:bg-emerald-100 active:scale-95 cursor-pointer tabular-nums"
                >
                  S/ {bill}
                </button>
              ))}
            </div>

            {changeDue !== null && (
              <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200/80">
                <span className="text-xs font-bold text-capitana-navy">
                  {changeDue >= 0 ? 'Vuelto a entregar:' : 'Falta:'}
                </span>
                <span
                  className={`font-display text-lg font-extrabold tabular-nums ${
                    changeDue >= 0 ? 'text-emerald-700' : 'text-error'
                  }`}
                >
                  {formatSoles(Math.abs(changeDue))}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Split / Mixed Payment Breakdown (only for Mixto) */}
        {paymentMethod === 'mixto' && (
          <div className="rounded-2xl bg-amber-50/75 border border-amber-200 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-950">
                Dividir cobro ({formatSoles(total)})
              </span>
              {total > 0 && (
                <button
                  type="button"
                  onClick={() => setMixedPrimaryAmount((total / 2).toFixed(2))}
                  className="text-[11px] font-bold text-capitana-purple hover:underline cursor-pointer"
                >
                  Mitad ({formatSoles(total / 2)})
                </button>
              )}
            </div>

            <div className="grid grid-cols-12 gap-1.5 items-center">
              <select
                value={mixedPrimaryMethod}
                aria-label="Primer método de pago"
                onChange={(e) => {
                  const next = e.target.value
                  setMixedPrimaryMethod(next)
                  if (next === mixedSecondaryMethod) {
                    const fallback = SINGLE_PAYMENT_METHODS.find((m) => m.id !== next)?.id || 'yape'
                    setMixedSecondaryMethod(fallback)
                  }
                  setCheckoutError('')
                }}
                className="col-span-6 h-9 rounded-xl border border-amber-300 bg-white px-2 text-xs font-bold text-capitana-navy focus:outline-none focus:border-capitana-purple"
              >
                {SINGLE_PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="col-span-6 relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                  S/
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.50"
                  min="0"
                  value={mixedPrimaryAmount}
                  onChange={(e) => {
                    setMixedPrimaryAmount(e.target.value)
                    setCheckoutError('')
                  }}
                  placeholder="Monto 1"
                  aria-label="Monto del primer método"
                  className="w-full h-9 rounded-xl border border-amber-300 bg-white pl-7 pr-2 text-sm font-bold text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple"
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-1.5 items-center">
              <select
                value={mixedSecondaryMethod}
                aria-label="Segundo método de pago"
                onChange={(e) => {
                  setMixedSecondaryMethod(e.target.value)
                  setCheckoutError('')
                }}
                className="col-span-6 h-9 rounded-xl border border-amber-300 bg-white px-2 text-xs font-bold text-capitana-navy focus:outline-none focus:border-capitana-purple"
              >
                {SINGLE_PAYMENT_METHODS.filter((m) => m.id !== mixedPrimaryMethod).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="col-span-6 h-9 rounded-xl bg-white/80 border border-amber-200 px-2.5 flex items-center justify-between text-xs font-bold text-capitana-purple tabular-nums">
                <span className="text-[10px] font-semibold text-on-surface-variant">Resto:</span>
                <span>
                  {mixedSecondaryAmount !== null ? formatSoles(mixedSecondaryAmount) : '—'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Digital Wallet QR Shortcut (for Yape, Plin, or Mixto with Yape/Plin) */}
        {(paymentMethod === 'yape' ||
          paymentMethod === 'plin' ||
          (paymentMethod === 'mixto' &&
            (mixedPrimaryMethod === 'yape' ||
              mixedPrimaryMethod === 'plin' ||
              mixedSecondaryMethod === 'yape' ||
              mixedSecondaryMethod === 'plin'))) && (() => {
          const qrBrand =
            paymentMethod === 'plin'
              ? 'plin'
              : paymentMethod === 'mixto'
                ? mixedPrimaryMethod === 'plin' || mixedSecondaryMethod === 'plin'
                  ? mixedPrimaryMethod === 'yape' || mixedSecondaryMethod === 'yape'
                    ? 'yape'
                    : 'plin'
                  : 'yape'
                : 'yape'
          const currentBrandQr = qrConfig?.[qrBrand]
          const hasAnyQr = Boolean(qrConfig?.yape?.imageUrl || qrConfig?.plin?.imageUrl)
          const hasBrandQr = Boolean(currentBrandQr?.imageUrl)

          return (
            <div className="rounded-2xl bg-capitana-lilac/45 border border-capitana-purple/25 p-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {hasBrandQr ? (
                  <img
                    src={currentBrandQr.imageUrl}
                    alt={`QR ${qrBrand}`}
                    className="w-11 h-11 rounded-xl bg-white p-1 object-contain border border-outline-variant shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-white border border-outline-variant text-capitana-purple flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-capitana-navy leading-tight truncate">
                    {paymentMethod === 'mixto'
                      ? 'QR Yape / Plin'
                      : `QR de ${qrBrand === 'plin' ? 'Plin' : 'Yape'}`}
                  </p>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {hasBrandQr || (paymentMethod === 'mixto' && hasAnyQr)
                      ? 'Muéstralo grande con el monto'
                      : 'Sube tu QR para mostrar al cliente'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setQrModal({
                    open: true,
                    method: qrBrand,
                    editMode: !hasBrandQr && !(paymentMethod === 'mixto' && hasAnyQr),
                  })
                }
                className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-capitana-navy hover:bg-capitana-purple text-white px-3 py-1.5 text-xs font-bold active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>
                  {hasBrandQr || (paymentMethod === 'mixto' && hasAnyQr)
                    ? 'Mostrar QR'
                    : 'Subir QR'}
                </span>
              </button>
            </div>
          )
        })()}

        {/* Primary Charge Button */}
        <button
          type="button"
          disabled={items.length === 0 || submitting}
          onClick={handleCompleteSale}
          className="w-full min-h-13 rounded-2xl bg-capitana-purple hover:bg-secondary-purple active:scale-[0.99] disabled:opacity-45 disabled:pointer-events-none text-white px-5 py-3 font-display text-sm font-extrabold uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Registrando venta...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>Cobrar {formatSoles(total)}</span>
              {!isMobileSheet && (
                <span className="hidden xl:inline-flex items-center rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-mono">
                  F9
                </span>
              )}
            </>
          )}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-20 lg:pb-0">
      {/* Main Split Grid: Left (Sale List + Search) | Right (Live Camera + Final Payment) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* RIGHT COLUMN FIRST ON MOBILE (< lg), RIGHT ON DESKTOP (lg:order-2) */}
        <div className="lg:col-span-5 xl:col-span-4 lg:order-2 lg:sticky lg:top-20 flex flex-col gap-3.5">
          {/* 1. Live Always-Ready Camera Scanner */}
          <InlineBarcodeScanner
            paused={isAnyModalOpen || submitting}
            onScan={handleBarcodeScanned}
            scanFeedback={scanFeedback}
          />

          {/* 2. Final Payment Panel (Desktop & Landscape Tablet — right below camera) */}
          <section className="hidden lg:flex rounded-3xl bg-white border border-outline-variant p-4 flex-col gap-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-capitana-purple" />
                <span>Pago Final</span>
              </h2>
              {lastReceipt && items.length === 0 && (
                <button
                  type="button"
                  onClick={() => setCompletedReceipt(lastReceipt)}
                  className="text-[11px] font-bold text-capitana-purple hover:underline cursor-pointer"
                >
                  Último ticket ({lastReceipt.saleCode})
                </button>
              )}
            </div>
            {renderPaymentPanel(false)}
          </section>
        </div>

        {/* LEFT / MAIN COLUMN: Search + Sale Items List + Today Summary */}
        <div className="lg:col-span-7 xl:col-span-8 lg:order-1 flex flex-col gap-4 min-w-0">
          {/* Fast Search + Quick Catalog Toggle */}
          <div className="rounded-3xl bg-white border border-outline-variant p-3.5 flex flex-col gap-3 shadow-xs">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <div className="flex items-center min-h-11 rounded-full bg-surface-low border border-outline-variant pl-4 pr-2 py-1.5 focus-within:border-capitana-purple focus-within:bg-white transition-colors">
                  <Search className="w-4 h-4 text-capitana-purple mr-2 shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={handleSearchEnter}
                    placeholder="Buscar producto, tono o escribir código + Enter..."
                    className="w-full bg-transparent text-base sm:text-sm text-capitana-navy focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Limpiar búsqueda"
                      className="p-1.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Instant Search Results Dropdown */}
                {search.trim() !== '' && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl bg-white border border-outline-variant shadow-xl overflow-hidden max-h-80 overflow-y-auto">
                    {searchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-on-surface-variant">
                        No se encontraron productos para “{search}”.
                      </div>
                    ) : (
                      <ul className="divide-y divide-outline-variant/60">
                        {searchResults.map((product) => {
                          const thumb = getProductDisplayImage(product)
                          const priceSummary = getProductPriceSummary(product)
                          const stock = getProductStock(product)
                          const hasVars = (product.product_variants?.length || 0) > 1

                          return (
                            <li key={product.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectProduct(product, 'manual')
                                  setSearch('')
                                }}
                                className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-capitana-lilac/40 active:bg-capitana-lilac/70 transition-colors cursor-pointer"
                              >
                                <div className="w-10 h-10 rounded-xl bg-capitana-lilac/40 border border-outline-variant overflow-hidden shrink-0">
                                  {thumb && (
                                    <img
                                      src={thumb}
                                      alt={product.name}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-bold text-capitana-navy truncate">
                                    {product.name}
                                  </p>
                                  <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant flex-wrap">
                                    <span>{product.categories?.name || 'Sin categoría'}</span>
                                    {product.barcode && (
                                      <span className="font-mono text-capitana-purple">
                                        • {product.barcode}
                                      </span>
                                    )}
                                    {hasVars && (
                                      <span className="rounded-full bg-capitana-lilac/70 text-capitana-purple px-1.5 font-bold">
                                        {product.product_variants.length} opciones
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-display text-sm font-extrabold text-capitana-purple tabular-nums">
                                    {priceSummary.hasRange
                                      ? `${formatSoles(priceSummary.min)}–${formatSoles(priceSummary.max)}`
                                      : formatSoles(priceSummary.min)}
                                  </p>
                                  <p
                                    className={`text-[10px] font-bold tabular-nums ${
                                      stock === 0 ? 'text-error' : 'text-on-surface-variant'
                                    }`}
                                  >
                                    {stock !== null ? `Stock: ${stock}` : ''}
                                  </p>
                                </div>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowQuickCatalog(false)
                  setShowManualItemForm((v) => !v)
                }}
                title="Agregar producto o cobro rápido sin catálogo"
                className={`inline-flex items-center justify-center gap-1 min-h-11 rounded-full px-3.5 py-2 text-xs font-bold active:scale-95 transition-all cursor-pointer shrink-0 border ${
                  showManualItemForm
                    ? 'bg-capitana-purple text-white border-capitana-purple'
                    : 'bg-surface-low text-capitana-navy border-outline-variant hover:bg-capitana-lilac'
                }`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Manual</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowManualItemForm(false)
                  setShowQuickCatalog((v) => !v)
                }}
                className={`inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full px-3.5 py-2 text-xs font-bold active:scale-95 transition-all cursor-pointer shrink-0 border ${
                  showQuickCatalog
                    ? 'bg-capitana-navy text-white border-capitana-navy'
                    : 'bg-capitana-lilac/65 text-capitana-purple border-capitana-purple/20 hover:bg-capitana-lilac'
                }`}
              >
                <Grid2X2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Catálogo</span>
                {showQuickCatalog ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Quick Manual Item Inline Form (for non-catalog items / bags / wrapping) */}
            {showManualItemForm && (
              <form
                onSubmit={handleAddManualItem}
                className="pt-2.5 border-t border-outline-variant/70 flex flex-col gap-2.5"
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-on-surface-variant">Rápido:</span>
                  {QUICK_MANUAL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setManualName(preset)}
                      className="rounded-full bg-surface-low border border-outline-variant px-2.5 py-1 text-[11px] font-semibold text-capitana-navy hover:bg-capitana-lilac cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Descripción (ej. Bolsa regalo, Accesorio)"
                    className="col-span-12 sm:col-span-5 min-h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-sm text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                  />
                  <div className="col-span-6 sm:col-span-3 relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                      S/
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.50"
                      min="0"
                      required
                      value={manualPrice}
                      onChange={(e) => setManualPrice(e.target.value)}
                      placeholder="Precio *"
                      aria-label="Precio de venta manual"
                      className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low pl-7 pr-2 text-sm font-bold text-capitana-purple tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-2 relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant">
                      S/
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.50"
                      min="0"
                      value={manualCost}
                      onChange={(e) => setManualCost(e.target.value)}
                      placeholder="Costo"
                      aria-label="Precio de costo manual opcional"
                      className="w-full min-h-10 rounded-xl border border-outline-variant bg-surface-low pl-7 pr-2 text-sm text-capitana-navy tabular-nums focus:outline-none focus:border-capitana-purple focus:bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="col-span-12 sm:col-span-2 min-h-10 rounded-xl bg-capitana-purple hover:bg-secondary-purple text-white px-3 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Agregar
                  </button>
                </div>
              </form>
            )}

            {/* Not-Found Barcode Non-Blocking Action Banner */}
            {notFoundCode && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="text-amber-950">
                    Código <strong className="font-mono">{notFoundCode}</strong> no registrado.
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNotFoundCode('')
                      searchInputRef.current?.focus()
                    }}
                    className="rounded-full bg-white border border-amber-300 px-3 py-1 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    Buscar manual
                  </button>
                  {onOpenCreateProductWithBarcode && (
                    <button
                      type="button"
                      onClick={() => onOpenCreateProductWithBarcode(notFoundCode)}
                      className="rounded-full bg-capitana-purple text-white px-3 py-1 font-bold hover:bg-secondary-purple cursor-pointer"
                    >
                      Crear producto
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotFoundCode('')}
                    aria-label="Cerrar aviso"
                    className="p-1 text-amber-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Quick Visual Catalog (for items without barcode) */}
            {showQuickCatalog && (
              <div className="pt-2 border-t border-outline-variant/70 flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCatalogCategoryId('all')}
                    className={`min-h-8 rounded-full px-3 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      catalogCategoryId === 'all'
                        ? 'bg-capitana-purple text-white'
                        : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                    }`}
                  >
                    Todos
                  </button>
                  {parentCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCatalogCategoryId(cat.id)}
                      className={`min-h-8 rounded-full px-3 text-xs font-bold whitespace-nowrap cursor-pointer ${
                        catalogCategoryId === cat.id
                          ? 'bg-capitana-purple text-white'
                          : 'bg-surface-low text-capitana-navy hover:bg-capitana-lilac'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {quickCatalogProducts.map((product) => {
                    const thumb = getProductDisplayImage(product)
                    const priceSummary = getProductPriceSummary(product)
                    const stock = getProductStock(product)
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => handleSelectProduct(product, 'manual')}
                        className="rounded-2xl bg-surface-low/80 hover:bg-capitana-lilac/55 border border-outline-variant/80 p-2 flex flex-col gap-1.5 text-left active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 rounded-xl bg-white border border-outline-variant overflow-hidden shrink-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={product.name}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-xs font-extrabold text-capitana-purple tabular-nums">
                              {formatSoles(priceSummary.min)}
                            </p>
                            <p
                              className={`text-[10px] font-bold tabular-nums ${
                                stock === 0 ? 'text-error' : 'text-on-surface-variant'
                              }`}
                            >
                              {stock !== null ? `${stock} uds.` : ''}
                            </p>
                          </div>
                        </div>
                        <p className="text-xs font-bold text-capitana-navy line-clamp-2 leading-tight">
                          {product.name}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* SALE ITEMS LIST (Main Focus of POS) */}
          <section className="rounded-3xl bg-white border border-outline-variant p-4 sm:p-5 flex flex-col gap-3.5 shadow-xs min-h-[340px]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-capitana-purple" />
                <h2 className="font-display text-base font-extrabold text-capitana-navy">
                  Detalle de la venta
                </h2>
                <span className="rounded-full bg-capitana-lilac text-capitana-purple px-2.5 py-0.5 text-xs font-display font-bold tabular-nums">
                  {totalUnits} {totalUnits === 1 ? 'ud.' : 'uds.'}
                </span>
              </div>

              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  className="inline-flex items-center gap-1 min-h-9 rounded-full bg-red-50 text-error hover:bg-red-100 active:scale-95 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Vaciar</span>
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 gap-3">
                <div className="w-14 h-14 rounded-3xl bg-capitana-lilac/70 text-capitana-purple flex items-center justify-center">
                  <ScanBarcode className="w-7 h-7" />
                </div>
                <div className="max-w-sm">
                  <p className="font-display text-base font-extrabold text-capitana-navy">
                    Listo para escanear
                  </p>
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                    Apunta un código de barras a la cámara, usa la pistola lectora o busca un
                    producto arriba. Cada producto entrará automáticamente aquí.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {items.map((item) => {
                  const lineTotal = Number(item.unitPrice || 0) * Number(item.quantity || 0)
                  const lineProfit =
                    item.unitCost !== null && item.unitCost !== undefined
                      ? (Number(item.unitPrice || 0) - Number(item.unitCost || 0)) *
                        Number(item.quantity || 0)
                      : null
                  const exceedsStock =
                    item.availableStock !== null && item.quantity > item.availableStock
                  const isHighlighted = highlightKey === item.key
                  const isEditingPrice = editingPriceItemKey === item.key

                  return (
                    <li
                      key={item.key}
                      className={`rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center gap-3 transition-all ${
                        isHighlighted
                          ? 'bg-emerald-50/75 border-emerald-400 ring-2 ring-emerald-200'
                          : 'bg-surface-low/65 border-outline-variant/80'
                      }`}
                    >
                      {/* Photo + Info */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-13 h-13 rounded-xl bg-white border border-outline-variant overflow-hidden shrink-0">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.productName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-capitana-purple/40">
                              <ShoppingBag className="w-5 h-5" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-sm text-capitana-navy leading-snug line-clamp-2">
                            {item.productName}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {item.variantName && (
                              <span className="rounded-full bg-capitana-lilac/80 text-capitana-purple px-2 py-0.2 text-[11px] font-bold">
                                {item.variantName}
                              </span>
                            )}
                            {item.barcode && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-on-surface-variant">
                                <Barcode className="w-3 h-3" />
                                {item.barcode}
                              </span>
                            )}
                            {exceedsStock && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 text-amber-900 px-2 py-0.2 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                Stock sistema: {item.availableStock}
                              </span>
                            )}
                          </div>

                          {/* Unit Price (tappable to edit inline) + subtle profit */}
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {isEditingPrice ? (
                              <div className="inline-flex items-center gap-1">
                                <div className="relative">
                                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-on-surface-variant">
                                    S/
                                  </span>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.50"
                                    min="0"
                                    autoFocus
                                    value={priceDraft}
                                    onChange={(e) => setPriceDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault()
                                        commitEditItemPrice(item.key)
                                      } else if (e.key === 'Escape') {
                                        setEditingPriceItemKey(null)
                                      }
                                    }}
                                    className="w-22 h-8 rounded-lg border border-capitana-purple bg-white pl-6 pr-1.5 text-xs font-bold text-capitana-purple tabular-nums focus:outline-none"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => commitEditItemPrice(item.key)}
                                  aria-label="Guardar precio"
                                  className="w-8 h-8 rounded-lg bg-capitana-purple text-white flex items-center justify-center cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPriceItemKey(null)}
                                  aria-label="Cancelar"
                                  className="w-8 h-8 rounded-lg bg-white border border-outline-variant text-capitana-navy flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEditItemPrice(item)}
                                title="Toca para ajustar precio en esta venta"
                                className="inline-flex items-center gap-1 text-xs font-bold text-capitana-purple hover:underline tabular-nums cursor-pointer"
                              >
                                <span>{formatSoles(item.unitPrice)} c/u</span>
                                <Pencil className="w-3 h-3 opacity-60" />
                              </button>
                            )}

                            {lineProfit !== null && (
                              <span
                                className={`text-[10px] font-bold tabular-nums ${
                                  lineProfit >= 0 ? 'text-emerald-700' : 'text-error'
                                }`}
                              >
                                ({lineProfit >= 0 ? '+' : ''}
                                {formatSoles(lineProfit)})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Quantity Stepper + Line Total + Delete */}
                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-outline-variant/50 shrink-0">
                        <div className="flex items-center rounded-xl border border-outline-variant bg-white overflow-hidden">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.key)}
                            aria-label={`Restar 1 a ${item.productName}`}
                            className="w-9 h-9 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => setItemQuantity(item.key, e.target.value)}
                            aria-label={`Cantidad de ${item.productName}`}
                            className="w-11 h-9 text-center text-sm font-extrabold text-capitana-navy tabular-nums bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => incrementItem(item.key)}
                            aria-label={`Sumar 1 a ${item.productName}`}
                            className="w-9 h-9 flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <span className="font-display text-base font-extrabold text-capitana-navy tabular-nums min-w-[74px] text-right">
                          {formatSoles(lineTotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Quitar ${item.productName}`}
                          className="w-9 h-9 rounded-xl bg-red-50 text-error hover:bg-red-100 active:scale-95 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Cash Register Status & Daily Shift Bar */}
          <div className="rounded-2xl bg-capitana-navy text-white px-4 py-3.5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                {openCashSession && openSessionMetrics ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 text-[11px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Caja abierta
                    </span>
                    <span className="text-xs text-inverse-primary">
                      Efectivo esperado:{' '}
                      <strong className="font-display text-sm text-white tabular-nums">
                        {formatSoles(openSessionMetrics.expectedCash)}
                      </strong>
                    </span>
                    <span className="text-xs text-inverse-primary">
                      • Ventas turno:{' '}
                      <strong className="font-display text-sm text-white tabular-nums">
                        {formatSoles(openSessionMetrics.totalSales)}
                      </strong>{' '}
                      ({openSessionMetrics.salesCount})
                    </span>
                    {openSessionMetrics.totalProfit !== null && (
                      <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                        Ganancia: +{formatSoles(openSessionMetrics.totalProfit)}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-capitana-lilac shrink-0" />
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-inverse-primary">
                        Caja de hoy:
                      </span>
                    </div>
                    <span className="font-display text-base font-extrabold tabular-nums">
                      {formatSoles(todayStats.totalRevenue)}
                    </span>
                    <span className="text-xs text-inverse-primary tabular-nums">
                      ({todayStats.count} {todayStats.count === 1 ? 'venta' : 'ventas'})
                    </span>
                    {todayStats.totalProfit !== null && (
                      <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                        Ganancia: +{formatSoles(todayStats.totalProfit)}
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {openCashSession ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setCashModal({ open: true, tab: 'movimientos' })}
                      className="inline-flex items-center gap-1 min-h-8 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-[11px] font-bold text-white cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Movimiento</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCashModal({ open: true, tab: 'turno' })}
                      className="inline-flex items-center gap-1 min-h-8 rounded-full bg-capitana-lilac text-capitana-navy hover:bg-white px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      <Lock className="w-3 h-3 text-capitana-purple" />
                      <span>Cerrar / Arqueo</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setCashModal({ open: true, tab: 'turno' })}
                      className="inline-flex items-center gap-1 min-h-8 rounded-full bg-capitana-lilac text-capitana-navy hover:bg-white px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      <Unlock className="w-3 h-3 text-capitana-purple" />
                      <span>Abrir Caja</span>
                    </button>
                    {closedCashSessions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCashModal({ open: true, tab: 'historial' })}
                        className="inline-flex items-center gap-1 min-h-8 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-[11px] font-bold text-white cursor-pointer transition-colors"
                      >
                        <History className="w-3 h-3" />
                        <span>Cierres</span>
                      </button>
                    )}
                  </>
                )}
                {lastReceipt && (
                  <button
                    type="button"
                    onClick={() => setCompletedReceipt(lastReceipt)}
                    className="inline-flex items-center gap-1 min-h-8 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <Receipt className="w-3 h-3" />
                    <span>Último ticket</span>
                  </button>
                )}
              </div>
            </div>

            {Object.entries(
              openSessionMetrics ? openSessionMetrics.byMethod : todayStats.byMethod
            ).some(([, amount]) => Number(amount) > 0) && (
              <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-white/10">
                {Object.entries(
                  openSessionMetrics ? openSessionMetrics.byMethod : todayStats.byMethod
                )
                  .filter(([, amount]) => Number(amount) > 0)
                  .map(([method, amount]) => (
                    <span
                      key={method}
                      className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    >
                      {PAYMENT_METHOD_CONFIG[method]?.label || method}: {formatSoles(amount)}
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE STICKY BOTTOM CHECKOUT BAR (< lg) */}
      <div className="lg:hidden fixed bottom-[72px] inset-x-3 z-30">
        <div className="rounded-2xl bg-capitana-navy text-white p-2.5 pl-4 shadow-xl border border-white/15 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-display font-bold uppercase tracking-wider text-inverse-primary">
              Total ({totalUnits} {totalUnits === 1 ? 'ud.' : 'uds.'})
            </p>
            <p className="font-display text-xl font-extrabold tabular-nums leading-tight">
              {formatSoles(total)}
            </p>
          </div>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => setShowMobileCheckout(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-capitana-lilac text-capitana-navy hover:bg-white active:scale-95 disabled:opacity-40 px-5 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0"
          >
            <Receipt className="w-4 h-4 text-capitana-purple" />
            <span>Cobrar</span>
          </button>
        </div>
      </div>

      {/* MOBILE CHECKOUT BOTTOM SHEET (< lg) */}
      {showMobileCheckout && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-capitana-navy/60 backdrop-blur-xs flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Pago Final"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setShowMobileCheckout(false)
          }}
        >
          <div className="w-full max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-safe flex flex-col gap-3 shadow-2xl animate-sheet-up">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
              <h3 className="font-display text-base font-extrabold text-capitana-navy flex items-center gap-2">
                <Receipt className="w-4 h-4 text-capitana-purple" />
                <span>Finalizar Venta</span>
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowMobileCheckout(false)}
                aria-label="Cerrar pago"
                className="w-9 h-9 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-capitana-navy cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderPaymentPanel(true)}
          </div>
        </div>
      )}

      {/* 1-TAP VARIANT PICKER MODAL */}
      {variantPickerProduct && (
        <div
          className="fixed inset-0 z-50 bg-capitana-navy/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Elegir variante de ${variantPickerProduct.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setVariantPickerProduct(null)
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] animate-sheet-up">
            <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-display font-bold uppercase tracking-wider text-capitana-purple">
                  Elige una opción
                </p>
                <h3 className="font-display text-base font-extrabold text-capitana-navy truncate">
                  {variantPickerProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerProduct(null)}
                aria-label="Cerrar selector"
                className="w-9 h-9 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-capitana-navy cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(variantPickerProduct.product_variants || []).map((variant) => {
                const vStock = getVariantStock(variant)
                const out = isVariantOutOfStock(variant)
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      addProductVariantToSale(variantPickerProduct, variant, 'manual')
                      setVariantPickerProduct(null)
                    }}
                    className={`rounded-2xl border p-3 flex items-center gap-2.5 text-left active:scale-95 transition-all cursor-pointer ${
                      out
                        ? 'bg-gray-50 border-gray-200 opacity-75 hover:border-capitana-purple'
                        : 'bg-surface-low/70 border-outline-variant hover:border-capitana-purple hover:bg-capitana-lilac/40'
                    }`}
                  >
                    {variant.image_url ? (
                      <img
                        src={variant.image_url}
                        alt={variant.name}
                        className="w-11 h-11 rounded-xl object-cover border border-outline-variant shrink-0"
                      />
                    ) : variant.color_hex ? (
                      <span
                        className="w-8 h-8 rounded-full border-2 border-white ring-1 ring-black/15 shrink-0"
                        style={{ backgroundColor: variant.color_hex }}
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-capitana-navy leading-snug line-clamp-2">
                        {variant.name}
                      </p>
                      <p className="text-[10px] text-on-surface-variant">
                        {VARIANT_TYPE_LABELS[variant.variant_type] || variant.variant_type} •{' '}
                        <span className={out ? 'text-error font-bold' : ''}>
                          {vStock !== null ? `${vStock} uds.` : 'Disponible'}
                        </span>
                      </p>
                      <p className="font-display text-sm font-extrabold text-capitana-purple tabular-nums mt-0.5">
                        {formatSoles(variant.price)}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* POST-SALE RECEIPT MODAL */}
      {completedReceipt && (
        <div
          className="fixed inset-0 z-50 bg-capitana-navy/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Venta registrada"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col animate-sheet-up">
            <div className="bg-emerald-600 text-white px-5 py-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[11px] font-display font-bold uppercase tracking-wider text-emerald-100">
                    {completedReceipt.saleCode}
                  </p>
                  <h3 className="font-display text-lg font-extrabold leading-tight">
                    ¡Venta registrada!
                  </h3>
                </div>
              </div>
              <span className="font-display text-2xl font-extrabold tabular-nums">
                {formatSoles(completedReceipt.total)}
              </span>
            </div>

            <div className="p-5 flex flex-col gap-4">
              {completedReceipt.paymentMethod === 'efectivo' &&
                completedReceipt.changeGiven !== null && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900">Vuelto a entregar</span>
                    <span className="font-display text-2xl font-extrabold text-emerald-700 tabular-nums">
                      {formatSoles(completedReceipt.changeGiven)}
                    </span>
                  </div>
                )}

              <div className="rounded-2xl bg-surface-low border border-outline-variant/70 p-3 flex flex-col gap-1.5 text-xs">
                <div className="flex items-center justify-between text-on-surface-variant pb-1.5 border-b border-outline-variant/60 gap-2">
                  <span className="truncate">{completedReceipt.customerName}</span>
                  <span className="font-bold text-capitana-navy text-right">
                    {formatPaymentSummary(
                      completedReceipt.paymentMethod,
                      completedReceipt.paymentBreakdown
                    )}
                  </span>
                </div>
                <ul className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                  {completedReceipt.items.map((item, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-2">
                      <span className="truncate text-capitana-navy">
                        <strong>{item.quantity}×</strong> {item.product_name}
                        {item.variant_name ? ` (${item.variant_name})` : ''}
                      </span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {formatSoles(Number(item.unit_price) * Number(item.quantity))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {completedReceipt.warnings?.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                  <strong>Aviso de stock:</strong> {completedReceipt.warnings.join(' • ')}
                </div>
              )}

              {/* Optional WhatsApp phone for direct ticket send */}
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  inputMode="numeric"
                  value={whatsappPhoneInput}
                  onChange={(e) => setWhatsappPhoneInput(e.target.value)}
                  placeholder="WhatsApp cliente (ej. 987654321, opcional)"
                  className="flex-1 h-10 rounded-xl border border-outline-variant bg-surface-low px-3 text-xs text-capitana-navy focus:outline-none focus:border-capitana-purple focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const digits = whatsappPhoneInput.replace(/\D/g, '')
                    const phone = digits
                      ? digits.startsWith('51')
                        ? digits
                        : `51${digits}`
                      : ''
                    const text = buildReceiptWhatsAppText(completedReceipt)
                    const url = phone
                      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
                      : `https://wa.me/?text=${encodeURIComponent(text)}`
                    window.open(url, '_blank', 'noopener,noreferrer')
                  }}
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white px-3.5 text-xs font-bold cursor-pointer shrink-0"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              </div>

              {/* Print (auto-adapts to any printer width) + PNG Download */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => printSalesReceipt(completedReceipt)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-2xl bg-surface-low border border-outline-variant hover:bg-capitana-lilac active:scale-95 text-capitana-navy px-3 py-2 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-capitana-purple" />
                  <span>Imprimir Nota</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadSalesReceiptPng(completedReceipt)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-2xl bg-surface-low border border-outline-variant hover:bg-capitana-lilac active:scale-95 text-capitana-navy px-3 py-2 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                >
                  <Download className="w-4 h-4 text-capitana-purple" />
                  <span>Descargar PNG</span>
                </button>
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => setCompletedReceipt(null)}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-12 rounded-2xl bg-capitana-purple hover:bg-secondary-purple active:scale-95 text-white px-4 py-2.5 text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva venta</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMER-FACING YAPE / PLIN QR MODAL */}
      <PosPaymentQrModal
        open={qrModal.open}
        initialMethod={qrModal.method}
        initialEditMode={qrModal.editMode}
        total={qrDisplayAmount}
        hasItems={items.length > 0}
        submitting={submitting}
        qrConfig={qrConfig}
        onSaveQrConfig={handleSaveQrConfig}
        onConfirmSale={handleCompleteSale}
        onClose={() => setQrModal((prev) => ({ ...prev, open: false }))}
      />

      {/* CASH REGISTER (OPEN / MOVEMENTS / CLOSE / HISTORY) MODAL */}
      <CashRegisterModal
        open={cashModal.open}
        initialTab={cashModal.tab}
        openSession={openCashSession}
        closedSessions={closedCashSessions}
        movements={cashMovements}
        orders={orders}
        currentUser={currentUser}
        currentProfileName={currentProfileName}
        onChanged={async () => {
          await Promise.all([loadCashData(), onRefresh()])
        }}
        onClose={() => setCashModal((prev) => ({ ...prev, open: false }))}
      />

      {/* CLEAR SALE CONFIRM */}
      <ConfirmDialog
        open={showClearConfirm}
        tone="warning"
        title="¿Vaciar la venta actual?"
        description="Se quitarán todos los productos cargados en este ticket."
        confirmLabel="Sí, vaciar"
        cancelLabel="Cancelar"
        onCancel={() => setShowClearConfirm(false)}
        onConfirm={() => {
          clearSale()
          setShowDiscountInput(false)
          setShowCustomerInput(false)
          setShowClearConfirm(false)
        }}
      />
    </div>
  )
}
