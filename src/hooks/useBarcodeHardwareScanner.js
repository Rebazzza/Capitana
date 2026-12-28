import { useEffect, useRef } from 'react'

function isEditableElement(target) {
  if (!target || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable
}

/**
 * Detects fast keyboard-wedge barcode scans (USB / Bluetooth barcode guns)
 * when the user is not currently typing inside an editable field.
 */
export function useBarcodeHardwareScanner({
  enabled = true,
  minLength = 4,
  maxKeystrokeGapMs = 65,
  onScan,
}) {
  const onScanRef = useRef(onScan)
  const bufferRef = useRef('')
  const lastKeyTimeRef = useRef(0)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    if (!enabled) {
      bufferRef.current = ''
      lastKeyTimeRef.current = 0
      return
    }

    function resetBuffer() {
      bufferRef.current = ''
      lastKeyTimeRef.current = 0
    }

    function handleKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        resetBuffer()
        return
      }

      const now = Date.now()
      const gap = now - lastKeyTimeRef.current

      if (e.key === 'Enter') {
        const scanned = bufferRef.current.trim()
        resetBuffer()
        if (scanned.length >= minLength && gap <= maxKeystrokeGapMs * 3) {
          e.preventDefault()
          onScanRef.current?.(scanned)
        }
        return
      }

      if (e.key.length === 1) {
        if (lastKeyTimeRef.current > 0 && gap > maxKeystrokeGapMs) {
          bufferRef.current = e.key
        } else {
          bufferRef.current += e.key
        }
        lastKeyTimeRef.current = now
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      resetBuffer()
    }
  }, [enabled, minLength, maxKeystrokeGapMs])
}
