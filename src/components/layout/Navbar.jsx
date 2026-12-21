import { ChevronDown, Menu, Search, ShoppingBag, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import gorraLogo from '../../assets/GorraTransparente.png'
import { COLLECTION_TAGS, STORE_INFO } from '../../config/storeInfo'
import { buildCategoryTree, fetchCategories } from '../../lib/catalogService'
import { useCartStore } from '../../store/useCartStore'

const SHORTCUT_LINKS = [
  { label: 'Con Licencia', to: '/catalogo?coleccion=licencia' },
  { label: 'Para Regalar', to: '/catalogo?coleccion=regalo' },
  { label: 'Para Él', to: '/catalogo?genero=hombre' },
]

export function Navbar() {
  const [categories, setCategories] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [megaMenuOpen, setMegaMenuOpen] = useState(false)
  const [expandedMobileParent, setExpandedMobileParent] = useState(null)
  const megaMenuRef = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()

  const toggleDrawer = useCartStore((state) => state.toggleDrawer)
  const bagPulseAt = useCartStore((state) => state.bagPulseAt)
  const totalItems = useCartStore((state) =>
    state.items.reduce((sum, item) => sum + item.quantity, 0)
  )
  const [dismissedPulseAt, setDismissedPulseAt] = useState(0)
  const bagHighlighted = bagPulseAt > 0 && bagPulseAt !== dismissedPulseAt

  useEffect(() => {
    let mounted = true
    fetchCategories().then((cats) => {
      if (mounted) setCategories(cats)
    })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!bagPulseAt) return
    const timer = setTimeout(() => {
      setDismissedPulseAt(bagPulseAt)
    }, 1600)
    return () => clearTimeout(timer)
  }, [bagPulseAt])

  useEffect(() => {
    function handleOutsideClick(e) {
      if (megaMenuRef.current && !megaMenuRef.current.contains(e.target)) {
        setMegaMenuOpen(false)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setMegaMenuOpen(false)
        setSearchOpen(false)
        setMobileMenuOpen(false)
      }
    }
    if (megaMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick)
    }
    if (megaMenuOpen || searchOpen || mobileMenuOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [megaMenuOpen, searchOpen, mobileMenuOpen])

  const { parents, childrenByParentId } = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  )

  function handleSearchSubmit(e) {
    e.preventDefault()
    const q = searchTerm.trim()
    navigate(q ? `/catalogo?q=${encodeURIComponent(q)}` : '/catalogo')
    setMobileMenuOpen(false)
    setSearchOpen(false)
  }

  function isLinkActive(to) {
    const current = `${location.pathname}${location.search}`
    if (to === '/') return location.pathname === '/'
    if (to === '/catalogo') return location.pathname === '/catalogo' && !location.search
    return current === to
  }

  return (
    <header className="sticky top-0 z-40 bg-capitana-surface/95 backdrop-blur border-b border-outline-variant">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4 relative">
        {/* Left: Brand Logo + Name */}
        <Link
          to="/"
          className="flex items-center gap-2.5 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-capitana-purple rounded-xl"
        >
          <div className="w-10 h-10 rounded-full bg-capitana-lilac border border-outline-variant flex items-center justify-center overflow-hidden p-1 group-hover:border-capitana-purple transition-colors">
            <img
              src={gorraLogo}
              alt={STORE_INFO.brandName}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-base sm:text-lg font-extrabold text-capitana-navy tracking-tight leading-none">
              CAPITANA
            </span>
            <span className="font-display text-[10px] font-bold text-capitana-purple uppercase tracking-widest mt-0.5">
              Accesorios y Regalos
            </span>
          </div>
        </Link>

        {/* Center: Unified Navigation Links + Mega-Menu Trigger */}
        <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-5 xl:gap-6">
          <Link
            to="/"
            className={`font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
              isLinkActive('/')
                ? 'text-capitana-purple underline underline-offset-4'
                : 'text-capitana-navy hover:text-capitana-purple'
            }`}
          >
            Inicio
          </Link>

          <div
            ref={megaMenuRef}
            className="relative"
            onMouseEnter={() => setMegaMenuOpen(true)}
            onMouseLeave={() => setMegaMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setMegaMenuOpen((v) => !v)}
              aria-expanded={megaMenuOpen}
              className={`inline-flex items-center gap-1 font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer py-1 ${
                location.pathname === '/catalogo' || megaMenuOpen
                  ? 'text-capitana-purple'
                  : 'text-capitana-navy hover:text-capitana-purple'
              }`}
            >
              <span>Catálogo</span>
              <ChevronDown
                aria-hidden="true"
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  megaMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Mega-Menu Dropdown Panel */}
            {megaMenuOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 w-[720px] xl:w-[820px] z-50">
                <div className="rounded-3xl bg-white border border-outline-variant shadow-xl p-6">
                  <div className="flex items-center justify-between pb-3 mb-4 border-b border-outline-variant/70">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-capitana-purple" />
                      <span className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy">
                        Explora por Departamento
                      </span>
                    </div>
                    <Link
                      to="/catalogo"
                      onClick={() => setMegaMenuOpen(false)}
                      className="font-display text-[11px] font-bold uppercase tracking-wider text-capitana-purple hover:underline"
                    >
                      Ver todo el catálogo →
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-x-6 gap-y-5">
                    {parents.map((parent) => {
                      const children = childrenByParentId.get(parent.id) || []
                      return (
                        <div key={parent.id} className="flex flex-col gap-1.5">
                          <Link
                            to={`/catalogo?categoria=${parent.slug}`}
                            onClick={() => setMegaMenuOpen(false)}
                            className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-purple hover:text-capitana-navy transition-colors"
                          >
                            {parent.name}
                          </Link>
                          {children.length > 0 && (
                            <ul className="flex flex-col gap-1">
                              {children.map((sub) => (
                                <li key={sub.id}>
                                  <Link
                                    to={`/catalogo?categoria=${sub.slug}`}
                                    onClick={() => setMegaMenuOpen(false)}
                                    className="text-xs text-on-surface-variant hover:text-capitana-purple transition-colors"
                                  >
                                    {sub.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  <div className="mt-5 pt-4 border-t border-outline-variant/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                        Colecciones:
                      </span>
                      {COLLECTION_TAGS.map((tag) => (
                        <Link
                          key={tag.slug}
                          to={`/catalogo?coleccion=${tag.slug}`}
                          onClick={() => setMegaMenuOpen(false)}
                          className="rounded-full bg-capitana-lilac/70 hover:bg-capitana-purple hover:text-white text-capitana-navy px-3 py-1 font-display text-[11px] font-bold transition-colors"
                        >
                          {tag.label}
                        </Link>
                      ))}
                    </div>
                    <Link
                      to="/catalogo?genero=hombre"
                      onClick={() => setMegaMenuOpen(false)}
                      className="rounded-full bg-capitana-navy text-white hover:bg-capitana-purple px-3.5 py-1 font-display text-[11px] font-bold uppercase tracking-wider transition-colors"
                    >
                      Detalles Para Él
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          {SHORTCUT_LINKS.map((link) => {
            const active = isLinkActive(link.to)
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
                  active
                    ? 'text-capitana-purple underline underline-offset-4'
                    : 'text-capitana-navy hover:text-capitana-purple'
                }`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        {/* Right: Search + Pill Bag Button + Mobile Menu */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center">
            {searchOpen ? (
              <form
                role="search"
                onSubmit={handleSearchSubmit}
                className="flex items-center w-52 rounded-full bg-white border border-capitana-purple px-3 py-1.5 shadow-xs"
              >
                <input
                  type="search"
                  autoFocus
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Buscar productos"
                  placeholder="Buscar productos..."
                  className="w-full bg-transparent border-none p-0 text-xs text-capitana-navy placeholder:text-on-surface-variant focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Buscar"
                  className="text-capitana-purple hover:text-secondary-purple pl-1.5 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Cerrar búsqueda"
                  className="text-on-surface-variant hover:text-capitana-navy pl-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Abrir buscador"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac hover:border-capitana-purple transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleDrawer}
            aria-label={`Abrir bolsa de compras (${totalItems} ${totalItems === 1 ? 'producto' : 'productos'})`}
            className={`relative inline-flex items-center gap-2 rounded-full border px-3.5 py-2 transition-all duration-300 cursor-pointer ${
              bagHighlighted
                ? 'bg-capitana-purple border-capitana-purple text-white ring-4 ring-capitana-orchid/40 shadow-lg scale-105'
                : 'bg-capitana-lilac border-outline-variant text-capitana-navy hover:bg-surface-high'
            }`}
          >
            <ShoppingBag
              key={bagPulseAt}
              aria-hidden="true"
              className={`w-4 h-4 transition-colors ${
                bagHighlighted
                  ? 'text-white animate-bag-pop'
                  : 'text-capitana-purple'
              }`}
            />
            <span className="hidden sm:inline font-display text-[11px] font-bold uppercase tracking-wider">
              Bolsa
            </span>
            <span
              aria-hidden="true"
              className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full font-display text-[11px] font-bold tabular-nums transition-colors ${
                bagHighlighted
                  ? 'bg-white text-capitana-purple'
                  : 'bg-capitana-purple text-white'
              }`}
            >
              {totalItems}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown with 2-level Accordion */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-outline-variant bg-capitana-surface px-4 py-4 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
          <form
            role="search"
            onSubmit={handleSearchSubmit}
            className="flex items-center rounded-full bg-white border border-outline-variant px-4 py-2 focus-within:border-capitana-purple"
          >
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Buscar productos"
              placeholder="Buscar maquillaje, termos, carteras..."
              className="w-full bg-transparent text-base sm:text-sm text-capitana-navy placeholder:text-on-surface-variant focus:outline-none"
            />
            <button type="submit" aria-label="Buscar" className="text-capitana-purple pl-2">
              <Search className="w-4 h-4" />
            </button>
          </form>

          <nav className="flex flex-col">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy hover:text-capitana-purple py-2.5 border-b border-outline-variant/50"
            >
              Inicio
            </Link>
            <Link
              to="/catalogo"
              onClick={() => setMobileMenuOpen(false)}
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-purple py-2.5 border-b border-outline-variant/50"
            >
              Ver todo el Catálogo
            </Link>

            {parents.map((parent) => {
              const children = childrenByParentId.get(parent.id) || []
              const isExpanded = expandedMobileParent === parent.id
              return (
                <div key={parent.id} className="border-b border-outline-variant/50">
                  <div className="flex items-center justify-between py-2.5">
                    <Link
                      to={`/catalogo?categoria=${parent.slug}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy hover:text-capitana-purple flex-1"
                    >
                      {parent.name}
                    </Link>
                    {children.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMobileParent(isExpanded ? null : parent.id)
                        }
                        aria-label={`Desplegar ${parent.name}`}
                        aria-expanded={isExpanded}
                        className="w-9 h-9 inline-flex items-center justify-center rounded-full text-capitana-purple hover:bg-capitana-lilac cursor-pointer"
                      >
                        <ChevronDown
                          aria-hidden="true"
                          className={`w-4 h-4 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {isExpanded && children.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-3 pl-1">
                      {children.map((sub) => (
                        <Link
                          key={sub.id}
                          to={`/catalogo?categoria=${sub.slug}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className="rounded-full bg-white border border-outline-variant px-3 py-1 text-xs font-medium text-capitana-navy hover:border-capitana-purple hover:text-capitana-purple"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}

            <Link
              to="/catalogo?coleccion=licencia"
              onClick={() => setMobileMenuOpen(false)}
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy hover:text-capitana-purple py-2.5 border-b border-outline-variant/50"
            >
              Con Licencia
            </Link>
            <Link
              to="/catalogo?genero=hombre"
              onClick={() => setMobileMenuOpen(false)}
              className="font-display text-xs font-bold uppercase tracking-wider text-capitana-navy hover:text-capitana-purple py-2.5 border-b border-outline-variant/50"
            >
              Detalles Para Él
            </Link>
          </nav>

          <div className="flex flex-wrap gap-2 pt-1">
            {COLLECTION_TAGS.map((tag) => (
              <Link
                key={tag.slug}
                to={`/catalogo?coleccion=${tag.slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full bg-capitana-lilac px-3 py-1 font-display text-[11px] font-bold text-capitana-purple"
              >
                {tag.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}
