-- Rifas de clientes. Pegar completo en Supabase > SQL Editor > Run.
create table if not exists public.rifas (
  id               text primary key,
  cliente_id       uuid not null references auth.users(id) on delete cascade,
  cliente_nombre   text not null default '',
  titulo           text not null,
  descripcion      text not null default '',
  precio           numeric not null default 0 check (precio >= 0),
  fecha_sorteo     date not null,
  cantidad_numeros integer not null check (cantidad_numeros between 1 and 1000),
  vendidos         integer[] not null default '{}',
  sorteada         boolean not null default false,
  imagen_url       text,
  direccion        text,
  numero_contacto  text,
  ubicacion        jsonb,
  created_at       timestamptz not null default now()
);
create index if not exists idx_rifas_cliente on public.rifas (cliente_id);
create index if not exists idx_rifas_sorteo  on public.rifas (fecha_sorteo);

alter table public.rifas enable row level security;
drop policy if exists "rifas_lectura" on public.rifas;
create policy "rifas_lectura" on public.rifas for select using (true);
drop policy if exists "rifas_insertar_propia" on public.rifas;
create policy "rifas_insertar_propia" on public.rifas for insert to authenticated
  with check (auth.uid() = cliente_id);
drop policy if exists "rifas_actualizar_propia" on public.rifas;
create policy "rifas_actualizar_propia" on public.rifas for update to authenticated
  using (auth.uid() = cliente_id) with check (auth.uid() = cliente_id);
drop policy if exists "rifas_borrar_propia" on public.rifas;
create policy "rifas_borrar_propia" on public.rifas for delete to authenticated
  using (auth.uid() = cliente_id);

-- Reglas: sorteo dentro de los próximos 30 días y máximo 2 rifas activas por cliente.
create or replace function public.validar_rifa() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  activas integer;
  habilitadas boolean;
begin
  -- Interruptor: hasta tener las autorizaciones legales, no se aceptan rifas.
  select coalesce((valor->>'habilitadas')::boolean, false) into habilitadas
    from public.app_config where clave = 'rifas';
  if habilitadas is not true then
    raise exception 'Las rifas todavía no están habilitadas.';
  end if;
  if tg_op = 'INSERT' or new.fecha_sorteo is distinct from old.fecha_sorteo then
    if new.fecha_sorteo < hoy or new.fecha_sorteo > hoy + 30 then
      raise exception 'La fecha de sorteo debe estar entre hoy y los próximos 30 días.';
    end if;
  end if;
  if tg_op = 'INSERT' or (old.sorteada and not new.sorteada) then
    perform pg_advisory_xact_lock(hashtext(new.cliente_id::text));
    select count(*) into activas from public.rifas
      where cliente_id = new.cliente_id and id <> new.id
        and not sorteada and fecha_sorteo >= hoy;
    if activas >= 2 then
      raise exception 'Ya tenés 2 rifas activas. Cuando se sortee una vas a poder cargar otra.';
    end if;
  end if;
  if exists (select 1 from unnest(new.vendidos) n where n < 0 or n >= new.cantidad_numeros) then
    raise exception 'Hay números vendidos fuera del rango de la rifa.';
  end if;
  return new;
end $$;
drop trigger if exists trg_validar_rifa on public.rifas;
create trigger trg_validar_rifa before insert or update on public.rifas
  for each row execute function public.validar_rifa();

-- Interruptor de rifas (por defecto bloqueadas). Para habilitarlas en el futuro,
-- cuando estén las autorizaciones: update public.app_config set valor = '{"habilitadas": true}' where clave = 'rifas';
insert into public.app_config (clave, valor) values ('rifas', '{"habilitadas": false}'::jsonb)
  on conflict (clave) do nothing;
