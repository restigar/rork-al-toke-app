import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Mail } from 'lucide-react-native';
import { confirmarCodigo, reenviarCodigo, type UsuarioAuth } from '../lib/supabase-auth';

interface Props {
  /** Email a confirmar; `null` oculta la pantalla. */
  email: string | null;
  /** Pide un código nuevo al abrir (cuando se llega desde el inicio de sesión). */
  reenviarAlAbrir?: boolean;
  onConfirmado: (usuario: UsuarioAuth) => Promise<void> | void;
  onCancelar: () => void;
}

const ESPERA = 60;
/** Debe coincidir con "Email OTP expiration" en Supabase. */
const VIGENCIA = 150;

const reloj = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function ConfirmarCorreo({ email, reenviarAlAbrir, onConfirmado, onCancelar }: Props) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [verificando, setVerificando] = useState(false);
  // Se mide con la hora real para que siga corriendo al salir a mirar el correo.
  const [enviadoEn, setEnviadoEn] = useState(() => Date.now());
  const [ahora, setAhora] = useState(() => Date.now());
  const transcurrido = Math.max(0, Math.floor((ahora - enviadoEn) / 1000));
  const espera = Math.max(0, ESPERA - transcurrido);
  const vigencia = Math.max(0, VIGENCIA - transcurrido);

  const reiniciarReloj = () => {
    const t = Date.now();
    setEnviadoEn(t);
    setAhora(t);
  };

  const reenviar = async (destino: string) => {
    setError('');
    setAviso('');
    setCodigo('');
    reiniciarReloj();
    const { error: fallo } = await reenviarCodigo(destino);
    if (fallo) setError(fallo);
    else setAviso('Te enviamos un código nuevo.');
  };

  useEffect(() => {
    if (!email) return;
    setCodigo('');
    setError('');
    setAviso('');
    reiniciarReloj();
    if (reenviarAlAbrir) void reenviar(email);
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
      else await onConfirmado(user);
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
            maxLength={10}
            placeholder="Código"
            placeholderTextColor="#9ca3af"
          />
          <Text style={styles.vence}>
            {vigencia > 0 ? `El código vence en ${reloj(vigencia)}` : 'El código venció. Pedí uno nuevo.'}
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}
          <TouchableOpacity style={styles.boton} onPress={confirmar} disabled={verificando}>
            {verificando ? <ActivityIndicator color="#fff" /> : <Text style={styles.botonTexto}>Verificar</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.link} disabled={espera > 0} onPress={() => email && reenviar(email)}>
            <Text style={[styles.linkTexto, espera > 0 && styles.linkApagado]}>
              {espera > 0 ? `¿No recibiste el código? Reenviar en ${espera} s` : '¿No recibiste el código? Reenviar'}
            </Text>
          </TouchableOpacity>
          <Text style={styles.spam}>Si no lo encontrás, revisá la carpeta de spam o correo no deseado.</Text>
          <TouchableOpacity style={styles.link} onPress={onCancelar}>
            <Text style={styles.linkTexto}>Cambiar correo electrónico</Text>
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
