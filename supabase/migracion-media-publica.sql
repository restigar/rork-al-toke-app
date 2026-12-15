-- ============================================================
-- AL TOKE APP — Fotos y videos visibles para todos
-- Pegar completo en: Supabase Dashboard → SQL Editor → Run
-- (Se puede ejecutar varias veces sin error)
--
-- Hace:
--   1) Marca públicos los 3 buckets (ofertas-public, comercios-public,
--      clientes-private) para que cualquier celular vea las fotos/videos.
--   2) Lectura pública + escritura SOLO del dueño en los 3 buckets.
--      La carpeta raíz del archivo debe ser el uid del usuario
--      (también se acepta la forma vieja ofertas/<uid>/...).
--   3) Limpia filas con fotos locales rotas (file://, content://).
-- ============================================================

-- 1) BUCKETS PÚBLICOS
insert into storage.buckets (id, name, public) values
  ('ofertas-public',   'ofertas-public',   true),
  ('comercios-public', 'comercios-public', true),
  ('clientes-private', 'clientes-private', true)
on conflict (id) do update set public = true;

-- 2) POLÍTICAS DE STORAGE
-- Se eliminan las anteriores de estos buckets y se crean de nuevo.
drop policy if exists "ofertas_media_lectura_publica"   on storage.objects;
drop policy if exists "ofertas_media_subir_propia"      on storage.objects;
drop policy if exists "ofertas_media_actualizar_propia" on storage.objects;
drop policy if exists "ofertas_media_borrar_propia"     on storage.objects;
drop policy if exists "comercios_public_select" on storage.objects;
drop policy if exists "comercios_public_insert" on storage.objects;
drop policy if exists "comercios_public_update" on storage.objects;
drop policy if exists "comercios_public_delete" on storage.objects;
drop policy if exists "clientes_private_select" on storage.objects;
drop policy if exists "clientes_private_insert" on storage.objects;
drop policy if exists "clientes_private_update" on storage.objects;
drop policy if exists "clientes_private_delete" on storage.objects;
drop policy if exists "media_publica_lectura"   on storage.objects;
drop policy if exists "media_propia_insert"     on storage.objects;
drop policy if exists "media_propia_update"     on storage.objects;
drop policy if exists "media_propia_delete"     on storage.objects;

-- Lectura: cualquiera (clientes y comercios) ve las fotos/videos
create policy "media_publica_lectura"
  on storage.objects for select
  using (bucket_id in ('ofertas-public', 'comercios-public', 'clientes-private'));

-- Subir: solo dentro de la carpeta propia
create policy "media_propia_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('ofertas-public', 'comercios-public', 'clientes-private')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        bucket_id = 'ofertas-public'
        and (storage.foldername(name))[1] = 'ofertas'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

create policy "media_propia_update"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('ofertas-public', 'comercios-public', 'clientes-private')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        bucket_id = 'ofertas-public'
        and (storage.foldername(name))[1] = 'ofertas'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  )
  with check (
    bucket_id in ('ofertas-public', 'comercios-public', 'clientes-private')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        bucket_id = 'ofertas-public'
        and (storage.foldername(name))[1] = 'ofertas'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

create policy "media_propia_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('ofertas-public', 'comercios-public', 'clientes-private')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        bucket_id = 'ofertas-public'
        and (storage.foldername(name))[1] = 'ofertas'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

-- 3) LIMPIEZA de direcciones locales que quedaron guardadas (se ven rotas en otros celulares).
--    Las ofertas se vuelven a subir solas desde el celular que las cargó.
update public.ofertas
   set imagen_url = null
 where imagen_url ~ '^(file|content|ph|assets-library)://' or imagen_url like '/%';

update public.ofertas_del_dia
   set imagen_url = null
 where imagen_url ~ '^(file|content|ph|assets-library)://' or imagen_url like '/%';

update public.comercios
   set foto_perfil = null
 where foto_perfil ~ '^(file|content|ph|assets-library)://' or foto_perfil like '/%';

update public.clientes
   set foto_perfil = null
 where foto_perfil ~ '^(file|content|ph|assets-library)://' or foto_perfil like '/%';

-- Los archivos de user_uploads de clientes ahora son visibles para todos
update public.user_uploads set is_public = true where is_public = false;

-- LISTO ✅
