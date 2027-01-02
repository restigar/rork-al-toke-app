import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { MessageSquare } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchValoraciones, type Valoracion } from '../../lib/valoraciones';
import { denunciarValoracion } from '../../lib/denunciar';
import { Estrellas } from '../../components/Estrellas';

/** Pantalla del comercio: promedio y todos los comentarios de sus clientes. */
export default function ComentariosClientes() {
  const { user } = useAuth();
  const [valoraciones, setValoraciones] = useState<Valoracion[] | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      if (!user?.id) return;
      let activo = true;
      void fetchValoraciones(user.id).then((v) => {
        if (activo) setValoraciones(v);
      });
      return () => {
        activo = false;
      };
    }, [user?.id])
  );

  const promedio = valoraciones?.length
    ? valoraciones.reduce((a, v) => a + v.estrellas, 0) / valoraciones.length
    : 0;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {valoraciones === null ? (
          <ActivityIndicator size="large" color="#9dd9c1" style={styles.cargando} />
        ) : valoraciones.length === 0 ? (
          <View style={styles.vacio}>
            <MessageSquare size={44} color="#9ca3af" />
            <Text style={styles.vacioTitulo}>Todavía no tenés valoraciones</Text>
            <Text style={styles.vacioTexto}>
              Cuando un cliente valore tu comercio, acá vas a ver sus estrellas y comentarios.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.resumen}>
              <Estrellas valor={promedio} tamano={26} />
              <Text style={styles.promedio}>{promedio.toFixed(1)}</Text>
              <Text style={styles.cantidad}>
                {valoraciones.length} valoración{valoraciones.length === 1 ? '' : 'es'}
              </Text>
            </View>
            {valoraciones.map((v) => (
              <View key={v.id} style={styles.tarjeta}>
                <View style={styles.encabezado}>
                  <Text style={styles.nombre}>{v.clienteNombre}</Text>
                  <Estrellas valor={v.estrellas} tamano={15} />
                </View>
                {!!v.comentario && <Text style={styles.comentario}>{v.comentario}</Text>}
                <Text style={styles.fecha}>{new Date(v.createdAt).toLocaleDateString()}</Text>
                <Text style={styles.fecha} onPress={() => denunciarValoracion(v)}>Denunciar comentario</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 16, gap: 12 },
  cargando: { marginTop: 48 },
  vacio: { alignItems: 'center', gap: 10, paddingTop: 56, paddingHorizontal: 24 },
  vacioTitulo: { fontSize: 18, fontWeight: 'bold' as const, color: '#111', textAlign: 'center' },
  vacioTexto: { fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20 },
  resumen: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  promedio: { fontSize: 30, fontWeight: 'bold' as const, color: '#1a2332' },
  cantidad: { fontSize: 14, color: '#6b7280' },
  tarjeta: { backgroundColor: '#fff', borderRadius: 14, padding: 14, gap: 6 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nombre: { fontSize: 15, fontWeight: '700' as const, color: '#1a2332', flex: 1 },
  comentario: { fontSize: 14, color: '#374151', lineHeight: 19 },
  fecha: { fontSize: 12, color: '#9ca3af' },
});
