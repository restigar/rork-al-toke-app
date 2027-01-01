import { supabase } from './supabase';

/** Valoraciones de clientes a comercios (tabla `valoraciones` en Supabase). */
export interface Valoracion {
  id: string;
  comercioId: string;
  clienteId: string;
  clienteNombre: string;
  estrellas: number;
  comentario: string;
  createdAt: string;
}

export interface PromedioValoracion {
  promedio: number;
  cantidad: number;
}

type Fila = {
  id: string;
  comercio_id: string;
  cliente_id: string;
  cliente_nombre: string;
  estrellas: number;
  comentario: string | null;
  created_at: string;
};

const mapear = (f: Fila): Valoracion => ({
  id: f.id,
  comercioId: f.comercio_id,
  clienteId: f.cliente_id,
  clienteNombre: f.cliente_nombre ?? 'Cliente',
  estrellas: f.estrellas,
  comentario: f.comentario ?? '',
  createdAt: f.created_at,
});

/** Promedio y cantidad por comercio, para las tarjetas. {} si la tabla no existe todavía. */
export const fetchPromedios = async (): Promise<Record<string, PromedioValoracion>> => {
  try {
    const { data, error } = await supabase
      .from('valoraciones')
      .select('comercio_id, estrellas')
      .limit(5000);
    if (error || !data) return {};
    const acumulado: Record<string, { suma: number; cantidad: number }> = {};
    for (const fila of data as { comercio_id: string; estrellas: number }[]) {
      const a = acumulado[fila.comercio_id] ?? { suma: 0, cantidad: 0 };
      a.suma += fila.estrellas;
      a.cantidad += 1;
      acumulado[fila.comercio_id] = a;
    }
    const mapa: Record<string, PromedioValoracion> = {};
    for (const [id, a] of Object.entries(acumulado)) {
      mapa[id] = { promedio: a.suma / a.cantidad, cantidad: a.cantidad };
    }
    return mapa;
  } catch (e) {
    console.log('ℹ️ No se pudieron cargar los promedios de valoraciones:', e);
    return {};
  }
};

/** Todas las valoraciones de un comercio, de la más reciente a la más antigua. */
export const fetchValoraciones = async (comercioId: string): Promise<Valoracion[]> => {
  try {
    const { data, error } = await supabase
      .from('valoraciones')
      .select('*')
      .eq('comercio_id', comercioId)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error || !data) return [];
    return (data as Fila[]).map(mapear);
  } catch (e) {
    console.log('ℹ️ No se pudieron cargar las valoraciones:', e);
    return [];
  }
};

/** La valoración que este cliente ya cargó en este comercio, si existe. */
export const fetchMiValoracion = async (
  comercioId: string,
  clienteId: string
): Promise<Valoracion | null> => {
  const todas = await fetchValoraciones(comercioId);
  return todas.find((v) => v.clienteId === clienteId) ?? null;
};

/** Guarda (crea o actualiza) la valoración del cliente en este comercio. */
export const guardarValoracion = async (datos: {
  comercioId: string;
  clienteId: string;
  clienteNombre: string;
  estrellas: number;
  comentario: string;
}): Promise<void> => {
  const { error } = await supabase.from('valoraciones').upsert(
    {
      comercio_id: datos.comercioId,
      cliente_id: datos.clienteId,
      cliente_nombre: datos.clienteNombre || 'Cliente',
      estrellas: datos.estrellas,
      comentario: datos.comentario.trim() || null,
    },
    { onConflict: 'comercio_id,cliente_id' }
  );
  if (error) throw new Error(error.message);
};
