import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  ScanBarcode,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import gorraLogo from '../assets/GorraTransparente.png'
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab'
import { AdminComplaintsTab } from '../components/admin/AdminComplaintsTab'
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab'
import { AdminPosTab } from '../components/admin/AdminPosTab'
import { AdminProductsTab } from '../components/admin/AdminProductsTab'
import { AdminReportsView } from '../components/admin/AdminReportsView'
import { AdminTeamTab } from '../components/admin/AdminTeamTab'
import { ORDER_STATUS_CONFIG, PAYMENT_METHOD_CONFIG, STORE_INFO } from '../config/storeInfo'
import { isProductOutOfStock } from '../lib/catalogService'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { formatSoles, getDeliveryZone } from '../utils/whatsapp'

const TABS = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'pos', label: 'Punto de Venta', icon: ScanBarcode },
  { id: 'orders', label: 'Ventas y Pedidos', icon: MessageSquare },
  { id: 'products', label: 'Productos', icon: Package },
  { id: 'categories', label: 'Categorías', icon: FolderKanban },
  { id: 'complaints', label: 'Reclamaciones', icon: BookOpen },
  { id: 'team', label: 'Equipo', icon: Users },
]

export function AdminDashboard() {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [activeTab, setActiveTab] = useState('overview')
  const [overviewSubTab, setOverviewSubTab] = useState('summary') // 'summary' | 'reports'
  const [openNewProductTrigger, setOpenNewProductTrigger] = useState(0)
  const [newProductBarcode, setNewProductBarcode] = useState('')

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [orders, setOrders] = useState([])
  const [complaints, setComplaints] = useState([])
  const [profiles, setProfiles] = useState([])
  const [loadingData, setLoadingData] = useState(false)
  const [ordersError, setOrdersError] = useState('')
  const [complaintsError, setComplaintsError] = useState('')

  useEffect(() => {
    const prevTitle = document.title
    document.title = `Panel de Administración | ${STORE_INFO.brandName}`
    return () => {
      document.title = prevTitle
    }
  }, [])

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured) return
    setLoadingData(true)
    setOrdersError('')
    setComplaintsError('')

    try {
      const [prodRes, catRes, ordRes, profRes, compRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, categories ( id, name, slug ), product_variants ( * )')
          .order('created_at', { ascending: false }),
        supabase
          .from('categories')
          .select('*')
          .order('display_order', { ascending: true }),
        supabase
          .from('whatsapp_orders')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('admin_profiles').select('*').order('created_at', { ascending: true }),
        supabase.from('complaints').select('*').order('created_at', { ascending: false }),
      ])

      if (prodRes.error) console.error('Error cargando productos:', prodRes.error)
      if (catRes.error) console.error('Error cargando categorías:', catRes.error)
      if (ordRes.error) {
        console.error('Error cargando pedidos:', ordRes.error)
        setOrdersError('No se pudo cargar el historial de pedidos. Intenta actualizar los datos.')
      }
      if (profRes.error) console.error('Error cargando perfiles:', profRes.error)
      if (compRes.error) {
        console.error('Error cargando reclamaciones:', compRes.error)
        setComplaintsError(
          'No se pudo cargar el Libro de Reclamaciones. Verifica haber ejecutado la migración SQL en Supabase.'
        )
      }

      setProducts(prodRes.data || [])
      setCategories(catRes.data || [])
      if (!ordRes.error) setOrders(ordRes.data || [])
      setProfiles(profRes.data || [])
      if (!compRes.error) setComplaints(compRes.data || [])
    } catch (error) {
      console.error('Error cargando datos del panel:', error)
      setOrdersError('No se pudo actualizar el historial de pedidos. Intenta actualizar los datos.')
    } finally {
      setLoadingData(false)
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      navigate('/admin/login', { replace: true })
      return
    }

    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        navigate('/admin/login', { replace: true })
        return
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
        navigate('/admin/login', { replace: true })
        return
      }
      setUser(data.session.user)
      setAuthChecked(true)
      loadAll()
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        navigate('/admin/login', { replace: true })
      } else {
        setUser(session.user)
      }
    })

    return () => {
      listener?.subscription?.unsubscribe()
    }
  }, [navigate, loadAll])

  useEffect(() => {
    if (!authChecked) return
    window.addEventListener('focus', loadAll)
    return () => window.removeEventListener('focus', loadAll)
  }, [authChecked, loadAll])

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/admin/login', { replace: true })
  }

  function handleQuickNewProduct(prefillBarcode = '') {
    setNewProductBarcode(typeof prefillBarcode === 'string' ? prefillBarcode : '')
    setActiveTab('products')
    setOpenNewProductTrigger((n) => n + 1)
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-capitana-surface flex items-center justify-center text-sm text-on-surface-variant">
        Verificando sesión...
      </div>
    )
  }

  const pendingOrders = orders.filter((o) => o.status === 'consultado')
  const pendingComplaints = complaints.filter((c) => c.status !== 'respondido')
  const confirmedSales = orders
    .filter((o) => o.status === 'pagado' || o.status === 'entregado')
    .reduce((sum, o) => sum + (Number(o.total ?? o.subtotal) || 0), 0)
  const posSalesCount = orders.filter((o) => o.channel === 'pos' && o.status !== 'cancelado').length
  const activeProductsCount = products.filter((p) => p.is_active !== false).length
  const featuredProductsCount = products.filter((p) => p.is_featured).length
  const outOfStockCount = products.filter((p) => isProductOutOfStock(p)).length
  const isRegisteredAdmin =
    profiles.length === 0 || profiles.some((p) => p.id === user?.id)

  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0]

  return (
    <div className="min-h-dvh bg-capitana-surface text-capitana-navy flex flex-col">
      {/* Top Midnight Navy Admin Header */}
      <header className="sticky top-0 z-30 bg-capitana-navy text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-capitana-lilac p-1 flex items-center justify-center shrink-0">
              <img
                src={gorraLogo}
                alt={STORE_INFO.brandName}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-extrabold leading-none">
                Panel Capitana
              </p>
              <p className="text-[11px] sm:text-xs text-inverse-primary mt-0.5 truncate max-w-[160px] sm:max-w-xs">
                {user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('pos')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full px-4 py-2 text-xs font-display font-bold uppercase tracking-wider active:scale-95 transition-all cursor-pointer ${
                activeTab === 'pos'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-capitana-lilac text-capitana-navy hover:bg-white'
              }`}
            >
              <ScanBarcode
                className={`w-4 h-4 ${activeTab === 'pos' ? 'text-white' : 'text-capitana-purple'}`}
              />
              <span className="hidden sm:inline">POS</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickNewProduct('')}
              className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 text-capitana-lilac" />
              <span className="hidden lg:inline">Producto</span>
            </button>

            <button
              type="button"
              onClick={loadAll}
              disabled={loadingData}
              aria-label="Actualizar datos"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 px-3.5 py-2 text-xs font-display font-bold transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Actualizar</span>
            </button>

            <Link
              to="/"
              aria-label="Ver tienda pública"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 px-3.5 py-2 text-xs font-display font-bold transition-all"
            >
              <Store className="w-4 h-4" />
              <span className="hidden md:inline">Ver Tienda</span>
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Cerrar sesión"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 rounded-full bg-capitana-purple hover:bg-secondary-purple active:scale-95 px-3.5 py-2 text-xs font-display font-bold transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Bento Console Shell */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 lg:pb-8 flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Navigation Sidebar (Landscape Tablet & Desktop: lg+) */}
        <aside className="hidden lg:flex w-56 xl:w-60 shrink-0 sticky top-20 flex-col gap-3">
          <nav
            aria-label="Secciones del panel"
            className="rounded-3xl bg-white border border-outline-variant p-2.5 flex flex-col gap-1.5"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              const badgeCount =
                tab.id === 'orders' && pendingOrders.length > 0
                  ? pendingOrders.length
                  : tab.id === 'complaints' && pendingComplaints.length > 0
                    ? pendingComplaints.length
                    : null

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-between gap-2 min-h-12 rounded-2xl px-4 py-3 font-display text-xs font-bold transition-all whitespace-nowrap active:scale-[0.98] cursor-pointer ${
                    isActive
                      ? 'bg-capitana-purple text-white shadow-sm'
                      : 'text-capitana-navy hover:bg-capitana-lilac/60'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                  {badgeCount !== null && (
                    <span
                      className={`inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-white text-capitana-purple'
                          : 'bg-capitana-orchid text-white'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Store Quick Info Card */}
          <div className="flex flex-col gap-2 rounded-3xl bg-capitana-lilac border border-outline-variant p-4 text-xs">
            <p className="font-display font-extrabold text-capitana-navy">
              {STORE_INFO.shortName} Cajamarca
            </p>
            <p className="text-capitana-navy/80 leading-relaxed">{STORE_INFO.address}</p>
            <p className="text-[11px] text-capitana-purple font-semibold">
              Pagos: Yape / Plin vía WhatsApp
            </p>
          </div>
        </aside>

        {/* Right Workspace Content */}
        <main className="flex-1 w-full flex flex-col gap-5 min-w-0">
          {ordersError && (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {ordersError}
            </div>
          )}
          {!loadingData && !isRegisteredAdmin && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950">
              Tu cuenta (<strong>{user?.email}</strong>) no figura en <code>admin_profiles</code>.
              Pide al propietario que registre tu UID en la pestaña <strong>Equipo</strong> para
              habilitar permisos de edición.
            </div>
          )}

          {/* Section Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-capitana-navy">
                {currentTabMeta.label}
              </h1>
              <p className="text-xs text-on-surface-variant">
                {activeTab === 'overview' &&
                  'Resumen en tiempo real de tus ventas en tienda (POS), pedidos WhatsApp, ganancias y catálogo.'}
                {activeTab === 'pos' &&
                  'Escanea con cámara o pistola lectora, revisa el ticket y cobra en segundos.'}
                {activeTab === 'orders' &&
                  'Consulta ventas de mostrador (POS) y pedidos WhatsApp, confirma pagos y gestiona entregas.'}
                {activeTab === 'products' &&
                  'Agrega, edita, oculta o destaca productos y configura precios de venta, costo y variantes.'}
                {activeTab === 'categories' &&
                  'Organiza el orden y las imágenes de las categorías visibles en la tienda.'}
                {activeTab === 'team' &&
                  'Administra accesos de dueños y colaboradores sin compartir contraseñas.'}
              </p>
            </div>

            {activeTab === 'overview' && (
              <div className="inline-flex items-center gap-1 rounded-full bg-white border border-outline-variant p-1 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setOverviewSubTab('summary')}
                  className={`inline-flex items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-display font-bold transition-all cursor-pointer ${
                    overviewSubTab === 'summary'
                      ? 'bg-capitana-purple text-white shadow-xs'
                      : 'text-capitana-navy hover:bg-capitana-lilac/60'
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Resumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOverviewSubTab('reports')}
                  className={`inline-flex items-center gap-1.5 min-h-9 rounded-full px-3.5 py-1.5 text-xs font-display font-bold transition-all cursor-pointer ${
                    overviewSubTab === 'reports'
                      ? 'bg-capitana-purple text-white shadow-xs'
                      : 'text-capitana-navy hover:bg-capitana-lilac/60'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Reportes y Ganancias</span>
                </button>
              </div>
            )}
          </div>

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && overviewSubTab === 'reports' && (
            <AdminReportsView
              orders={orders}
              products={products}
              onGoToProducts={() => setActiveTab('products')}
            />
          )}

          {activeTab === 'overview' && overviewSubTab === 'summary' && (
            <div className="flex flex-col gap-5">
              {/* 4 Bento KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="rounded-3xl bg-capitana-purple text-white p-5 border border-outline-variant flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-inverse-primary">
                      Ventas Confirmadas
                    </span>
                    <TrendingUp className="w-4 h-4 text-inverse-primary" />
                  </div>
                  <div>
                    <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                      {formatSoles(confirmedSales)}
                    </p>
                    <p className="text-[11px] text-inverse-primary mt-1">
                      Pedidos pagados y entregados
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl bg-capitana-lilac text-capitana-navy p-5 border border-outline-variant flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-purple">
                      Por Confirmar
                    </span>
                    <Clock className="w-4 h-4 text-capitana-purple" />
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                        {pendingOrders.length}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-1">
                        Consultas pendientes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="min-h-10 rounded-full bg-capitana-navy text-white px-4 py-2 font-display text-xs font-bold uppercase hover:bg-capitana-purple active:scale-95 transition-all cursor-pointer"
                    >
                      Ver
                    </button>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-5 border border-outline-variant flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                      Productos Activos
                    </span>
                    <Package className="w-4 h-4 text-capitana-purple" />
                  </div>
                  <div>
                    <p className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-navy tabular-nums">
                      {activeProductsCount}{' '}
                      <span className="text-sm font-medium text-on-surface-variant">
                        / {products.length}
                      </span>
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-1">
                      {featuredProductsCount} destacados
                      {outOfStockCount > 0 ? ` • ${outOfStockCount} sin stock` : ''}
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-5 border border-outline-variant flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                      Pedidos Totales
                    </span>
                    <MessageSquare className="w-4 h-4 text-capitana-purple" />
                  </div>
                  <div>
                    <p className="font-display text-2xl sm:text-3xl font-extrabold text-capitana-navy tabular-nums">
                      {orders.length}
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-1">
                      {posSalesCount} en tienda • {orders.length - posSalesCount} WhatsApp
                    </p>
                  </div>
                </div>
              </div>

              {/* Recent Orders + Quick Actions Bento Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section className="lg:col-span-7 xl:col-span-8 rounded-3xl bg-white border border-outline-variant p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-outline-variant">
                    <h2 className="font-display text-base font-extrabold text-capitana-navy">
                      Últimas Ventas y Pedidos
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="inline-flex items-center gap-1 min-h-10 px-2 font-display text-xs font-bold uppercase tracking-wider text-capitana-purple hover:text-secondary-purple cursor-pointer"
                    >
                      <span>Ver todos</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {orders.length === 0 ? (
                    <p className="text-sm text-on-surface-variant py-8 text-center">
                      Aún no hay pedidos registrados desde la tienda web.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {orders.slice(0, 5).map((order) => {
                        const statusCfg =
                          ORDER_STATUS_CONFIG[order.status] || ORDER_STATUS_CONFIG.consultado
                        const zone = getDeliveryZone(order.delivery_zone)
                        const count = Array.isArray(order.items_json)
                          ? order.items_json.reduce((s, i) => s + Number(i.quantity || 1), 0)
                          : 0

                        const isPos = order.channel === 'pos'
                        const paymentCfg = order.payment_method
                          ? PAYMENT_METHOD_CONFIG[order.payment_method]
                          : null
                        const orderAmount = Number(order.total ?? order.subtotal) || 0

                        return (
                          <div
                            key={order.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-surface-low border border-outline-variant/60"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-capitana-navy">
                                  {order.customer_name || (isPos ? 'Venta en Tienda' : 'Cliente Web')}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-display text-[10px] font-bold uppercase ${
                                    isPos
                                      ? 'bg-capitana-navy text-white'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {isPos ? order.sale_code || 'POS' : 'WhatsApp'}
                                </span>
                                {paymentCfg ? (
                                  <span
                                    className={`rounded-full px-2 py-0.5 font-display text-[10px] font-bold uppercase ${paymentCfg.color}`}
                                  >
                                    {paymentCfg.label}
                                  </span>
                                ) : (
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 font-display text-[10px] font-bold uppercase ${statusCfg.color}`}
                                  >
                                    {statusCfg.label}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                                {count} {count === 1 ? 'artículo' : 'artículos'} •{' '}
                                {isPos ? 'Tienda física' : zone.label} •{' '}
                                {new Date(order.created_at).toLocaleDateString('es-PE')}
                              </p>
                            </div>
                            <span className="font-display text-base font-extrabold text-capitana-purple tabular-nums shrink-0">
                              {formatSoles(orderAmount)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-5 xl:col-span-4 rounded-3xl bg-capitana-navy text-capitana-surface p-5 sm:p-6 flex flex-col gap-4">
                  <h2 className="font-display text-base font-extrabold">Acciones Rápidas</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('pos')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-capitana-purple hover:bg-secondary-purple active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Abrir Punto de Venta (POS)</span>
                      <ScanBarcode className="w-4 h-4 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickNewProduct('')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Agregar nuevo producto</span>
                      <Plus className="w-4 h-4 text-inverse-primary shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setOverviewSubTab('reports')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Ver reportes y exportar CSV</span>
                      <BarChart3 className="w-4 h-4 text-inverse-primary shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('products')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Editar catálogo y precios</span>
                      <ArrowRight className="w-4 h-4 text-inverse-primary shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Gestionar pedidos WhatsApp</span>
                      <ArrowRight className="w-4 h-4 text-inverse-primary shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('categories')}
                      className="w-full min-h-12 inline-flex items-center justify-between rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white px-4 py-3 font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      <span>Ordenar categorías</span>
                      <ArrowRight className="w-4 h-4 text-inverse-primary shrink-0" />
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* POS TAB */}
          {activeTab === 'pos' && (
            <AdminPosTab
              products={products}
              categories={categories}
              orders={orders}
              currentUser={user}
              currentProfileName={profiles.find((p) => p.id === user?.id)?.full_name || ''}
              onRefresh={loadAll}
              onOpenCreateProductWithBarcode={(code) => handleQuickNewProduct(code)}
            />
          )}

          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <AdminOrdersTab orders={orders} onRefresh={loadAll} />
          )}

          {/* PRODUCTS TAB */}
          {activeTab === 'products' && (
            <AdminProductsTab
              key={`products-${openNewProductTrigger}`}
              products={products}
              categories={categories}
              onRefresh={loadAll}
              defaultOpenNew={openNewProductTrigger > 0}
              defaultNewBarcode={newProductBarcode}
            />
          )}

          {/* CATEGORIES TAB */}
          {activeTab === 'categories' && (
            <AdminCategoriesTab categories={categories} onRefresh={loadAll} />
          )}

          {/* COMPLAINTS TAB */}
          {activeTab === 'complaints' && (
            <AdminComplaintsTab
              complaints={complaints}
              errorMsg={complaintsError}
              onRefresh={loadAll}
            />
          )}

          {/* TEAM TAB */}
          {activeTab === 'team' && (
            <AdminTeamTab profiles={profiles} currentUser={user} onRefresh={loadAll} />
          )}
        </main>
      </div>

      {/* Tablet Portrait & Mobile Bottom Navigation Dock (< lg) */}
      <nav
        aria-label="Navegación principal del panel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-outline-variant shadow-[0_-4px_20px_rgba(24,26,69,0.08)] px-2 sm:px-4 pt-2 pb-safe"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-7 gap-0.5 sm:gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            const badgeCount =
              tab.id === 'orders' && pendingOrders.length > 0
                ? pendingOrders.length
                : tab.id === 'complaints' && pendingComplaints.length > 0
                  ? pendingComplaints.length
                  : null
            const shortLabel =
              tab.id === 'overview'
                ? 'Inicio'
                : tab.id === 'pos'
                  ? 'POS'
                  : tab.id === 'orders'
                    ? 'Ventas'
                    : tab.id === 'products'
                      ? 'Prod.'
                      : tab.id === 'categories'
                        ? 'Categ.'
                        : tab.id === 'complaints'
                          ? 'Recl.'
                          : tab.label

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-14 rounded-2xl px-1.5 py-1.5 transition-all active:scale-95 cursor-pointer ${
                  isActive
                    ? 'bg-capitana-lilac/80 text-capitana-purple'
                    : 'text-on-surface-variant hover:bg-surface-low'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {badgeCount !== null && (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-capitana-orchid text-white text-[10px] font-display font-bold tabular-nums">
                      {badgeCount}
                    </span>
                  )}
                </span>
                <span className="font-display text-[11px] sm:text-xs font-bold leading-none truncate max-w-full">
                  {shortLabel}
                </span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
