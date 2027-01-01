-- Al Toke: paso 2. Borra DEFINITIVAMENTE los correos que mostró la vista previa del paso 1.
delete from auth.users u
where not exists (select 1 from public.clientes c where c.id = u.id)
  and not exists (select 1 from public.comercios m where m.id = u.id)
  and not public.es_cuenta_protegida(u.id)
returning u.email as correo_liberado;
