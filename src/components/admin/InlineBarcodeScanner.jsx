import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  Loader2,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  CHECKSUM_FORMATS,
  detectBarcodes,
  getBarcodeDetector,
} from '../../lib/barcodeDecoder'

const DEFAULT_ZOOM = 2
const ZOOM_PRESETS = [1, 2, 3]
const MAX_DIGITAL_ZOOM = 3
const DECODE_INTERVAL_MS = 220
const MAX_DECODE_WIDTH = 800
const SAME_CODE_COOLDOWN_MS = 1600
const DIFF_CODE_COOLDOWN_MS = 450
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

function scoreLens(label = '') {
  const l = label.toLowerCase()
  if (!l) return 0
  if (isFrontLabel(l)) return -1000
  let score = 0
  if (/back|rear|environment|trasera/.test(l)) score += 20
  if (/ultra|0\.5|0,5|macro|tele|depth|bokeh|mono|aux/.test(l)) score -= 100
  if (/dual wide|triple|dual camera/.test(l)) score -= 30
  if (/^back camera$|^cámara trasera$|^camara trasera$/.test(l.trim())) score += 60
  if (/camera2 0\b|camera 0\b/.test(l)) score += 60
  if (/main|principal|standard/.test(l)) score += 40
  return score
}

function friendlyCameraError(err) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return 'La cámara en vivo requiere HTTPS o localhost. Puedes seguir usando pistola lectora o el buscador.'
  }
  const name = String(err?.name || err?.message || err || '').toLowerCase()
  if (name.includes('notallowed') || name.includes('permission')) {
    return 'Permiso de cámara denegado. Permite el acceso a la cámara y pulsa Reintentar.'
  }
  if (name.includes('notfound') || name.includes('overconstrained')) {
    return 'No se detectó cámara en este equipo. Puedes usar pistola lectora o buscar productos.'
  }
  if (name.includes('notreadable') || name.includes('trackstart')) {
    return 'La cámara está en uso por otra app. Ciérrala y pulsa Reintentar.'
  }
  return 'No se pudo iniciar la cámara. Pulsa Reintentar o usa pistola lectora.'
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

/**
 * Always-ready embedded continuous barcode scanner for the POS counter.
 * Keeps camera open across scans with smart anti-duplicate cooldowns.
 */
export function InlineBarcodeScanner({
  paused = false,
  onScan,
  scanFeedback = null, // { type: 'ok' | 'error' | 'variant', title: string, subtitle?: string }
}) {
  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [status, setStatus] = useState('paused') // 'starting' | 'scanning' | 'paused' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [requestedDeviceId, setRequestedDeviceId] = useState(() => readPref(CAMERA_PREF_KEY))
  const [retryToken, setRetryToken] = useState(0)
  const [lenses, setLenses] = useState([])
  const [activeDeviceId, setActiveDeviceId] = useState(null)
  const [zoom, setZoom] = useState({ mode: 'digital', value: 1, min: 1, max: MAX_DIGITAL_ZOOM })
  const [torch, setTorch] = useState({ supported: false, on: false })
  const [focusPulse, setFocusPulse] = useState(false)

  const videoRef = useRef(null)
  const trackRef = useRef(null)
  const zoomRef = useRef(zoom)
  const pausedRef = useRef(paused)
  const onScanRef = useRef(onScan)
  const autoPickedRef = useRef(Boolean(readPref(CAMERA_PREF_KEY)))
  const lastScanRef = useRef({ code: '', at: 0 })

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  useEffect(() => {
    if (!cameraEnabled) return

    const videoEl = videoRef.current
    let cancelled = false
    let stream = null
    let loopTimer = null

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
        await track.applyConstraints({ advanced: [constraint] }).catch(() => {})
      }

      if (hasHwZoom) {
        const applied = track.getSettings?.().zoom
        if (typeof applied === 'number') nextZoom.value = Number(applied.toFixed(1))
      }

      return {
        zoom: nextZoom,
        torchSupported: Boolean(caps.torch),
      }
    }

    function emitScan(code) {
      const now = Date.now()
      const prev = lastScanRef.current
      const cooldown = code === prev.code ? SAME_CODE_COOLDOWN_MS : DIFF_CODE_COOLDOWN_MS
      if (now - prev.at < cooldown) return
      lastScanRef.current = { code, at: now }
      if (navigator.vibrate) navigator.vibrate(60)
      onScanRef.current?.(code, 'camera')
    }

    function startDecodeLoop() {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      let lastValue = ''
      let lastCount = 0

      async function tick() {
        if (cancelled) return
        const video = videoRef.current
        if (!pausedRef.current && video && video.readyState >= 2 && video.videoWidth > 0) {
          const vw = video.videoWidth
          const vh = video.videoHeight
          const dz = zoomRef.current.mode === 'digital' ? zoomRef.current.value : 1
          const cropW = Math.round((vw / dz) * 0.95)
          const cropH = Math.round(Math.min(vh / dz, cropW * 0.72))
          const sx = Math.round((vw - cropW) / 2)
          const sy = Math.round((vh - cropH) / 2)
          const scale = Math.min(1, MAX_DECODE_WIDTH / cropW)
          canvas.width = Math.round(cropW * scale)
          canvas.height = Math.round(cropH * scale)
          ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height)

          try {
            const results = await detectBarcodes(canvas)
            const hit = results[0]
            if (hit && !cancelled && !pausedRef.current) {
              if (CHECKSUM_FORMATS.has(hit.format)) {
                emitScan(hit.value)
              } else {
                lastCount = hit.value === lastValue ? lastCount + 1 : 1
                lastValue = hit.value
                if (lastCount >= 2) {
                  lastCount = 0
                  lastValue = ''
                  emitScan(hit.value)
                }
              }
            }
          } catch {
            // Ignore single-frame decode errors
          }
        }
        if (!cancelled) {
          loopTimer = setTimeout(tick, DECODE_INTERVAL_MS)
        }
      }

      tick()
    }

    const startTimer = setTimeout(async () => {
      if (cancelled) return
      setStatus('starting')
      setErrorMsg('')

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setErrorMsg(friendlyCameraError(null))
        return
      }

      getBarcodeDetector().catch(() => {})

      try {
        try {
          stream = await openStream(requestedDeviceId)
        } catch (err) {
          const name = String(err?.name || '').toLowerCase()
          if (!requestedDeviceId || name.includes('notallowed')) throw err
          writePref(CAMERA_PREF_KEY, null)
          stream = await openStream(null)
        }

        if (cancelled) {
          stopStream(stream)
          return
        }

        const track = stream.getVideoTracks()[0]
        const currentId = track.getSettings?.().deviceId || null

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

        if (cancelled) return
        setStatus('scanning')

        configureTrack(track)
          .then((configured) => {
            if (cancelled) return
            setZoom(configured.zoom)
            zoomRef.current = configured.zoom
            setTorch({ supported: configured.torchSupported, on: false })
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
  }, [cameraEnabled, requestedDeviceId, retryToken])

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

  function toggleCameraEnabled() {
    setCameraEnabled((prev) => {
      const next = !prev
      if (!next) {
        setStatus('paused')
        setTorch({ supported: false, on: false })
      } else {
        setStatus('starting')
        setErrorMsg('')
      }
      return next
    })
  }

  const effectiveStatus = cameraEnabled ? status : 'paused'
  const presets = ZOOM_PRESETS.filter((z) => z >= zoom.min && z <= zoom.max)
  const digitalScale = zoom.mode === 'digital' ? zoom.value : 1

  return (
    <section className="rounded-3xl bg-white border border-outline-variant p-3.5 flex flex-col gap-2.5 shadow-xs">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
            <ScanBarcode className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-capitana-navy leading-tight flex items-center gap-1.5">
              <span>Escáner en vivo</span>
              {effectiveStatus === 'scanning' && !paused && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.2 text-[10px] font-bold normal-case tracking-normal">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Listo
                </span>
              )}
            </h2>
            <p className="text-[11px] text-on-surface-variant truncate">
              Cámara + pistola USB/BT activos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lenses.length > 1 && effectiveStatus === 'scanning' && (
            <button
              type="button"
              onClick={switchLens}
              title="Cambiar lente"
              aria-label="Cambiar lente"
              className="w-8 h-8 rounded-xl bg-surface-low border border-outline-variant text-capitana-purple hover:bg-capitana-lilac active:scale-95 flex items-center justify-center cursor-pointer transition-all"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleCameraEnabled}
            title={cameraEnabled ? 'Apagar cámara (pistola sigue activa)' : 'Activar cámara'}
            className={`inline-flex items-center gap-1 h-8 rounded-xl px-2.5 text-[11px] font-bold active:scale-95 transition-all cursor-pointer ${
              cameraEnabled
                ? 'bg-surface-low border border-outline-variant text-capitana-navy hover:bg-capitana-lilac'
                : 'bg-capitana-purple text-white hover:bg-secondary-purple'
            }`}
          >
            {cameraEnabled ? (
              <>
                <CameraOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pausar</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" />
                <span>Activar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Viewfinder (compact panoramic 16:9 so camera + payment fit together on laptop/tablet) */}
      {cameraEnabled ? (
        <div
          onClick={refocusAt}
          className={`relative aspect-[16/9] max-h-[205px] w-full rounded-2xl overflow-hidden bg-capitana-navy border-2 select-none transition-colors ${
            scanFeedback?.type === 'ok'
              ? 'border-emerald-400'
              : scanFeedback?.type === 'error'
                ? 'border-red-400'
                : 'border-outline-variant'
          }`}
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
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[82%] h-[48%] rounded-xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(15,17,46,0.42)]">
                <div className="absolute left-3 right-3 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/85 rounded-full" />
              </div>

              {torch.supported && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleTorch()
                  }}
                  aria-label={torch.on ? 'Apagar linterna' : 'Encender linterna'}
                  className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center border active:scale-95 cursor-pointer transition-all ${
                    torch.on
                      ? 'bg-amber-400 text-capitana-navy border-amber-300'
                      : 'bg-capitana-navy/75 text-white border-white/15'
                  }`}
                >
                  <Flashlight className="w-3.5 h-3.5" />
                </button>
              )}

              {focusPulse && (
                <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-capitana-navy/85 text-white px-2.5 py-0.5 text-[10px] font-bold">
                  Enfocando...
                </span>
              )}

              {presets.length > 1 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 rounded-full bg-capitana-navy/80 p-0.5 border border-white/15"
                >
                  {presets.map((z) => {
                    const active = Math.abs(zoom.value - z) < 0.25
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => changeZoom(z)}
                        className={`min-w-8 h-6 rounded-full px-1.5 text-[10px] font-bold tabular-nums cursor-pointer transition-all ${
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
            <div className="absolute inset-0 bg-capitana-navy/90 text-white flex flex-col items-center justify-center gap-2 p-4 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-capitana-lilac" />
              <span className="text-xs font-bold">Iniciando cámara...</span>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 bg-surface-low flex flex-col items-center justify-center gap-2.5 p-4 text-center">
              <div className="w-9 h-9 rounded-full bg-red-100 text-error flex items-center justify-center">
                <AlertCircle className="w-4 h-4" />
              </div>
              <p className="text-xs font-medium text-capitana-navy max-w-xs leading-snug">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  retry()
                }}
                className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-capitana-purple text-white px-3.5 py-1.5 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {/* Live Scan Feedback Banner inside viewfinder */}
          {scanFeedback && (
            <div
              className={`pointer-events-none absolute inset-x-2 top-2 rounded-xl px-3 py-2 text-xs font-bold shadow-md flex items-center gap-2 ${
                scanFeedback.type === 'ok'
                  ? 'bg-emerald-600/95 text-white'
                  : scanFeedback.type === 'variant'
                    ? 'bg-capitana-purple/95 text-white'
                    : 'bg-red-600/95 text-white'
              }`}
            >
              {scanFeedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate leading-tight">{scanFeedback.title}</p>
                {scanFeedback.subtitle && (
                  <p className="text-[10px] opacity-90 truncate">{scanFeedback.subtitle}</p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={toggleCameraEnabled}
          className="w-full rounded-2xl bg-surface-low hover:bg-capitana-lilac/45 border border-dashed border-capitana-purple/35 px-4 py-3.5 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-outline-variant text-capitana-purple flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-capitana-navy leading-tight">
                Cámara apagada — toca para activar
              </p>
              <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                Pistola lectora USB/BT y buscador ya están activos
              </p>
            </div>
          </div>
          <span className="rounded-full bg-capitana-purple text-white px-3 py-1 text-[11px] font-bold shrink-0">
            Activar
          </span>
        </button>
      )}
    </section>
  )
}
