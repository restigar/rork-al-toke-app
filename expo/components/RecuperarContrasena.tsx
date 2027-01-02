import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { guardarClave, pedirCodigo, verificarCodigo } from '../lib/recuperar';

interface Props {
  emailInicial: string;
  onCerrar: () => void;
}

export default function RecuperarContrasena({ emailInicial, onCerrar }: Props) {
  const [email, setEmail] = useState(emailInicial.trim());
  const [paso, setPaso] = useState<'email' | 'codigo' | 'listo'>('email');
  const [codigo, setCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [verificado, setVerificado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const enviar = async () => {
    if (!email.includes('@')) return setMensaje('Ingresá tu email.');
    setOcupado(true);
    const error = await pedirCodigo(email.trim());
    setOcupado(false);
    setMensaje(error ?? 'Si hay una cuenta con ese email, te enviamos un código. Revisá también Spam.');
    if (!error) {
      setPaso('codigo');
      setVerificado(false);
      setCodigo('');
    }
  };

  const cambiar = async () => {
    if (codigo.length < 6) return setMensaje('Ingresá el código de 6 dígitos.');
    if (clave.length < 6) return setMensaje('La contraseña debe tener al menos 6 caracteres.');
    setOcupado(true);
    let error = verificado ? null : await verificarCodigo(email.trim(), codigo);
    if (!error) {
      setVerificado(true);
      error = await guardarClave(clave);
    }
    setOcupado(false);
    setMensaje(error ?? '');
    if (!error) setPaso('listo');
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCerrar}>
      <KeyboardAvoidingView style={styles.fondo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          <Text style={styles.titulo}>Recuperar contraseña</Text>
          {paso === 'listo' ? (
            <Text style={styles.texto}>Contraseña cambiada. Ya podés iniciar sesión.</Text>
          ) : (
            <>
              <TextInput style={styles.campo} value={email} onChangeText={setEmail} editable={paso === 'email'} placeholder="tu@email.com" placeholderTextColor="#9ca3af" keyboardType="email-address" autoCapitalize="none" />
              {paso === 'codigo' && (
                <>
                  <TextInput style={styles.campo} value={codigo} onChangeText={(t) => setCodigo(t.replace(/\D/g, ''))} maxLength={6} keyboardType="number-pad" placeholder="Código de 6 dígitos" placeholderTextColor="#9ca3af" />
                  <TextInput style={styles.campo} value={clave} onChangeText={setClave} secureTextEntry placeholder="Nueva contraseña" placeholderTextColor="#9ca3af" />
                </>
              )}
              {!!mensaje && <Text style={styles.texto}>{mensaje}</Text>}
              <TouchableOpacity style={styles.boton} onPress={paso === 'email' ? enviar : cambiar} disabled={ocupado}>
                {ocupado ? <ActivityIndicator color="#1a2332" /> : <Text style={styles.botonTexto}>{paso === 'email' ? 'Enviar código' : 'Cambiar contraseña'}</Text>}
              </TouchableOpacity>
              {paso === 'codigo' && (
                <TouchableOpacity onPress={enviar} disabled={ocupado}>
                  <Text style={styles.enlace}>Reenviar código</Text>
                </TouchableOpacity>
              )}
            </>
          )}
          <TouchableOpacity onPress={onCerrar}>
            <Text style={styles.enlace}>Cerrar</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: '#fff' },
  contenido: { padding: 24, paddingTop: 72, gap: 14 },
  titulo: { fontSize: 24, fontWeight: 'bold' as const, color: '#1a2332' },
  texto: { fontSize: 14, color: '#374151', lineHeight: 20 },
  campo: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 12, padding: 14, fontSize: 16, color: '#111' },
  boton: { backgroundColor: '#9dd9c1', borderRadius: 12, padding: 16, alignItems: 'center' },
  botonTexto: { color: '#1a2332', fontSize: 16, fontWeight: '700' as const },
  enlace: { textAlign: 'center', color: '#1a2332', padding: 10, fontSize: 15 },
});
