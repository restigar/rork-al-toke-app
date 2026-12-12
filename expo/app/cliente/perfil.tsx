import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Search, Calendar, LogOut, Settings, Tag, Mic, MicOff, User, MessageCircle, Mail, Map } from 'lucide-react-native';
import {
  useAudioRecorder,
  RecordingPresets,
  setAudioModeAsync,
  requestRecordingPermissionsAsync,
} from 'expo-audio';
import { useAuth } from '../../context/AuthContext';
import { useBusiness } from '../../context/BusinessContext';
import * as Location from 'expo-location';
import { File as ExpoFile } from 'expo-file-system';

const TOOLKIT_URL = process.env.EXPO_PUBLIC_TOOLKIT_URL || 'https://toolkit.rork.com';
const TOOLKIT_KEY = process.env.EXPO_PUBLIC_RORK_TOOLKIT_SECRET_KEY || '';
const MODELO_TRANSCRIPCION = 'microsoft/mai-transcribe-2';

// Convierte bytes a base64 sin depender de btoa (no siempre está en Hermes).
const bytesABase64 = (bytes: Uint8Array): string => {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let resultado = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    resultado += alfabeto[a >> 2];
    resultado += alfabeto[((a & 3) << 4) | (b >> 4)];
    resultado += i + 1 < bytes.length ? alfabeto[((b & 15) << 2) | (c >> 6)] : '=';
    resultado += i + 2 < bytes.length ? alfabeto[c & 63] : '=';
  }
  return resultado;
};

const mediaTypeDesdeUri = (uri: string): string => {
  const ext = uri.split('.').pop()?.toLowerCase().split('?')[0] || '';
  switch (ext) {
    case 'wav': return 'audio/wav';
    case 'mp3': return 'audio/mpeg';
    case 'caf': return 'audio/x-caf';
    case '3gp': return 'audio/3gpp';
    default: return 'audio/mp4'; // m4a / mp4 (lo que graba expo-audio)
  }
};


export default function ClientePerfil() {
  const router = useRouter();
  const { user, logout, isComercio } = useAuth();
  const { comercios } = useBusiness();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMode, setSearchMode] = useState<'ofertas' | 'comercios'>('ofertas');

  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const recordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRecordingRef = useRef<boolean>(false);

  // Si se corta la pantalla mientras graba, frenamos la grabación.
  useEffect(() => {
    return () => {
      if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
    };
  }, []);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const firstName = user?.name?.split(' ')[0] || user?.name || 'Usuario';

  const handleSearch = () => {
    if (searchQuery.trim()) {
      if (searchMode === 'ofertas') {
        router.push({
          pathname: "/cliente/buscar-ofertas" as any,
          params: { q: searchQuery }
        });
      } else {
        router.push({
          pathname: "/cliente/buscar-comercios" as any,
          params: { q: searchQuery }
        });
      }
    }
  };

  const handleLogout = async () => {
    if (isComercio) {
      router.push('/comercio/dashboard' as any);
    } else {
      await logout();
      router.replace('/');
    }
  };

  const startRecording = async () => {
    try {
      console.log('Solicitando permisos de grabación...');
      const permission = await requestRecordingPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permiso denegado', 'Se necesita permiso para grabar audio');
        return;
      }

      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
      }

      audioRecorder.record();
      isRecordingRef.current = true;
      setIsRecording(true);

      // Corte automático a los 20 segundos para no grabar de más.
      if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = setTimeout(() => {
        if (isRecordingRef.current) stopRecording();
      }, 20000);
    } catch (err) {
      console.error('Error al iniciar grabación:', err);
      Alert.alert('Error', 'No se pudo iniciar la grabación');
    }
  };

  const stopRecording = async () => {
    try {
      if (!isRecording) return;

      if (recordingTimeoutRef.current) {
        clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
      }

      await audioRecorder.stop();

      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: false,
        });
      }

      const uri = audioRecorder.uri;
      isRecordingRef.current = false;
      setIsRecording(false);

      if (uri) {
        await transcribeAudio(uri);
      } else {
        Alert.alert('Sin audio', 'No se pudo grabar tu voz. Intentá de nuevo.');
      }
    } catch (err) {
      console.error('Error al detener grabación:', err);
      Alert.alert('Error', 'No se pudo detener la grabación');
      isRecordingRef.current = false;
      setIsRecording(false);
    }
  };

  const transcribeAudio = async (uri: string) => {
    try {
      setIsSearching(true);

      // Leemos el audio grabado y lo enviamos en base64 al servicio de
      // transcripción (ruta actual del gateway de IA de la app).
      let audioBase64: string;
      if (Platform.OS === 'web') {
        const respuesta = await fetch(uri);
        const buffer = await respuesta.arrayBuffer();
        audioBase64 = bytesABase64(new Uint8Array(buffer));
      } else {
        const buffer = await new ExpoFile(uri).arrayBuffer();
        audioBase64 = bytesABase64(new Uint8Array(buffer));
      }

      if (!audioBase64) {
        throw new Error('El audio quedó vacío');
      }

      const response = await fetch(`${TOOLKIT_URL}/v2/vercel/v4/ai/transcription-model`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOOLKIT_KEY}`,
          'Content-Type': 'application/json',
          'ai-model-id': MODELO_TRANSCRIPCION,
          'ai-gateway-protocol-version': '0.0.1',
        },
        body: JSON.stringify({
          audio: audioBase64,
          mediaType: mediaTypeDesdeUri(uri),
        }),
      });

      if (!response.ok) {
        throw new Error(`Error en la transcripción (${response.status})`);
      }

      const data = await response.json();
      const texto = (data.text || '').trim();
      setIsSearching(false);

      if (!texto) {
        Alert.alert('Sin resultados', 'No te escuché bien. Tocá el micrófono e intentá de nuevo.');
        return;
      }

      setSearchQuery(texto);

      // Buscamos directo con el texto reconocido (sin esperar al estado).
      setTimeout(() => {
        if (searchMode === 'ofertas') {
          router.push({ pathname: '/cliente/buscar-ofertas' as any, params: { q: texto } });
        } else {
          router.push({ pathname: '/cliente/buscar-comercios' as any, params: { q: texto } });
        }
      }, 300);
    } catch (err) {
      console.error('Error en transcripción:', err);
      Alert.alert('Error', 'No se pudo transcribir el audio. Revisá tu conexión e intentá de nuevo.');
      setIsSearching(false);
    }
  };

  const handleVoiceButton = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const calcularDistancia = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const abrirMapaComerciosCercanos = async () => {
    console.log('🗺️ Intentando abrir mapa con comercios cercanos');
    console.log('📊 Total de comercios:', comercios.length);
    
    const comerciosConUbicacion = comercios.filter(c => c.ubicacion);
    console.log('📍 Comercios con ubicación:', comerciosConUbicacion.length);
    
    if (comerciosConUbicacion.length === 0) {
      Alert.alert('Sin comercios', 'No hay comercios con ubicación registrada en el sistema');
      return;
    }

    try {
      let userLocation = null;
      if (Platform.OS !== 'web') {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          userLocation = await Location.getCurrentPositionAsync({});
          console.log('📍 Ubicación del usuario obtenida:', userLocation.coords);
        } else {
          Alert.alert('Permiso requerido', 'Necesitamos acceso a tu ubicación para mostrarte los comercios más cercanos');
          return;
        }
      }

      type ComercioConDistancia = typeof comerciosConUbicacion[0] & { distancia: number };
      let comerciosOrdenados: (typeof comerciosConUbicacion[0] | ComercioConDistancia)[] = comerciosConUbicacion;
      
      if (userLocation) {
        const comerciosConDist: ComercioConDistancia[] = comerciosConUbicacion
          .map(c => ({
            ...c,
            distancia: calcularDistancia(
              userLocation.coords.latitude,
              userLocation.coords.longitude,
              c.ubicacion!.latitud,
              c.ubicacion!.longitud
            )
          }));
        
        comerciosOrdenados = comerciosConDist.sort((a, b) => a.distancia - b.distancia);
        
        console.log('📏 Comercios ordenados por distancia');
        console.log('🔝 Los 5 más cercanos:', 
          comerciosConDist.slice(0, 5).map((c, i) => 
            `${i + 1}. ${c.nombre} (${c.distancia.toFixed(2)}km)`
          ).join(', ')
        );
      }

      const comerciosCercanos = comerciosOrdenados.slice(0, 20);

      if (comerciosCercanos.length === 1) {
        const comercio = comerciosCercanos[0];
        const { latitud, longitud } = comercio.ubicacion!;
        const nombreEncoded = encodeURIComponent(comercio.nombre);
        const url = `https://www.google.com/maps/search/?api=1&query=${nombreEncoded}+${latitud},${longitud}`;
        console.log('✅ Abriendo mapa con 1 comercio:', comercio.nombre);
        Linking.openURL(url);
        return;
      }

      const centerLat = userLocation
        ? userLocation.coords.latitude
        : comerciosCercanos.reduce((sum, c) => sum + c.ubicacion!.latitud, 0) / comerciosCercanos.length;
      const centerLng = userLocation
        ? userLocation.coords.longitude
        : comerciosCercanos.reduce((sum, c) => sum + c.ubicacion!.longitud, 0) / comerciosCercanos.length;

      const markers = comerciosCercanos
        .map((c) => {
          const nombreEncoded = encodeURIComponent(c.nombre.substring(0, 20));
          return `&markers=color:red%7Clabel:${nombreEncoded.substring(0, 1)}%7C${c.ubicacion!.latitud},${c.ubicacion!.longitud}`;
        })
        .join('');

      const url = `https://www.google.com/maps/search/?api=1&query=${centerLat},${centerLng}${markers}`;
      
      console.log('✅ Abriendo mapa con los 20 comercios más cercanos');
      console.log('📍 Comercios en el mapa:', comerciosCercanos.map((c, i) => `${i + 1}. ${c.nombre}`).join(', '));
      
      Linking.openURL(url).catch(error => {
        console.error('❌ Error al abrir el mapa:', error);
        Alert.alert('Error', 'No se pudo abrir el mapa');
      });
    } catch (error) {
      console.error('❌ Error al abrir mapa:', error);
      Alert.alert('Error', 'No se pudo obtener tu ubicación');
    }
  };

  return (
    <View style={styles.backgroundImage}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <View style={styles.headerRow}>
              <View style={styles.leftSection}>
                <View style={styles.profileSection}>
                  {(user as any)?.fotoPerfil ? (
                    <Image
                      source={{ uri: (user as any).fotoPerfil }}
                      style={styles.profilePhoto}
                    />
                  ) : (
                    <View style={styles.profilePhotoPlaceholder}>
                      <User size={32} color="#9ca3af" />
                    </View>
                  )}
                  <View style={styles.userInfo}>
                    <Text style={styles.userName}>{user?.name}</Text>
                    <Text style={styles.userNumber}>N° de Cliente: {(user as any)?.numeroCliente}</Text>
                  </View>
                </View>
              </View>
              <View style={styles.rightSection}>
                <Image
                  source={{ uri: 'https://i.imgur.com/zpjLZai.png' }}
                  style={styles.logo}
                  resizeMode="contain"
                />
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                  <LogOut size={20} color="#fff" />
                  {isComercio && (
                    <Text style={styles.logoutButtonText}>Volver al perfil de comercio</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.headerButtons}>
              {!isComercio && (
                <>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/cliente/editar-perfil' as any)}
                  >
                    <Settings size={22} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => {
                      const phoneNumber = '5493756441056';
                      Linking.openURL(`https://wa.me/${phoneNumber}`);
                    }}
                  >
                    <MessageCircle size={22} color="#fff" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => {
                      Linking.openURL('mailto:info@al-toke.com');
                    }}
                  >
                    <Mail size={22} color="#fff" />
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>

        <ScrollView style={styles.content}>
          <View style={styles.searchSection}>
            <Text style={styles.greeting}>Hola {firstName}, ¿qué estás buscando hoy?</Text>

            <View style={styles.modeButtons}>
              <TouchableOpacity
                style={[styles.modeButton, searchMode === 'ofertas' && styles.modeButtonActive]}
                onPress={() => setSearchMode('ofertas')}
              >
                <Text style={[styles.modeButtonText, searchMode === 'ofertas' && styles.modeButtonTextActive]}>
                  Ofertas
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeButton, searchMode === 'comercios' && styles.modeButtonActive]}
                onPress={() => setSearchMode('comercios')}
              >
                <Text style={[styles.modeButtonText, searchMode === 'comercios' && styles.modeButtonTextActive]}>
                  Comercios
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.ofertasButtons}>
              <TouchableOpacity
                style={styles.ofertasLink}
                onPress={() => router.push('/cliente/ofertas-del-dia' as any)}
              >
                <Calendar size={18} color="#9dd9c1" />
                <Text style={styles.ofertasLinkText}>Ver Ofertas del Día</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.cargarOfertaButton}
                onPress={() => router.push('/cliente/cargar-oferta-dia' as any)}
              >
                <Tag size={18} color="#fff" />
                <Text style={styles.cargarOfertaButtonText}>Cargar Oferta del Día</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.mapaButton}
                onPress={abrirMapaComerciosCercanos}
              >
                <Map size={18} color="#fff" />
                <Text style={styles.mapaButtonText}>Ver Comercios en Mapa</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.searchBar}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={isRecording ? 'Escuchando... tocá el micrófono para buscar' : `Buscar ${searchMode}...`}
                placeholderTextColor="#9ca3af"
              />
              <TouchableOpacity 
                style={[styles.voiceButton, isRecording && styles.voiceButtonActive]} 
                onPress={handleVoiceButton}
              >
                {isRecording ? (
                  <MicOff size={24} color="#fff" />
                ) : (
                  <Mic size={24} color="#fff" />
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
                <Search size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            {isRecording && (
              <Text style={styles.recordingHint}>🎙️ Te escucho... tocá el micrófono rojo cuando termines de hablar</Text>
            )}

            {isSearching && (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color="#9dd9c1" />
                <Text style={styles.loadingText}>Entendiendo tu voz...</Text>
              </View>
            )}


          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
  },
  header: {
    padding: 20,
    paddingBottom: 24,
    backgroundColor: '#fff',
  },
  headerContent: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  leftSection: {
    flex: 1,
  },
  rightSection: {
    alignItems: 'flex-end',
    gap: 8,
  },
  logo: {
    width: 100,
    height: 40,
  },
  userInfo: {
    alignItems: 'flex-start',
  },
  userName: {
    fontSize: 20,
    color: '#111',
    fontWeight: 'bold' as const,
    marginBottom: 4,
  },
  userNumber: {
    fontSize: 14,
    color: '#6b7280',
    opacity: 0.9,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  iconButton: {
    backgroundColor: '#9dd9c1',
    padding: 10,
    borderRadius: 20,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#9dd9c1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
  },
  content: {
    flex: 1,
  },
  searchSection: {
    padding: 20,
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold' as const,
    color: '#111',
    marginBottom: 20,
    textAlign: 'center',
  },
  modeButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: '#1a2332',
    borderColor: '#1a2332',
  },
  modeButtonText: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#6b7280',
  },
  modeButtonTextActive: {
    color: '#fff',
  },
  ofertasButtons: {
    gap: 12,
    marginBottom: 20,
  },
  ofertasLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
  },
  ofertasLinkText: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '600' as const,
  },
  cargarOfertaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#9dd9c1',
    borderRadius: 12,
  },
  cargarOfertaButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600' as const,
  },
  mapaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#1a2332',
    borderRadius: 12,
  },
  mapaButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600' as const,
  },
  searchBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  voiceButton: {
    backgroundColor: '#6b7280',
    width: 56,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceButtonActive: {
    backgroundColor: '#ef4444',
  },
  searchButton: {
    backgroundColor: '#9dd9c1',
    width: 56,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6b7280',
  },
  recordingHint: {
    textAlign: 'center',
    fontSize: 15,
    color: '#dc2626',
    fontWeight: '600' as const,
    marginBottom: 16,
  },

  logoutButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600' as const,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  profilePhoto: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: '#9dd9c1',
  },
  profilePhotoPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#9dd9c1',
  },
});
