-- ============================================================================
-- POS FASE 2: CÓDIGO DE BARRAS POR VARIANTE + PAGOS MIXTOS DESGLOSADOS
-- ============================================================================

-- 1. Código de barras propio en product_variants (opcional, único si se llena)
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS barcode TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS product_variants_barcode_unique_idx
  ON public.product_variants (lower(trim(barcode)))
  WHERE barcode IS NOT NULL AND trim(barcode) <> '';

-- 2. Desglose de pago mixto en whatsapp_orders (ej. [{"method":"efectivo","amount":20},{"method":"yape","amount":35}])
ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS payment_breakdown JSONB;

ALTER TABLE public.whatsapp_orders
  DROP CONSTRAINT IF EXISTS whatsapp_orders_payment_breakdown_check;
ALTER TABLE public.whatsapp_orders
  ADD CONSTRAINT whatsapp_orders_payment_breakdown_check
  CHECK (
    payment_breakdown IS NULL
    OR (
      jsonb_typeof(payment_breakdown) = 'array'
      AND jsonb_array_length(payment_breakdown) BETWEEN 1 AND 5
    )
  );

-- 3. Actualizar complete_pos_sale para aceptar p_payment_breakdown opcional
DROP FUNCTION IF EXISTS public.complete_pos_sale(JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.complete_pos_sale(
  p_items JSONB,
  p_payment_method TEXT,
  p_discount NUMERIC DEFAULT 0,
  p_cash_received NUMERIC DEFAULT NULL,
  p_customer_name TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_payment_breakdown JSONB DEFAULT NULL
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
  v_leg JSONB;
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
  v_cash_portion NUMERIC(10, 2) := 0;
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
  v_open_session_id UUID;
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

  SELECT cs.id INTO v_open_session_id
  FROM public.cash_sessions cs
  WHERE cs.status = 'open'
  ORDER BY cs.opened_at DESC
  LIMIT 1;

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
  ELSIF p_payment_method = 'mixto' AND p_cash_received IS NOT NULL AND p_payment_breakdown IS NOT NULL THEN
    FOR v_leg IN SELECT * FROM jsonb_array_elements(p_payment_breakdown)
    LOOP
      IF v_leg->>'method' = 'efectivo' THEN
        v_cash_portion := v_cash_portion + GREATEST(0, COALESCE((v_leg->>'amount')::NUMERIC, 0));
      END IF;
    END LOOP;
    IF v_cash_portion > 0 THEN
      v_change := GREATEST(0, p_cash_received - v_cash_portion);
    END IF;
  END IF;

  v_seq := nextval('public.pos_sale_code_seq');
  v_sale_code := 'POS-' || v_year || '-' || lpad(v_seq::TEXT, 4, '0');

  INSERT INTO public.whatsapp_orders (
    channel,
    sale_code,
    cash_session_id,
    customer_name,
    delivery_zone,
    estimated_shipping,
    subtotal,
    discount,
    total,
    payment_method,
    payment_breakdown,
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
    v_open_session_id,
    COALESCE(NULLIF(trim(COALESCE(p_customer_name, '')), ''), 'Venta en Tienda'),
    'recojo',
    0,
    v_subtotal,
    v_discount,
    v_total,
    p_payment_method,
    CASE WHEN p_payment_method = 'mixto' THEN p_payment_breakdown ELSE NULL END,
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

REVOKE ALL ON FUNCTION public.complete_pos_sale(JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_pos_sale(JSONB, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';
