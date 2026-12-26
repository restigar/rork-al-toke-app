export const normalizar = (t: string): string =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const IGNORADAS = new Set(['de', 'la', 'el', 'en', 'los', 'las', 'un', 'una', 'con', 'para', 'por', 'quiero', 'busco', 'oferta', 'ofertas']);

/** true si alguna palabra buscada es el comienzo de alguna palabra del texto ("pan" → "panadería"). */
export function coincide(texto: string, consulta: string): boolean {
  const palabras = normalizar(consulta).split(/\s+/).filter((p) => p.length > 1 && !IGNORADAS.has(p));
  const delTexto = normalizar(texto).split(/[^a-z0-9ñ]+/);
  return palabras.some((p) => delTexto.some((t) => t.startsWith(p) || (p.length > 4 && t.startsWith(p.replace(/(es|s)$/, '')))));
}
