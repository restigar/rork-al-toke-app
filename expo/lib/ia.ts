import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateText as generar } from '@rork-ai/toolkit-sdk';

const CLAVE = '@altoke_permiso_ia';
const AVISO = 'Para transcribir tu voz, ordenar búsquedas y revisar fotos, Al Toke envía ese audio, texto o imagen a proveedores de inteligencia artificial (OpenAI, a través del servicio de Rork). Más datos en la Política de Privacidad.';

/** Pide permiso una sola vez antes de enviar datos a la IA. */
export const permitirIA = async (): Promise<boolean> => {
  if ((await AsyncStorage.getItem(CLAVE)) === 'si') return true;
  const acepta = await new Promise<boolean>((resolve) => {
    if (Platform.OS === 'web') {
      resolve(window.confirm(AVISO));
      return;
    }
    Alert.alert('Funciones con inteligencia artificial', AVISO, [
      { text: 'No permitir', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Permitir', onPress: () => resolve(true) },
    ], { cancelable: false });
  });
  if (acepta) await AsyncStorage.setItem(CLAVE, 'si');
  return acepta;
};

export const retirarPermisoIA = (): Promise<void> => AsyncStorage.removeItem(CLAVE);

export const generateText = async (prompt: string) => {
  if (!(await permitirIA())) throw new Error('permiso-ia-rechazado');
  return generar(prompt);
};
