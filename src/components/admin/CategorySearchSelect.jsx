import { Check, ChevronDown, CornerDownRight, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

function normalizeText(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function CategorySearchSelect({
  value,
  onChange,
  parentCategories,
  childrenByParentId,
  emptyOptionLabel = 'Sin categoría',
  emptyOptionValue = '',
  parentWithChildrenSuffix = '(General)',
  placeholder = 'Buscar categoría...',
  ariaLabel = 'Seleccionar categoría',
  rounded = 'xl', // 'xl' | 'full'
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const containerRef = useRef(null)
  const inputRef = useRef(null)

  // Flatten category tree into searchable options
  const allOptions = useMemo(() => {
    const list = [
      {
        value: emptyOptionValue,
        label: emptyOptionLabel,
        displayLabel: emptyOptionLabel,
        parentName: null,
        isChild: false,
        searchText: normalizeText(emptyOptionLabel),
      },
    ]

    for (const parent of parentCategories) {
      const subs = childrenByParentId.get(parent.id) || []
      const parentLabel =
        subs.length > 0 && parentWithChildrenSuffix
          ? `${parent.name} ${parentWithChildrenSuffix}`
          : parent.name

      list.push({
        value: parent.id,
        label: parentLabel,
        displayLabel: parent.name,
        parentName: null,
        isChild: false,
        searchText: normalizeText(`${parent.name} ${parentLabel}`),
      })

      for (const sub of subs) {
        list.push({
          value: sub.id,
          label: sub.name,
          displayLabel: `${parent.name} › ${sub.name}`,
          parentName: parent.name,
          isChild: true,
          searchText: normalizeText(`${sub.name} ${parent.name}`),
        })
      }
    }

    return list
  }, [parentCategories, childrenByParentId, emptyOptionLabel, emptyOptionValue, parentWithChildrenSuffix])

  const filteredOptions = useMemo(() => {
    const q = normalizeText(query)
    if (!q) return allOptions
    return allOptions.filter((opt) => opt.searchText.includes(q))
  }, [allOptions, query])

  const selectedOption = useMemo(
    () => allOptions.find((opt) => opt.value === value) || allOptions[0],
    [allOptions, value]
  )

  // Focus search input when opening
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(timer)
  }, [open])

  // Close on click outside or Escape (without closing parent modals)
  useEffect(() => {
    if (!open) return
    function handleMouseDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleWindowKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('keydown', handleWindowKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('keydown', handleWindowKeyDown, true)
    }
  }, [open])

  const safeActiveIndex = activeIndex < filteredOptions.length ? activeIndex : 0

  function toggleOpen() {
    setOpen((prev) => {
      if (!prev) {
        setQuery('')
        setActiveIndex(0)
      }
      return !prev
    })
  }

  function selectOption(opt) {
    onChange(opt.value)
    setOpen(false)
  }

  function handleInputKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex(
        filteredOptions.length === 0 ? 0 : (safeActiveIndex + 1) % filteredOptions.length
      )
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(
        filteredOptions.length === 0
          ? 0
          : (safeActiveIndex - 1 + filteredOptions.length) % filteredOptions.length
      )
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const target = filteredOptions[safeActiveIndex] || filteredOptions[0]
      if (target) selectOption(target)
    }
  }

  const triggerRadius = rounded === 'full' ? 'rounded-full' : 'rounded-xl'

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        className={`w-full min-h-11 ${triggerRadius} border bg-white px-3.5 py-2 text-left text-base sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          open
            ? 'border-capitana-purple ring-2 ring-capitana-purple/15'
            : 'border-outline-variant hover:border-capitana-purple/60'
        }`}
      >
        <span
          className={`truncate font-medium ${
            selectedOption?.value === emptyOptionValue
              ? 'text-on-surface-variant'
              : 'text-capitana-navy'
          }`}
        >
          {selectedOption?.displayLabel || emptyOptionLabel}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-on-surface-variant shrink-0 transition-transform ${
            open ? 'rotate-180 text-capitana-purple' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl bg-white border border-outline-variant shadow-xl overflow-hidden animate-sheet-up">
          {/* Search Input */}
          <div className="p-2 border-b border-outline-variant/70 bg-surface-low/60">
            <div className="flex items-center gap-2 rounded-xl bg-white border border-outline-variant px-3 py-1.5 focus-within:border-capitana-purple">
              <Search className="w-4 h-4 text-capitana-purple shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={placeholder}
                className="w-full min-h-9 bg-transparent text-base lg:text-sm text-capitana-navy focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    inputRef.current?.focus()
                  }}
                  aria-label="Limpiar búsqueda de categoría"
                  className="p-0.5 text-on-surface-variant hover:text-capitana-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-outline-variant/20"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-5 text-center text-xs text-on-surface-variant">
                No se encontró ninguna categoría con “{query}”.
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value
                const isActive = idx === safeActiveIndex
                return (
                  <li key={`${opt.value || 'empty'}-${idx}`} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectOption(opt)}
                      className={`w-full min-h-11 px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-capitana-lilac/70 text-capitana-purple font-bold'
                          : isActive
                            ? 'bg-surface-low text-capitana-navy'
                            : 'text-capitana-navy hover:bg-surface-low'
                      }`}
                    >
                      <span
                        className={`flex items-center gap-1.5 min-w-0 ${
                          opt.isChild && !query ? 'pl-4' : ''
                        }`}
                      >
                        {opt.isChild && (
                          <CornerDownRight className="w-3.5 h-3.5 text-capitana-purple/70 shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                        {opt.isChild && query && opt.parentName && (
                          <span className="text-[11px] text-on-surface-variant shrink-0">
                            en {opt.parentName}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-capitana-purple shrink-0" />}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
