-- ============================================================================
-- PUNTO DE VENTA (POS) - COLUMNAS EN whatsapp_orders + RPC ATÓMICO DE VENTA
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.pos_sale_code_seq START 1;

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'whatsapp';

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS sale_code TEXT;

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS payment_method TEXT;

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS discount NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS total NUMERIC(10, 2);

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS cash_received NUMERIC(10, 2);

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS change_given NUMERIC(10, 2);

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS total_cost NUMERIC(10, 2);

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS profit NUMERIC(10, 2);

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS sold_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL;

ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.whatsapp_orders
  DROP CONSTRAINT IF EXISTS whatsapp_orders_channel_check;
ALTER TABLE public.whatsapp_orders
  ADD CONSTRAINT whatsapp_orders_channel_check
  CHECK (channel IN ('whatsapp', 'pos'));

ALTER TABLE public.whatsapp_orders
  DROP CONSTRAINT IF EXISTS whatsapp_orders_payment_method_check;
ALTER TABLE public.whatsapp_orders
  ADD CONSTRAINT whatsapp_orders_payment_method_check
  CHECK (payment_method IS NULL OR payment_method IN ('efectivo', 'yape', 'plin', 'tarjeta', 'mixto'));

ALTER TABLE public.whatsapp_orders
  DROP CONSTRAINT IF EXISTS whatsapp_orders_discount_check;
ALTER TABLE public.whatsapp_orders
  ADD CONSTRAINT whatsapp_orders_discount_check
  CHECK (discount >= 0 AND discount <= 50000);

ALTER TABLE public.whatsapp_orders
  DROP CONSTRAINT IF EXISTS whatsapp_orders_notes_len_check;
ALTER TABLE public.whatsapp_orders
  ADD CONSTRAINT whatsapp_orders_notes_len_check
  CHECK (notes IS NULL OR char_length(notes) <= 300);

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_orders_sale_code_unique_idx
  ON public.whatsapp_orders (sale_code)
  WHERE sale_code IS NOT NULL;

-- Reforzar política de inserción pública para que visitantes solo creen pedidos 'whatsapp'
DROP POLICY IF EXISTS "Insertar pedido whatsapp" ON public.whatsapp_orders;
CREATE POLICY "Insertar pedido whatsapp" ON public.whatsapp_orders
  FOR INSERT
  WITH CHECK (
    channel = 'whatsapp'
    AND status = 'consultado'
    AND delivery_zone IN ('recojo', 'ciudad', 'alejadas', 'banos_inca', 'shalom')
    AND subtotal >= 0
    AND subtotal <= 50000
    AND estimated_shipping >= 0
    AND estimated_shipping <= 1000
    AND discount = 0
    AND jsonb_typeof(items_json) = 'array'
    AND jsonb_array_length(items_json) BETWEEN 1 AND 50
  );

-- Función atómica para registrar una venta en el Punto de Venta y descontar stock
CREATE OR REPLACE FUNCTION public.complete_pos_sale(
  p_items JSONB,
  p_payment_method TEXT,
  p_discount NUMERIC DEFAULT 0,
  p_cash_received NUMERIC DEFAULT NULL,
  p_customer_name TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  sale_code TEXT,
  subtotal NUMERIC,
  discount NUMERIC,
  total NUMERIC,
  change_given NUMERIC,
  created_at TIMESTAMPTZ,
  warnings TEXT[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_item JSONB;
  v_product_id UUID;
  v_variant_id UUID;
  v_qty INT;
  v_unit_price NUMERIC(10, 2);
  v_unit_cost NUMERIC(10, 2);
  v_subtotal NUMERIC(10, 2) := 0;
  v_discount NUMERIC(10, 2) := GREATEST(0, COALESCE(p_discount, 0));
  v_total NUMERIC(10, 2) := 0;
  v_total_cost NUMERIC(10, 2) := 0;
  v_has_any_cost BOOLEAN := FALSE;
  v_profit NUMERIC(10, 2) := NULL;
  v_change NUMERIC(10, 2) := NULL;
  v_current_stock INT;
  v_next_stock INT;
  v_parent_total_stock INT;
  v_warnings TEXT[] := '{}';
  v_year TEXT := to_char(NOW() AT TIME ZONE 'America/Lima', 'YYYY');
  v_seq BIGINT;
  v_sale_code TEXT;
  v_order_id UUID;
  v_created TIMESTAMPTZ;
  v_label TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo administradores autorizados pueden registrar ventas POS.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 THEN
    RAISE EXCEPTION 'La venta debe incluir al menos un producto.';
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Una venta POS admite hasta 50 líneas de producto.';
  END IF;

  IF p_payment_method NOT IN ('efectivo', 'yape', 'plin', 'tarjeta', 'mixto') THEN
    RAISE EXCEPTION 'Método de pago inválido.';
  END IF;

  -- Recorrer ítems para calcular totales y descontar stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := NULLIF(v_item->>'product_id', '')::UUID;
    v_variant_id := NULLIF(v_item->>'variant_id', '')::UUID;
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INT, 1));
    v_unit_price := GREATEST(0, COALESCE((v_item->>'unit_price')::NUMERIC, 0));
    v_unit_cost := CASE
      WHEN v_item ? 'unit_cost' AND NULLIF(v_item->>'unit_cost', '') IS NOT NULL
      THEN GREATEST(0, (v_item->>'unit_cost')::NUMERIC)
      ELSE NULL
    END;
    v_label := COALESCE(NULLIF(v_item->>'product_name', ''), 'Producto');
    IF NULLIF(v_item->>'variant_name', '') IS NOT NULL THEN
      v_label := v_label || ' (' || (v_item->>'variant_name') || ')';
    END IF;

    v_subtotal := v_subtotal + (v_unit_price * v_qty);
    IF v_unit_cost IS NOT NULL THEN
      v_has_any_cost := TRUE;
      v_total_cost := v_total_cost + (v_unit_cost * v_qty);
    END IF;

    IF v_variant_id IS NOT NULL THEN
      SELECT pv.stock INTO v_current_stock
      FROM public.product_variants pv
      WHERE pv.id = v_variant_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_current_stock < v_qty THEN
          v_warnings := array_append(
            v_warnings,
            format('"%s" solo tenía %s en stock (quedó en 0)', v_label, v_current_stock)
          );
        END IF;
        v_next_stock := GREATEST(0, v_current_stock - v_qty);

        UPDATE public.product_variants
        SET stock = v_next_stock,
            is_available = (v_next_stock > 0)
        WHERE product_variants.id = v_variant_id;

        IF v_product_id IS NOT NULL THEN
          SELECT COALESCE(SUM(pv.stock), 0) INTO v_parent_total_stock
          FROM public.product_variants pv
          WHERE pv.product_id = v_product_id;

          UPDATE public.products
          SET stock = v_parent_total_stock
          WHERE products.id = v_product_id;
        END IF;
      END IF;
    ELSIF v_product_id IS NOT NULL THEN
      SELECT p.stock INTO v_current_stock
      FROM public.products p
      WHERE p.id = v_product_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_current_stock < v_qty THEN
          v_warnings := array_append(
            v_warnings,
            format('"%s" solo tenía %s en stock (quedó en 0)', v_label, v_current_stock)
          );
        END IF;
        v_next_stock := GREATEST(0, v_current_stock - v_qty);

        UPDATE public.products
        SET stock = v_next_stock
        WHERE products.id = v_product_id;
      END IF;
    END IF;
  END LOOP;

  IF v_discount > v_subtotal THEN
    v_discount := v_subtotal;
  END IF;

  v_total := GREATEST(0, v_subtotal - v_discount);

  IF v_has_any_cost THEN
    v_profit := v_total - v_total_cost;
  ELSE
    v_total_cost := NULL;
    v_profit := NULL;
  END IF;

  IF p_payment_method = 'efectivo' AND p_cash_received IS NOT NULL THEN
    v_change := GREATEST(0, p_cash_received - v_total);
  END IF;

  v_seq := nextval('public.pos_sale_code_seq');
  v_sale_code := 'POS-' || v_year || '-' || lpad(v_seq::TEXT, 4, '0');

  INSERT INTO public.whatsapp_orders (
    channel,
    sale_code,
    customer_name,
    delivery_zone,
    estimated_shipping,
    subtotal,
    discount,
    total,
    payment_method,
    cash_received,
    change_given,
    total_cost,
    profit,
    sold_by,
    notes,
    items_json,
    status
  ) VALUES (
    'pos',
    v_sale_code,
    COALESCE(NULLIF(trim(COALESCE(p_customer_name, '')), ''), 'Venta en Tienda'),
    'recojo',
    0,
    v_subtotal,
    v_discount,
    v_total,
    p_payment_method,
    p_cash_received,
    v_change,
    v_total_cost,
    v_profit,
    auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_items,
    'entregado'
  )
  RETURNING whatsapp_orders.id, whatsapp_orders.created_at
  INTO v_order_id, v_created;

  RETURN QUERY SELECT
    v_order_id,
    v_sale_code,
    v_subtotal,
    v_discount,
    v_total,
    v_change,
    v_created,
    v_warnings;
END;
$fn$;

REVOKE ALL ON FUNCTION public.complete_pos_sale(JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_pos_sale(JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
