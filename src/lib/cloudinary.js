import { CLOUDINARY_CONFIG } from '../config/storeInfo'

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim()
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim()

export const isCloudinaryConfigured = Boolean(cloudName && uploadPreset)

const MAX_IMAGE_DIMENSION = 1600
const COMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
])

async function compressImageIfNeeded(file) {
  if (
    typeof window === 'undefined' ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml' ||
    file.size <= COMPRESS_THRESHOLD_BYTES
  ) {
    return file
  }

  try {
    const bitmap = await new Promise((resolve, reject) => {
      const img = new Image()
      const objectUrl = URL.createObjectURL(file)
      img.onload = () => {
        URL.revokeObjectURL(objectUrl)
        resolve(img)
      }
      img.onerror = (err) => {
        URL.revokeObjectURL(objectUrl)
        reject(err)
      }
      img.src = objectUrl
    })

    const { naturalWidth: w, naturalHeight: h } = bitmap
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(w, h))
    const targetW = Math.max(1, Math.round(w * scale))
    const targetH = Math.max(1, Math.round(h * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.drawImage(bitmap, 0, 0, targetW, targetH)

    const outputType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg'
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, outputType, 0.84)
    )

    if (!blob || blob.size >= file.size) return file

    const ext = outputType === 'image/webp' ? 'webp' : 'jpg'
    const baseName = (file.name || 'foto').replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.${ext}`, { type: outputType })
  } catch {
    return file
  }
}

export async function uploadImageToCloudinary(file) {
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

  const preparedFile = await compressImageIfNeeded(file)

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
