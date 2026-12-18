-- Limpia rutas locales del celular (file://, content://) guardadas por error
-- como foto de perfil. Después, cada dueño vuelve a subir su foto desde la app.
update public.comercios set foto_perfil = null
where foto_perfil ~ '^(file|content|ph|assets-library)://' or foto_perfil like '/%';

update public.clientes set foto_perfil = null
where foto_perfil ~ '^(file|content|ph|assets-library)://' or foto_perfil like '/%';

update public.ofertas set imagen_url = null
where imagen_url ~ '^(file|content|ph|assets-library)://' or imagen_url like '/%';

update public.ofertas_del_dia set imagen_url = null
where imagen_url ~ '^(file|content|ph|assets-library)://' or imagen_url like '/%';
