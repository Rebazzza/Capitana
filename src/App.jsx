import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { ScrollToTop } from './components/common/ScrollToTop'
import { StoreLayout } from './components/layout/StoreLayout'
import { Catalogo } from './pages/Catalogo'
import { DetalleProducto } from './pages/DetalleProducto'
import { Home } from './pages/Home'

const AdminLogin = lazy(() =>
  import('./pages/AdminLogin').then((m) => ({ default: m.AdminLogin }))
)
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
)

function AdminRouteFallback() {
  return (
    <div className="min-h-screen bg-capitana-surface flex items-center justify-center text-sm text-on-surface-variant">
      Cargando panel...
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<StoreLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/catalogo" element={<Catalogo />} />
            <Route path="/producto/:id" element={<DetalleProducto />} />
          </Route>

          <Route
            path="/admin/login"
            element={
              <Suspense fallback={<AdminRouteFallback />}>
                <AdminLogin />
              </Suspense>
            }
          />
          <Route
            path="/admin"
            element={
              <Suspense fallback={<AdminRouteFallback />}>
                <AdminDashboard />
              </Suspense>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
