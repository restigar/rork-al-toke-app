/** Enlace de WhatsApp para un número argentino (agrega 549 si falta el código de país). */
export function urlWhatsApp(numero: string | undefined, mensaje?: string): string | null {
  let digitos = (numero ?? '').replace(/\D/g, '');
  if (digitos.length < 8) return null;
  if (!digitos.startsWith('54')) digitos = `549${digitos.replace(/^0/, '')}`;
  return `https://wa.me/${digitos}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`;
}
