import {
  AlertCircle,
  ChevronDown,
  Flashlight,
  ImageUp,
  Loader2,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CHECKSUM_FORMATS,
  detectBarcodeFromFile,
  detectBarcodes,
  getBarcodeDetector,
} from '../../lib/barcodeDecoder'

// Why zoom 2x by default: phone main lenses can't focus closer than ~15-20 cm and browsers
// never auto-switch to the macro lens like the native Camera app does. With 2x zoom the
// barcode looks big while the phone stays at 20-30 cm, where the lens CAN focus sharply.
const DEFAULT_ZOOM = 2
const ZOOM_PRESETS = [1, 2, 3]
const MAX_DIGITAL_ZOOM = 3
const DECODE_INTERVAL_MS = 220
const MAX_DECODE_WIDTH = 800
const CAMERA_PREF_KEY = 'capitana_barcode_camera_v3'
const ZOOM_PREF_KEY = 'capitana_barcode_zoom_v1'

function readPref(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writePref(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, String(value))
  } catch {
    // Ignore storage errors (private mode)
  }
}

function isFrontLabel(label = '') {
  return /front|user|frontal|selfie|facetime/i.test(label)
}

// Higher score = better lens for close barcode scanning (main 1x rear sensor with autofocus)
function scoreLens(label = '') {
  const l = label.toLowerCase()
  if (!l) return 0
  if (isFrontLabel(l)) return -1000
  let score = 0
  if (/back|rear|environment|trasera/.test(l)) score += 20
  // Ultra-wide (0.5x), cheap macro, telephoto and depth sensors are usually fixed-focus or unsuitable
  if (/ultra|0\.5|0,5|macro|tele|depth|bokeh|mono|aux/.test(l)) score -= 100
  // iOS virtual multi-lens devices start at the ultra-wide field of view
  if (/dual wide|triple|dual camera/.test(l)) score -= 30
  // iOS main wide lens / Android main sensor
  if (/^back camera$|^cámara trasera$|^camara trasera$/.test(l.trim())) score += 60
  if (/camera2 0\b|camera 0\b/.test(l)) score += 60
  if (/main|principal|standard/.test(l)) score += 40
  return score
}

function friendlyCameraError(err) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return 'La cámara en vivo solo funciona en HTTPS (tu web en Vercel) o en localhost. Usa "Desde foto" mientras tanto.'
  }
  const name = String(err?.name || err?.message || err || '').toLowerCase()
  if (name.includes('notallowed') || name.includes('permission')) {
    return 'Permiso de cámara denegado. Toca el candado junto a la dirección web, permite la cámara y pulsa Reintentar.'
  }
  if (name.includes('notfound') || name.includes('overconstrained')) {
    return 'No se encontró una cámara disponible. Usa "Desde foto" o una pistola lectora.'
  }
  if (name.includes('notreadable') || name.includes('trackstart')) {
    return 'La cámara está siendo usada por otra app. Ciérrala y pulsa Reintentar.'
  }
  return 'No se pudo iniciar la cámara. Pulsa Reintentar o usa "Desde foto".'
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.13)
    osc.onended = () => ctx.close().catch(() => {})
  } catch {
    // Audio feedback is optional
  }
}

function stopStream(stream) {
  stream?.getTracks?.().forEach((t) => {
    try {
      t.stop()
    } catch {
      // ignore
    }
  })
}

export function BarcodeScannerModal(props) {
  if (!props.open) return null
  return <BarcodeScannerDialog {...props} />
}

function BarcodeScannerDialog({
  title = 'Escanear código de barras',
  subtitle = 'Aleja el celular a 20–30 cm hasta que se vea nítido.',
  onDetected,
  onClose,
}) {
  const [status, setStatus] = useState('starting') // 'starting' | 'scanning' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [requestedDeviceId, setRequestedDeviceId] = useState(() => readPref(CAMERA_PREF_KEY))
  const [retryToken, setRetryToken] = useState(0)
  const [lenses, setLenses] = useState([])
  const [activeDeviceId, setActiveDeviceId] = useState(null)
  const [zoom, setZoom] = useState({ mode: 'digital', value: 1, min: 1, max: MAX_DIGITAL_ZOOM })
  const [torch, setTorch] = useState({ supported: false, on: false })
  const [info, setInfo] = useState(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [focusPulse, setFocusPulse] = useState(false)

  const videoRef = useRef(null)
  const trackRef = useRef(null)
  const zoomRef = useRef(zoom)
  const doneRef = useRef(false)
  const autoPickedRef = useRef(Boolean(readPref(CAMERA_PREF_KEY)))
  const onDetectedRef = useRef(onDetected)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  const finish = useCallback((value) => {
    if (doneRef.current) return
    doneRef.current = true
    if (navigator.vibrate) navigator.vibrate(70)
    playBeep()
    onDetectedRef.current?.(value)
  }, [])

  // Escape closes only the scanner (capture phase so the product editor doesn't also close)
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [])

  // Camera lifecycle: open stream, pick main lens, configure focus/zoom/torch, run decode loop
  useEffect(() => {
    const videoEl = videoRef.current
    let cancelled = false
    let stream = null
    let loopTimer = null
    doneRef.current = false

    async function openStream(deviceId) {
      const video = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
      }
      return navigator.mediaDevices.getUserMedia({ audio: false, video })
    }

    async function configureTrack(track) {
      const caps = track.getCapabilities?.() || {}
      const settings = track.getSettings?.() || {}
      const advanced = []

      if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        advanced.push({ focusMode: 'continuous' })
      }
      if (caps.pointsOfInterest !== undefined) {
        advanced.push({ pointsOfInterest: [{ x: 0.5, y: 0.5 }] })
      }

      const savedZoom = Number(readPref(ZOOM_PREF_KEY)) || DEFAULT_ZOOM
      let nextZoom
      const hasHwZoom =
        caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > (caps.zoom.min ?? 1)

      if (hasHwZoom) {
        const min = Math.max(1, caps.zoom.min ?? 1)
        const max = caps.zoom.max
        const value = Math.min(Math.max(savedZoom, min), max)
        advanced.push({ zoom: value })
        nextZoom = { mode: 'hardware', value, min, max }
      } else {
        const value = Math.min(Math.max(savedZoom, 1), MAX_DIGITAL_ZOOM)
        nextZoom = { mode: 'digital', value, min: 1, max: MAX_DIGITAL_ZOOM }
      }

      for (const constraint of advanced) {
        // Apply one by one: some devices reject the whole set if a single key fails
        await track.applyConstraints({ advanced: [constraint] }).catch(() => {})
      }

      if (hasHwZoom) {
        const applied = track.getSettings?.().zoom
        if (typeof applied === 'number') nextZoom.value = Number(applied.toFixed(1))
      }

      return {
        zoom: nextZoom,
        torchSupported: Boolean(caps.torch),
        info: {
          label: track.label || 'Cámara',
          resolution: `${settings.width || '?'}×${settings.height || '?'}`,
          autofocus: Array.isArray(caps.focusMode)
            ? caps.focusMode.includes('continuous')
              ? 'continuo'
              : caps.focusMode.join(', ') || 'no'
            : 'no informado por el navegador',
          zoomRange: hasHwZoom ? `${caps.zoom.min}–${caps.zoom.max}` : 'digital',
        },
      }
    }

    function startDecodeLoop() {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      let lastValue = ''
      let lastCount = 0

      async function tick() {
        if (cancelled || doneRef.current) return
        const video = videoRef.current
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          const vw = video.videoWidth
          const vh = video.videoHeight
          const dz = zoomRef.current.mode === 'digital' ? zoomRef.current.value : 1
          // Decode the centre of the frame at native resolution (no downscaling to screen pixels)
          const cropW = Math.round((vw / dz) * 0.95)
          const cropH = Math.round(Math.min(vh / dz, cropW * 0.75))
          const sx = Math.round((vw - cropW) / 2)
          const sy = Math.round((vh - cropH) / 2)
          const scale = Math.min(1, MAX_DECODE_WIDTH / cropW)
          canvas.width = Math.round(cropW * scale)
          canvas.height = Math.round(cropH * scale)
          ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height)

          try {
            const results = await detectBarcodes(canvas)
            const hit = results[0]
            if (hit && !cancelled) {
              if (CHECKSUM_FORMATS.has(hit.format)) {
                finish(hit.value)
                return
              }
              // Formats without a mandatory checksum need two identical reads in a row
              lastCount = hit.value === lastValue ? lastCount + 1 : 1
              lastValue = hit.value
              if (lastCount >= 2) {
                finish(hit.value)
                return
              }
            }
          } catch {
            // Ignore single-frame decode errors
          }
        }
        loopTimer = setTimeout(tick, DECODE_INTERVAL_MS)
      }

      tick()
    }

    const startTimer = setTimeout(async () => {
      if (cancelled) return

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setErrorMsg(friendlyCameraError(null))
        return
      }

      // Pre-warm the decoder in parallel with the camera permission prompt
      getBarcodeDetector().catch(() => {})

      try {
        try {
          stream = await openStream(requestedDeviceId)
        } catch (err) {
          const name = String(err?.name || '').toLowerCase()
          if (!requestedDeviceId || name.includes('notallowed')) throw err
          // Saved lens no longer exists (IDs can change): fall back to the default rear camera
          writePref(CAMERA_PREF_KEY, null)
          stream = await openStream(null)
        }

        if (cancelled) {
          stopStream(stream)
          return
        }

        const track = stream.getVideoTracks()[0]
        const currentId = track.getSettings?.().deviceId || null

        // Labels are only available after permission: list rear lenses and auto-pick the main one
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === 'videoinput'
        )
        if (cancelled) {
          stopStream(stream)
          return
        }
        const rear = devices.filter((d) => !isFrontLabel(d.label))
        const pool = (rear.length > 0 ? rear : devices).sort(
          (a, b) => scoreLens(b.label) - scoreLens(a.label)
        )
        setLenses(pool.map((d) => ({ id: d.deviceId, label: d.label })))

        if (!autoPickedRef.current && !requestedDeviceId) {
          autoPickedRef.current = true
          const best = pool[0]
          const activeCaps = track.getCapabilities?.() || {}
          const activeHasAutofocus =
            Array.isArray(activeCaps.focusMode) && activeCaps.focusMode.includes('continuous')
          if (
            best?.deviceId &&
            best.deviceId !== currentId &&
            (scoreLens(best.label) > scoreLens(track.label) || !activeHasAutofocus)
          ) {
            // Save so future opens go straight to the main lens without double-starting
            writePref(CAMERA_PREF_KEY, best.deviceId)
            stopStream(stream)
            stream = null
            setRequestedDeviceId(best.deviceId)
            return
          }
        }

        setActiveDeviceId(currentId)

        if (videoEl) {
          videoEl.srcObject = stream
          await videoEl.play().catch(() => {})
        }
        trackRef.current = track

        // Show the live camera immediately without waiting for zoom/focus constraints or WASM
        if (cancelled) return
        setStatus('scanning')

        configureTrack(track)
          .then((configured) => {
            if (cancelled) return
            setZoom(configured.zoom)
            zoomRef.current = configured.zoom
            setTorch({ supported: configured.torchSupported, on: false })
            setInfo(configured.info)
          })
          .catch(() => {})

        getBarcodeDetector()
          .then(() => {
            if (!cancelled) startDecodeLoop()
          })
          .catch(() => {})
      } catch (err) {
        if (cancelled) return
        stopStream(stream)
        stream = null
        setStatus('error')
        setErrorMsg(friendlyCameraError(err))
      }
    }, 10)

    return () => {
      cancelled = true
      clearTimeout(startTimer)
      clearTimeout(loopTimer)
      trackRef.current = null
      if (videoEl) videoEl.srcObject = null
      stopStream(stream)
    }
  }, [requestedDeviceId, retryToken, finish])

  async function changeZoom(value) {
    writePref(ZOOM_PREF_KEY, value)
    const track = trackRef.current
    if (zoom.mode === 'hardware' && track) {
      try {
        await track.applyConstraints({ advanced: [{ zoom: value }] })
        setZoom((z) => ({ ...z, value }))
      } catch {
        // ignore
      }
      return
    }
    setZoom((z) => ({ ...z, value }))
  }

  async function toggleTorch() {
    const track = trackRef.current
    if (!track || !torch.supported) return
    const next = !torch.on
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] })
      setTorch({ supported: true, on: next })
    } catch {
      // ignore
    }
  }

  async function refocusAt(e) {
    const track = trackRef.current
    if (!track || status !== 'scanning') return
    const caps = track.getCapabilities?.() || {}
    setFocusPulse(true)
    setTimeout(() => setFocusPulse(false), 600)
    const rect = e.currentTarget.getBoundingClientRect()
    const point = {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    }
    if (caps.pointsOfInterest !== undefined) {
      await track.applyConstraints({ advanced: [{ pointsOfInterest: [point] }] }).catch(() => {})
    }
    if (Array.isArray(caps.focusMode)) {
      if (caps.focusMode.includes('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {})
      }
      if (caps.focusMode.includes('continuous')) {
        setTimeout(() => {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
        }, 700)
      }
    }
  }

  function switchLens() {
    if (lenses.length <= 1) return
    const idx = lenses.findIndex((l) => l.id === activeDeviceId)
    const next = lenses[(idx + 1) % lenses.length]
    if (!next?.id) return
    writePref(CAMERA_PREF_KEY, next.id)
    autoPickedRef.current = true
    setStatus('starting')
    setTorch({ supported: false, on: false })
    setRequestedDeviceId(next.id)
  }

  function retry() {
    setStatus('starting')
    setErrorMsg('')
    setRetryToken((t) => t + 1)
  }

  async function handlePhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setPhotoError('')
    try {
      const hit = await detectBarcodeFromFile(file)
      if (hit?.value) finish(hit.value)
      else setPhotoError('No se encontró un código en la foto. Tómala a ~20 cm, nítida y con buena luz.')
    } catch {
      setPhotoError('No se pudo leer la foto. Intenta de nuevo con más luz.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const presets = ZOOM_PRESETS.filter((z) => z >= zoom.min && z <= zoom.max)
  const activeLensIdx = lenses.findIndex((l) => l.id === activeDeviceId)
  const digitalScale = zoom.mode === 'digital' ? zoom.value : 1

  const photoButton = (
    <label className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer">
      {photoBusy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-capitana-purple" />
      ) : (
        <ImageUp className="w-3.5 h-3.5 text-capitana-purple" />
      )}
      <span>{photoBusy ? 'Leyendo...' : 'Desde foto'}</span>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        disabled={photoBusy}
        onChange={handlePhoto}
      />
    </label>
  )

  return (
    <div
      className="fixed inset-0 z-[70] bg-capitana-navy/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col animate-sheet-up">
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-extrabold text-capitana-navy leading-tight truncate">
                {title}
              </h3>
              <p className="text-xs text-on-surface-variant">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar escáner"
            className="w-9 h-9 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-capitana-navy hover:bg-capitana-lilac active:scale-95 shrink-0 cursor-pointer transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          <div
            onClick={refocusAt}
            className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-capitana-navy border border-outline-variant select-none"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-200"
              style={{ transform: `scale(${digitalScale})` }}
            />

            {status === 'scanning' && (
              <>
                {/* Scan guide: dims everything outside the target area */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[82%] h-[42%] rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(15,17,46,0.45)]">
                  <div className="absolute left-3 right-3 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80 rounded-full" />
                </div>

                {activeLensIdx >= 0 && lenses.length > 1 && (
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-capitana-navy/75 text-white px-2.5 py-1 text-[11px] font-bold border border-white/15">
                    Lente {activeLensIdx + 1}/{lenses.length}
                  </span>
                )}

                {torch.supported && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleTorch()
                    }}
                    aria-label={torch.on ? 'Apagar linterna' : 'Encender linterna'}
                    className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center border active:scale-95 cursor-pointer transition-all ${
                      torch.on
                        ? 'bg-amber-400 text-capitana-navy border-amber-300'
                        : 'bg-capitana-navy/75 text-white border-white/15'
                    }`}
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}

                {focusPulse && (
                  <span className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-capitana-navy/80 text-white px-3 py-1 text-[11px] font-bold">
                    Enfocando...
                  </span>
                )}

                {presets.length > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-capitana-navy/80 p-1 border border-white/15"
                  >
                    {presets.map((z) => {
                      const active = Math.abs(zoom.value - z) < 0.25
                      return (
                        <button
                          key={z}
                          type="button"
                          onClick={() => changeZoom(z)}
                          className={`min-w-10 h-7 rounded-full px-2 text-[11px] font-bold tabular-nums cursor-pointer transition-all ${
                            active ? 'bg-white text-capitana-navy' : 'text-white/90 hover:bg-white/15'
                          }`}
                        >
                          {z}x
                        </button>
                      )
                    })}
                  </div>
                )}
              </>
            )}

            {status === 'starting' && (
              <div className="absolute inset-0 bg-capitana-navy/90 text-white flex flex-col items-center justify-center gap-2.5 p-6 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-capitana-lilac" />
                <span className="text-xs font-bold">Preparando cámara...</span>
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 bg-surface-low flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="w-11 h-11 rounded-full bg-red-100 text-error flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-xs sm:text-sm font-medium text-capitana-navy max-w-xs">{errorMsg}</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    retry()
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>
            )}
          </div>

          {photoError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-error">
              {photoError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] text-on-surface-variant">
              ¿Borroso? Aléjate un poco o toca la imagen.
            </span>
            <div className="flex items-center gap-2">
              {lenses.length > 1 && status === 'scanning' && (
                <button
                  type="button"
                  onClick={switchLens}
                  className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-capitana-lilac/70 border border-capitana-purple/25 px-3 py-1.5 text-xs font-bold text-capitana-purple hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                  <span>Lente</span>
                </button>
              )}
              {photoButton}
            </div>
          </div>

          {info && (
            <details className="group rounded-xl bg-surface-low/70 border border-outline-variant/70 px-3 py-2 text-[11px] text-on-surface-variant">
              <summary className="flex items-center justify-between cursor-pointer list-none font-bold text-capitana-navy">
                <span>Detalles de cámara</span>
                <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt>Lente</dt>
                <dd className="truncate text-capitana-navy">{info.label}</dd>
                <dt>Resolución</dt>
                <dd className="text-capitana-navy">{info.resolution}</dd>
                <dt>Autoenfoque</dt>
                <dd className="text-capitana-navy">{info.autofocus}</dd>
                <dt>Zoom</dt>
                <dd className="text-capitana-navy">
                  {zoom.value}x ({zoom.mode === 'hardware' ? `óptico/sensor ${info.zoomRange}` : 'digital'})
                </dd>
              </dl>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}
