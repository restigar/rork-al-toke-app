import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Linking, Platform, RefreshControl } from 'react-native';
import { MapPin, MessageCircle, Navigation, Grid3x3, Lock } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { cargarRifas, rifasHabilitadas, fechaLegible, type Rifa } from '../../lib/rifas';
import { normalizar } from '../../lib/busqueda';
import { urlWhatsApp } from '../../lib/whatsapp';
import OfertaMedia from '../../components/OfertaMedia';
import GrillaNumeros from '../../components/GrillaNumeros';

const TODAS = 'Todas';

export default function VerRifas() {
  const [rifas, setRifas] = useState<Rifa[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [localidad, setLocalidad] = useState<string>(TODAS);
  const [miCiudad, setMiCiudad] = useState<string>('');
  const [abierta, setAbierta] = useState<string | null>(null);
  const eligio = useRef<boolean>(false);
  const [habilitadas, setHabilitadas] = useState<boolean | null>(null);

  const cargar = useCallback(async () => {
    try {
      setError('');
      const ok = await rifasHabilitadas();
      setHabilitadas(ok);
      if (!ok) { setRifas([]); return; }
      setRifas(await cargarRifas());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las rifas.');
    } finally {
      setCargando(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const pos = await Location.getCurrentPositionAsync({});
        const [geo] = await Location.reverseGeocodeAsync(pos.coords);
        setMiCiudad(geo?.city || geo?.region || '');
      } catch (e) {
        console.log('Sin ubicación:', e instanceof Error ? e.message : e);
      }
    })();
  }, []);

  const localidades = useMemo(() => {
    const unicas = new Map<string, string>();
    [miCiudad, ...rifas.map((r) => r.ubicacion?.ciudad ?? '')].forEach((c) => {
      if (c && !unicas.has(normalizar(c))) unicas.set(normalizar(c), c);
    });
    return [TODAS, ...unicas.values()];
  }, [rifas, miCiudad]);

  // Arranca mostrando tu localidad, salvo que ya hayas elegido otra.
  useEffect(() => {
    if (miCiudad && !eligio.current) {
      setLocalidad(localidades.find((l) => normalizar(l) === normalizar(miCiudad)) ?? TODAS);
    }
  }, [miCiudad, localidades]);

  const visibles = localidad === TODAS
    ? rifas
    : rifas.filter((r) => normalizar(r.ubicacion?.ciudad ?? '') === normalizar(localidad));
  const rifaAbierta = rifas.find((r) => r.id === abierta);

  const abrirUbicacion = (r: Rifa) => {
    const destino = r.ubicacion ? `${r.ubicacion.latitud},${r.ubicacion.longitud}` : encodeURIComponent(r.direccion ?? '');
    Linking.openURL(Platform.select({
      ios: `maps:?q=${destino}`,
      android: `geo:0,0?q=${destino}`,
      default: `https://www.google.com/maps/search/?api=1&query=${destino}`,
    })!);
  };

  return (
    <View style={styles.container}>
      <View style={styles.filtro}>
        <Text style={styles.filtroTitulo}>Localidad</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {localidades.map((l) => (
            <TouchableOpacity key={l} style={[styles.chip, l === localidad && styles.chipActivo]} onPress={() => { eligio.current = true; setLocalidad(l); }}>
              <Text style={[styles.chipTexto, l === localidad && styles.chipTextoActivo]}>{l}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.lista} refreshControl={<RefreshControl refreshing={false} onRefresh={cargar} />}>
        {cargando ? (
          <ActivityIndicator size="large" color="#9dd9c1" />
        ) : error ? (
          <Text style={styles.vacio}>{error}</Text>
        ) : habilitadas === false ? (
          <View style={styles.bloqueo}>
            <Lock size={40} color="#6b7280" />
            <Text style={styles.bloqueoTitulo}>Rifas: próximamente</Text>
            <Text style={styles.bloqueoTexto}>
              Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no están disponibles.
            </Text>
          </View>
        ) : visibles.length === 0 ? (
          <Text style={styles.vacio}>No hay rifas activas en {localidad === TODAS ? 'este momento' : localidad}.</Text>
        ) : (
          visibles.map((r) => {
            const wsp = urlWhatsApp(r.numeroContacto, `Hola, quiero un número de la rifa "${r.titulo}"`);
            return (
              <View key={r.id} style={styles.card}>
                {r.imagenUrl ? <OfertaMedia uri={r.imagenUrl} style={styles.foto} /> : null}
                <View style={styles.cuerpo}>
                  <Text style={styles.titulo}>{r.titulo}</Text>
                  <Text style={styles.texto}>{r.descripcion}</Text>
                  <Text style={styles.precio}>${r.precio} por número</Text>
                  <Text style={styles.sub}>Sorteo: {fechaLegible(r.fechaSorteo)} · {r.cantidadNumeros - r.vendidos.length} libres de {r.cantidadNumeros}</Text>
                  <Text style={styles.sub}>Publicado por: {r.clienteNombre}</Text>
                  {r.direccion ? <Text style={styles.sub}>📍 {r.direccion}</Text> : null}
                  <View style={styles.botones}>
                    {r.ubicacion || r.direccion ? (
                      <TouchableOpacity style={[styles.boton, styles.botonUbicacion]} onPress={() => abrirUbicacion(r)}>
                        <Navigation size={18} color="#fff" />
                        <Text style={styles.botonTexto}>Ubicación</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity style={[styles.boton, styles.botonNumeros]} onPress={() => setAbierta(r.id)}>
                      <Grid3x3 size={18} color="#1a2332" />
                      <Text style={[styles.botonTexto, styles.botonTextoOscuro]}>Números</Text>
                    </TouchableOpacity>
                    {wsp ? (
                      <TouchableOpacity style={[styles.boton, styles.botonWsp]} onPress={() => Linking.openURL(wsp)}>
                        <MessageCircle size={18} color="#fff" />
                        <Text style={styles.botonTexto}>WhatsApp</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
        {!cargando && !error && habilitadas !== false && miCiudad === '' && <View style={styles.aviso}><MapPin size={14} color="#6b7280" /><Text style={styles.sub}>Activá la ubicación para ver primero tu localidad.</Text></View>}
      </ScrollView>

      {rifaAbierta ? (
        <GrillaNumeros visible titulo={rifaAbierta.titulo} premio={rifaAbierta.descripcion} cantidad={rifaAbierta.cantidadNumeros} vendidos={rifaAbierta.vendidos} onCerrar={() => setAbierta(null)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  filtro: { backgroundColor: '#fff', paddingVertical: 12 },
  filtroTitulo: { fontSize: 13, fontWeight: '600', color: '#6b7280', paddingHorizontal: 16, marginBottom: 8 },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#f3f4f6' },
  chipActivo: { backgroundColor: '#1a2332' },
  chipTexto: { color: '#1a2332', fontWeight: '600' },
  chipTextoActivo: { color: '#9dd9c1' },
  lista: { padding: 16, gap: 14 },
  bloqueo: { alignItems: 'center', gap: 10, paddingHorizontal: 32, marginTop: 40 },
  bloqueoTitulo: { fontSize: 17, fontWeight: '700' as const, color: '#1a2332' },
  bloqueoTexto: { fontSize: 14, color: '#6b7280', textAlign: 'center' as const, lineHeight: 20 },
  vacio: { textAlign: 'center', color: '#6b7280', marginTop: 40, fontSize: 15 },
  card: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' },
  foto: { width: '100%', height: 200 },
  cuerpo: { padding: 16, gap: 6 },
  titulo: { fontSize: 18, fontWeight: 'bold', color: '#111' },
  texto: { fontSize: 14, color: '#374151' },
  precio: { fontSize: 22, fontWeight: 'bold', color: '#1a2332' },
  sub: { fontSize: 13, color: '#6b7280' },
  botones: { flexDirection: 'row', gap: 8, marginTop: 10 },
  boton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10, borderRadius: 10 },
  botonUbicacion: { backgroundColor: '#2563eb' },
  botonNumeros: { backgroundColor: '#9dd9c1' },
  botonWsp: { backgroundColor: '#25D366' },
  botonTexto: { color: '#fff', fontWeight: '600', fontSize: 13 },
  botonTextoOscuro: { color: '#1a2332' },
  aviso: { flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' },
});
