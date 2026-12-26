import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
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
  Animated,
  PanResponder,
  Easing,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { rifasHabilitadas } from '../../lib/rifas';
import { Search, Calendar, LogOut, Settings, Tag, Mic, Trash2, ChevronLeft, User, MessageCircle, Mail, Map, Play, Ticket, Lock } from 'lucide-react-native';
import {
  useAudioRecorder,
  RecordingPresets,
  setAudioModeAsync,
  requestRecordingPermissionsAsync,
} from 'expo-audio';
import { useAuth } from '../../context/AuthContext';
import { useBusiness } from '../../context/BusinessContext';
import { generateText } from '@rork-ai/toolkit-sdk';
import type { Comercio, Oferta } from '../../types';
import OfertaMedia, { esVideo } from '../../components/OfertaMedia';
import * as Location from 'expo-location';
import { File as ExpoFile } from 'expo-file-system';

const TOOLKIT_URL = process.env.EXPO_PUBLIC_TOOLKIT_URL || 'https://toolkit.rork.com';
const TOOLKIT_KEY = process.env.EXPO_PUBLIC_RORK_TOOLKIT_SECRET_KEY || '';
// Probados con el audio que graba el celular (m4a): el primero es el principal
// y el segundo queda de respaldo si el primero falla.
const MODELOS_TRANSCRIPCION = ['openai/gpt-4o-mini-transcribe', 'openai/whisper-1'];
const DURACION_MINIMA_MS = 700;
const DURACION_MAXIMA_MS = 30000;
const UMBRAL_CANCELAR_PX = 90;
const ANCHO_TARJETA_MARQUESINA = 172;
const GAP_MARQUESINA = 12;

// Frases que los modelos inventan cuando solo hay silencio o ruido.
const esAlucinacion = (texto: string): boolean => {
  const t = texto.toLowerCase();
  return t.includes('amara.org') || t.includes('subtítulos') || t.includes('gracias por ver') || /^[\s.…,!?¡¿-]*$/.test(t);
};

const formatearDuracion = (ms: number): string => {
  const seg = Math.floor(ms / 1000);
  return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
};

// Normaliza para comparar sin mayúsculas ni acentos ("Panadería" = "panaderia").
const normalizarParaBuscar = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const PALABRAS_IGNORAR = ['quiero', 'busco', 'buscar', 'necesito', 'una', 'un', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'en', 'cerca', 'ofertas', 'oferta', 'comercios', 'comercio', 'donde', 'hay'];

/** Respaldo por texto: coincide si alguna palabra buscada aparece en nombre, rubro o subrubro. */
const coincidePorTexto = (comercio: Comercio, busqueda: string): boolean => {
  const textoComercio = normalizarParaBuscar(
    `${comercio.nombre || ''} ${comercio.rubro || ''} ${comercio.subRubro || ''} ${comercio.tipo || ''}`
  );
  const tokens = normalizarParaBuscar(busqueda)
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2 && !PALABRAS_IGNORAR.includes(t));
  if (tokens.length === 0) return textoComercio.includes(normalizarParaBuscar(busqueda));
  // Singular/plural: "panaderia" también matchea "panaderias" y viceversa.
  return tokens.some(t => {
    const singular = t.endsWith('es') && t.length > 4 ? t.slice(0, -2) : t.endsWith('s') ? t.slice(0, -1) : t;
    return textoComercio.includes(t) || textoComercio.includes(singular) || textoComercio.includes(`${t}es`) || textoComercio.includes(`${t}s`);
  });
};

/**
 * Elige los comercios relacionados con la búsqueda, igual que la pantalla
 * de resultados de Comercios: interpretación semántica con IA y, si falla,
 * coincidencia por texto. Solo entran los que tienen ubicación (para el mapa).
 */
const seleccionarRelacionados = async (busqueda: string, disponibles: Comercio[]): Promise<Comercio[]> => {
  try {
    const prompt = `Analiza la siguiente búsqueda del usuario: "${busqueda}"

Los comercios disponibles son:
${disponibles.map((c, i) => `${i + 1}. ${c.nombre} - ${c.rubro} (${c.subRubro || ''})`).join('\n')}

Devuelve SOLO los números de los comercios que coincidan semánticamente con la búsqueda.
Por ejemplo, si busca "farmacia", incluye farmacias.
Si busca "comida", incluye restaurantes, pizzerías, panaderías, etc.
Si busca "ropa", incluye tiendas de ropa, boutiques, etc.

Responde SOLO con los números separados por comas (ej: 1,3,5) o "ninguno" si no hay coincidencias.`;
    const respuesta = await generateText(prompt);
    if (!respuesta.toLowerCase().includes('ninguno')) {
      const indices = respuesta.match(/\d+/g)?.map(n => parseInt(n, 10) - 1) || [];
      const elegidos = indices.filter(i => i >= 0 && i < disponibles.length).map(i => disponibles[i]);
      if (elegidos.length > 0) return [...new Set(elegidos)];
    }
  } catch (err) {
    if (__DEV__) console.log('mapa_seleccion_ia_fallo', err);
  }
  return disponibles.filter(c => coincidePorTexto(c, busqueda));
};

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
  const { comercios, ofertas } = useBusiness();
  const { width: anchoVentana } = useWindowDimensions();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMode, setSearchMode] = useState<'ofertas' | 'comercios'>('ofertas');

  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [abriendoMapa, setAbriendoMapa] = useState<boolean>(false);
  const [duracionMs, setDuracionMs] = useState<number>(0);
  const [vaACancelar, setVaACancelar] = useState<boolean>(false);
  const [avisoMic, setAvisoMic] = useState<string>('');
  const [rifasActivas, setRifasActivas] = useState<boolean>(false);

  useFocusEffect(
    useCallback(() => {
      let vigente = true;
      rifasHabilitadas().then((ok) => { if (vigente) setRifasActivas(ok); });
      return () => { vigente = false; };
    }, [])
  );


  // Refs: el gesto de mantener presionado corre fuera del ciclo de render.
  const presionadoRef = useRef<boolean>(false);
  const grabandoRef = useRef<boolean>(false);
  const inicioRef = useRef<Promise<boolean> | null>(null);
  const inicioMsRef = useRef<number>(0);
  const cancelarRef = useRef<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const searchModeRef = useRef<'ofertas' | 'comercios'>('ofertas');
  searchModeRef.current = searchMode;

  const pulso = useRef(new Animated.Value(1)).current;
  const arrastreX = useRef(new Animated.Value(0)).current;

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isRecording) {
      pulso.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, { toValue: 0.25, duration: 550, useNativeDriver: true }),
        Animated.timing(pulso, { toValue: 1, duration: 550, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [isRecording, pulso]);

  const firstName = user?.name?.split(' ')[0] || user?.name || 'Usuario';

  // Marquesina de ofertas: activas mezcladas al azar (se remezcla solo cuando
  // cambia el conjunto de ofertas, no en cada render).
  const idsOfertas = ofertas.map(o => o.id).join(',');
  const ofertasAleatorias = useMemo<Oferta[]>(() => {
    const ahora = new Date();
    const activas = ofertas.filter(o => !o.vigenciaFin || new Date(o.vigenciaFin) > ahora);
    const mezcladas = [...activas];
    for (let i = mezcladas.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mezcladas[i], mezcladas[j]] = [mezcladas[j], mezcladas[i]];
    }
    return mezcladas;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsOfertas]);

  const anchoConjunto = ofertasAleatorias.length * (ANCHO_TARJETA_MARQUESINA + GAP_MARQUESINA);
  const copiasMarquesina = ofertasAleatorias.length === 0 ? 0 : Math.min(6, Math.max(2, Math.ceil(anchoVentana / Math.max(1, anchoConjunto)) + 1));
  const desplazamiento = useRef(new Animated.Value(0)).current;
  const animacionMarquesina = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    desplazamiento.setValue(0);
    if (anchoConjunto === 0) return;
    const anim = Animated.loop(
      Animated.timing(desplazamiento, {
        toValue: -anchoConjunto,
        duration: Math.max(6000, anchoConjunto * 28),
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    animacionMarquesina.current = anim;
    anim.start();
    return () => { anim.stop(); animacionMarquesina.current = null; };
  }, [anchoConjunto, desplazamiento]);

  const pausarMarquesina = () => animacionMarquesina.current?.stop();
  const reanudarMarquesina = () => animacionMarquesina.current?.start();

  const abrirOfertaMarquesina = (oferta: Oferta) => {
    if (oferta.comercioId) {
      router.push(`/cliente/ofertas-comercio?id=${oferta.comercioId}` as any);
    } else {
      router.push({ pathname: '/cliente/buscar-ofertas' as any, params: { q: oferta.titulo } });
    }
  };

  const abrirRifas = (ruta: string) => {
    if (!rifasActivas) {
      Alert.alert('Rifas: próximamente', 'Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no están disponibles.');
      return;
    }
    router.push(ruta as any);
  };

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

  const vibrar = (tipo: 'inicio' | 'fin' | 'cancelar') => {
    if (Platform.OS === 'web') return;
    if (tipo === 'cancelar') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } else {
      Haptics.impactAsync(tipo === 'inicio' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const limpiarTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  /** Pide permiso, prepara el grabador y arranca. Devuelve true si quedó grabando. */
  const iniciarGrabacion = async (): Promise<boolean> => {
    try {
      const permiso = await requestRecordingPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert(
          'Permiso de micrófono',
          'Para buscar con tu voz, permití el acceso al micrófono en los ajustes del celular.'
        );
        return false;
      }

      // Si el usuario soltó mientras aparecía el cartel de permiso, no grabamos.
      if (!presionadoRef.current) return false;

      if (Platform.OS !== 'web') {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      }

      // Clave en Android: sin preparar, record() no guarda audio.
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();

      grabandoRef.current = true;
      inicioMsRef.current = Date.now();
      setDuracionMs(0);
      setIsRecording(true);
      vibrar('inicio');
      if (__DEV__) console.log('voz_grabando');

      limpiarTimer();
      timerRef.current = setInterval(() => {
        const transcurrido = Date.now() - inicioMsRef.current;
        setDuracionMs(transcurrido);
        if (transcurrido >= DURACION_MAXIMA_MS) {
          presionadoRef.current = false;
          finalizarGrabacion();
        }
      }, 200);
      return true;
    } catch (err) {
      console.error('Error al iniciar grabación:', err);
      Alert.alert('Error', 'No se pudo usar el micrófono. Intentá de nuevo.');
      return false;
    }
  };

  /** Corta la grabación y, si no se canceló ni fue muy corta, la transcribe. */
  const finalizarGrabacion = async () => {
    const arranco = inicioRef.current ? await inicioRef.current : false;
    inicioRef.current = null;
    if (!arranco || !grabandoRef.current) return;

    grabandoRef.current = false;
    limpiarTimer();
    const duracion = Date.now() - inicioMsRef.current;
    const cancelado = cancelarRef.current;

    setIsRecording(false);
    setVaACancelar(false);
    arrastreX.setValue(0);

    try {
      await audioRecorder.stop();
    } catch (err) {
      console.error('Error al detener grabación:', err);
    }
    if (Platform.OS !== 'web') {
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }

    if (cancelado) {
      vibrar('cancelar');
      setAvisoMic('Grabación cancelada');
      return;
    }
    if (duracion < DURACION_MINIMA_MS) {
      setAvisoMic('Mantené presionado el micrófono mientras hablás');
      return;
    }

    vibrar('fin');
    const uri = audioRecorder.uri;
    if (__DEV__) console.log(`voz_grabada duracion=${duracion} uri=${uri}`);
    if (!uri) {
      Alert.alert('Sin audio', 'No se pudo grabar tu voz. Intentá de nuevo.');
      return;
    }
    await transcribeAudio(uri);
  };

  // Gesto estilo WhatsApp: mantener para grabar, soltar para buscar,
  // deslizar a la izquierda para cancelar.
  const micResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        presionadoRef.current = true;
        cancelarRef.current = false;
        setAvisoMic('');
        setVaACancelar(false);
        arrastreX.setValue(0);
        inicioRef.current = iniciarGrabacion();
      },
      onPanResponderMove: (_e, gesto) => {
        const dx = Math.min(0, gesto.dx);
        arrastreX.setValue(Math.max(dx, -UMBRAL_CANCELAR_PX * 1.4));
        const cancelar = dx < -UMBRAL_CANCELAR_PX;
        if (cancelar !== cancelarRef.current) {
          cancelarRef.current = cancelar;
          setVaACancelar(cancelar);
          if (cancelar) vibrar('cancelar');
        }
      },
      onPanResponderRelease: () => {
        presionadoRef.current = false;
        finalizarGrabacion();
      },
      onPanResponderTerminate: () => {
        presionadoRef.current = false;
        cancelarRef.current = true;
        finalizarGrabacion();
      },
    })
  ).current;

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

      const cuerpo = JSON.stringify({
        audio: audioBase64,
        mediaType: mediaTypeDesdeUri(uri),
        providerOptions: {
          openai: {
            language: 'es',
            prompt: 'Búsqueda de ofertas y comercios en Argentina: productos, rubros, farmacias, comidas.',
          },
        },
      });

      let texto = '';
      let ultimoError: unknown = null;
      for (const modelo of MODELOS_TRANSCRIPCION) {
        try {
          const response = await fetch(`${TOOLKIT_URL}/v2/vercel/v4/ai/transcription-model`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${TOOLKIT_KEY}`,
              'Content-Type': 'application/json',
              'ai-model-id': modelo,
              'ai-gateway-protocol-version': '0.0.1',
            },
            body: cuerpo,
          });
          if (!response.ok) {
            const detalle = await response.text().catch(() => '');
            if (__DEV__) console.log(`voz_error modelo=${modelo} status=${response.status} ${detalle.slice(0, 200)}`);
            // Sin saldo o sin autorización: otro modelo no lo arregla.
            if (response.status === 401 || response.status === 402) {
              throw new Error(`Transcripción no disponible (${response.status})`);
            }
            ultimoError = new Error(`Error en la transcripción (${response.status})`);
            continue;
          }
          const data = await response.json();
          texto = String(data.text || '').trim();
          ultimoError = null;
          if (__DEV__) console.log(`voz_transcripta modelo=${modelo} texto="${texto}"`);
          break;
        } catch (e) {
          ultimoError = e;
          if (e instanceof Error && e.message.startsWith('Transcripción no disponible')) break;
        }
      }
      if (ultimoError) throw ultimoError;

      texto = texto.replace(/[.。]+$/, '').trim();
      setIsSearching(false);

      if (!texto || esAlucinacion(texto)) {
        setAvisoMic('No te escuché bien. Mantené el micrófono y hablá cerca del celular.');
        return;
      }

      setSearchQuery(texto);

      // Buscamos directo con el texto reconocido (sin esperar al estado).
      setTimeout(() => {
        if (searchModeRef.current === 'ofertas') {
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
    if (abriendoMapa) return;
    const textoBusqueda = searchQuery.trim();

    if (__DEV__) console.log(`mapa_abrir busqueda="${textoBusqueda}" total=${comercios.length}`);

    let comerciosConUbicacion = comercios.filter(c => c.ubicacion);

    if (comerciosConUbicacion.length === 0) {
      Alert.alert('Sin comercios', 'No hay comercios con ubicación registrada en el sistema');
      return;
    }

    // Si hay una palabra cargada (escrita o dictada por voz), el mapa muestra
    // SOLO los comercios relacionados con esa búsqueda.
    if (textoBusqueda) {
      setAbriendoMapa(true);
      try {
        const relacionados = await seleccionarRelacionados(textoBusqueda, comerciosConUbicacion);
        if (__DEV__) console.log(`mapa_relacionados encontrados=${relacionados.length} ${relacionados.map(c => c.nombre).join(', ')}`);
        if (relacionados.length === 0) {
          setAbriendoMapa(false);
          Alert.alert(
            'Sin resultados en el mapa',
            `No encontramos comercios con ubicación relacionados con "${textoBusqueda}". Probá con otra palabra o borrá la búsqueda para ver todos los cercanos.`
          );
          return;
        }
        comerciosConUbicacion = relacionados;
      } catch (err) {
        if (__DEV__) console.log('mapa_seleccion_error', err);
        setAbriendoMapa(false);
        Alert.alert('Error', 'No se pudo buscar los comercios relacionados. Intentá de nuevo.');
        return;
      }
      setAbriendoMapa(false);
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
      
      console.log(textoBusqueda ? `✅ Abriendo mapa con comercios relacionados a "${textoBusqueda}"` : '✅ Abriendo mapa con los 20 comercios más cercanos');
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
              </View>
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

            <View style={styles.searchBar}>
              {isRecording ? (
                <View style={[styles.recordingBar, vaACancelar && styles.recordingBarCancel]}>
                  <Animated.View style={[styles.recordingDot, { opacity: pulso }]} />
                  <Text style={styles.recordingTime}>{formatearDuracion(duracionMs)}</Text>
                  <Animated.View style={[styles.slideCancel, { transform: [{ translateX: arrastreX }] }]}>
                    {vaACancelar ? (
                      <>
                        <Trash2 size={16} color="#dc2626" />
                        <Text style={[styles.slideCancelText, { color: '#dc2626' }]}>Soltá para cancelar</Text>
                      </>
                    ) : (
                      <>
                        <ChevronLeft size={16} color="#6b7280" />
                        <Text style={styles.slideCancelText}>Deslizá para cancelar</Text>
                      </>
                    )}
                  </Animated.View>
                </View>
              ) : (
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={`Buscar ${searchMode}...`}
                  placeholderTextColor="#9ca3af"
                  returnKeyType="search"
                  onSubmitEditing={handleSearch}
                />
              )}
              <View
                {...micResponder.panHandlers}
                style={[styles.voiceButton, isRecording && styles.voiceButtonActive]}
                accessibilityRole="button"
                accessibilityLabel="Mantener presionado para buscar con la voz"
              >
                <Mic size={isRecording ? 28 : 24} color="#fff" />
              </View>
              {!isRecording && (
                <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
                  <Search size={24} color="#fff" />
                </TouchableOpacity>
              )}
            </View>

            {!isRecording && !isSearching && (
              <Text style={[styles.micHint, avisoMic ? styles.micHintAviso : null]}>
                {avisoMic || '🎙️ Mantené presionado el micrófono para buscar con tu voz'}
              </Text>
            )}

            {isSearching && (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color="#9dd9c1" />
                <Text style={styles.loadingText}>Entendiendo tu voz...</Text>
              </View>
            )}

            <View style={styles.accionesRow}>
              <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/cliente/ofertas-del-dia' as any)}>
                <Calendar size={24} color="#16a34a" />
                <Text style={styles.actionTitle} numberOfLines={2}>Ver Ofertas del Día</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/cliente/cargar-oferta-dia' as any)}>
                <Tag size={24} color="#2563eb" />
                <Text style={styles.actionTitle} numberOfLines={2}>Cargar Oferta del Día</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionTile, abriendoMapa && styles.mapaButtonCargando]}
                onPress={abrirMapaComerciosCercanos}
                disabled={abriendoMapa}
              >
                {abriendoMapa ? (
                  <ActivityIndicator size="small" color="#9333ea" />
                ) : (
                  <Map size={24} color="#9333ea" />
                )}
                <Text style={styles.actionTitle} numberOfLines={2}>
                  {abriendoMapa ? 'Buscando...' : 'Ver en Mapa'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.rifasRow}>
              <TouchableOpacity
                style={[styles.rifaTile, !rifasActivas && styles.rifaTileBloqueado]}
                onPress={() => abrirRifas('/cliente/ver-rifas')}
                accessibilityRole="button"
                accessibilityState={{ disabled: !rifasActivas }}
                accessibilityLabel={rifasActivas ? 'Ver Rifas' : 'Ver Rifas, bloqueado hasta tener las autorizaciones legales'}
              >
                {rifasActivas ? <Ticket size={16} color="#d97706" /> : <Lock size={13} color="#6b7280" />}
                <Text style={[styles.rifaTitle, !rifasActivas && styles.rifaTitleBloqueado]}>Ver Rifas</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rifaTile, !rifasActivas && styles.rifaTileBloqueado]}
                onPress={() => abrirRifas('/cliente/cargar-rifa')}
                accessibilityRole="button"
                accessibilityState={{ disabled: !rifasActivas }}
                accessibilityLabel={rifasActivas ? 'Cargar Rifa' : 'Cargar Rifa, bloqueado hasta tener las autorizaciones legales'}
              >
                {rifasActivas ? <Ticket size={16} color="#db2777" /> : <Lock size={13} color="#6b7280" />}
                <Text style={[styles.rifaTitle, !rifasActivas && styles.rifaTitleBloqueado]}>Cargar Rifa</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.marquesinaSeccion}>
            <Text style={styles.marquesinaTitulo}>Ofertas para vos</Text>
            {ofertasAleatorias.length === 0 ? (
              <Text style={styles.marquesinaVacio}>
                Todavía no hay ofertas activas. Cuando los comercios carguen ofertas, van a ir corriendo por acá.
              </Text>
            ) : (
              <View style={styles.marquesinaViewport}>
                <Animated.View style={[styles.marquesinaFila, { transform: [{ translateX: desplazamiento }] }]}>
                  {Array.from({ length: copiasMarquesina }).flatMap((_, copia) =>
                    ofertasAleatorias.map((oferta) => (
                      <TouchableOpacity
                        key={`${copia}-${oferta.id}`}
                        style={styles.marquesinaTarjeta}
                        activeOpacity={0.85}
                        onPressIn={pausarMarquesina}
                        onPressOut={reanudarMarquesina}
                        onPress={() => abrirOfertaMarquesina(oferta)}
                        accessibilityRole="button"
                        accessibilityLabel={`${oferta.titulo}, $${oferta.precio}, ${oferta.comercioNombre}`}
                      >
                        <View style={styles.marquesinaMedia}>
                          <View style={styles.marquesinaMediaFondo}>
                            {oferta.imagenUrl && esVideo(oferta.imagenUrl) ? (
                              <Play size={28} color="#1a2332" />
                            ) : (
                              <Tag size={28} color="#9db4d4" />
                            )}
                          </View>
                          {!!oferta.imagenUrl && !esVideo(oferta.imagenUrl) && (
                            <OfertaMedia uri={oferta.imagenUrl} style={styles.marquesinaImagen} />
                          )}
                        </View>
                        <View style={styles.marquesinaContenido}>
                          <Text style={styles.marquesinaOfertaTitulo} numberOfLines={2}>{oferta.titulo}</Text>
                          <Text style={styles.marquesinaPrecio}>${Number(oferta.precio || 0).toLocaleString('es-AR')}</Text>
                          <Text style={styles.marquesinaComercio} numberOfLines={1}>{oferta.comercioNombre}</Text>
                        </View>
                      </TouchableOpacity>
                    ))
                  )}
                </Animated.View>
              </View>
            )}
          </View>
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
          <View style={styles.tabBar}>
            {!isComercio && (
              <>
                <TouchableOpacity style={styles.tabItem} onPress={() => router.push('/cliente/editar-perfil' as any)}>
                  <Settings size={24} color="#1a2332" />
                  <Text style={styles.tabTextChica} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>Configuración</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.tabItem}
                  onPress={() => {
                    Linking.openURL('https://wa.me/5493756441056');
                  }}
                >
                  <MessageCircle size={24} color="#1a2332" />
                  <Text style={styles.tabText}>WhatsApp</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.tabItem}
                  onPress={() => {
                    Linking.openURL('mailto:info@al-toke.com');
                  }}
                >
                  <Mail size={24} color="#1a2332" />
                  <Text style={styles.tabText}>Correo</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.tabItem} onPress={handleLogout}>
              <LogOut size={24} color="#1a2332" />
              <Text style={styles.tabText}>{isComercio ? 'Volver' : 'Salir'}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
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
    paddingBottom: 8,
    backgroundColor: '#fff',
  },
  headerContent: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 0,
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
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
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
    borderRadius: 5,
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
  tabBarWrap: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e5e7eb' },
  tabBar: { flexDirection: 'row', paddingTop: 8, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
  tabText: { fontSize: 11, color: '#1a2332', fontWeight: '500' as const, textAlign: 'center' },
  tabTextChica: { fontSize: 9, color: '#1a2332', fontWeight: '500' as const, textAlign: 'center' },
  accionesRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  actionTile: {
    flex: 1,
    height: 84,
    borderRadius: 16,
    backgroundColor: '#e8eefc',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  actionTitle: { fontSize: 12, fontWeight: '600' as const, color: '#1a2332', textAlign: 'center' },
  rifasRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  rifaTile: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fff7ed',
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    paddingHorizontal: 8,
  },
  rifaTileBloqueado: { backgroundColor: '#eef0f3', opacity: 0.8 },
  rifaTitle: { fontSize: 12, fontWeight: '600' as const, color: '#1a2332' },
  rifaTitleBloqueado: { color: '#6b7280' },
  marquesinaSeccion: { paddingHorizontal: 20, paddingBottom: 24 },
  marquesinaTitulo: { fontSize: 16, fontWeight: '700' as const, color: '#1a2332', marginBottom: 12 },
  marquesinaVacio: { fontSize: 13, color: '#6b7280', lineHeight: 19 },
  marquesinaViewport: { overflow: 'hidden' },
  marquesinaFila: { flexDirection: 'row', gap: GAP_MARQUESINA },
  marquesinaTarjeta: {
    width: ANCHO_TARJETA_MARQUESINA,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    overflow: 'hidden',
  },
  marquesinaMedia: { width: ANCHO_TARJETA_MARQUESINA, height: 110, backgroundColor: '#e8eefc' },
  marquesinaMediaFondo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  marquesinaImagen: { width: ANCHO_TARJETA_MARQUESINA, height: 110 },
  marquesinaContenido: { padding: 10, gap: 2 },
  marquesinaOfertaTitulo: { fontSize: 13, fontWeight: '600' as const, color: '#111', minHeight: 32 },
  marquesinaPrecio: { fontSize: 16, fontWeight: '700' as const, color: '#059669' },
  marquesinaComercio: { fontSize: 11, color: '#6b7280' },
  mapaButton: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#1a2332',
    borderRadius: 12,
  },
  mapaButtonCargando: {
    opacity: 0.75,
  },
  mapaButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600' as const,
    flexShrink: 1,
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
    transform: [{ scale: 1.15 }],
    borderRadius: 28,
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
  micHint: {
    textAlign: 'center',
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 16,
  },
  micHintAviso: {
    color: '#dc2626',
    fontWeight: '600' as const,
  },
  recordingBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 14,
    minHeight: 52,
    gap: 8,
    overflow: 'hidden',
  },
  recordingBarCancel: {
    backgroundColor: '#fef2f2',
    borderColor: '#dc2626',
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#dc2626',
  },
  recordingTime: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#1a2332',
    fontVariant: ['tabular-nums'],
  },
  slideCancel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  slideCancelText: {
    fontSize: 13,
    color: '#6b7280',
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
