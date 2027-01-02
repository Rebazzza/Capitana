-- ============================================================================
-- APERTURA, MOVIMIENTOS Y CIERRE (ARQUEO) DE CAJA DIARIO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cash_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  opened_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  opened_by_name TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  opening_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (opening_amount >= 0 AND opening_amount <= 50000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  closed_by_name TEXT,
  closed_at TIMESTAMPTZ,
  expected_cash NUMERIC(10, 2),
  counted_cash NUMERIC(10, 2) CHECK (counted_cash IS NULL OR (counted_cash >= 0 AND counted_cash <= 100000)),
  difference NUMERIC(10, 2),
  summary_json JSONB,
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 300)
);

-- Solo puede haber una caja abierta a la vez
CREATE UNIQUE INDEX IF NOT EXISTS cash_sessions_single_open_idx
  ON public.cash_sessions (status)
  WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.cash_movements (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('ingreso', 'egreso')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0 AND amount <= 50000),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 2 AND 200),
  created_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cash_movements_session_idx
  ON public.cash_movements (session_id, created_at DESC);

-- Vincular ventas POS a la sesión de caja abierta (opcional, no bloquea ventas si la caja está cerrada)
ALTER TABLE public.whatsapp_orders
  ADD COLUMN IF NOT EXISTS cash_session_id UUID REFERENCES public.cash_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS whatsapp_orders_cash_session_idx
  ON public.whatsapp_orders (cash_session_id)
  WHERE cash_session_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cash_sessions, public.cash_movements TO authenticated;

ALTER TABLE public.cash_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin total sesiones caja" ON public.cash_sessions;
CREATE POLICY "Admin total sesiones caja" ON public.cash_sessions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin total movimientos caja" ON public.cash_movements;
CREATE POLICY "Admin total movimientos caja" ON public.cash_movements
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Actualizar complete_pos_sale para asociar automáticamente la venta a la caja abierta (si existe)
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
