-- Permite guardar la dirección o referencia de entrega en el historial.
alter table public.whatsapp_orders
  add column if not exists customer_address text;

notify pgrst, 'reload schema';
