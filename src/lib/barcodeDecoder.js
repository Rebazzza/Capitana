// Barcode decoding engine:
// 1) Native BarcodeDetector (Android Chrome / ML Kit) when it supports retail formats.
// 2) Fallback: ZXing-C++ compiled to WASM (iOS Safari, desktop Firefox, etc.), self-hosted
//    so it works with the site's Content-Security-Policy (no external CDN).

const WANTED_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'itf',
  'codabar',
  'qr_code',
]

// Formats with built-in checksum: safe to accept on the first read
export const CHECKSUM_FORMATS = new Set(['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code'])

let detectorPromise = null

async function createNativeDetector() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats()
    const formats = WANTED_FORMATS.filter((f) => supported.includes(f))
    if (!formats.includes('ean_13')) return null
    return { detector: new window.BarcodeDetector({ formats }), engine: 'nativo' }
  } catch {
    return null
  }
}

async function createZxingDetector() {
  const [{ BarcodeDetector, prepareZXingModule }, wasmModule] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  const wasmUrl = wasmModule.default
  await prepareZXingModule({
    overrides: {
      locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
    fireImmediately: true,
  })
  return { detector: new BarcodeDetector({ formats: WANTED_FORMATS }), engine: 'zxing' }
}

export function getBarcodeDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => (await createNativeDetector()) || createZxingDetector())().catch(
      (err) => {
        detectorPromise = null
        throw err
      }
    )
  }
  return detectorPromise
}

export async function detectBarcodes(source) {
  const { detector } = await getBarcodeDetector()
  const results = await detector.detect(source)
  return (results || [])
    .map((r) => ({ value: String(r.rawValue || '').trim(), format: r.format }))
    .filter((r) => r.value)
}

// Decode a still photo (fallback "Desde foto"), downscaled to keep it fast on phones
export async function detectBarcodeFromFile(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const maxSide = 2000
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const results = await detectBarcodes(canvas)
    return results[0] || null
  } finally {
    bitmap.close?.()
  }
}
