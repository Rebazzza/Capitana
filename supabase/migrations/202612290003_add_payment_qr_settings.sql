-- ============================================================================
-- CONFIGURACIÓN DE TIENDA (QRs de Yape / Plin para Punto de Venta)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.store_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_settings TO authenticated;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin total configuracion" ON public.store_settings;
CREATE POLICY "Admin total configuracion" ON public.store_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';
