-- Al Toke: valoraciones de clientes a comercios (1 a 5 estrellas + comentario).
-- Pegar completo en Supabase > SQL Editor > Run. Se puede ejecutar más de una vez.
-- Una valoración por cliente y comercio: si vuelve a valorar, se actualiza la anterior.

create table if not exists public.valoraciones (
  id             uuid primary key default gen_random_uuid(),
  comercio_id    uuid not null references auth.users(id) on delete cascade,
  cliente_id     uuid not null references auth.users(id) on delete cascade,
  cliente_nombre text not null default 'Cliente',
  estrellas      int not null check (estrellas between 1 and 5),
  comentario     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (comercio_id, cliente_id)
);
create index if not exists idx_valoraciones_comercio on public.valoraciones (comercio_id, created_at desc);

alter table public.valoraciones enable row level security;

drop policy if exists "valoraciones_lectura_publica" on public.valoraciones;
create policy "valoraciones_lectura_publica"
  on public.valoraciones for select using (true);

drop policy if exists "valoraciones_insertar_propia" on public.valoraciones;
create policy "valoraciones_insertar_propia"
  on public.valoraciones for insert to authenticated
  with check (auth.uid() = cliente_id);

drop policy if exists "valoraciones_actualizar_propia" on public.valoraciones;
create policy "valoraciones_actualizar_propia"
  on public.valoraciones for update to authenticated
  using (auth.uid() = cliente_id) with check (auth.uid() = cliente_id);

drop policy if exists "valoraciones_borrar_propia" on public.valoraciones;
create policy "valoraciones_borrar_propia"
  on public.valoraciones for delete to authenticated
  using (auth.uid() = cliente_id);
