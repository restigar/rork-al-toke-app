export const normalizar = (t: string): string =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const IGNORADAS = new Set(['de', 'la', 'el', 'en', 'los', 'las', 'un', 'una', 'con', 'para', 'por', 'quiero', 'busco', 'oferta', 'ofertas']);

/** true si alguna palabra buscada es el comienzo de alguna palabra del texto ("pan" → "panadería"). */
// Grupos de palabras relacionadas: si la persona escribe una, busca también las demás.
// Así "coca" encuentra gaseosas en kioscos y supermercados, y "remedio" encuentra farmacias.
const GRUPOS_RELACIONADOS: string[][] = [
  ['panaderia', 'pan', 'facturas', 'medialunas', 'bizcochuelo', 'masas', 'pasteleria'],
  ['coca', 'cocacola', 'coke', 'gaseosa', 'gaseosas', 'bebida', 'bebidas', 'soda', 'kiosco', 'kioskos', 'maxikiosco', 'supermercado', 'supermercados', 'minimarket', 'almacen', 'despensa'],
  ['farmacia', 'remedio', 'medicamento', 'medicamentos', 'perfumeria', 'perfume', 'cosmetico', 'cosmeticos'],
  ['carniceria', 'carne', 'asado', 'milanesa', 'churrasco', 'parrilla'],
  ['verduleria', 'verdura', 'verduras', 'fruta', 'frutas', 'fruteria'],
  ['indumentaria', 'ropa', 'zapateria', 'zapatillas', 'calzado', 'remera', 'pantalon', 'vestido', 'traje'],
  ['telefonia', 'celular', 'celulares', 'telefono', 'smartphone'],
  ['cafeteria', 'cafe', 'desayuno', 'merienda'],
  ['pizzeria', 'pizza'],
  ['hamburgueseria', 'hamburguesa'],
  ['heladeria', 'helado', 'helados'],
  ['peluqueria', 'barberia', 'corte', 'pelo'],
  ['taller', 'mecanico', 'auto', 'automotor', 'gomeria', 'neumatico', 'goma', 'lavadero'],
  ['inmobiliaria', 'alquiler', 'departamento', 'propiedad'],
  ['veterinaria', 'mascota', 'mascotas', 'petshop'],
  ['ferreteria', 'herramienta', 'herramientas', 'tornillo', 'clavos'],
  ['libreria', 'papeleria', 'fotocopias', 'utiles', 'escolar', 'cuaderno'],
  ['gimnasio', 'fitness', 'entrenamiento', 'gym'],
  ['restaurante', 'comida', 'almuerzo', 'cena', 'restaurant', 'rotiseria', 'vianda', 'viandas'],
  ['polleria', 'pollo'],
  ['pescaderia', 'pescado'],
  ['joyeria', 'joya', 'reloj'],
  ['belleza', 'estetica', 'unas', 'manicura'],
  ['floreria', 'flores'],
  ['jugueteria', 'juguete', 'juguetes'],
  ['bazar', 'cocina', 'ollas', 'utensilios'],
  ['colchoneria', 'colchon', 'sommier'],
  ['muebleria', 'mueble', 'muebles', 'sofa', 'sillon', 'mesa', 'silla'],
  ['electricidad', 'electricista', 'electricos'],
  ['plomeria', 'plomero', 'canilla', 'grifo'],
  ['pintureria', 'pintura', 'pintar'],
  ['vidrieria', 'vidrio', 'vidrios'],
  ['optica', 'lentes', 'anteojos', 'gafas'],
];

const expandir = (palabras: string[]): string[] => {
  const salida = new Set(palabras);
  for (const grupo of GRUPOS_RELACIONADOS) {
    if (palabras.some((p) => grupo.includes(p))) grupo.forEach((g) => salida.add(g));
  }
  return [...salida];
};

const distanciaEdicion = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
};

// Entiende tipeos: "pamadaria" coincide con "panaderia" (misma inicial, a 2 letras de distancia).
const palabraCoincide = (p: string, t: string): boolean => {
  if (t.startsWith(p)) return true;
  const singular = p.replace(/(es|s)$/, '');
  if (p.length > 4 && t.startsWith(singular)) return true;
  if (p.length >= 4 && t.length >= 4 && Math.abs(p.length - t.length) <= 2 && p[0] === t[0]) {
    const maximo = p.length > 7 ? 2 : 1;
    if (distanciaEdicion(p, t) <= maximo || distanciaEdicion(singular, t) <= maximo) return true;
  }
  return false;
};

export function coincide(texto: string, consulta: string): boolean {
  const palabras = expandir(normalizar(consulta).split(/\s+/).filter((p) => p.length > 1 && !IGNORADAS.has(p)));
  const delTexto = normalizar(texto).split(/[^a-z0-9ñ]+/).filter(Boolean);
  return palabras.some((p) => delTexto.some((t) => palabraCoincide(p, t)));
}
