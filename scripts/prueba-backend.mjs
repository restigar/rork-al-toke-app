// Prueba de punta a punta contra el Supabase real con cuentas temporales que se eliminan al final.
// Uso: node scripts/prueba-backend.mjs            (crea, prueba y elimina)
//      node scripts/prueba-backend.mjs preparar <archivo>   (deja las cuentas para probar la app)
//      node scripts/prueba-backend.mjs limpiar <archivo>    (las elimina)
import { readFileSync, writeFileSync } from 'node:fs';
const U = 'https://qgmnxdihmyiqvfbcxxqs.supabase.co';
const K = 'sb_publishable_NgWfAFnDC3E9DmBOARaRug_JTV0NPSk';
let fallas = 0;
const ok = (nombre, cond, detalle = '') => { if (!cond) fallas++; console.log(`${cond ? 'OK   ' : 'FALLA'} ${nombre}${cond ? '' : ' ' + detalle}`); };
const api = async (ruta, { token, method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(U + ruta, { method, headers: { apikey: K, Authorization: `Bearer ${token ?? K}`, ...(body ? { 'Content-Type': 'application/json' } : {}), Prefer: 'return=representation', ...headers }, body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j, t: t.slice(0, 200) };
};
const login = (email, password) => api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
const borrar = (token) => api('/rest/v1/rpc/eliminar_mi_cuenta', { token, method: 'POST', body: {} });
const [modo, archivo] = process.argv.slice(2);

async function limpiar(d) {
  for (const c of [d.cliente, d.comercio]) {
    const s = await login(c.email, c.password);
    if (s.s !== 200) { ok(`cuenta ${c.email} ya no existe`, true); continue; }
    const token = s.j.access_token;
    if (c.foto) ok('borrar foto propia', (await api(`/storage/v1/object/ofertas-public/${c.foto}`, { token, method: 'DELETE' })).s === 200);
    const r = await borrar(token);
    ok(`eliminar cuenta (${c.tipo})`, r.s < 300, r.t);
    ok(`no se puede volver a entrar (${c.tipo})`, (await login(c.email, c.password)).s !== 200);
  }
}
if (modo === 'limpiar') { await limpiar(JSON.parse(readFileSync(archivo, 'utf8'))); process.exit(fallas ? 1 : 0); }

const sello = Date.now();
const password = `Qa-${sello}-x`;
const crear = async (tipo) => {
  const email = `prueba-qa-${tipo}-${sello}@al-toke.com`;
  const r = await api('/auth/v1/signup', { method: 'POST', body: { email, password, data: { type: tipo, nombre: 'Prueba QA', apellido: 'Temporal', telefono: '3756000000' } } });
  ok(`registro ${tipo}`, r.s === 200 && !!r.j.access_token, r.t);
  return { tipo, email, password, token: r.j.access_token, id: r.j.user?.id };
};
const comercio = await crear('comercio');
const cliente = await crear('cliente');
const guardado = { comercio, cliente };
try {
  const t = comercio.token, c = cliente.token;
  ok('perfil de comercio creado', (await api(`/rest/v1/comercios?id=eq.${comercio.id}`)).j.length === 1);
  ok('perfil de cliente creado', (await api(`/rest/v1/clientes?id=eq.${cliente.id}`, { token: c })).j.length === 1);
  ok('comercio edita su perfil', (await api(`/rest/v1/comercios?id=eq.${comercio.id}`, { token: t, method: 'PATCH', body: { nombre: 'Panadería Prueba QA', rubro: 'Gastronomía', sub_rubro: 'Panadería' } })).j.length === 1);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const ruta = `${comercio.id}/qa.png`;
  const up = await api(`/storage/v1/object/ofertas-public/${ruta}`, { token: t, method: 'POST', body: png, headers: { 'Content-Type': 'image/png' } });
  ok('subir foto de oferta', up.s === 200, up.t); comercio.foto = ruta;
  ok('foto visible para todos', (await fetch(`${U}/storage/v1/object/public/ofertas-public/${ruta}`)).ok);
  ok('cliente no escribe en carpeta ajena', (await api(`/storage/v1/object/ofertas-public/${comercio.id}/x.png`, { token: c, method: 'POST', body: png, headers: { 'Content-Type': 'image/png' } })).s >= 400);
  const oferta = { id: `qa-${sello}`, comercio_id: comercio.id, comercio_nombre: 'Panadería Prueba QA', titulo: 'Facturas surtidas QA', descripcion: 'Docena de facturas', precio: 4500, vigencia_inicio: new Date(sello - 3600e3).toISOString(), vigencia_fin: new Date(sello + 2 * 3600e3).toISOString() };
  const o = await api('/rest/v1/ofertas', { token: t, method: 'POST', body: [oferta, { ...oferta, id: `qa2-${sello}`, titulo: 'Facturas rellenas QA', precio: 3000 }] });
  ok('comercio publica ofertas', o.s === 201, o.t);
  ok('cualquiera ve las ofertas', (await api(`/rest/v1/ofertas?comercio_id=eq.${comercio.id}`)).j.length === 2);
  ok('cliente no modifica oferta ajena', (await api(`/rest/v1/ofertas?id=eq.${oferta.id}`, { token: c, method: 'PATCH', body: { precio: 1 } })).j.length === 0);
  const v = await api('/rest/v1/valoraciones', { token: c, method: 'POST', body: { comercio_id: comercio.id, cliente_id: cliente.id, cliente_nombre: 'Prueba QA', estrellas: 4, comentario: 'Prueba' } });
  ok('cliente valora', v.s === 201, v.t);
  ok('cliente edita su valoración', (await api(`/rest/v1/valoraciones?comercio_id=eq.${comercio.id}&cliente_id=eq.${cliente.id}`, { token: c, method: 'PATCH', body: { estrellas: 5 } })).j[0]?.estrellas === 5);
  ok('comercio no valora por el cliente', (await api('/rest/v1/valoraciones', { token: t, method: 'POST', body: { comercio_id: comercio.id, cliente_id: cliente.id, cliente_nombre: 'x', estrellas: 1 } })).s >= 400);
  const od = await api('/rest/v1/ofertas_del_dia', { token: c, method: 'POST', body: { id: `qad-${sello}`, cliente_id: cliente.id, cliente_nombre: 'Prueba QA', titulo: 'Oferta del día QA', precio: 100 } });
  ok('cliente publica oferta del día', od.s === 201, od.t);
  ok('cliente borra su oferta del día', (await api(`/rest/v1/ofertas_del_dia?id=eq.qad-${sello}`, { token: c, method: 'DELETE' })).j.length === 1);
  ok('comercio guarda turno', (await api(`/rest/v1/comercios?id=eq.${comercio.id}`, { token: t, method: 'PATCH', body: { turnos: [{ fecha: '2027-01-02', horaInicio: '08:00', horaFin: '20:00' }] } })).j.length === 1);
  ok('otros no ven datos del cliente', (await api(`/rest/v1/clientes?id=eq.${cliente.id}`, { token: t })).j.length === 0);
  const cambio = await api('/auth/v1/user', { token: c, method: 'PUT', body: { password: password + '2' } });
  ok('cambiar contraseña', cambio.s === 200 && (await login(cliente.email, password + '2')).s === 200, cambio.t);
  if (cambio.s === 200) cliente.password = password + '2';
} finally {
  delete comercio.token; delete cliente.token;
  if (modo === 'preparar') writeFileSync(archivo, JSON.stringify(guardado));
  else {
    await limpiar(guardado);
    ok('ofertas y valoraciones borradas con la cuenta', (await api(`/rest/v1/ofertas?comercio_id=eq.${comercio.id}`)).j.length === 0 && (await api(`/rest/v1/valoraciones?comercio_id=eq.${comercio.id}`)).j.length === 0);
  }
}
console.log(`fallas: ${fallas}`);
process.exit(fallas ? 1 : 0);
