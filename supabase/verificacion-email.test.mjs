// Prueba las reglas de verificacion-email.sql en una base en memoria (requiere @electric-sql/pglite).
// Uso: PGLITE=<ruta a @electric-sql/pglite/dist/index.js> node supabase/verificacion-email.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { PGlite } = await import(process.env.PGLITE ?? '@electric-sql/pglite');
const db = new PGlite();
const ID = '11111111-1111-1111-1111-111111111111';
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('t.jwt', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  insert into auth.users values ('${ID}', 'a@test.com');
`);
const sql = readFileSync(new URL('./verificacion-email.sql', import.meta.url), 'utf8');
await db.exec(sql);
await assert.rejects(db.exec(sql), /Ya existen/);

const como = async (rol, jwt, consulta) => {
  await db.exec(`set t.jwt = '${JSON.stringify(jwt)}'; set role ${rol};`);
  try { return (await db.query(consulta)).rows[0]; } finally { await db.exec('reset role'); }
};
const envio = () => como('anon', {}, `select public.register_verification_send('A@test.com') r`);
assert.equal((await envio()).r.permitido, true);
const segundo = (await envio()).r;
assert.equal(segundo.permitido, false);
assert.ok(segundo.segundos_restantes > 140 && segundo.segundos_restantes <= 150);

const conPassword = { sub: ID, amr: [{ method: 'password' }] };
const conCodigo = { sub: ID, amr: [{ method: 'otp' }] };
await assert.rejects(como('anon', {}, 'select public.mark_email_verified()'), /permission denied/);
await assert.rejects(como('authenticated', conCodigo, 'select * from public.email_verifications'), /permission denied/);
assert.equal((await como('authenticated', conPassword, 'select public.mark_email_verified() v')).v, false);
assert.equal((await como('authenticated', conPassword, 'select public.is_email_verified() v')).v, false);
assert.equal((await como('authenticated', conCodigo, 'select public.mark_email_verified() v')).v, true);
assert.equal((await como('authenticated', conPassword, 'select public.is_email_verified() v')).v, true);
console.log('OK: reglas de verificación');
