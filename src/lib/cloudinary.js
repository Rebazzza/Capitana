import { CLOUDINARY_CONFIG } from '../config/storeInfo'

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim()
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim()

export const isCloudinaryConfigured = Boolean(cloudName && uploadPreset)

const OPTIMIZATION_PRESETS = {
  product: { maxDimension: 1280, quality: 0.82 },
  category: { maxDimension: 900, quality: 0.82 },
}

const ALREADY_OPTIMIZED_TYPES = new Set(['image/webp', 'image/avif'])
const SKIP_ALREADY_OPTIMIZED_BYTES = 180 * 1024

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
])

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality))
}

async function optimizeImageForUpload(file, { preset = 'product' } = {}) {
  if (
    typeof window === 'undefined' ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml'
  ) {
    return file
  }

  const { maxDimension, quality } =
    OPTIMIZATION_PRESETS[preset] || OPTIMIZATION_PRESETS.product

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image()
      const objectUrl = URL.createObjectURL(file)
      image.onload = () => {
        URL.revokeObjectURL(objectUrl)
        resolve(image)
      }
      image.onerror = (err) => {
        URL.revokeObjectURL(objectUrl)
        reject(err)
      }
      image.src = objectUrl
    })

    const { naturalWidth: w, naturalHeight: h } = img
    const needsResize = Math.max(w, h) > maxDimension

    if (
      !needsResize &&
      ALREADY_OPTIMIZED_TYPES.has(file.type.toLowerCase()) &&
      file.size <= SKIP_ALREADY_OPTIMIZED_BYTES
    ) {
      return file
    }

    const scale = Math.min(1, maxDimension / Math.max(w, h))
    const targetW = Math.max(1, Math.round(w * scale))
    const targetH = Math.max(1, Math.round(h * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    // Prefer WebP (smaller size + keeps transparency); fall back to JPEG if unsupported
    let outputType = 'image/webp'
    let blob = await canvasToBlob(canvas, outputType, quality)

    if (!blob || blob.type !== 'image/webp') {
      outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
      blob = await canvasToBlob(canvas, outputType, quality)
    }

    if (!blob || blob.size >= file.size) return file

    const ext =
      outputType === 'image/webp'
        ? 'webp'
        : outputType === 'image/png'
          ? 'png'
          : 'jpg'
    const baseName = (file.name || 'foto').replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.${ext}`, { type: outputType })
  } catch {
    return file
  }
}

export async function uploadImageToCloudinary(file, options = {}) {
  if (!isCloudinaryConfigured) {
    throw new Error(
      'Cloudinary no está configurado. Verifica VITE_CLOUDINARY_CLOUD_NAME y VITE_CLOUDINARY_UPLOAD_PRESET en .env.'
    )
  }

  if (!file) {
    throw new Error('No se seleccionó ningún archivo.')
  }

  if (!file.type || !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Formato no permitido. Usa imágenes JPG, PNG, WebP, AVIF o GIF (no SVG).')
  }

  const preparedFile = await optimizeImageForUpload(file, options)

  if (preparedFile.size > CLOUDINARY_CONFIG.maxFileSizeBytes) {
    throw new Error(
      `La imagen supera el límite de ${CLOUDINARY_CONFIG.maxFileSizeLabel} incluso tras optimizarla. Intenta con otra foto.`
    )
  }

  const formData = new FormData()
  formData.append('file', preparedFile)
  formData.append('upload_preset', uploadPreset)
  formData.append('folder', CLOUDINARY_CONFIG.folder)

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData,
    }
  )

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || 'Error al subir la imagen a Cloudinary')
  }

  const data = await response.json()
  if (typeof data.secure_url !== 'string' || !data.secure_url.startsWith('https://res.cloudinary.com/')) {
    throw new Error('Respuesta inesperada del servidor de imágenes.')
  }
  return data.secure_url
}
