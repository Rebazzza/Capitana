export const STORE_INFO = {
  brandName: 'Capitana Accesorios y Regalos',
  shortName: 'Capitana',
  city: 'Cajamarca, Perú',
  address: 'Iquique 171, Cajamarca, Perú',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Iquique+171%2C+Cajamarca%2C+Per%C3%BA',
  whatsappPhone: '51961369237',
  whatsappDisplay: '+51 961 369 237',
  legal: {
    razonSocial:
      import.meta.env.VITE_LEGAL_RAZON_SOCIAL?.trim() || 'Capitana Accesorios y Regalos',
    ruc: import.meta.env.VITE_LEGAL_RUC?.trim() || 'Por actualizar (RUC)',
    email: import.meta.env.VITE_LEGAL_EMAIL?.trim() || 'contacto@capitana.pe',
    responseBusinessDays: 15,
    lastUpdated: '24 de diciembre de 2026',
  },
  schedule: [
    { days: 'Lunes a Viernes', hours: '6:30 pm a 10:00 pm' },
    { days: 'Sábado', hours: '2:00 pm a 8:00 pm' },
    { days: 'Domingo', hours: 'Horario rotativo' },
  ],
  socials: {
    instagram: 'https://www.instagram.com/capitanaregaloscajamarca/',
    tiktokPrimary: 'https://www.tiktok.com/@capitanacajamarca',
    tiktokSecondary: 'https://www.tiktok.com/@capitana.cajamarcapro',
    facebook: 'https://www.facebook.com/capitanacajamarca',
  },
}

export const SOCIAL_LINKS = [
  {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'Instagram',
    handle: '@capitanaregaloscajamarca',
    desc: 'Nuevos ingresos, tonos en vivo y promos semanales.',
    url: STORE_INFO.socials.instagram,
  },
  {
    id: 'tiktokPrimary',
    name: 'TikTok Principal',
    shortName: 'TikTok',
    handle: '@capitanacajamarca',
    desc: 'Unboxings, swatches y demostraciones de productos.',
    url: STORE_INFO.socials.tiktokPrimary,
  },
  {
    id: 'tiktokSecondary',
    name: 'TikTok Secundario',
    shortName: 'TikTok',
    handle: '@capitana.cajamarcapro',
    desc: 'Ideas de regalos, tips y recomendaciones.',
    url: STORE_INFO.socials.tiktokSecondary,
  },
  {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'Facebook',
    handle: 'Capitana Cajamarca',
    desc: 'Catálogo actualizado y novedades de tienda.',
    url: STORE_INFO.socials.facebook,
  },
]

export const CLOUDINARY_CONFIG = {
  folder: 'capitana-productos',
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
  maxFileSizeLabel: '5 MB',
}

export const DEFAULT_VARIANT_COLOR = '#5B1B82'

export const DELIVERY_ZONES = [
  {
    id: 'recojo',
    label: 'Recojo en tienda presencial (Cajamarca)',
    description: 'Iquique 171, Cajamarca • Coordinamos horario de recojo por WhatsApp',
    priceLabel: 'S/ 0.00 (Gratis)',
    estimatedShipping: 0,
    minShipping: 0,
    maxShipping: 0,
    isFree: true,
    requiresAddress: false,
  },
  {
    id: 'ciudad',
    label: 'Delivery Cajamarca Ciudad',
    description: 'Entrega en zona urbana de Cajamarca',
    priceLabel: 'S/ 6.00 – S/ 7.00',
    estimatedShipping: 6.5,
    minShipping: 6,
    maxShipping: 7,
    isFree: false,
    requiresAddress: true,
  },
  {
    id: 'alejadas',
    label: 'Delivery Zonas Alejadas (Cajamarca)',
    description: 'Zonas periféricas de Cajamarca',
    priceLabel: 'S/ 8.00 – S/ 10.00',
    estimatedShipping: 9.0,
    minShipping: 8,
    maxShipping: 10,
    isFree: false,
    requiresAddress: true,
  },
  {
    id: 'banos_inca',
    label: 'Delivery Baños del Inca',
    description: 'Previa coordinación por WhatsApp',
    priceLabel: 'Aprox. S/ 12.00 – S/ 15.00',
    estimatedShipping: 13.5,
    minShipping: 12,
    maxShipping: 15,
    isFree: false,
    requiresAddress: true,
  },
  {
    id: 'shalom',
    label: 'Envíos a Provincias y Distritos (Agencia a coordinar)',
    description: 'Envío nacional vía Shalom u otra agencia a coordinar por WhatsApp',
    priceLabel: 'Costo a coordinar',
    estimatedShipping: 0,
    minShipping: null,
    maxShipping: null,
    isFree: false,
    requiresAddress: true,
  },
]

export const VARIANT_TYPE_LABELS = {
  tono: 'Tono',
  modelo: 'Modelo',
  aroma: 'Aroma',
  talla: 'Talla',
}

export const GENDER_LABELS = {
  mujer: 'Para Ella',
  hombre: 'Para Él',
  unisex: 'Unisex',
}

export const COLLECTION_TAGS = [
  { slug: 'licencia', label: 'Colección Licencias' },
  { slug: 'dia-del-novio', label: 'Día del Novio' },
  { slug: 'regalo', label: 'Regalo Ideal' },
]

export const ORDER_STATUS_CONFIG = {
  consultado: { label: 'Consultado', color: 'bg-capitana-lilac text-capitana-purple' },
  pagado: { label: 'Pagado', color: 'bg-blue-100 text-blue-800' },
  entregado: { label: 'Entregado', color: 'bg-emerald-100 text-emerald-800' },
  cancelado: { label: 'Cancelado', color: 'bg-red-100 text-red-800' },
}

export const PAYMENT_METHOD_CONFIG = {
  efectivo: { label: 'Efectivo', color: 'bg-emerald-100 text-emerald-800' },
  yape: { label: 'Yape', color: 'bg-purple-100 text-purple-800' },
  plin: { label: 'Plin', color: 'bg-cyan-100 text-cyan-800' },
  tarjeta: { label: 'Tarjeta', color: 'bg-blue-100 text-blue-800' },
  mixto: { label: 'Mixto', color: 'bg-amber-100 text-amber-800' },
}

export const COMPLAINT_STATUS_CONFIG = {
  pendiente: { label: 'Pendiente', color: 'bg-amber-100 text-amber-900' },
  en_proceso: { label: 'En revisión', color: 'bg-blue-100 text-blue-800' },
  respondido: { label: 'Respondido', color: 'bg-emerald-100 text-emerald-800' },
}
