import { Alert, Linking } from 'react-native';
import type { Valoracion } from './valoraciones';

/** Abre un correo a soporte para denunciar un comentario. */
export const denunciarValoracion = (v: Valoracion): void => {
  const asunto = encodeURIComponent('Denuncia de comentario en Al Toke');
  const cuerpo = encodeURIComponent(
    `Quiero denunciar este comentario.\n\nID: ${v.id}\nAutor: ${v.clienteNombre}\nTexto: ${v.comentario}\n\nMotivo: `
  );
  Linking.openURL(`mailto:info@al-toke.com?subject=${asunto}&body=${cuerpo}`).catch(() =>
    Alert.alert('Denunciar', 'Escribinos a info@al-toke.com indicando qué comentario querés denunciar.')
  );
};
