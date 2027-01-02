import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter, useLocalSearchParams, Href } from 'expo-router';
import { ArrowLeft, SlidersHorizontal, MapPin, Navigation, Clock, Store, CalendarDays, MessageCircle } from 'lucide-react-native';
import * as Location from 'expo-location';
import { useBusiness } from '../../context/BusinessContext';
import { generateText } from '../../lib/ia';
import type { Oferta, Comercio } from '../../types';
import OfertaMedia from '../../components/OfertaMedia';
import { coincide } from '../../lib/busqueda';
import { urlWhatsApp } from '../../lib/whatsapp';

interface OfertaConDistancia extends Oferta {
  comercio?: Comercio;
  distancia?: number;
  estaAbierto?: boolean;
  estaDeTurno?: boolean;
}

type OrdenType = 'distancia' | 'precio' | 'relevancia';
type FiltroType = 'todos' | 'abiertos' | 'farmacias';
type VigenciaFiltro = 'vigentes' | 'proximas';

const formatearFechaHora = (valor?: string): string => {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (isNaN(fecha.getTime())) return '';
  const fechaTexto = fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const horaTexto = fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  return `${fechaTexto} ${horaTexto}`;
};

/** Vigente: ya empezó y todavía no terminó. */
const esVigente = (o: Oferta): boolean => {
  const ahora = new Date();
  const inicio = o.vigenciaInicio ? new Date(o.vigenciaInicio) : null;
  return new Date(o.vigenciaFin) > ahora && (!inicio || inicio <= ahora);
};

/** Próxima: todavía no llegó la fecha de inicio, pero termina a futuro. */
const esProxima = (o: Oferta): boolean => {
  const ahora = new Date();
  return !!o.vigenciaInicio && new Date(o.vigenciaInicio) > ahora && new Date(o.vigenciaFin) > ahora;
};

export default function BuscarOfertas() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const searchQuery = (params.q as string) || '';
  
  const { comercios, ofertas, recargar } = useBusiness();
  useFocusEffect(React.useCallback(() => { recargar(); }, [recargar]));
  
  const [resultados, setResultados] = useState<OfertaConDistancia[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [userLocation, setUserLocation] = useState<Location.LocationObject | null>(null);
  const [orden, setOrden] = useState<OrdenType>('relevancia');
  const [filtro, setFiltro] = useState<FiltroType>('todos');
  const [showOrdenMenu, setShowOrdenMenu] = useState<boolean>(false);
  const [showFiltroMenu, setShowFiltroMenu] = useState<boolean>(false);
  const [vigenciaFiltro, setVigenciaFiltro] = useState<VigenciaFiltro>('vigentes');

  useEffect(() => {
    loadUserLocation();
  }, []);

  useEffect(() => {
    if (searchQuery) {
      buscarConIA();
    } else {
      mostrarTodas();
    }
  }, [searchQuery, userLocation, ofertas, comercios]);

  // Resultados visibles: se calculan desde la base sin modificarla, así
  // cambiar de pestaña, orden o filtro nunca pierde ofertas.
  const resultadosVisibles = useMemo(() => {
    let visibles = [...resultados].filter(o =>
      vigenciaFiltro === 'vigentes' ? esVigente(o) : esProxima(o)
    );

    if (filtro === 'abiertos') {
      visibles = visibles.filter(o => o.estaAbierto === true);
    } else if (filtro === 'farmacias') {
      visibles = visibles.filter(o => o.comercio?.rubro?.toLowerCase().includes('farmacia'));
    }

    visibles.sort((a, b) => {
      if (orden === 'distancia' && a.distancia !== undefined && b.distancia !== undefined) {
        return a.distancia - b.distancia;
      } else if (orden === 'precio') {
        return a.precio - b.precio;
      }
      return 0;
    });

    return visibles;
  }, [resultados, vigenciaFiltro, filtro, orden]);

  const cantidadVigentes = useMemo(() => resultados.filter(esVigente).length, [resultados]);
  const cantidadProximas = useMemo(() => resultados.filter(esProxima).length, [resultados]);

  const loadUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({});
        setUserLocation(location);
        console.log('Ubicación del usuario:', location.coords);
      }
    } catch (error) {
      console.error('Error obteniendo ubicación:', error);
    }
  };

  const calcularDistancia = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const estaAbierto = (comercio: Comercio): boolean => {
    if (!comercio.horarios || comercio.horarios.length === 0) return true;

    const now = new Date();
    const diaNombre = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][now.getDay()];
    const horarioHoy = comercio.horarios.find(h => h.dia === diaNombre);

    if (!horarioHoy || !horarioHoy.abierto) return false;

    const horaActual = now.getHours() * 60 + now.getMinutes();

    const parseHora = (hora: string): number => {
      const [h, m] = hora.split(':').map(Number);
      return h * 60 + m;
    };

    if (horarioHoy.horarioCorrido && horarioHoy.manana) {
      const inicio = parseHora(horarioHoy.manana.inicio);
      const fin = parseHora(horarioHoy.manana.fin);
      return horaActual >= inicio && horaActual <= fin;
    }

    if (horarioHoy.manana) {
      const inicio = parseHora(horarioHoy.manana.inicio);
      const fin = parseHora(horarioHoy.manana.fin);
      if (horaActual >= inicio && horaActual <= fin) return true;
    }

    if (horarioHoy.tarde) {
      const inicio = parseHora(horarioHoy.tarde.inicio);
      const fin = parseHora(horarioHoy.tarde.fin);
      if (horaActual >= inicio && horaActual <= fin) return true;
    }

    return false;
  };

  const construirResultados = (base: Oferta[]): OfertaConDistancia[] => {
    return base.map(oferta => {
      const comercio = comercios.find(c => c.id === oferta.comercioId);
      let distancia: number | undefined;

      if (comercio?.ubicacion && userLocation) {
        distancia = calcularDistancia(
          userLocation.coords.latitude,
          userLocation.coords.longitude,
          comercio.ubicacion.latitud,
          comercio.ubicacion.longitud
        );
      }

      return {
        ...oferta,
        comercio,
        distancia,
        estaAbierto: comercio ? estaAbierto(comercio) : undefined,
        estaDeTurno: comercio?.estaDeTurno,
      };
    });
  };

  /** Todas las ofertas que todavía no vencieron: vigentes + próximas (las separa la pestaña). */
  const obtenerVigentes = (): Oferta[] => {
    const ahora = new Date();
    return ofertas.filter(o => new Date(o.vigenciaFin) > ahora);
  };

  const mostrarTodas = () => {
    setResultados(construirResultados(obtenerVigentes()));
    setIsLoading(false);
  };

  const buscarConIA = async () => {
    try {
      setIsLoading(true);
      console.log('Buscando con IA:', searchQuery);

      const ofertasActivas = obtenerVigentes();
      // Coincidencias directas: título, descripción, comercio y rubro.
      const directas = ofertasActivas.filter(o => {
        const c = comercios.find(x => x.id === o.comercioId);
        return coincide(`${o.titulo} ${o.descripcion} ${o.comercioNombre} ${c?.rubro ?? ''} ${c?.subRubro ?? ''}`, searchQuery);
      });
      setResultados(construirResultados(directas));

      if (directas.length === 0 && ofertasActivas.length > 0) {
        const prompt = `Búsqueda del usuario: "${searchQuery}"

Ofertas disponibles:
${ofertasActivas.map((o, i) => { const c = comercios.find(x => x.id === o.comercioId); return `${i + 1}. ${o.titulo} - ${o.descripcion} (Comercio: ${o.comercioNombre} - ${c?.rubro ?? ''} ${c?.subRubro ?? ''})`; }).join('\n')}

Interpretá la búsqueda como una persona:
1. Corregí errores ortográficos o de tipeo (ej: "pamadaria" es "panadería").
2. Entendé sinónimos y apodos (ej: "coca", "coke" o "gaseosa").
3. Si busca un producto o servicio, elegí las ofertas de comercios que razonablemente lo vendan o presten, aunque la palabra no aparezca literal (ej: gaseosa -> ofertas de kioscos, supermercados y almacenes; remedio -> ofertas de farmacias; pan o medialunas -> ofertas de panaderías).
Incluí TODAS las ofertas relacionadas. Devolvé SOLO los números de esas ofertas, separados por comas, o "ninguna".`;
        const respuesta = await generateText(prompt);
        const indices = respuesta.toLowerCase().includes('ninguna')
          ? []
          : respuesta.match(/\d+/g)?.map(n => parseInt(n, 10) - 1) ?? [];
        setResultados(construirResultados(ofertasActivas.filter((_, i) => indices.includes(i))));
      }
    } catch (error) {
      console.log('ℹ️ Búsqueda con IA no disponible:', error instanceof Error ? error.message : error);
    } finally {
      setIsLoading(false);
    }
  };

  const abrirMapa = (oferta: OfertaConDistancia) => {
    if (!oferta.comercio?.ubicacion) return;

    const { latitud, longitud } = oferta.comercio.ubicacion;
    const url = Platform.select({
      ios: `maps:0,0?q=${latitud},${longitud}`,
      android: `geo:0,0?q=${latitud},${longitud}`,
      default: `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`,
    });

    if (url) {
      Linking.openURL(url);
    }
  };

  const verMasOfertas = (comercioId: string) => {
    router.push(`/cliente/ofertas-comercio?id=${comercioId}` as Href);
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={24} color="#111" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{searchQuery ? `Resultados: "${searchQuery}"` : 'Ofertas disponibles'}</Text>
        </View>

        <View style={styles.vigenciaTabs}>
          <TouchableOpacity
            style={[styles.vigenciaTab, vigenciaFiltro === 'vigentes' && styles.vigenciaTabActiva]}
            onPress={() => setVigenciaFiltro('vigentes')}
          >
            <Text style={[styles.vigenciaTabText, vigenciaFiltro === 'vigentes' && styles.vigenciaTabTextActiva]}>
              Ofertas vigentes ({cantidadVigentes})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.vigenciaTab, vigenciaFiltro === 'proximas' && styles.vigenciaTabActiva]}
            onPress={() => setVigenciaFiltro('proximas')}
          >
            <Text style={[styles.vigenciaTabText, vigenciaFiltro === 'proximas' && styles.vigenciaTabTextActiva]}>
              Próximas ({cantidadProximas})
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity 
            style={styles.controlButton}
            onPress={() => setShowOrdenMenu(!showOrdenMenu)}
          >
            <SlidersHorizontal size={20} color="#6b7280" />
            <Text style={styles.controlButtonText}>Ordenar</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.controlButton}
            onPress={() => setShowFiltroMenu(!showFiltroMenu)}
          >
            <SlidersHorizontal size={20} color="#6b7280" />
            <Text style={styles.controlButtonText}>Filtrar</Text>
          </TouchableOpacity>
        </View>

        {showOrdenMenu && (
          <View style={styles.menu}>
            <TouchableOpacity 
              style={[styles.menuItem, orden === 'relevancia' && styles.menuItemActive]}
              onPress={() => { setOrden('relevancia'); setShowOrdenMenu(false); }}
            >
              <Text style={styles.menuItemText}>Relevancia</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.menuItem, orden === 'distancia' && styles.menuItemActive]}
              onPress={() => { setOrden('distancia'); setShowOrdenMenu(false); }}
            >
              <Text style={styles.menuItemText}>Más cercano</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.menuItem, orden === 'precio' && styles.menuItemActive]}
              onPress={() => { setOrden('precio'); setShowOrdenMenu(false); }}
            >
              <Text style={styles.menuItemText}>Menor precio</Text>
            </TouchableOpacity>
          </View>
        )}

        {showFiltroMenu && (
          <View style={styles.menu}>
            <TouchableOpacity 
              style={[styles.menuItem, filtro === 'todos' && styles.menuItemActive]}
              onPress={() => { setFiltro('todos'); setShowFiltroMenu(false); }}
            >
              <Text style={styles.menuItemText}>Todos</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.menuItem, filtro === 'abiertos' && styles.menuItemActive]}
              onPress={() => { setFiltro('abiertos'); setShowFiltroMenu(false); }}
            >
              <Text style={styles.menuItemText}>Solo abiertos</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.menuItem, filtro === 'farmacias' && styles.menuItemActive]}
              onPress={() => { setFiltro('farmacias'); setShowFiltroMenu(false); }}
            >
              <Text style={styles.menuItemText}>Farmacias</Text>
            </TouchableOpacity>
          </View>
        )}

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#9dd9c1" />
            <Text style={styles.loadingText}>Buscando ofertas inteligentemente...</Text>
          </View>
        ) : (
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {resultadosVisibles.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {resultados.length === 0
                    ? `No se encontraron ofertas para "${searchQuery}"`
                    : vigenciaFiltro === 'vigentes'
                      ? 'No hay ofertas vigentes con esta búsqueda. Probá la pestaña "Próximas".'
                      : 'No hay ofertas próximas con esta búsqueda.'}
                </Text>
              </View>
            ) : (
              <View style={styles.resultados}>
                {resultadosVisibles.map((oferta) => (
                  <View key={oferta.id} style={styles.ofertaCard}>
                    {oferta.imagenUrl && (
                      <OfertaMedia uri={oferta.imagenUrl} style={styles.ofertaImagen} />
                    )}
                    
                    <View style={styles.ofertaContent}>
                      <View style={styles.ofertaHeader}>
                        <Text style={styles.comercioNombre}>{oferta.comercioNombre}</Text>
                        {oferta.distancia !== undefined && (
                          <View style={styles.distanciaContainer}>
                            <MapPin size={14} color="#6b7280" />
                            <Text style={styles.distanciaText}>
                              {oferta.distancia < 1 
                                ? `${Math.round(oferta.distancia * 1000)}m`
                                : `${oferta.distancia.toFixed(1)}km`
                              }
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text style={styles.ofertaTitulo}>{oferta.titulo}</Text>
                      <Text style={styles.ofertaDescripcion}>{oferta.descripcion}</Text>
                      
                      <View style={styles.precioRow}>
                        <Text style={styles.ofertaPrecio}>${oferta.precio}</Text>
                        
                        <View style={styles.estadoContainer}>
                          {oferta.estaAbierto !== undefined && (
                            <View style={[styles.estadoBadge, oferta.estaAbierto ? styles.abiertoChip : styles.cerradoChip]}>
                              <Clock size={14} color={oferta.estaAbierto ? '#059669' : '#dc2626'} />
                              <Text style={[styles.estadoText, oferta.estaAbierto ? styles.abiertoText : styles.cerradoText]}>
                                {oferta.estaAbierto ? 'Abierto' : 'Cerrado'}
                              </Text>
                            </View>
                          )}
                          
                          {esProxima(oferta) && (
                            <View style={styles.proximaChip}>
                              <Text style={styles.proximaText}>Próxima</Text>
                            </View>
                          )}

                          {oferta.comercio?.rubro?.toLowerCase().includes('farmacia') && oferta.estaDeTurno && (
                            <View style={styles.turnoChip}>
                              <Text style={styles.turnoText}>De turno</Text>
                            </View>
                          )}
                        </View>
                      </View>

                      <View style={styles.vigenciaInfo}>
                        <CalendarDays size={16} color="#6b7280" />
                        <Text style={styles.vigenciaInfoText}>
                          {`Vigente desde el ${formatearFechaHora(oferta.vigenciaInicio)} hasta el ${formatearFechaHora(oferta.vigenciaFin)}`}
                        </Text>
                      </View>

                      <View style={styles.botonesRow}>
                        <TouchableOpacity 
                          style={styles.botonSecundario}
                          onPress={() => verMasOfertas(oferta.comercioId)}
                        >
                          <Store size={18} color="#9dd9c1" />
                          <Text style={styles.botonSecundarioText}>Más ofertas</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                          style={styles.botonPrimario}
                          onPress={() => abrirMapa(oferta)}
                        >
                          <Navigation size={18} color="#fff" />
                          <Text style={styles.botonPrimarioText}>Cómo llegar</Text>
                        </TouchableOpacity>
                      </View>

                      {urlWhatsApp(oferta.comercio?.telefono) ? (
                        <TouchableOpacity
                          style={styles.botonWhatsApp}
                          onPress={() => Linking.openURL(urlWhatsApp(oferta.comercio?.telefono, `Hola, vi en Al Toke la oferta "${oferta.titulo}"`)!)}
                        >
                          <MessageCircle size={18} color="#fff" />
                          <Text style={styles.botonPrimarioText}>WhatsApp del comercio</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  botonWhatsApp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#25D366', borderRadius: 10, paddingVertical: 12, marginTop: 10 },
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600' as const,
    color: '#111',
    flex: 1,
  },
  vigenciaTabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
    backgroundColor: '#fff',
  },
  vigenciaTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  vigenciaTabActiva: {
    backgroundColor: '#1a2332',
    borderColor: '#1a2332',
  },
  vigenciaTabText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#6b7280',
  },
  vigenciaTabTextActiva: {
    color: '#fff',
  },
  proximaChip: {
    backgroundColor: '#dbeafe',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  proximaText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: '#2563eb',
  },
  vigenciaInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f3f4f6',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  vigenciaInfoText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
    fontWeight: '500' as const,
  },
  controls: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    backgroundColor: '#fff',
  },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  controlButtonText: {
    fontSize: 14,
    fontWeight: '500' as const,
    color: '#6b7280',
  },
  menu: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  menuItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  menuItemActive: {
    backgroundColor: '#f0fdf4',
  },
  menuItemText: {
    fontSize: 16,
    color: '#111',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6b7280',
  },
  content: {
    flex: 1,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
  },
  resultados: {
    padding: 16,
    gap: 16,
  },
  ofertaCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  ofertaImagen: {
    width: '100%',
    height: 200,
  },
  ofertaContent: {
    padding: 16,
  },
  ofertaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  comercioNombre: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#6b7280',
    flex: 1,
  },
  distanciaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanciaText: {
    fontSize: 14,
    color: '#6b7280',
  },
  ofertaTitulo: {
    fontSize: 20,
    fontWeight: 'bold' as const,
    color: '#111',
    marginBottom: 6,
  },
  ofertaDescripcion: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 12,
    lineHeight: 20,
  },
  precioRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  ofertaPrecio: {
    fontSize: 28,
    fontWeight: 'bold' as const,
    color: '#059669',
  },
  estadoContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  estadoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  abiertoChip: {
    backgroundColor: '#d1fae5',
  },
  cerradoChip: {
    backgroundColor: '#fee2e2',
  },
  estadoText: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  abiertoText: {
    color: '#059669',
  },
  cerradoText: {
    color: '#dc2626',
  },
  turnoChip: {
    backgroundColor: '#dbeafe',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  turnoText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: '#2563eb',
  },
  botonesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  botonSecundario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#9dd9c1',
  },
  botonSecundarioText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: '#9dd9c1',
  },
  botonPrimario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#9dd9c1',
  },
  botonPrimarioText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: '#fff',
  },
});
