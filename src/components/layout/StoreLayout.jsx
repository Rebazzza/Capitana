import { Outlet } from 'react-router-dom'
import { CartDrawer } from './CartDrawer'
import { CartToast } from './CartToast'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { TopBar } from './TopBar'

export function StoreLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-capitana-surface text-capitana-navy">
      <TopBar />
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CartToast />
      <CartDrawer />
    </div>
  )
}
