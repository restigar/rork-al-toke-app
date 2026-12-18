import { supabase } from './supabase';
import type { Comercio, DiaHorario, Turno } from '../types';
import { subirFotoPerfil, esUriLocal } from './supabase-uploads';

/**
 * Módulo de base de datos sobre Supabase (reemplaza a Firestore).
 * Los perfiles viven en las tablas `clientes` y `comercios`, y cada
 * fila comparte el id con el usuario de Supabase Auth (RLS por dueño).
 */

export interface PerfilClienteDB {
  id: string;
  email: string;
  name: string;
  type: 'cliente';
  number?: string;
  numeroCliente?: string;
  fotoPerfil?: string;
  telefono?: string;
  ciudad?: string;
  estado?: string;
}

export interface PerfilComercioDB {
  id: string;
  email: string;
  name: string;
  nombre: string;
  type: 'comercio';
  number?: string;
  numeroComercio?: string;
  telefono?: string;
  tipo?: string;
  rubro?: string;
  subRubro?: string;
  fotoPerfil?: string;
  facebook?: string;
  instagram?: string;
  website?: string;
  ubicacion?: { latitud: number; longitud: number; calle: string; ciudad: string };
  horarios?: DiaHorario[];
  turnos?: Turno[];
  estaDeTurno?: boolean;
  estado?: string;
}

export type PerfilUsuario = PerfilClienteDB | PerfilComercioDB;

/** Convierte una fila de `comercios` (snake_case) al formato de la app. */
export const mapearComercio = (fila: Record<string, any>): PerfilComercioDB => ({
  id: fila.id,
  email: fila.email ?? '',
  name: fila.nombre ?? 'Comercio',
  nombre: fila.nombre ?? 'Comercio',
  type: 'comercio',
  number: fila.numero_comercio ?? undefined,
  numeroComercio: fila.numero_comercio ?? undefined,
  telefono: fila.telefono ?? undefined,
  tipo: fila.tipo ?? undefined,
  rubro: fila.rubro ?? undefined,
  subRubro: fila.sub_rubro ?? undefined,
  fotoPerfil: fila.foto_perfil ?? undefined,
  facebook: fila.facebook ?? undefined,
  instagram: fila.instagram ?? undefined,
  website: fila.website ?? undefined,
  ubicacion:
    fila.latitud != null && fila.longitud != null
      ? {
          latitud: fila.latitud,
          longitud: fila.longitud,
          calle: fila.calle ?? '',
          ciudad: fila.ciudad ?? '',
        }
      : undefined,
  horarios: Array.isArray(fila.horarios) ? (fila.horarios as DiaHorario[]) : [],
  turnos: Array.isArray(fila.turnos) ? (fila.turnos as Turno[]) : undefined,
  estaDeTurno: fila.esta_de_turno ?? false,
  estado: fila.estado ?? 'Activo',
});

/** Convierte una fila de `clientes` (snake_case) al formato de la app. */
const mapearCliente = (fila: Record<string, any>): PerfilClienteDB => ({
  id: fila.id,
  email: fila.email ?? '',
  name: [fila.nombre, fila.apellido].filter(Boolean).join(' ').trim() || 'Usuario',
  type: 'cliente',
  number: fila.numero_cliente ?? undefined,
  numeroCliente: fila.numero_cliente ?? undefined,
  fotoPerfil: fila.foto_perfil ?? undefined,
  telefono: fila.telefono ?? undefined,
  ciudad: fila.ciudad ?? undefined,
  estado: fila.estado ?? 'Activo',
});

/**
 * Devuelve el perfil completo del usuario desde Supabase.
 * Busca primero en `comercios` (lectura pública) y luego en `clientes`
 * (solo el propio, gracias a RLS).
 */
export const getPerfil = async (
  uid: string
): Promise<{ data: PerfilUsuario | null; error: string | null }> => {
  try {
    const { data: filaComercio } = await supabase
      .from('comercios')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (filaComercio) {
      console.log('✅ Perfil de comercio obtenido de Supabase:', uid);
      return { data: mapearComercio(filaComercio), error: null };
    }

    const { data: filaCliente, error } = await supabase
      .from('clientes')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (filaCliente) {
      console.log('✅ Perfil de cliente obtenido de Supabase:', uid);
      return { data: mapearCliente(filaCliente), error: null };
    }

    return { data: null, error: error?.message ?? 'Perfil no encontrado' };
  } catch (error: any) {
    console.error('❌ Error al obtener perfil de Supabase:', error?.message);
    return { data: null, error: error?.message ?? 'Error al obtener perfil' };
  }
};

/**
 * Actualiza campos del perfil propio en Supabase.
 * `datos` usa los nombres de columna de la tabla (snake_case).
 */
export const actualizarPerfil = async (
  uid: string,
  tipo: 'cliente' | 'comercio',
  datos: Record<string, unknown>
): Promise<{ success: boolean; error: string | null }> => {
  try {
    // Si la foto sigue siendo un archivo local, intentar subirla al bucket
    // público. Si no se puede, no guardar la URI local en la nube (en otros
    // celulares se vería rota); el cambio queda solo en este celular.
    const foto = datos.foto_perfil;
    if (typeof foto === 'string' && esUriLocal(foto)) {
      try {
        datos.foto_perfil = await subirFotoPerfil(foto, uid);
      } catch (e) {
        console.log('ℹ️ No se pudo subir la foto de perfil:', e instanceof Error ? e.message : e);
        delete datos.foto_perfil;
      }
    }
    const tabla = tipo === 'cliente' ? 'clientes' : 'comercios';
    const { error } = await supabase.from(tabla).update(datos).eq('id', uid);
    if (error) {
      console.error(`❌ Error al actualizar perfil en ${tabla}:`, error.message);
      return { success: false, error: error.message };
    }
    console.log(`✅ Perfil actualizado en ${tabla}:`, uid);
    return { success: true, error: null };
  } catch (error: any) {
    console.error('❌ Error al actualizar perfil:', error?.message);
    return { success: false, error: error?.message ?? 'Error al actualizar perfil' };
  }
};

/**
 * Completa el perfil de cliente creado por el trigger (usado al
 * registrarse con Google/Apple, donde no hay metadata de formulario).
 */
export const completarPerfilCliente = async (
  uid: string,
  nombre: string,
  fotoUrl?: string
): Promise<{ success: boolean; error: string | null }> => {
  return actualizarPerfil(uid, 'cliente', {
    nombre,
    ...(fotoUrl ? { foto_perfil: fotoUrl } : {}),
  });
};

/**
 * Crea (o completa) el perfil de comercio para un usuario registrado
 * vía Google/Apple, que el trigger pudo haber creado como cliente.
 */
export const crearPerfilComercio = async (
  uid: string,
  nombre: string,
  email: string,
  telefono?: string,
  fotoUrl?: string
): Promise<{ success: boolean; error: string | null }> => {
  try {
    const { error } = await supabase.from('comercios').upsert({
      id: uid,
      nombre,
      email,
      ...(telefono ? { telefono } : {}),
      ...(fotoUrl ? { foto_perfil: fotoUrl } : {}),
    });
    if (error) {
      console.error('❌ Error al crear perfil de comercio:', error.message);
      return { success: false, error: error.message };
    }
    console.log('✅ Perfil de comercio creado/actualizado:', uid);
    return { success: true, error: null };
  } catch (error: any) {
    console.error('❌ Error al crear perfil de comercio:', error?.message);
    return { success: false, error: error?.message ?? 'Error al crear perfil' };
  }
};

/** Descarga los comercios activos (lectura pública). Null si falla. */
export const cargarComerciosRemotos = async (): Promise<PerfilComercioDB[] | null> => {
  try {
    const { data, error } = await supabase
      .from('comercios')
      .select('*')
      .eq('estado', 'Activo')
      .limit(1000);
    if (error) {
      console.log('ℹ️ No se pudieron cargar los comercios de la nube:', error.message);
      return null;
    }
    return (data ?? []).map(mapearComercio);
  } catch (e: any) {
    console.log('ℹ️ Error al cargar comercios:', e?.message);
    return null;
  }
};

/**
 * Guarda (crea o actualiza) el perfil público del comercio en Supabase,
 * así lo que cargue un comercio lo ven todos los celulares.
 * Sube el logo al bucket público si es un archivo local.
 * Devuelve la URL final de la foto. Lanza Error si no hay sesión o si RLS rechaza.
 */
export const guardarComercioRemoto = async (comercio: Comercio): Promise<string> => {
  const { data: sesion } = await supabase.auth.getSession();
  const uid = sesion.session?.user?.id;
  if (!uid) {
    throw new Error('Tu sesión venció. Cerrá sesión y volvé a ingresar para guardar.');
  }

  let fotoUrl = '';
  let errorFoto: string | null = null;
  try {
    fotoUrl = await subirFotoPerfil(comercio.fotoPerfil ?? '', uid);
  } catch (e) {
    errorFoto = e instanceof Error ? e.message : 'No se pudo subir la foto de perfil.';
  }

  const fila: Record<string, unknown> = {
    id: uid,
    nombre: comercio.nombre || comercio.name,
    email: comercio.email,
  };
  if (comercio.telefono !== undefined) fila.telefono = comercio.telefono || null;
  if (comercio.tipo && ['Comercio', 'Servicio', 'Organización Pública'].includes(comercio.tipo)) {
    fila.tipo = comercio.tipo;
  }
  if (comercio.rubro !== undefined) fila.rubro = comercio.rubro || null;
  if (comercio.subRubro !== undefined) fila.sub_rubro = comercio.subRubro || null;
  // Con error de subida no tocamos foto_perfil: nunca se guarda una ruta local.
  if (comercio.fotoPerfil !== undefined && !errorFoto) fila.foto_perfil = fotoUrl || null;
  if (comercio.facebook !== undefined) fila.facebook = comercio.facebook || null;
  if (comercio.instagram !== undefined) fila.instagram = comercio.instagram || null;
  if (comercio.website !== undefined) fila.website = comercio.website || null;
  if (comercio.ubicacion !== undefined) {
    fila.calle = comercio.ubicacion?.calle || null;
    fila.ciudad = comercio.ubicacion?.ciudad || null;
    fila.latitud = comercio.ubicacion?.latitud ?? null;
    fila.longitud = comercio.ubicacion?.longitud ?? null;
  }
  if (comercio.horarios !== undefined) fila.horarios = comercio.horarios;
  if (Array.isArray(comercio.turnos)) fila.turnos = comercio.turnos;

  const hoy = new Date().toISOString().split('T')[0];
  fila.esta_de_turno =
    comercio.estaDeTurno ?? (comercio.turnos?.some((t) => t.fecha === hoy) ?? false);

  let { error } = await supabase.from('comercios').upsert(fila);
  if (error && /turnos/i.test(error.message) && 'turnos' in fila) {
    // La columna turnos todavía no existe: reintentar sin ella (queda local).
    console.log('ℹ️ Falta la columna turnos en comercios. Corré supabase/migracion-turnos-comercios.sql');
    delete fila.turnos;
    ({ error } = await supabase.from('comercios').upsert(fila));
  }
  if (error) {
    throw new Error(error.message);
  }
  if (errorFoto) {
    throw new Error(errorFoto);
  }
  return fotoUrl;
};

/** Lee la configuración de versiones desde la tabla `app_config`. */
export const getConfigVersion = async (): Promise<{
  data: unknown;
  error: string | null;
}> => {
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('valor')
      .eq('clave', 'version')
      .maybeSingle();

    if (error) {
      console.warn('⚠️ No se pudo leer app_config:', error.message);
      return { data: null, error: error.message };
    }

    return { data: data?.valor ?? null, error: null };
  } catch (error: any) {
    console.warn('⚠️ Error leyendo app_config:', error?.message);
    return { data: null, error: error?.message ?? 'Error' };
  }
};
