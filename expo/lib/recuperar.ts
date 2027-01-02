import { createClient } from '@supabase/supabase-js';
import { mensajeAmigable } from './supabase-auth';

/** Cliente aparte, sin guardar sesión: así recuperar la clave no inicia sesión en la app. */
const cliente = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://qgmnxdihmyiqvfbcxxqs.supabase.co',
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'sb_publishable_NgWfAFnDC3E9DmBOARaRug_JTV0NPSk',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'altoke-recuperar' } }
);

export const pedirCodigo = async (email: string): Promise<string | null> => {
  const { error } = await cliente.auth.resetPasswordForEmail(email);
  return error ? mensajeAmigable(error) : null;
};

export const verificarCodigo = async (email: string, token: string): Promise<string | null> => {
  const { error } = await cliente.auth.verifyOtp({ email, token, type: 'recovery' });
  return error ? mensajeAmigable(error) : null;
};

export const guardarClave = async (password: string): Promise<string | null> => {
  const { error } = await cliente.auth.updateUser({ password });
  if (error) return 'No se pudo guardar. Probá con una contraseña distinta.';
  await cliente.auth.signOut({ scope: 'local' });
  return null;
};
