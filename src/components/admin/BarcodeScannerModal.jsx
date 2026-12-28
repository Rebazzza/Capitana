import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import {
  AlertCircle,
  Camera,
  ImageUp,
  Loader2,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.QR_CODE,
]

const ZOOM_PRESETS = [1, 1.5, 2]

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

function scoreRearCamera(cam) {
  const label = (cam?.label || '').toLowerCase()
  const isFront =
    label.includes('front') ||
    label.includes('user') ||
    label.includes('frontal') ||
    label.includes('selfie') ||
    label.includes('facetime')
  if (isFront) return -1000

  let score = 0
  if (
    label.includes('back') ||
    label.includes('rear') ||
    label.includes('environment') ||
    label.includes('trasera')
  ) {
    score += 50
  }
  if (label.includes('main') || label.includes('principal') || label.includes('standard')) {
    score += 40
  }
  // Android Chrome usually labels the main 1x rear sensor as "camera2 0, facing back"
  if (/\bcamera2\s*0\b/.test(label) || /\bcamera\s*0\b/.test(label)) {
    score += 45
  }
  // Avoid ultra-wide (0.5x), macro, telephoto, depth or auxiliary sensors
  if (
    label.includes('ultra') ||
    label.includes('0.5') ||
    label.includes('0,5') ||
    label.includes('macro') ||
    label.includes('tele') ||
    label.includes('depth') ||
    label.includes('bokeh') ||
    label.includes('mono') ||
    label.includes('aux')
  ) {
    score -= 80
  }
  return score
}

function pickBestMainRearCamera(cameras) {
  if (!Array.isArray(cameras) || cameras.length === 0) return null
  const ranked = [...cameras]
    .map((cam) => ({ cam, score: scoreRearCamera(cam) }))
    .filter((entry) => entry.score > -1000)
    .sort((a, b) => b.score - a.score)
  return ranked[0]?.cam || null
}

function getActiveVideoTrack(readerId) {
  const container = document.getElementById(readerId)
  const video = container?.querySelector('video')
  const stream = video?.srcObject
  if (!stream || typeof stream.getVideoTracks !== 'function') return null
  return stream.getVideoTracks()[0] || null
}

function getFriendlyCameraError(err) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return 'La cámara en vivo solo funciona en HTTPS (ej. tu web en Vercel) o localhost. Si estás en red local (http://192.168...), usa el botón "Desde foto".'
  }
  const msg = String(err?.message || err || '').toLowerCase()
  if (msg.includes('notallowederror') || msg.includes('permission')) {
    return 'Permiso de cámara bloqueado o denegado. Toca el ícono del candado junto a la URL, permite la cámara y pulsa Reintentar.'
  }
  if (
    msg.includes('notfounderror') ||
    msg.includes('no camera') ||
    msg.includes('requested device not found')
  ) {
    return 'No se detectó ninguna cámara disponible en este dispositivo. Puedes usar "Desde foto" o una pistola lectora.'
  }
  if (msg.includes('notreadableerror') || msg.includes('trackstart')) {
    return 'La cámara está siendo usada por otra aplicación. Ciérrala y pulsa Reintentar.'
  }
  return 'No se pudo iniciar la cámara en vivo. Verifica el permiso del navegador o usa el botón "Desde foto".'
}

export function BarcodeScannerModal(props) {
  if (!props.open) return null
  return <BarcodeScannerDialog {...props} />
}

function BarcodeScannerDialog({
  title = 'Escanear código de barras',
  subtitle = 'Apunta la cámara al código de barras del producto.',
  onDetected,
  onClose,
}) {
  const rawId = useId()
  const readerId = `capitana-barcode-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const [status, setStatus] = useState('starting') // 'starting' | 'scanning' | 'error'
  const [errorMsg, setErrorMsg] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [scanningPhoto, setScanningPhoto] = useState(false)
  const [cameras, setCameras] = useState([])
  const [selectedCameraId, setSelectedCameraId] = useState(null)
  const [zoomRange, setZoomRange] = useState(null) // { min, max } | null
  const [currentZoom, setCurrentZoom] = useState(1)
  const [retryToken, setRetryToken] = useState(0)

  const scannerRef = useRef(null)
  const videoTrackRef = useRef(null)
  const autoPickedMainRef = useRef(false)
  const hasScannedRef = useRef(false)
  const onDetectedRef = useRef(onDetected)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const stopScannerInstance = useCallback(async (instance) => {
    videoTrackRef.current = null
    if (!instance) return
    try {
      if (instance.isScanning) {
        await instance.stop()
      }
    } catch {
      // Ignore stop errors if already stopped
    }
    try {
      instance.clear()
    } catch {
      // Ignore clear errors
    }
  }, [])

  const applyTrackZoom = useCallback(async (track, targetZoom) => {
    if (!track || typeof track.applyConstraints !== 'function') return
    try {
      await track.applyConstraints({ advanced: [{ zoom: targetZoom }] })
      setCurrentZoom(targetZoom)
    } catch {
      // Some devices report zoom capability but reject specific values
    }
  }, [])

  // Escape key to close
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

  // Start / restart camera stream (single clean getUserMedia call, StrictMode-safe)
  useEffect(() => {
    let cancelled = false
    hasScannedRef.current = false

    const startTimer = setTimeout(async () => {
      if (cancelled) return

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setErrorMsg(getFriendlyCameraError(null))
        return
      }

      const instance = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      })
      scannerRef.current = instance

      const scanConfig = {
        fps: 12,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const width = Math.min(Math.floor(viewfinderWidth * 0.84), 320)
          const height = Math.min(Math.floor(viewfinderHeight * 0.48), 160)
          return { width: Math.max(180, width), height: Math.max(96, height) }
        },
        aspectRatio: 1.5,
      }

      const handleSuccess = (decodedText) => {
        if (cancelled || hasScannedRef.current) return
        const clean = String(decodedText || '').trim()
        if (!clean) return
        hasScannedRef.current = true

        if (navigator.vibrate) {
          navigator.vibrate(70)
        }
        playBeep()

        stopScannerInstance(instance).finally(() => {
          onDetectedRef.current?.(clean)
        })
      }

      const handleFrameMiss = () => {
        // Ignore per-frame decode misses
      }

      async function tryStart(config) {
        await instance.start(config, scanConfig, handleSuccess, handleFrameMiss)
      }

      try {
        if (selectedCameraId) {
          await tryStart(selectedCameraId)
        } else {
          try {
            await tryStart({ facingMode: 'environment' })
          } catch (envErr) {
            if (cancelled) return
            const errName = String(envErr?.name || envErr?.message || '').toLowerCase()
            if (errName.includes('notallowederror') || errName.includes('permission')) {
              throw envErr
            }
            await tryStart({ facingMode: 'user' })
          }
        }

        if (cancelled) {
          await stopScannerInstance(instance)
          return
        }

        const track = getActiveVideoTrack(readerId)
        videoTrackRef.current = track

        // Enumerate lenses once permission is granted, and auto-switch away from 0.5x ultra-wide
        try {
          const list = await Html5Qrcode.getCameras()
          if (!cancelled && Array.isArray(list)) {
            setCameras(list)

            if (!selectedCameraId && !autoPickedMainRef.current && list.length > 1) {
              autoPickedMainRef.current = true
              const bestMain = pickBestMainRearCamera(list)
              const activeSettings = track?.getSettings?.() || {}
              const activeDeviceId = activeSettings.deviceId || ''
              const activeLabel = (track?.label || '').toLowerCase()
              const looksUltraWide =
                activeLabel.includes('ultra') ||
                activeLabel.includes('0.5') ||
                activeLabel.includes('0,5') ||
                activeLabel.includes('macro')

              if (
                bestMain &&
                bestMain.id &&
                bestMain.id !== activeDeviceId &&
                (looksUltraWide ||
                  scoreRearCamera(bestMain) > scoreRearCamera({ label: track?.label || '' }))
              ) {
                setSelectedCameraId(bestMain.id)
                return
              }
            }
          }
        } catch {
          // Optional camera switcher
        }

        // Apply continuous autofocus + snap zoom out of 0.5x to >= 1x if supported
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities()
            const settings = track.getSettings?.() || {}
            const advanced = []

            if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
              advanced.push({ focusMode: 'continuous' })
            }

            if (caps?.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
              const minZ = caps.zoom.min
              const maxZ = caps.zoom.max
              if (maxZ > minZ) {
                setZoomRange({ min: minZ, max: maxZ })
                const initialZoom = Math.min(Math.max(1, minZ), maxZ)
                const currentTrackZoom = typeof settings.zoom === 'number' ? settings.zoom : minZ
                if (currentTrackZoom < 1 && initialZoom >= 1) {
                  advanced.push({ zoom: initialZoom })
                  setCurrentZoom(initialZoom)
                } else {
                  setCurrentZoom(Number(currentTrackZoom.toFixed(1)))
                }
              }
            }

            if (advanced.length > 0 && typeof track.applyConstraints === 'function') {
              await track.applyConstraints({ advanced }).catch(() => {})
            }
          } catch {
            // Capabilities/constraints are optional per browser
          }
        }

        if (!cancelled) {
          setStatus('scanning')
        }
      } catch (err) {
        if (cancelled) return
        await stopScannerInstance(instance)
        setStatus('error')
        setErrorMsg(getFriendlyCameraError(err))
      }
    }, 50)

    return () => {
      cancelled = true
      clearTimeout(startTimer)
      const current = scannerRef.current
      scannerRef.current = null
      stopScannerInstance(current)
    }
  }, [readerId, selectedCameraId, retryToken, stopScannerInstance])

  function handleSwitchCamera() {
    if (cameras.length <= 1) return
    setStatus('starting')
    setErrorMsg('')
    setPhotoError('')
    setZoomRange(null)
    setSelectedCameraId((prevId) => {
      const idx = prevId ? cameras.findIndex((c) => c.id === prevId) : 0
      const next = cameras[(idx + 1) % cameras.length]
      return next?.id || null
    })
  }

  function handleRetry() {
    setStatus('starting')
    setErrorMsg('')
    setPhotoError('')
    setZoomRange(null)
    setRetryToken((t) => t + 1)
  }

  async function handleScanFromPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setScanningPhoto(true)
    setPhotoError('')

    try {
      if (scannerRef.current) {
        await stopScannerInstance(scannerRef.current)
      }
      const fileScanner = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      })
      const decodedText = await fileScanner.scanFile(file, false)
      try {
        fileScanner.clear()
      } catch {
        // Ignore clear errors
      }
      const clean = String(decodedText || '').trim()
      if (!clean) {
        setPhotoError('No se detectó ningún código de barras en la foto.')
        return
      }
      if (navigator.vibrate) {
        navigator.vibrate(70)
      }
      playBeep()
      onDetectedRef.current?.(clean)
    } catch {
      setPhotoError(
        'No se pudo leer un código de barras en esa foto. Acércate más y asegúrate de que esté bien enfocado.'
      )
    } finally {
      setScanningPhoto(false)
    }
  }

  const availableZoomPresets = zoomRange
    ? ZOOM_PRESETS.filter((z) => z >= zoomRange.min && z <= zoomRange.max)
    : []

  return (
    <div
      className="fixed inset-0 z-[70] bg-capitana-navy/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-outline-variant shadow-2xl overflow-hidden flex flex-col animate-sheet-up">
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-capitana-lilac text-capitana-purple flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-extrabold text-capitana-navy leading-tight truncate">
                {title}
              </h3>
              <p className="text-xs text-on-surface-variant truncate">{subtitle}</p>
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

        {/* Camera Viewport */}
        <div className="p-4 flex flex-col gap-3">
          <div className="relative rounded-2xl overflow-hidden bg-capitana-navy min-h-[260px] flex items-center justify-center border border-outline-variant">
            <div id={readerId} className="w-full [&_video]:w-full [&_video]:object-cover" />

            {status === 'scanning' && availableZoomPresets.length > 1 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 rounded-full bg-capitana-navy/80 backdrop-blur-xs p-1 border border-white/15">
                {availableZoomPresets.map((z) => {
                  const active = Math.abs(currentZoom - z) < 0.2
                  return (
                    <button
                      key={z}
                      type="button"
                      onClick={() => applyTrackZoom(videoTrackRef.current, z)}
                      className={`min-w-10 h-7 rounded-full px-2 text-[11px] font-bold tabular-nums transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-capitana-navy'
                          : 'text-white/90 hover:bg-white/15'
                      }`}
                    >
                      {z}x
                    </button>
                  )
                })}
              </div>
            )}

            {status === 'starting' && (
              <div className="absolute inset-0 bg-capitana-navy/90 text-white flex flex-col items-center justify-center gap-2.5 p-6 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-capitana-lilac" />
                <span className="text-xs font-bold">Iniciando cámara principal...</span>
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 bg-surface-low text-capitana-navy flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="w-11 h-11 rounded-full bg-red-100 text-error flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-xs sm:text-sm font-medium text-capitana-navy max-w-xs">
                  {errorMsg}
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reintentar</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-lilac text-capitana-purple px-4 py-2 text-xs font-bold hover:bg-surface-high active:scale-95 transition-all cursor-pointer">
                    {scanningPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageUp className="w-3.5 h-3.5" />
                    )}
                    <span>{scanningPhoto ? 'Leyendo...' : 'Desde foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      disabled={scanningPhoto}
                      onChange={handleScanFromPhoto}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {photoError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-error">
              {photoError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-on-surface-variant">
              <Camera className="w-3.5 h-3.5 text-capitana-purple shrink-0" />
              <span>EAN-13, UPC, Code 128, QR</span>
            </span>

            <div className="flex items-center gap-2">
              {cameras.length > 1 && status === 'scanning' && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5 text-capitana-purple" />
                  <span>Cambiar lente</span>
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer">
                {scanningPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-capitana-purple" />
                ) : (
                  <ImageUp className="w-3.5 h-3.5 text-capitana-purple" />
                )}
                <span>{scanningPhoto ? 'Leyendo...' : 'Desde foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  disabled={scanningPhoto}
                  onChange={handleScanFromPhoto}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
