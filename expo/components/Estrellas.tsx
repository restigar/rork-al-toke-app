import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Star } from 'lucide-react-native';

/** Estrellas de solo lectura con relleno parcial según el promedio (0 a 5). */
export function Estrellas({ valor, tamano = 16 }: { valor: number; tamano?: number }) {
  const total = tamano * 5 + 4 * 4;
  const relleno = Math.max(0, Math.min(valor, 5)) / 5;
  const fila = (color: string) => (
    <View style={styles.fila}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} size={tamano} color={color} fill={color} />
      ))}
    </View>
  );
  return (
    <View style={{ width: total, height: tamano }}>
      {fila('#d1d5db')}
      <View style={[styles.encima, { width: total * relleno }]}>{fila('#f59e0b')}</View>
    </View>
  );
}

/** Selector de 1 a 5 estrellas para cargar una valoración. */
export function SelectorEstrellas({
  valor,
  onChange,
  tamano = 38,
}: {
  valor: number;
  onChange: (n: number) => void;
  tamano?: number;
}) {
  return (
    <View style={styles.fila}>
      {[1, 2, 3, 4, 5].map((n) => (
        <View key={n} onTouchEnd={() => onChange(n)}>
          <Star size={tamano} color={n <= valor ? '#f59e0b' : '#d1d5db'} fill={n <= valor ? '#f59e0b' : '#e5e7eb'} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', gap: 4 },
  encima: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
});
