-- ============================================================================
-- AGREGAR PRECIO DE COSTO (cost_price) A PRODUCTOS Y VARIANTES
-- ============================================================================

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2);

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2);

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_cost_price_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_cost_price_check
  CHECK (cost_price IS NULL OR cost_price >= 0);

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_cost_price_check;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_cost_price_check
  CHECK (cost_price IS NULL OR cost_price >= 0);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS barcode TEXT;

-- Privacidad: el rol público `anon` puede leer columnas públicas, pero NO `cost_price`
REVOKE SELECT ON public.products FROM anon;
GRANT SELECT (
  id, category_id, name, description, base_price, original_price,
  gender, tags, is_featured, is_active, image_url, gallery_images,
  stock, barcode, created_at
) ON public.products TO anon;

REVOKE SELECT ON public.product_variants FROM anon;
GRANT SELECT (
  id, product_id, variant_type, name, color_hex, price,
  image_url, stock, is_available, created_at
) ON public.product_variants TO anon;

NOTIFY pgrst, 'reload schema';
