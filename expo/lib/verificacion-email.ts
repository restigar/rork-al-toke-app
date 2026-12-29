import { supabase } from './supabase';
import { mensajeAmigable } from './supabase-auth';

/** Segundos entre envíos; también es la vigencia del código en Supabase. */
export const ESPERA_CODIGO = 150;

/** Registra el envío en la base. Devuelve los segundos que faltan (0 = se puede enviar).
 *  Si la función no está disponible, no bloquea. */
export const registrarEnvio = async (email: string): Promise<number> => {
  try {
    const { data, error } = await supabase.rpc('register_verification_send', { p_email: email });
    if (error || !data || typeof data !== 'object') return 0;
    const r = data as { permitido?: unknown; segundos_restantes?: unknown };
    return r.permitido === false ? Number(r.segundos_restantes) || ESPERA_CODIGO : 0;
  } catch {
    return 0;
  }
};

/** Envía un código. Con la confirmación global apagada la cuenta ya tiene sesión y
 *  se usa el correo OTP ("Magic Link"); si no, se reenvía "Confirm sign up". */
export const enviarCodigo = async (email: string): Promise<{ espera: number; error: string | null }> => {
  try {
    const espera = await registrarEnvio(email);
    if (espera > 0) return { espera, error: null };
    const { data } = await supabase.auth.getSession();
    const conSesion = data.session?.user.email?.toLowerCase() === email.toLowerCase();
    const { error } = conSesion
      ? await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      : await supabase.auth.resend({ type: 'signup', email });
    return { espera: 0, error: error ? mensajeAmigable(error) : null };
  } catch (error: unknown) {
    return { espera: 0, error: mensajeAmigable(error) };
  }
};

/** Deja asentado que el correo de la sesión actual quedó verificado. */
export const marcarVerificado = async (): Promise<void> => {
  try {
    await supabase.rpc('mark_email_verified');
    await supabase.auth.updateUser({ data: { correo_verificado: true } });
  } catch (error: unknown) {
    console.log('ℹ️ No se pudo guardar el estado de verificación:', mensajeAmigable(error));
  }
};

/** Estado de verificación del usuario con sesión. */
export const estaVerificado = async (): Promise<boolean> => {
  try {
    const { data, error } = await supabase.rpc('is_email_verified');
    if (!error) return data === true;
    const sesion = await supabase.auth.getSession();
    return sesion.data.session?.user.user_metadata?.correo_verificado === true;
  } catch {
    return false;
  }
};
