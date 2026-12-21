import { CLOUDINARY_CONFIG } from '../config/storeInfo'

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim()
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim()

export const isCloudinaryConfigured = Boolean(cloudName && uploadPreset)

export async function uploadImageToCloudinary(file) {
  if (!isCloudinaryConfigured) {
    throw new Error(
      'Cloudinary no está configurado. Verifica VITE_CLOUDINARY_CLOUD_NAME y VITE_CLOUDINARY_UPLOAD_PRESET en .env.'
    )
  }

  if (!file) {
    throw new Error('No se seleccionó ningún archivo.')
  }

  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen (JPG, PNG, WebP, etc.).')
  }

  if (file.size > CLOUDINARY_CONFIG.maxFileSizeBytes) {
    throw new Error(
      `La imagen supera el límite de ${CLOUDINARY_CONFIG.maxFileSizeLabel}. Comprímela antes de subirla.`
    )
  }

  const formData = new FormData()
  formData.append('file', file)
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
  return data.secure_url
}
