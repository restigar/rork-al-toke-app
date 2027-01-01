-- Al Toke: paso 1. NO borra nada. Pegar completo en Supabase > SQL Editor > Run.
-- Al final muestra los correos que borraría eliminar-cuentas-limpieza.sql.

-- Cuentas protegidas: nunca se borran. Agregá acá otros correos de administrador.
create or replace function public.es_cuenta_protegida(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users u where u.id = p_id
    and (lower(coalesce(u.email, '')) in ('info@al-toke.com')
         or coalesce(u.raw_app_meta_data->>'role', '') = 'admin'));
$$;
revoke all on function public.es_cuenta_protegida(uuid) from public, anon, authenticated;

-- 1) La app la usa en "Eliminar cuenta": cada usuario solo puede borrarse a sí mismo.
create or replace function public.eliminar_mi_cuenta() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sesión requerida';
  end if;
  if public.es_cuenta_protegida(auth.uid()) then
    raise exception 'Cuenta protegida';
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
  if not public.es_cuenta_protegida(old.id)
     and not exists (select 1 from public.clientes where id = old.id)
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

-- Vista previa: estos se borrarían en el paso 2.
select u.email as correo_a_borrar, u.created_at from auth.users u
where not exists (select 1 from public.clientes c where c.id = u.id)
  and not exists (select 1 from public.comercios m where m.id = u.id)
  and not public.es_cuenta_protegida(u.id)
order by u.created_at;
