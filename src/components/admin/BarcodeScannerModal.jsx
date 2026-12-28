import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import {
  AlertCircle,
  Camera,
  Flashlight,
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
const PREFERRED_CAMERA_KEY = 'capitana_barcode_preferred_camera_v2'

function loadPreferredCameraId() {
  try {
    return localStorage.getItem(PREFERRED_CAMERA_KEY) || null
  } catch {
    return null
  }
}

function savePreferredCameraId(id) {
  try {
    if (id) localStorage.setItem(PREFERRED_CAMERA_KEY, id)
    else localStorage.removeItem(PREFERRED_CAMERA_KEY)
  } catch {
    // Ignore storage errors
  }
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

function isFrontCameraLabel(label = '') {
  const l = label.toLowerCase()
  return (
    l.includes('front') ||
    l.includes('user') ||
    l.includes('frontal') ||
    l.includes('selfie') ||
    l.includes('facetime')
  )
}

function scoreRearCamera(cam) {
  const label = (cam?.label || '').toLowerCase()
  if (isFrontCameraLabel(label)) return -1000

  let score = 0
  if (
    label.includes('back') ||
    label.includes('rear') ||
    label.includes('environment') ||
    label.includes('trasera')
  ) {
    score += 50
  }
  // Prefer dedicated macro lens by default for close-up barcode scanning
  if (label.includes('macro')) {
    score += 120
  }
  if (label.includes('main') || label.includes('principal') || label.includes('standard')) {
    score += 40
  }
  // Android Chrome usually labels the main 1x rear sensor as "camera2 0, facing back"
  if (/\bcamera2\s*0\b/.test(label) || /\bcamera\s*0\b/.test(label)) {
    score += 45
  }
  // Avoid ultra-wide (0.5x), telephoto, depth or auxiliary sensors
  if (
    label.includes('ultra') ||
    label.includes('0.5') ||
    label.includes('0,5') ||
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

function sortCamerasRearFirst(cameras) {
  if (!Array.isArray(cameras)) return []
  return [...cameras].sort((a, b) => scoreRearCamera(b) - scoreRearCamera(a))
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
  subtitle = 'Mantén el código a ~15 cm y bien iluminado.',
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
  const [selectedCameraId, setSelectedCameraId] = useState(() => loadPreferredCameraId())
  const [activeCameraId, setActiveCameraId] = useState(null)
  const [zoomRange, setZoomRange] = useState(null) // { min, max } | null
  const [currentZoom, setCurrentZoom] = useState(1)
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [refocusing, setRefocusing] = useState(false)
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

  const handleToggleTorch = useCallback(async () => {
    const track = videoTrackRef.current
    if (!track || !torchSupported || typeof track.applyConstraints !== 'function') return
    const next = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] })
      setTorchOn(next)
    } catch {
      // Ignore if torch toggle fails
    }
  }, [torchSupported, torchOn])

  const handleTapToRefocus = useCallback(async () => {
    const track = videoTrackRef.current
    if (!track || typeof track.applyConstraints !== 'function') return
    setRefocusing(true)
    try {
      const caps = track.getCapabilities?.() || {}
      if (Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes('single-shot')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {})
        }
        if (caps.focusMode.includes('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
        }
      }
    } finally {
      setTimeout(() => setRefocusing(false), 350)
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
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
        verbose: false,
      })
      scannerRef.current = instance

      const scanConfig = {
        fps: 15,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const width = Math.min(Math.floor(viewfinderWidth * 0.86), 340)
          const height = Math.min(Math.floor(viewfinderHeight * 0.5), 170)
          return { width: Math.max(180, width), height: Math.max(100, height) }
        },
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
          try {
            await tryStart(selectedCameraId)
          } catch (savedErr) {
            if (cancelled) return
            const errName = String(savedErr?.name || savedErr?.message || '').toLowerCase()
            if (errName.includes('notallowederror') || errName.includes('permission')) {
              throw savedErr
            }
            // Saved camera ID may have changed; clear and fall back to environment
            savePreferredCameraId(null)
            await tryStart({ facingMode: 'environment' })
          }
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

        const activeSettings = track?.getSettings?.() || {}
        const activeDeviceId = activeSettings.deviceId || selectedCameraId || null
        setActiveCameraId(activeDeviceId)

        // Upgrade resolution to HD (720p) + enable continuous autofocus + zoom >= 1x + torch check
        if (track && typeof track.applyConstraints === 'function') {
          await track
            .applyConstraints({
              width: { ideal: 1280 },
              height: { ideal: 720 },
            })
            .catch(() => {})
        }

        // Enumerate lenses once permission is granted, sorted rear-first
        try {
          const rawList = await Html5Qrcode.getCameras()
          if (!cancelled && Array.isArray(rawList) && rawList.length > 0) {
            const sorted = sortCamerasRearFirst(rawList)
            setCameras(sorted)

            if (!selectedCameraId && !autoPickedMainRef.current && sorted.length > 1) {
              autoPickedMainRef.current = true
              const bestMain = sorted[0]
              const activeCaps = track?.getCapabilities?.() || {}
              const hasAutofocus =
                Array.isArray(activeCaps.focusMode) && activeCaps.focusMode.includes('continuous')
              const activeLabel = (track?.label || '').toLowerCase()
              const looksUltraWide =
                activeLabel.includes('ultra') ||
                activeLabel.includes('0.5') ||
                activeLabel.includes('0,5')

              if (
                bestMain &&
                bestMain.id &&
                bestMain.id !== activeDeviceId &&
                (looksUltraWide ||
                  !hasAutofocus ||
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

        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities()
            const settings = track.getSettings?.() || {}
            const advanced = []

            if (Array.isArray(caps?.focusMode)) {
              if (caps.focusMode.includes('macro')) {
                advanced.push({ focusMode: 'macro' })
              } else if (caps.focusMode.includes('continuous')) {
                advanced.push({ focusMode: 'continuous' })
              }
            }

            setTorchSupported(Boolean(caps?.torch))
            setTorchOn(false)

            if (
              caps?.zoom &&
              typeof caps.zoom.min === 'number' &&
              typeof caps.zoom.max === 'number'
            ) {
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
    setTorchSupported(false)
    setTorchOn(false)

    // Prefer cycling rear lenses first if there are multiple rear lenses
    const rearCameras = cameras.filter((c) => !isFrontCameraLabel(c.label))
    const pool = rearCameras.length > 1 ? rearCameras : cameras
    const currentId = activeCameraId || selectedCameraId
    const idx = currentId ? pool.findIndex((c) => c.id === currentId) : 0
    const next = pool[(idx + 1) % pool.length]
    if (next?.id) {
      savePreferredCameraId(next.id)
      setSelectedCameraId(next.id)
    }
  }

  function handleRetry() {
    setStatus('starting')
    setErrorMsg('')
    setPhotoError('')
    setZoomRange(null)
    setTorchSupported(false)
    setTorchOn(false)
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
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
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
        'No se pudo leer un código de barras en esa foto. Acércate a unos 15 cm y asegúrate de que esté bien enfocado.'
      )
    } finally {
      setScanningPhoto(false)
    }
  }

  const availableZoomPresets = zoomRange
    ? ZOOM_PRESETS.filter((z) => z >= zoomRange.min && z <= zoomRange.max)
    : []

  const rearCameras = cameras.filter((c) => !isFrontCameraLabel(c.label))
  const lensPool = rearCameras.length > 1 ? rearCameras : cameras
  const activeLensIdx = lensPool.findIndex((c) => c.id === (activeCameraId || selectedCameraId))
  const lensBadge =
    lensPool.length > 1 && activeLensIdx >= 0
      ? `Lente ${activeLensIdx + 1}/${lensPool.length}`
      : null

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
          <div
            onClick={status === 'scanning' ? handleTapToRefocus : undefined}
            className="relative rounded-2xl overflow-hidden bg-capitana-navy min-h-[260px] flex items-center justify-center border border-outline-variant"
          >
            <div id={readerId} className="w-full [&_video]:w-full [&_video]:object-cover" />

            {status === 'scanning' && lensBadge && (
              <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-capitana-navy/75 backdrop-blur-xs text-white px-2.5 py-1 text-[11px] font-bold border border-white/15">
                {lensBadge}
              </span>
            )}

            {status === 'scanning' && torchSupported && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleToggleTorch()
                }}
                aria-label={torchOn ? 'Apagar linterna' : 'Encender linterna'}
                className={`absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-full backdrop-blur-xs flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
                  torchOn
                    ? 'bg-amber-400 text-capitana-navy border-amber-300'
                    : 'bg-capitana-navy/75 text-white border-white/15 hover:bg-capitana-navy'
                }`}
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}

            {refocusing && status === 'scanning' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
                <span className="rounded-full bg-capitana-navy/75 text-white px-3 py-1 text-[11px] font-bold">
                  Enfocando...
                </span>
              </div>
            )}

            {status === 'scanning' && availableZoomPresets.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 rounded-full bg-capitana-navy/80 backdrop-blur-xs p-1 border border-white/15"
              >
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
              <span>Toca el video para enfocar</span>
            </span>

            <div className="flex items-center gap-2">
              {lensPool.length > 1 && status === 'scanning' && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-capitana-lilac/70 border border-capitana-purple/25 px-3 py-1.5 text-xs font-bold text-capitana-purple hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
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
