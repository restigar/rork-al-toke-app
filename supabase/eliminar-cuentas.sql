-- Al Toke: al eliminar un cliente o comercio se borra también su usuario de acceso,
-- así el correo queda libre. Pegar completo en Supabase > SQL Editor > Run.
-- ATENCIÓN: el paso 3 borra DEFINITIVAMENTE los usuarios que no están en clientes ni en comercios
-- (salvo info@al-toke.com y los marcados como administrador). Se puede ejecutar más de una vez.

-- 1) La app la usa en "Eliminar cuenta": cada usuario solo puede borrarse a sí mismo.
create or replace function public.eliminar_mi_cuenta() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sesión requerida';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.eliminar_mi_cuenta() from public, anon;
grant execute on function public.eliminar_mi_cuenta() to authenticated;

-- 2) Si borrás un perfil desde el panel (tablas clientes o comercios),
--    se borra también el usuario, salvo que todavía tenga el otro perfil.
create or replace function public.borrar_usuario_sin_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.clientes where id = old.id)
     and not exists (select 1 from public.comercios where id = old.id) then
    delete from auth.users where id = old.id;
  end if;
  return old;
end;
$$;

drop trigger if exists al_borrar_cliente on public.clientes;
create trigger al_borrar_cliente after delete on public.clientes
  for each row execute function public.borrar_usuario_sin_perfil();
drop trigger if exists al_borrar_comercio on public.comercios;
create trigger al_borrar_comercio after delete on public.comercios
  for each row execute function public.borrar_usuario_sin_perfil();

-- 3) Limpieza: quedan solo los usuarios cargados en clientes o comercios.
--    Al terminar muestra los correos que se borraron y quedaron libres.
delete from auth.users u
where not exists (select 1 from public.clientes c where c.id = u.id)
  and not exists (select 1 from public.comercios m where m.id = u.id)
  and lower(coalesce(u.email, '')) <> 'info@al-toke.com'
  and coalesce(u.raw_app_meta_data->>'role', '') <> 'admin'
returning u.email as correo_liberado;
