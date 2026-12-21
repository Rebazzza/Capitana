import { ShoppingBag } from 'lucide-react'
import { Outlet, useLocation } from 'react-router-dom'
import { useCartStore } from '../../store/useCartStore'
import { formatSoles } from '../../utils/whatsapp'
import { CartDrawer } from './CartDrawer'
import { CartToast } from './CartToast'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { TopBar } from './TopBar'

export function StoreLayout() {
  const location = useLocation()
  const items = useCartStore((state) => state.items)
  const isDrawerOpen = useCartStore((state) => state.isDrawerOpen)
  const lastAdded = useCartStore((state) => state.lastAdded)
  const openDrawer = useCartStore((state) => state.openDrawer)

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const isPdp = location.pathname.startsWith('/producto/')
  const showFloatingBag = totalItems > 0 && !isDrawerOpen && !lastAdded && !isPdp

  return (
    <div className="min-h-screen flex flex-col bg-capitana-surface text-capitana-navy">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-capitana-purple focus:text-white focus:px-4 focus:py-2 focus:font-display focus:text-xs focus:font-bold focus:shadow-lg"
      >
        Saltar al contenido principal
      </a>
      <TopBar />
      <Navbar />
      <main id="main-content" className={`flex-1 ${showFloatingBag ? 'pb-20 lg:pb-0' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      <CartToast />
      {showFloatingBag && (
        <div className="fixed bottom-4 inset-x-4 z-30 lg:hidden pb-safe pointer-events-none">
          <button
            type="button"
            onClick={openDrawer}
            className="pointer-events-auto w-full max-w-sm mx-auto flex items-center justify-between gap-3 rounded-full bg-capitana-purple text-white px-5 min-h-[50px] py-3 shadow-[0_12px_28px_-8px_rgba(91,27,130,0.45)] active:scale-[0.98] transition-transform cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider">
              <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ver mi bolsa ({totalItems})</span>
            </span>
            <span className="font-display text-sm font-extrabold tabular-nums">
              {formatSoles(subtotal)}
            </span>
          </button>
        </div>
      )}
      <CartDrawer />
    </div>
  )
}
