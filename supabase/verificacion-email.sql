-- Verificación de correo de Al Toke. Pegar completo en Supabase > SQL Editor > Run.
-- Si ya existe alguno de estos objetos, se detiene sin cambiar nada.
do $$ begin
  if to_regclass('public.email_verifications') is not null
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public'
                  and p.proname in ('is_email_verified','register_verification_send','mark_email_verified')) then
    raise exception 'Ya existen objetos de verificación. No se cambió nada.';
  end if;
end $$;

create table public.email_verifications (
  email        text primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  last_sent_at timestamptz,
  verified_at  timestamptz
);
-- Sin políticas: solo se accede por las funciones de abajo.
alter table public.email_verifications enable row level security;

create function public.register_verification_send(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(p_email));
  v_user uuid;
  v_ultimo timestamptz;
  v_faltan integer;
begin
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user is null then
    return jsonb_build_object('permitido', true, 'segundos_restantes', 0);
  end if;
  insert into public.email_verifications (email, user_id) values (v_email, v_user)
    on conflict (email) do nothing;
  select last_sent_at into v_ultimo from public.email_verifications where email = v_email for update;
  v_faltan := ceil(150 - extract(epoch from (now() - v_ultimo)));
  if v_faltan > 0 then
    return jsonb_build_object('permitido', false, 'segundos_restantes', v_faltan);
  end if;
  update public.email_verifications set last_sent_at = now(), user_id = v_user where email = v_email;
  return jsonb_build_object('permitido', true, 'segundos_restantes', 0);
end $$;

-- Solo marca como verificado si la sesión se abrió ingresando un código del correo.
create function public.mark_email_verified() returns boolean
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if auth.uid() is null or not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'otp'
  ) then
    return false;
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  insert into public.email_verifications (email, user_id, verified_at) values (v_email, auth.uid(), now())
    on conflict (email) do update set user_id = excluded.user_id, verified_at = now();
  return true;
end $$;

create function public.is_email_verified() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.email_verifications v join auth.users u on u.id = v.user_id
    where v.user_id = auth.uid() and v.verified_at is not null and v.email = lower(u.email)
  );
$$;

revoke execute on function public.register_verification_send(text),
  public.mark_email_verified(), public.is_email_verified() from public;
grant execute on function public.register_verification_send(text) to anon, authenticated;
grant execute on function public.mark_email_verified(), public.is_email_verified() to authenticated;
revoke execute on function public.mark_email_verified(), public.is_email_verified() from anon;
