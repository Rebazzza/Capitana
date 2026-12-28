-- ============================================================================
-- ENDURECIMIENTO DE SEGURIDAD EN whatsapp_orders (Anti-abuso y validación)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_delivery_zone_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_delivery_zone_check
      CHECK (delivery_zone IN ('recojo', 'ciudad', 'alejadas', 'banos_inca', 'shalom'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_status_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_status_check
      CHECK (status IN ('consultado', 'pagado', 'entregado', 'cancelado'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_subtotal_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_subtotal_check
      CHECK (subtotal >= 0 AND subtotal <= 50000);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_shipping_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_shipping_check
      CHECK (estimated_shipping >= 0 AND estimated_shipping <= 1000);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_customer_name_len_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_customer_name_len_check
      CHECK (customer_name IS NULL OR char_length(customer_name) <= 150);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_customer_address_len_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_customer_address_len_check
      CHECK (customer_address IS NULL OR char_length(customer_address) <= 300);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_orders_items_json_check'
  ) THEN
    ALTER TABLE public.whatsapp_orders
      ADD CONSTRAINT whatsapp_orders_items_json_check
      CHECK (
        jsonb_typeof(items_json) = 'array'
        AND jsonb_array_length(items_json) BETWEEN 1 AND 50
        AND pg_column_size(items_json) <= 32768
      );
  END IF;
END $$;

-- Endurecer política RLS de inserción pública:
-- Un visitante anónimo solo puede crear pedidos en estado 'consultado' con datos válidos.
DROP POLICY IF EXISTS "Insertar pedido whatsapp" ON public.whatsapp_orders;
CREATE POLICY "Insertar pedido whatsapp" ON public.whatsapp_orders
  FOR INSERT
  WITH CHECK (
    status = 'consultado'
    AND delivery_zone IN ('recojo', 'ciudad', 'alejadas', 'banos_inca', 'shalom')
    AND subtotal >= 0
    AND subtotal <= 50000
    AND estimated_shipping >= 0
    AND estimated_shipping <= 1000
    AND jsonb_typeof(items_json) = 'array'
    AND jsonb_array_length(items_json) BETWEEN 1 AND 50
  );

NOTIFY pgrst, 'reload schema';
