-- ============================================================================
-- LIBRO DE RECLAMACIONES VIRTUAL (INDECOPI - Ley N° 29571 / D.S. N° 011-2011-PCM)
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.complaints_code_seq START 1;

CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  complaint_code TEXT UNIQUE NOT NULL,
  consumer_name TEXT NOT NULL CHECK (char_length(trim(consumer_name)) BETWEEN 2 AND 150),
  document_type TEXT NOT NULL CHECK (document_type IN ('DNI', 'CE', 'Pasaporte', 'RUC')),
  document_number TEXT NOT NULL CHECK (char_length(trim(document_number)) BETWEEN 6 AND 20),
  address TEXT NOT NULL CHECK (char_length(trim(address)) BETWEEN 5 AND 250),
  phone TEXT NOT NULL CHECK (char_length(trim(phone)) BETWEEN 6 AND 30),
  email TEXT NOT NULL CHECK (char_length(trim(email)) BETWEEN 5 AND 150),
  is_minor BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_name TEXT CHECK (guardian_name IS NULL OR char_length(trim(guardian_name)) <= 150),
  item_type TEXT NOT NULL CHECK (item_type IN ('producto', 'servicio')),
  claimed_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (claimed_amount >= 0),
  order_reference TEXT CHECK (order_reference IS NULL OR char_length(trim(order_reference)) <= 100),
  item_description TEXT NOT NULL CHECK (char_length(trim(item_description)) BETWEEN 3 AND 300),
  complaint_type TEXT NOT NULL CHECK (complaint_type IN ('reclamo', 'queja')),
  detail TEXT NOT NULL CHECK (char_length(trim(detail)) BETWEEN 10 AND 2000),
  consumer_request TEXT NOT NULL CHECK (char_length(trim(consumer_request)) BETWEEN 5 AND 1000),
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'en_proceso', 'respondido')),
  provider_response TEXT CHECK (provider_response IS NULL OR char_length(trim(provider_response)) <= 2000),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Permisos: solo administradores pueden leer/actualizar/eliminar reclamaciones.
-- Los consumidores registran su hoja únicamente mediante el RPC submit_complaint
-- (evita exponer SELECT sobre datos personales a visitantes anónimos).
GRANT SELECT, UPDATE, DELETE ON public.complaints TO authenticated;

ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin total reclamaciones" ON public.complaints;
CREATE POLICY "Admin total reclamaciones" ON public.complaints
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.submit_complaint(
  p_consumer_name TEXT,
  p_document_type TEXT,
  p_document_number TEXT,
  p_address TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_is_minor BOOLEAN,
  p_guardian_name TEXT,
  p_item_type TEXT,
  p_claimed_amount NUMERIC,
  p_order_reference TEXT,
  p_item_description TEXT,
  p_complaint_type TEXT,
  p_detail TEXT,
  p_consumer_request TEXT
)
RETURNS TABLE (complaint_code TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_created TIMESTAMPTZ;
  v_year TEXT := to_char(NOW() AT TIME ZONE 'America/Lima', 'YYYY');
  v_seq BIGINT;
BEGIN
  IF COALESCE(p_is_minor, FALSE) AND char_length(trim(COALESCE(p_guardian_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Debe indicar el nombre del padre, madre o tutor si el reclamante es menor de edad.';
  END IF;

  v_seq := nextval('public.complaints_code_seq');
  v_code := 'CAP-' || v_year || '-' || lpad(v_seq::TEXT, 4, '0');

  INSERT INTO public.complaints (
    complaint_code,
    consumer_name,
    document_type,
    document_number,
    address,
    phone,
    email,
    is_minor,
    guardian_name,
    item_type,
    claimed_amount,
    order_reference,
    item_description,
    complaint_type,
    detail,
    consumer_request
  ) VALUES (
    v_code,
    trim(p_consumer_name),
    trim(p_document_type),
    trim(p_document_number),
    trim(p_address),
    trim(p_phone),
    trim(p_email),
    COALESCE(p_is_minor, FALSE),
    NULLIF(trim(COALESCE(p_guardian_name, '')), ''),
    trim(p_item_type),
    GREATEST(COALESCE(p_claimed_amount, 0), 0),
    NULLIF(trim(COALESCE(p_order_reference, '')), ''),
    trim(p_item_description),
    trim(p_complaint_type),
    trim(p_detail),
    trim(p_consumer_request)
  )
  RETURNING complaints.complaint_code, complaints.created_at
  INTO v_code, v_created;

  RETURN QUERY SELECT v_code, v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_complaint(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.submit_complaint(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT
) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
