import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Mail } from 'lucide-react-native';
import { confirmarCodigo, type UsuarioAuth } from '../lib/supabase-auth';
import { ESPERA_CODIGO, enviarCodigo, estaVerificado, marcarVerificado, registrarEnvio } from '../lib/verificacion-email';

interface Props {
  /** Email a confirmar; `null` oculta la pantalla. */
  email: string | null;
  /** Pide un código nuevo al abrir (cuando se llega desde el inicio de sesión). */
  reenviarAlAbrir?: boolean;
  /** La cuenta ya tiene sesión: se puede verificar más tarde. */
  opcional?: boolean;
  onConfirmado: (usuario: UsuarioAuth) => Promise<void> | void;
  onCancelar: () => void;
}

const reloj = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function ConfirmarCorreo({ email, reenviarAlAbrir, opcional, onConfirmado, onCancelar }: Props) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [verificando, setVerificando] = useState(false);
  // Se mide con la hora real para que siga corriendo al salir a mirar el correo.
  const [enviadoEn, setEnviadoEn] = useState(() => Date.now());
  const [ahora, setAhora] = useState(() => Date.now());
  const transcurrido = Math.max(0, Math.floor((ahora - enviadoEn) / 1000));
  const restante = Math.max(0, ESPERA_CODIGO - transcurrido);

  const reiniciarReloj = (faltan = ESPERA_CODIGO) => {
    const t = Date.now();
    setEnviadoEn(t - (ESPERA_CODIGO - faltan) * 1000);
    setAhora(t);
  };

  const reenviar = async (destino: string) => {
    setError('');
    setAviso('');
    setCodigo('');
    reiniciarReloj();
    const { espera, error: fallo } = await enviarCodigo(destino);
    if (espera > 0) {
      reiniciarReloj(Math.min(espera, ESPERA_CODIGO));
      setAviso('Ya te enviamos un código hace poco. Usá ese (revisá Spam) o esperá para pedir otro.');
    } else if (fallo) setError(fallo);
    else setAviso('Te enviamos un código. Si no lo ves, revisá Spam.');
  };

  useEffect(() => {
    if (!email) return;
    const inicio = setTimeout(() => {
      setCodigo('');
      setError('');
      setAviso('');
      reiniciarReloj();
      if (reenviarAlAbrir) void reenviar(email);
      else void registrarEnvio(email);
    }, 0);
    return () => clearTimeout(inicio);
  }, [email, reenviarAlAbrir]);

  useEffect(() => {
    if (!email) return;
    const timer = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [email]);

  const confirmar = async () => {
    if (!email) return;
    if (codigo.length < 6) {
      setError('Ingresá el código completo que te llegó por email.');
      return;
    }
    setVerificando(true);
    setError('');
    setAviso('');
    try {
      const { user, error: fallo } = await confirmarCodigo(email, codigo);
      if (fallo || !user) setError(fallo || 'No pudimos verificar el código.');
      else {
        await marcarVerificado();
        await estaVerificado();
        await onConfirmado(user);
      }
    } catch {
      setError('Tu correo quedó confirmado, pero no pudimos iniciar la sesión. Cerrá esta pantalla e iniciá sesión.');
    } finally {
      setVerificando(false);
    }
  };

  return (
    <Modal visible={email !== null} animationType="slide" onRequestClose={onCancelar}>
      <KeyboardAvoidingView style={styles.fondo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          <View style={styles.icono}>
            <Mail size={34} color="#1a2332" />
          </View>
          <Text style={styles.titulo}>Verificá tu correo electrónico</Text>
          <Text style={styles.texto}>
            Ingresá el código de verificación que enviamos a{'\n'}
            <Text style={styles.email}>{email}</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={codigo}
            onChangeText={(t) => setCodigo(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="Código"
            placeholderTextColor="#9ca3af"
          />
          <Text style={styles.vence}>
            {restante > 0 ? `El código vence en ${reloj(restante)}` : 'El código venció. Pedí uno nuevo.'}
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}
          <TouchableOpacity style={styles.boton} onPress={confirmar} disabled={verificando}>
            {verificando ? <ActivityIndicator color="#fff" /> : <Text style={styles.botonTexto}>Verificar</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.link} disabled={restante > 0} onPress={() => email && reenviar(email)}>
            <Text style={[styles.linkTexto, restante > 0 && styles.linkApagado]}>
              {restante > 0 ? `Reenviar código en ${reloj(restante)}` : 'Reenviar código'}
            </Text>
          </TouchableOpacity>
          <Text style={styles.spam}>Si no lo encontrás, revisá la carpeta de spam o correo no deseado.</Text>
          <TouchableOpacity style={styles.link} onPress={onCancelar}>
            <Text style={styles.linkTexto}>{opcional ? 'Verificar más tarde' : 'Cambiar correo electrónico'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: '#fff' },
  contenido: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  icono: { alignSelf: 'center', width: 72, height: 72, borderRadius: 36, backgroundColor: '#9dd9c1', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  titulo: { fontSize: 24, fontWeight: '800', color: '#1a2332', textAlign: 'center', marginBottom: 10 },
  texto: { fontSize: 15, lineHeight: 22, color: '#4b5563', textAlign: 'center', marginBottom: 24 },
  email: { fontWeight: '700', color: '#1a2332' },
  input: { borderWidth: 1.5, borderColor: '#d1d5db', borderRadius: 12, padding: 14, fontSize: 26, letterSpacing: 4, textAlign: 'center', color: '#1a2332', marginBottom: 12 },
  vence: { color: '#4b5563', textAlign: 'center', marginBottom: 12, fontVariant: ['tabular-nums'] },
  spam: { color: '#6b7280', fontSize: 13, textAlign: 'center', marginTop: 4 },
  error: { color: '#dc2626', textAlign: 'center', marginBottom: 12 },
  aviso: { color: '#047857', textAlign: 'center', marginBottom: 12 },
  boton: { backgroundColor: '#1a2332', borderRadius: 12, padding: 16, alignItems: 'center' },
  botonTexto: { color: '#fff', fontSize: 17, fontWeight: '600' },
  link: { padding: 14, alignItems: 'center' },
  linkTexto: { color: '#1a2332', fontSize: 15, fontWeight: '600' },
  linkApagado: { color: '#9ca3af' },
});
