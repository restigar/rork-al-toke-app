-- ============================================================
-- AL TOKE — Turnos de comercio en la nube
-- Pegar completo en: Supabase Dashboard → SQL Editor → Run
-- Agrega la columna `turnos` (jsonb) a public.comercios.
-- Sin esto, los turnos quedan guardados solo en el celular
-- del comercio. Las demás columnas (rubro, redes, ubicación,
-- horarios, esta_de_turno) ya existen en schema.sql.
-- ============================================================

alter table public.comercios
  add column if not exists turnos jsonb not null default '[]'::jsonb;
