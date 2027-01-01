// Prueba eliminar-cuentas.sql en una base en memoria.
// Uso: PGLITE=<ruta a @electric-sql/pglite/dist/index.js> node supabase/eliminar-cuentas.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { PGlite } = await import(process.env.PGLITE ?? '@electric-sql/pglite');
const db = new PGlite();
const [A, B, C] = ['1', '2', '3'].map((n) => `${n.repeat(8)}-1111-1111-1111-111111111111`);
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  create table public.clientes (id uuid primary key references auth.users(id) on delete cascade);
  create table public.comercios (id uuid primary key references auth.users(id) on delete cascade);
  insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}');
  insert into auth.users (id, email, raw_app_meta_data) values ('44444444-1111-1111-1111-111111111111', 'huerfano@test.com', null),
    ('55555555-1111-1111-1111-111111111111', 'Info@al-toke.com', null),
    ('66666666-1111-1111-1111-111111111111', 'jefe@test.com', '{"role":"admin"}');
  insert into public.clientes values ('${A}'), ('${C}');
  insert into public.comercios values ('${B}'), ('${C}');
`);
const sql = readFileSync(new URL('./eliminar-cuentas.sql', import.meta.url), 'utf8');
await db.exec(sql);
await db.exec(sql);
assert.equal((await db.query('select count(*)::int n from auth.users')).rows[0].n, 6);
await db.exec(readFileSync(new URL('./eliminar-cuentas-limpieza.sql', import.meta.url), 'utf8'));
const quedan = (await db.query('select id from auth.users order by id')).rows.map((r) => r.id[0]);
assert.deepEqual(quedan, ['1', '2', '3', '5', '6']);
const existe = async (id) => (await db.query(`select 1 from auth.users where id = '${id}'`)).rows.length === 1;
const como = async (rol, uid) => {
  await db.exec(`set t.uid = '${uid}'; set role ${rol};`);
  try { await db.query('select public.eliminar_mi_cuenta()'); } finally { await db.exec('reset role'); }
};
await assert.rejects(como('anon', A), /permission denied/);
await assert.rejects(como('authenticated', ''), /Sesión requerida/);
await como('authenticated', A);
assert.equal(await existe(A), false);
assert.equal(await existe(B), true);
await db.exec(`delete from public.clientes where id = '${C}'`);
assert.equal(await existe(C), true);
await db.exec(`delete from public.comercios where id = '${C}'`);
assert.equal(await existe(C), false);
await db.exec(`delete from public.comercios where id = '${B}'`);
assert.equal(await existe(B), false);
const INFO = '55555555-1111-1111-1111-111111111111';
await assert.rejects(como('authenticated', INFO), /Cuenta protegida/);
await db.exec(`insert into public.clientes values ('${INFO}'); delete from public.clientes where id = '${INFO}'`);
assert.equal(await existe(INFO), true);
console.log('OK: eliminación de cuentas');
