-- ============================================================================
-- AGREGAR PRECIO DE COSTO (cost_price) A PRODUCTOS Y VARIANTES
-- ============================================================================
-- Nota de despliegue:
-- El bloque final restringe el acceso público (rol `anon`) para que `cost_price`
-- nunca sea visible desde la tienda pública ni vía API anónima.
-- Asegúrate de desplegar el frontend actualizado (que solicita columnas públicas
-- explícitas en `catalogService.js`) antes o inmediatamente después de ejecutar
-- esta migración.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2);

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_cost_price_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_cost_price_check
      CHECK (cost_price IS NULL OR cost_price >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_cost_price_check'
  ) THEN
    ALTER TABLE public.product_variants
      ADD CONSTRAINT product_variants_cost_price_check
      CHECK (cost_price IS NULL OR cost_price >= 0);
  END IF;
END $$;

-- Asegurar que `barcode` también exista en entornos creados desde supa.sql antiguo
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS barcode TEXT;

-- Privacidad: el rol público `anon` puede leer todas las columnas públicas,
-- pero NO `cost_price` (solo administradores autenticados).
REVOKE SELECT ON public.products FROM anon;
GRANT SELECT (
  id,
  category_id,
  name,
  description,
  base_price,
  original_price,
  gender,
  tags,
  is_featured,
  is_active,
  image_url,
  gallery_images,
  stock,
  barcode,
  created_at
) ON public.products TO anon;

REVOKE SELECT ON public.product_variants FROM anon;
GRANT SELECT (
  id,
  product_id,
  variant_type,
  name,
  color_hex,
  price,
  image_url,
  stock,
  is_available,
  created_at
) ON public.product_variants TO anon;

NOTIFY pgrst, 'reload schema';
