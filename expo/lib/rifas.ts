import { supabase } from './supabase';
import { subirMediaOferta, esUriLocal } from './supabase-ofertas';

export interface Rifa {
  id: string;
  clienteId: string;
  clienteNombre: string;
  titulo: string;
  descripcion: string;
  precio: number;
  /** AAAA-MM-DD */
  fechaSorteo: string;
  cantidadNumeros: number;
  vendidos: number[];
  sorteada: boolean;
  imagenUrl?: string;
  direccion?: string;
  numeroContacto?: string;
  ubicacion?: { latitud: number; longitud: number; ciudad: string };
}

export const MAX_RIFAS_ACTIVAS = 2;
export const MAX_DIAS_SORTEO = 30;

export const fechaISO = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const fechaLegible = (iso: string): string => iso.split('-').reverse().join('/');

export const esActiva = (r: Rifa): boolean => !r.sorteada && r.fechaSorteo >= fechaISO(new Date());

const errorLegible = (mensaje: string): Error =>
  new Error(
    /rifas/.test(mensaje) && /(does not exist|schema cache)/.test(mensaje)
      ? 'Las rifas todavía no están habilitadas en la base de datos (falta crear la tabla).'
      : mensaje
  );

export async function cargarRifas(): Promise<Rifa[]> {
  const { data, error } = await supabase
    .from('rifas')
    .select('*')
    .eq('sorteada', false)
    .gte('fecha_sorteo', fechaISO(new Date()))
    .order('fecha_sorteo', { ascending: true })
    .limit(500);
  if (error) throw errorLegible(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    clienteId: r.cliente_id,
    clienteNombre: r.cliente_nombre,
    titulo: r.titulo,
    descripcion: r.descripcion,
    precio: Number(r.precio) || 0,
    fechaSorteo: r.fecha_sorteo,
    cantidadNumeros: r.cantidad_numeros,
    vendidos: r.vendidos ?? [],
    sorteada: r.sorteada,
    imagenUrl: r.imagen_url ?? undefined,
    direccion: r.direccion ?? undefined,
    numeroContacto: r.numero_contacto ?? undefined,
    ubicacion: r.ubicacion ?? undefined,
  }));
}

export async function publicarRifa(rifa: Omit<Rifa, 'id' | 'clienteId' | 'sorteada'>): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) throw new Error('Tu sesión venció. Cerrá sesión y volvé a ingresar.');
  const subida = await subirMediaOferta(rifa.imagenUrl ?? '', uid);
  const { error } = await supabase.from('rifas').insert({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    cliente_id: uid,
    cliente_nombre: rifa.clienteNombre,
    titulo: rifa.titulo,
    descripcion: rifa.descripcion,
    precio: rifa.precio,
    fecha_sorteo: rifa.fechaSorteo,
    cantidad_numeros: rifa.cantidadNumeros,
    vendidos: rifa.vendidos,
    imagen_url: subida && !esUriLocal(subida) ? subida : null,
    direccion: rifa.direccion ?? null,
    numero_contacto: rifa.numeroContacto ?? null,
    ubicacion: rifa.ubicacion ?? null,
  });
  if (error) throw errorLegible(error.message);
}

export async function actualizarRifa(id: string, cambios: { vendidos?: number[]; sorteada?: boolean }): Promise<void> {
  const { data, error } = await supabase.from('rifas').update(cambios).eq('id', id).select('id');
  if (error) throw errorLegible(error.message);
  if (!data?.length) throw new Error('No se pudo actualizar la rifa. Volvé a iniciar sesión.');
}

export async function eliminarRifa(id: string): Promise<void> {
  const { error } = await supabase.from('rifas').delete().eq('id', id);
  if (error) throw errorLegible(error.message);
}

/** Interruptor general: las rifas quedan bloqueadas hasta tener las autorizaciones legales. */
export async function rifasHabilitadas(): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('app_config').select('valor').eq('clave', 'rifas').maybeSingle();
    if (error) return false;
    return (data?.valor as { habilitadas?: boolean } | null)?.habilitadas === true;
  } catch {
    return false;
  }
}
