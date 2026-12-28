import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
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
const PoliticaPrivacidad = lazy(() =>
  import('./pages/PoliticaPrivacidad').then((m) => ({ default: m.PoliticaPrivacidad }))
)
const TerminosCondiciones = lazy(() =>
  import('./pages/TerminosCondiciones').then((m) => ({ default: m.TerminosCondiciones }))
)
const LibroReclamaciones = lazy(() =>
  import('./pages/LibroReclamaciones').then((m) => ({ default: m.LibroReclamaciones }))
)
const NotFound = lazy(() =>
  import('./pages/NotFound').then((m) => ({ default: m.NotFound }))
)

function RouteFallback({ label = 'Cargando...', theme = 'night' }) {
  const isLight = theme === 'light'
  return (
    <div
      className={`min-h-[60vh] flex items-center justify-center text-sm ${
        isLight
          ? 'bg-capitana-surface text-on-surface-variant'
          : 'bg-night-bg text-night-muted'
      }`}
    >
      {label}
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
            <Route
              path="/politica-de-privacidad"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <PoliticaPrivacidad />
                </Suspense>
              }
            />
            <Route
              path="/terminos-y-condiciones"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <TerminosCondiciones />
                </Suspense>
              }
            />
            <Route
              path="/libro-de-reclamaciones"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <LibroReclamaciones />
                </Suspense>
              }
            />
            <Route
              path="*"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <NotFound />
                </Suspense>
              }
            />
          </Route>

          <Route
            path="/admin/login"
            element={
              <Suspense fallback={<RouteFallback label="Cargando panel..." theme="light" />}>
                <AdminLogin />
              </Suspense>
            }
          />
          <Route
            path="/admin"
            element={
              <Suspense fallback={<RouteFallback label="Cargando panel..." theme="light" />}>
                <AdminDashboard />
              </Suspense>
            }
          />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
