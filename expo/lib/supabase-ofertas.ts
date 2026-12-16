import { supabase, isSupabaseConfigured } from './supabase';
import { esUriLocal } from './supabase-uploads';
import type { Oferta, OfertaDelDia } from '../types';

export { esUriLocal };

/**
 * Sincronización de ofertas con Supabase.
 * Las ofertas (de comercios y del día de clientes) viven en las tablas
 * public.ofertas y public.ofertas_del_dia, y sus fotos/videos en el bucket
 * público "ofertas-public". Así lo que publica un celular lo ven todos.
 */

export const BUCKET_OFERTAS = 'ofertas-public';

const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB (tope para videos)

/** Fila de public.ofertas tal como viene de PostgREST. */
interface OfertaRow {
  id: string;
  comercio_id: string;
  comercio_nombre: string;
  titulo: string;
  descripcion: string;
  precio: number | string;
  vigencia_inicio: string;
  vigencia_fin: string;
  imagen_url: string | null;
}

/** Fila de public.ofertas_del_dia tal como viene de PostgREST. */
interface OfertaDiaRow {
  id: string;
  cliente_id: string;
  cliente_nombre: string;
  titulo: string;
  descripcion: string;
  precio: number | string;
  fecha: string;
  imagen_url: string | null;
  direccion: string | null;
  numero_contacto: string | null;
  ubicacion: OfertaDelDia['ubicacion'] | null;
}

function aNumero(valor: number | string): number {
  return typeof valor === 'number' ? valor : Number(valor) || 0;
}

function filaAOferta(row: OfertaRow): Oferta {
  return {
    id: row.id,
    comercioId: row.comercio_id,
    comercioNombre: row.comercio_nombre,
    titulo: row.titulo,
    descripcion: row.descripcion,
    precio: aNumero(row.precio),
    vigenciaInicio: row.vigencia_inicio,
    vigenciaFin: row.vigencia_fin,
    imagenUrl: row.imagen_url ?? undefined,
  };
}

function filaAOfertaDia(row: OfertaDiaRow): OfertaDelDia {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNombre: row.cliente_nombre,
    titulo: row.titulo,
    descripcion: row.descripcion,
    precio: aNumero(row.precio),
    fecha: row.fecha,
    imagenUrl: row.imagen_url ?? undefined,
    direccion: row.direccion ?? undefined,
    numeroContacto: row.numero_contacto ?? undefined,
    ubicacion: row.ubicacion ?? undefined,
  };
}

/**
 * Sube la foto/video de una oferta (URI local) al bucket público y devuelve
 * la URL pública para que cualquier celular la vea.
 * Si el URI ya es una URL remota, lo devuelve sin cambios.
 * Si es un archivo local y NO se puede subir, LANZA un error (nunca devuelve
 * la ruta local: guardarla haría que otros celulares vean un archivo
 * inexistente, y además ocultaría que la subida falló).
 */
export async function subirMediaOferta(uri: string, ownerId: string): Promise<string> {
  if (!uri || uri.startsWith('http')) {
    return uri;
  }

  if (!isSupabaseConfigured || !ownerId) {
    throw new Error('No se pudo subir la foto/video: falta la sesión para publicar.');
  }

  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error('No se pudo leer la foto/video seleccionado. Volvé a elegirlo.');
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error('La foto/video seleccionado está vacío. Volvé a elegirlo.');
  }
  if (buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new Error('La foto/video supera los 50 MB permitidos.');
  }

  let extension = (uri.split(/[?#]/)[0].split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!extension || extension.length > 5) extension = 'jpg';
  const mime = extension === 'mp4' || extension === 'mov'
    ? `video/${extension === 'mov' ? 'quicktime' : 'mp4'}`
    : extension === 'png' ? 'image/png' : 'image/jpeg';

  // OJO: la ruta debe empezar con el uid del dueño. Las políticas de
  // Storage exigen (storage.foldername(name))[1] = auth.uid(); con el
  // prefijo "ofertas/" la subida era rechazada y la foto/video quedaba
  // solo en el celular que la cargó.
  const storagePath = `${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

  const { error } = await supabase.storage
    .from(BUCKET_OFERTAS)
    .upload(storagePath, buffer, { contentType: mime, upsert: false });

  if (error) {
    throw new Error(`No se pudo subir la foto/video de la oferta: ${error.message}`);
  }

  const { data } = supabase.storage.from(BUCKET_OFERTAS).getPublicUrl(storagePath);
  if (!data.publicUrl) {
    throw new Error('No se pudo subir la foto/video de la oferta.');
  }
  return data.publicUrl;
}

/** Id del usuario con sesión activa en Supabase (el que exigen las políticas RLS). */
async function idSesionActual(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user?.id;
  if (!id) {
    throw new Error('Tu sesión venció. Cerrá sesión y volvé a ingresar para publicar.');
  }
  return id;
}

/** Guarda (crea o actualiza) una oferta de comercio. Devuelve la URL final de la media. */
export async function guardarOfertaRemota(oferta: Oferta): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase no está configurado.');
  }

  const uid = await idSesionActual();
  const subida = await subirMediaOferta(oferta.imagenUrl ?? '', uid);
  // Nunca guardar una ruta local en la nube: en otros celulares no existe.
  const imagenUrl = esUriLocal(subida) ? '' : subida;

  const { error } = await supabase.from('ofertas').upsert({
    id: oferta.id,
    comercio_id: uid,
    comercio_nombre: oferta.comercioNombre,
    titulo: oferta.titulo,
    descripcion: oferta.descripcion,
    precio: oferta.precio,
    vigencia_inicio: oferta.vigenciaInicio,
    vigencia_fin: oferta.vigenciaFin,
    imagen_url: imagenUrl || null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return imagenUrl || '';
}

/** Guarda (crea o actualiza) una oferta del día de cliente. Devuelve la URL final de la media. */
export async function guardarOfertaDiaRemota(oferta: OfertaDelDia): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase no está configurado.');
  }

  const uid = await idSesionActual();
  const subida = await subirMediaOferta(oferta.imagenUrl ?? '', uid);
  // Nunca guardar una ruta local en la nube: en otros celulares no existe.
  const imagenUrl = esUriLocal(subida) ? '' : subida;

  const { error } = await supabase.from('ofertas_del_dia').upsert({
    id: oferta.id,
    cliente_id: uid,
    cliente_nombre: oferta.clienteNombre,
    titulo: oferta.titulo,
    descripcion: oferta.descripcion,
    precio: oferta.precio,
    fecha: oferta.fecha,
    imagen_url: imagenUrl || null,
    direccion: oferta.direccion ?? null,
    numero_contacto: oferta.numeroContacto ?? null,
    ubicacion: oferta.ubicacion ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return imagenUrl || '';
}

/** Elimina una oferta de comercio en Supabase. */
export async function eliminarOfertaRemota(ofertaId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    return;
  }
  const { error } = await supabase.from('ofertas').delete().eq('id', ofertaId);
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Descarga todas las ofertas de comercios.
 * Devuelve null si Supabase no está disponible (para conservar la caché local).
 */
export async function cargarOfertas(): Promise<Oferta[] | null> {
  if (!isSupabaseConfigured) {
    return null;
  }
  const { data, error } = await supabase
    .from('ofertas')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.log('ℹ️ No se pudieron cargar las ofertas de la nube:', error.message);
    return null;
  }
  return ((data ?? []) as OfertaRow[]).map(filaAOferta);
}

/**
 * Descarga todas las ofertas del día.
 * Devuelve null si Supabase no está disponible (para conservar la caché local).
 */
export async function cargarOfertasDia(): Promise<OfertaDelDia[] | null> {
  if (!isSupabaseConfigured) {
    return null;
  }
  const { data, error } = await supabase
    .from('ofertas_del_dia')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.log('ℹ️ No se pudieron cargar las ofertas del día de la nube:', error.message);
    return null;
  }
  return ((data ?? []) as OfertaDiaRow[]).map(filaAOfertaDia);
}
