import React, { useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Modal, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

interface Props {
  visible: boolean;
  titulo: string;
  premio?: string;
  cantidad: number;
  vendidos: number[];
  /** Si se pasa, el dueño puede tocar los números para marcarlos. */
  onCambiar?: (vendidos: number[]) => void;
  onCerrar: () => void;
}

/** Talonario tradicional: 10 columnas, de a 100 números por hoja. */
export default function GrillaNumeros({ visible, titulo, premio, cantidad, vendidos, onCambiar, onCerrar }: Props) {
  const insets = useSafeAreaInsets();
  const [hoja, setHoja] = useState<number>(0);
  const hojas = Math.max(1, Math.ceil(cantidad / 100));
  const actual = Math.min(hoja, hojas - 1);
  const ancho = Math.max(2, String(cantidad - 1).length);
  const etiqueta = (n: number) => String(n).padStart(ancho, '0');
  const marcados = new Set(vendidos);
  const inicio = actual * 100;
  const numeros = Array.from({ length: Math.max(0, Math.min(100, cantidad - inicio)) }, (_, i) => inicio + i);
  const relleno = (10 - (numeros.length % 10)) % 10;

  const alternar = (n: number) => {
    if (!onCambiar) return;
    onCambiar(marcados.has(n) ? vendidos.filter((v) => v !== n) : [...vendidos, n].sort((a, b) => a - b));
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCerrar} presentationStyle="pageSheet">
      <ScrollView style={styles.fondo} contentContainerStyle={{ padding: 14, paddingTop: 16, paddingBottom: insets.bottom + 24 }}>
        <TouchableOpacity style={styles.cerrar} onPress={onCerrar} accessibilityLabel="Cerrar">
          <X size={22} color="#1a2332" />
        </TouchableOpacity>
        <Text style={styles.rifa}>¡RIFA!</Text>
        <Text style={styles.titulo}>{titulo}</Text>
        {premio ? <Text style={styles.premio}>Premio: {premio}</Text> : null}

        <View style={styles.leyenda}>
          <View style={[styles.muestra, styles.libreMuestra]} />
          <Text style={styles.leyendaTexto}>Libres ({cantidad - vendidos.length})</Text>
          <View style={[styles.muestra, styles.vendidoMuestra]} />
          <Text style={styles.leyendaTexto}>Vendidos ({vendidos.length})</Text>
        </View>
        {onCambiar ? <Text style={styles.ayuda}>Tocá un número para marcarlo como vendido o volver a liberarlo.</Text> : null}

        {hojas > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hojas}>
            {Array.from({ length: hojas }, (_, i) => (
              <TouchableOpacity key={i} style={[styles.hoja, i === actual && styles.hojaActiva]} onPress={() => setHoja(i)}>
                <Text style={[styles.hojaTexto, i === actual && styles.hojaTextoActivo]}>
                  {etiqueta(i * 100)}–{etiqueta(Math.min(cantidad, (i + 1) * 100) - 1)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={styles.grilla}>
          {numeros.map((n) => (
            <TouchableOpacity
              key={n}
              style={[styles.celda, marcados.has(n) && styles.celdaVendida]}
              onPress={() => alternar(n)}
              disabled={!onCambiar}
              accessibilityLabel={`Número ${etiqueta(n)} ${marcados.has(n) ? 'vendido' : 'libre'}`}
            >
              <Text style={[styles.numero, ancho > 2 && styles.numeroChico, marcados.has(n) && styles.numeroVendido]}>
                {etiqueta(n)}
              </Text>
            </TouchableOpacity>
          ))}
          {Array.from({ length: relleno }, (_, i) => <View key={`v${i}`} style={styles.celda} />)}
        </View>

        <TouchableOpacity style={styles.listo} onPress={onCerrar}>
          <Text style={styles.listoTexto}>Listo</Text>
        </TouchableOpacity>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: '#fff' },
  cerrar: { alignSelf: 'flex-end', padding: 6 },
  rifa: { fontSize: 46, fontWeight: '900', color: '#1a2332', textAlign: 'center', letterSpacing: 2 },
  titulo: { alignSelf: 'center', backgroundColor: '#9dd9c1', color: '#1a2332', fontWeight: '700', fontSize: 16, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, overflow: 'hidden', textAlign: 'center' },
  premio: { textAlign: 'center', color: '#1a2332', fontSize: 14, fontWeight: '600', marginTop: 10 },
  leyenda: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginVertical: 12 },
  muestra: { width: 16, height: 16, borderRadius: 4 },
  libreMuestra: { borderWidth: 1.5, borderColor: '#1a2332', backgroundColor: '#fff' },
  vendidoMuestra: { backgroundColor: '#1a2332', marginLeft: 10 },
  leyendaTexto: { color: '#1a2332', fontSize: 13 },
  ayuda: { textAlign: 'center', color: '#6b7280', fontSize: 13, marginBottom: 10 },
  hojas: { gap: 8, paddingBottom: 10 },
  hoja: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: '#f3f4f6' },
  hojaActiva: { backgroundColor: '#1a2332' },
  hojaTexto: { color: '#1a2332', fontSize: 13, fontWeight: '600' },
  hojaTextoActivo: { color: '#9dd9c1' },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#1a2332' },
  celda: { width: '10%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#1a2332' },
  celdaVendida: { backgroundColor: '#1a2332' },
  numero: { fontSize: 14, fontWeight: '600', color: '#1a2332' },
  numeroChico: { fontSize: 11 },
  numeroVendido: { color: '#9dd9c1', textDecorationLine: 'line-through' },
  listo: { marginTop: 18, backgroundColor: '#9dd9c1', borderRadius: 12, padding: 14, alignItems: 'center' },
  listoTexto: { color: '#1a2332', fontWeight: '700', fontSize: 16 },
});
