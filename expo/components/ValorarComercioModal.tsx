import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { Estrellas, SelectorEstrellas } from './Estrellas';
import { fetchMiValoracion, guardarValoracion } from '../lib/valoraciones';

interface Props {
  visible: boolean;
  onClose: () => void;
  comercioId: string;
  comercioNombre: string;
  clienteId: string;
  clienteNombre: string;
  onGuardada?: () => void;
}

/** Ventana para que el cliente valore al comercio (estrellas + comentario). */
export default function ValorarComercioModal({
  visible,
  onClose,
  comercioId,
  comercioNombre,
  clienteId,
  clienteNombre,
  onGuardada,
}: Props) {
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let activo = true;
    void fetchMiValoracion(comercioId, clienteId).then((mia) => {
      if (!activo) return;
      setError(null);
      setEstrellas(mia?.estrellas ?? 0);
      setComentario(mia?.comentario ?? '');
    });
    return () => {
      activo = false;
    };
  }, [visible, comercioId, clienteId]);

  const guardar = async () => {
    if (estrellas < 1) {
      setError('Tocá las estrellas para elegir tu valoración.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await guardarValoracion({ comercioId, clienteId, clienteNombre, estrellas, comentario });
      onGuardada?.();
      onClose();
    } catch (e) {
      setError('No se pudo guardar tu valoración. Probá de nuevo en unos minutos.');
      console.log('ℹ️ Error al guardar la valoración:', e);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.fondo} onPress={onClose}>
        <Pressable style={styles.hoja} onPress={() => {}}>
          <View style={styles.encabezado}>
            <Text style={styles.titulo}>Valorar comercio</Text>
            <TouchableOpacity onPress={onClose} style={styles.cerrar} accessibilityLabel="Cerrar">
              <X size={22} color="#6b7280" />
            </TouchableOpacity>
          </View>

          <Text style={styles.nombre}>{comercioNombre}</Text>
          <View style={styles.selector}>
            <SelectorEstrellas valor={estrellas} onChange={setEstrellas} />
          </View>
          {estrellas > 0 && <Text style={styles.textoEstrellas}>{estrellas} de 5 estrellas</Text>}

          <TextInput
            style={styles.textarea}
            placeholder="Contanos cómo te fue (opcional)"
            placeholderTextColor="#9ca3af"
            value={comentario}
            onChangeText={setComentario}
            multiline
            maxLength={500}
            editable={!guardando}
          />
          {error && <Text style={styles.error}>{error}</Text>}

          <TouchableOpacity
            style={[styles.botonGuardar, guardando && styles.botonDesactivado]}
            onPress={() => void guardar()}
            disabled={guardando}
          >
            {guardando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.botonGuardarTexto}>Guardar valoración</Text>
            )}
          </TouchableOpacity>
          <Text style={styles.nota}>Podés cambiar tu valoración cuando quieras.</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  hoja: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'web' ? 20 : 32,
    gap: 10,
  },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 19, fontWeight: 'bold' as const, color: '#111' },
  cerrar: { padding: 6 },
  nombre: { fontSize: 15, fontWeight: '600' as const, color: '#1a2332' },
  selector: { alignItems: 'center', paddingVertical: 4 },
  textoEstrellas: { textAlign: 'center', fontSize: 14, color: '#6b7280' },
  textarea: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    padding: 12,
    minHeight: 84,
    fontSize: 15,
    color: '#111',
    textAlignVertical: 'top',
  },
  error: { color: '#dc2626', fontSize: 14 },
  botonGuardar: {
    backgroundColor: '#9dd9c1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  botonDesactivado: { opacity: 0.6 },
  botonGuardarTexto: { color: '#fff', fontSize: 16, fontWeight: 'bold' as const },
  nota: { textAlign: 'center', fontSize: 12, color: '#9ca3af' },
});

export { Estrellas };
