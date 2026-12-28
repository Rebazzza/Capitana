import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { AlertCircle, Camera, Loader2, RefreshCw, ScanBarcode, SwitchCamera, X } from 'lucide-react'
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

function getFriendlyCameraError(err) {
  const msg = String(err?.message || err || '').toLowerCase()
  if (msg.includes('notallowederror') || msg.includes('permission')) {
    return 'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador e intenta de nuevo.'
  }
  if (msg.includes('notfounderror') || msg.includes('no camera') || msg.includes('requested device not found')) {
    return 'No se detectó ninguna cámara disponible en este dispositivo.'
  }
  if (msg.includes('notreadableerror') || msg.includes('trackstart')) {
    return 'La cámara está siendo usada por otra aplicación. Ciérrala e intenta nuevamente.'
  }
  if (!window.isSecureContext) {
    return 'La cámara requiere una conexión segura (HTTPS) o localhost para funcionar en el navegador.'
  }
  return 'No se pudo iniciar la cámara. Verifica los permisos del navegador o usa un lector USB.'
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
  const [cameras, setCameras] = useState([])
  const [selectedCameraId, setSelectedCameraId] = useState(null)
  const [retryToken, setRetryToken] = useState(0)

  const scannerRef = useRef(null)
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

  // Discover available cameras when modal opens
  useEffect(() => {
    let active = true
    Html5Qrcode.getCameras()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setCameras(list)
        }
      })
      .catch(() => {
        // Fallback to facingMode: environment
      })
    return () => {
      active = false
    }
  }, [])

  // Start / restart camera stream
  useEffect(() => {
    let cancelled = false
    hasScannedRef.current = false

    const instance = new Html5Qrcode(readerId, {
      formatsToSupport: SUPPORTED_FORMATS,
      verbose: false,
    })
    scannerRef.current = instance

    const cameraConfig = selectedCameraId || { facingMode: 'environment' }

    const scanConfig = {
      fps: 12,
      qrbox: (viewfinderWidth, viewfinderHeight) => {
        const width = Math.min(Math.floor(viewfinderWidth * 0.84), 320)
        const height = Math.min(Math.floor(viewfinderHeight * 0.48), 160)
        return { width: Math.max(180, width), height: Math.max(96, height) }
      },
      aspectRatio: 1.5,
    }

    instance
      .start(
        cameraConfig,
        scanConfig,
        (decodedText) => {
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
        },
        () => {
          // Ignore per-frame decode misses
        }
      )
      .then(() => {
        if (cancelled) {
          stopScannerInstance(instance)
          return
        }
        setStatus('scanning')
      })
      .catch((err) => {
        if (cancelled) return
        setStatus('error')
        setErrorMsg(getFriendlyCameraError(err))
      })

    return () => {
      cancelled = true
      scannerRef.current = null
      stopScannerInstance(instance)
    }
  }, [readerId, selectedCameraId, retryToken, stopScannerInstance])

  function handleSwitchCamera() {
    if (cameras.length <= 1) return
    setStatus('starting')
    setErrorMsg('')
    setSelectedCameraId((prevId) => {
      const idx = prevId ? cameras.findIndex((c) => c.id === prevId) : -1
      const next = cameras[(idx + 1) % cameras.length]
      return next?.id || null
    })
  }

  function handleRetry() {
    setStatus('starting')
    setErrorMsg('')
    setRetryToken((t) => t + 1)
  }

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

            {status === 'starting' && (
              <div className="absolute inset-0 bg-capitana-navy/90 text-white flex flex-col items-center justify-center gap-2.5 p-6 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-capitana-lilac" />
                <span className="text-xs font-bold">Iniciando cámara...</span>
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
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-capitana-purple text-white px-4 py-2 text-xs font-bold hover:bg-secondary-purple active:scale-95 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-on-surface-variant">
              <Camera className="w-3.5 h-3.5 text-capitana-purple shrink-0" />
              <span>EAN-13, UPC, Code 128, QR y más</span>
            </span>

            {cameras.length > 1 && status === 'scanning' && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex items-center gap-1.5 min-h-9 rounded-full bg-surface-low border border-outline-variant px-3 py-1.5 text-xs font-bold text-capitana-navy hover:bg-capitana-lilac active:scale-95 transition-all cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-capitana-purple" />
                <span>Cambiar cámara</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
