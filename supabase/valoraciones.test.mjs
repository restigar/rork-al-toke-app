// Prueba valoraciones.sql en una base en memoria.
// Uso: PGLITE=<ruta a @electric-sql/pglite/dist/index.js> node supabase/valoraciones.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { PGlite } = await import(process.env.PGLITE ?? '@electric-sql/pglite');
const db = new PGlite();
const [COM, CLI, OTRO] = ['1', '2', '3'].map((n) => `${n.repeat(8)}-1111-1111-1111-111111111111`);
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  insert into auth.users values ('${COM}'), ('${CLI}'), ('${OTRO}');
`);
const sql = readFileSync(new URL('./valoraciones.sql', import.meta.url), 'utf8');
await db.exec(sql);
await db.exec(sql);
await db.exec('grant select, insert, update, delete on public.valoraciones to anon, authenticated;');
const como = async (rol, uid, consulta) => {
  await db.exec(`set t.uid = '${uid}'; set role ${rol};`);
  try { return (await db.query(consulta)).rows; } finally { await db.exec('reset role'); }
};
const insertar = `insert into public.valoraciones (comercio_id, cliente_id, cliente_nombre, estrellas, comentario)
  values ('${COM}', '${CLI}', 'María', 5, 'Genial')`;
await assert.rejects(como('authenticated', OTRO, insertar), /row-level security|violates/);
await assert.rejects(como('anon', CLI, insertar), /permission denied|row-level security/);
await como('authenticated', CLI, insertar);
assert.equal((await como('anon', '', 'select estrellas from public.valoraciones')).length, 1);
await assert.rejects(como('authenticated', CLI, insertar), /duplicat|unique/);
await como('authenticated', CLI, `update public.valoraciones set estrellas = 4 where comercio_id = '${COM}'`);
assert.equal((await como('authenticated', COM, 'select estrellas e from public.valoraciones'))[0].e, 4);
await como('authenticated', OTRO, 'update public.valoraciones set estrellas = 1');
assert.equal((await como('authenticated', COM, 'select estrellas e from public.valoraciones'))[0].e, 4);
await assert.rejects(como('authenticated', CLI,
  `insert into public.valoraciones (comercio_id, cliente_id, estrellas) values ('${COM}', '${CLI}', 6)`), /check|violates/);
console.log('OK: valoraciones');
