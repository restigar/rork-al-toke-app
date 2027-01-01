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
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  create table public.clientes (id uuid primary key references auth.users(id) on delete cascade);
  create table public.comercios (id uuid primary key references auth.users(id) on delete cascade);
  insert into auth.users values ('${A}'), ('${B}'), ('${C}');
  insert into public.clientes values ('${A}'), ('${C}');
  insert into public.comercios values ('${B}'), ('${C}');
`);
const sql = readFileSync(new URL('./eliminar-cuentas.sql', import.meta.url), 'utf8');
await db.exec(sql);
await db.exec(sql);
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
console.log('OK: eliminación de cuentas');
