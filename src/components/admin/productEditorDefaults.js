const LAST_DEFAULTS_KEY = 'capitana_admin_last_product_defaults'

export function saveLastProductDefaults({ category_id, gender }) {
  try {
    localStorage.setItem(
      LAST_DEFAULTS_KEY,
      JSON.stringify({ category_id: category_id || '', gender: gender || 'mujer' })
    )
  } catch {
    // Ignore storage errors in private mode
  }
}

export function loadLastProductDefaults() {
  try {
    const raw = localStorage.getItem(LAST_DEFAULTS_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}
