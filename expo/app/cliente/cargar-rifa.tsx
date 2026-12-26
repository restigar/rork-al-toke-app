import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  ActivityIndicator,
  Modal,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ticket, Lock, Calendar, DollarSign, Hash, Grid3x3, FileText, ImageIcon, ArrowLeft, MapPin, Navigation, Phone } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useAuth } from '../../context/AuthContext';
import { cargarRifas, rifasHabilitadas, publicarRifa, actualizarRifa, eliminarRifa, fechaISO, fechaLegible, MAX_RIFAS_ACTIVAS, MAX_DIAS_SORTEO, type Rifa } from '../../lib/rifas';
import GrillaNumeros from '../../components/GrillaNumeros';
import { moderateImageContent } from '../../lib/content-moderation';
import OfertaMedia from '../../components/OfertaMedia';

export default function CargarRifa() {
  const router = useRouter();
  const { user } = useAuth();

  const [titulo, setTitulo] = useState<string>('');
  const [descripcion, setDescripcion] = useState<string>('');
  const [precio, setPrecio] = useState<string>('');
  const [fecha, setFecha] = useState<Date>(new Date());
  const [imagenUrl, setImagenUrl] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [direccion, setDireccion] = useState<string>('');
  const [numeroContacto, setNumeroContacto] = useState<string>('');
  const [ubicacion, setUbicacion] = useState<{ latitud: number; longitud: number; ciudad: string } | null>(null);
  const [loadingLocation, setLoadingLocation] = useState<boolean>(false);
  const [isModeratingImage, setIsModeratingImage] = useState<boolean>(false);
  const [habilitadas, setHabilitadas] = useState<boolean | null>(null);

  const [cantidad, setCantidad] = useState<string>('100');
  const [vendidos, setVendidos] = useState<number[]>([]);
  const [misRifas, setMisRifas] = useState<Rifa[]>([]);
  /** 'nueva' o el id de una rifa publicada. */
  const [grilla, setGrilla] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<number[]>([]);

  const cantidadNumero = Math.min(1000, parseInt(cantidad, 10) || 0);
  const sinCupo = misRifas.length >= MAX_RIFAS_ACTIVAS;
  const maximaFecha = new Date(Date.now() + MAX_DIAS_SORTEO * 86400000);

  const cargarMias = useCallback(async () => {
    try {
      const ok = await rifasHabilitadas();
      setHabilitadas(ok);
      if (!ok) { setMisRifas([]); return; }
      const todas = await cargarRifas();
      setMisRifas(todas.filter((r) => r.clienteId === user?.id));
    } catch (e) {
      console.log('rifas_error', e instanceof Error ? e.message : e);
    }
  }, [user?.id]);
  useFocusEffect(useCallback(() => { cargarMias(); }, [cargarMias]));

  const abrirGrilla = (id: string, iniciales: number[]) => {
    setBorrador(iniciales.filter((n) => id !== 'nueva' || n < cantidadNumero));
    setGrilla(id);
  };

  const cerrarGrilla = async () => {
    const id = grilla;
    setGrilla(null);
    if (id === 'nueva') {
      setVendidos(borrador);
    } else if (id) {
      try {
        await actualizarRifa(id, { vendidos: borrador });
        await cargarMias();
      } catch (e) {
        Alert.alert('No se guardaron los números', e instanceof Error ? e.message : 'Intentá de nuevo.');
      }
    }
  };

  const confirmar = (titulo: string, mensaje: string, accion: () => Promise<void>) => {
    Alert.alert(titulo, mensaje, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Confirmar',
        onPress: async () => {
          try {
            await accion();
            await cargarMias();
          } catch (e) {
            Alert.alert('Error', e instanceof Error ? e.message : 'Intentá de nuevo.');
          }
        },
      },
    ]);
  };

  const handlePublicar = async () => {
    if (!habilitadas) {
      Alert.alert('Rifas bloqueadas', 'Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no están disponibles.');
      return;
    }
    if (!titulo || !descripcion || !precio) {
      Alert.alert('Error', 'Por favor complete todos los campos');
      return;
    }

    const precioNumero = parseFloat(precio);
    if (isNaN(precioNumero)) {
      Alert.alert('Error', 'El precio debe ser un número válido');
      return;
    }

    if (cantidadNumero < 1) {
      Alert.alert('Error', 'Indicá la cantidad de números (de 1 a 1000, del 0 al 999)');
      return;
    }
    if (fechaISO(fecha) < fechaISO(new Date()) || fechaISO(fecha) > fechaISO(maximaFecha)) {
      Alert.alert('Error', 'El sorteo tiene que ser dentro de los próximos 30 días');
      return;
    }
    if (sinCupo) {
      Alert.alert('Límite alcanzado', 'Ya tenés 2 rifas activas. Cuando se sortee una vas a poder cargar otra.');
      return;
    }

    setGuardando(true);
    try {
      await publicarRifa({
        clienteNombre: user?.name || '',
        titulo,
        descripcion,
        precio: precioNumero,
        fechaSorteo: fechaISO(fecha),
        cantidadNumeros: cantidadNumero,
        vendidos: vendidos.filter((n) => n < cantidadNumero),
        imagenUrl,
        direccion: direccion || undefined,
        numeroContacto: numeroContacto || undefined,
        ubicacion: ubicacion || undefined,
      });
      setTitulo(''); setDescripcion(''); setPrecio(''); setImagenUrl(''); setVendidos([]);
      await cargarMias();
      Alert.alert('Éxito', 'Tu rifa ya está publicada');
    } catch (e) {
      Alert.alert('No se pudo publicar', e instanceof Error ? e.message : 'Intentá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Necesitamos acceso a tu galería para seleccionar imágenes');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];

      const imageUri = asset.uri;
      
      setIsModeratingImage(true);
      const moderation = await moderateImageContent(imageUri);
      setIsModeratingImage(false);

      if (!moderation.isAppropriate) {
        Alert.alert(
          'Contenido no permitido',
          'La imagen seleccionada contiene contenido inapropiado y no puede ser utilizada. Por favor, selecciona una imagen diferente.',
          [{ text: 'Entendido' }]
        );
        return;
      }

      setImagenUrl(imageUri);
    }
  };

  const onChangeFecha = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (selectedDate) {
      setFecha(selectedDate);
      if (Platform.OS === 'ios') {
        setShowDatePicker(false);
      }
    }
  };

  const formatearFecha = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleGetLocation = async () => {
    try {
      setLoadingLocation(true);
      
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso denegado', 'Necesitamos acceso a tu ubicación para cargar la dirección automáticamente');
        setLoadingLocation(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const [geocode] = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      if (geocode) {
        const addressParts = [
          geocode.street,
          geocode.streetNumber,
          geocode.city,
          geocode.region,
        ].filter(Boolean);
        const fullAddress = addressParts.join(', ');
        
        setDireccion(fullAddress);
        setUbicacion({
          latitud: location.coords.latitude,
          longitud: location.coords.longitude,
          ciudad: geocode.city || geocode.region || 'Sin ciudad',
        });
      }
    } catch (error) {
      console.error('Error al obtener ubicación:', error);
      Alert.alert('Error', 'No se pudo obtener la ubicación');
    } finally {
      setLoadingLocation(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={24} color="#9dd9c1" />
          </TouchableOpacity>
          <View style={styles.headerTextContent}>
            <Ticket size={32} color="#9dd9c1" />
            <Text style={styles.title}>Cargar Rifa</Text>
          </View>
        </View>

        {habilitadas === false ? (
          <View style={styles.bloqueo}>
            <Lock size={40} color="#6b7280" />
            <Text style={styles.bloqueoTitulo}>Rifas: próximamente</Text>
            <Text style={styles.bloqueoTexto}>
              Estamos gestionando las autorizaciones legales para habilitar las rifas. Por ahora no están disponibles.
            </Text>
          </View>
        ) : habilitadas === null ? (
          <ActivityIndicator size="large" color="#9dd9c1" style={{ marginTop: 40 }} />
        ) : (
        <>
        <View style={styles.form}>
          <View style={styles.note}>
            <Text style={styles.noteText}>
              💡 Podés tener hasta 2 rifas activas, con sorteo dentro de los próximos 30 días
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <FileText size={20} color="#374151" />
              <Text style={styles.label}>Título de la Rifa</Text>
            </View>
            <TextInput
              style={styles.input}
              value={titulo}
              onChangeText={setTitulo}
              placeholder="Ej: Rifa día del amigo"
              placeholderTextColor="#9ca3af"
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <FileText size={20} color="#374151" />
              <Text style={styles.label}>Descripción</Text>
            </View>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={descripcion}
              onChangeText={setDescripcion}
              placeholder="Premio y detalles de la rifa..."
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <DollarSign size={20} color="#374151" />
              <Text style={styles.label}>Precio Promocional (por número)</Text>
            </View>
            <TextInput
              style={styles.input}
              value={precio}
              onChangeText={setPrecio}
              placeholder="1500"
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Hash size={20} color="#374151" />
              <Text style={styles.label}>Cantidad de números</Text>
            </View>
            <TextInput
              style={styles.input}
              value={cantidad}
              onChangeText={(t) => setCantidad(String(Math.min(1000, Number(t.replace(/\D/g, '')) || 0) || ''))}
              placeholder="100"
              placeholderTextColor="#9ca3af"
              keyboardType="number-pad"
            />
            <Text style={styles.helperText}>
              {cantidadNumero > 0 ? `Del 0 al ${cantidadNumero - 1} (máximo del 0 al 999)` : 'Máximo 1000 números, del 0 al 999'}
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <TouchableOpacity style={[styles.dateButton, cantidadNumero < 1 && styles.buttonDisabled]} disabled={cantidadNumero < 1} onPress={() => abrirGrilla('nueva', vendidos)}>
              <Text style={styles.dateButtonText}>Editar números ({vendidos.filter((n) => n < cantidadNumero).length} vendidos)</Text>
              <Grid3x3 size={20} color="#9dd9c1" />
            </TouchableOpacity>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Calendar size={20} color="#374151" />
              <Text style={styles.label}>Fecha de Sorteo</Text>
            </View>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={styles.dateButtonText}>{formatearFecha(fecha)}</Text>
              <Calendar size={20} color="#9dd9c1" />
            </TouchableOpacity>
            {showDatePicker && Platform.OS === 'ios' && (
              <Modal
                visible={showDatePicker}
                transparent
                animationType="slide"
              >
                <View style={styles.modalOverlay}>
                  <View style={styles.modalContent}>
                    <View style={styles.modalHeader}>
                      <Text style={styles.modalTitle}>Seleccionar Fecha</Text>
                      <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                        <Text style={styles.modalDone}>Listo</Text>
                      </TouchableOpacity>
                    </View>
                    <DateTimePicker
                      value={fecha}
                      mode="date"
                      display="spinner"
                      onChange={onChangeFecha}
                      minimumDate={new Date()}
                      maximumDate={maximaFecha}
                      style={styles.iosDatePicker}
                    />
                  </View>
                </View>
              </Modal>
            )}
            {showDatePicker && Platform.OS === 'android' && (
              <DateTimePicker
                value={fecha}
                mode="date"
                display="default"
                onChange={onChangeFecha}
                minimumDate={new Date()}
                      maximumDate={maximaFecha}
              />
            )}
            <Text style={styles.helperText}>
              Hasta 30 días corridos desde hoy
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <ImageIcon size={20} color="#374151" />
              <Text style={styles.label}>Foto del premio</Text>
            </View>
            <TouchableOpacity 
              style={[styles.imagePickerButton, isModeratingImage && styles.buttonDisabled]} 
              onPress={handlePickImage}
              disabled={isModeratingImage}
            >
              {imagenUrl ? (
                <OfertaMedia uri={imagenUrl} tipo="imagen" style={styles.imagePreview} />
              ) : (
                <View style={styles.imagePlaceholder}>
                  {isModeratingImage ? (
                    <>
                      <ActivityIndicator size="large" color="#9dd9c1" />
                      <Text style={styles.imagePlaceholderText}>Verificando imagen...</Text>
                    </>
                  ) : (
                    <>
                      <ImageIcon size={40} color="#9ca3af" />
                      <Text style={styles.imagePlaceholderText}>Seleccionar foto</Text>
                    </>
                  )}
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <MapPin size={20} color="#374151" />
              <Text style={styles.label}>Dirección</Text>
            </View>
            <TextInput
              style={styles.input}
              value={direccion}
              onChangeText={setDireccion}
              placeholder="Escribe la dirección manualmente o usa tu ubicación"
              placeholderTextColor="#9ca3af"
              multiline
            />
            <TouchableOpacity
              style={styles.locationButton}
              onPress={handleGetLocation}
              disabled={loadingLocation}
            >
              {loadingLocation ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Navigation size={20} color="#fff" />
                  <Text style={styles.locationButtonText}>Usar mi ubicación actual</Text>
                </>
              )}
            </TouchableOpacity>
            {ubicacion && (
              <Text style={styles.helperText}>
                📍 Ubicación guardada: {ubicacion.ciudad}
              </Text>
            )}
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Phone size={20} color="#374151" />
              <Text style={styles.label}>Número de Contacto (WhatsApp)</Text>
            </View>
            <TextInput
              style={styles.input}
              value={numeroContacto}
              onChangeText={setNumeroContacto}
              placeholder="Ej: 5491112345678"
              placeholderTextColor="#9ca3af"
              keyboardType="phone-pad"
            />
            <Text style={styles.helperText}>
              Ingresa tu número con código de país sin el símbolo +
            </Text>
          </View>

          <View style={styles.note}>
            <Text style={styles.noteText}>
              ℹ️ Tu rifa aparece en &quot;Ver Rifas&quot; hasta la fecha del sorteo
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.publishButton, (guardando || sinCupo) && styles.buttonDisabled]}
            onPress={handlePublicar}
            disabled={guardando || sinCupo}
          >
            <Text style={styles.publishButtonText}>{guardando ? 'Publicando...' : sinCupo ? 'Ya tenés 2 rifas activas' : 'Publicar Rifa'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.title, { marginTop: 24, marginBottom: 12 }]}>Mis rifas activas ({misRifas.length}/2)</Text>
        {misRifas.length === 0 ? <Text style={styles.helperText}>Todavía no tenés rifas activas.</Text> : null}
        {misRifas.map((r) => (
          <View key={r.id} style={[styles.form, { marginBottom: 12, gap: 10 }]}>
            {r.imagenUrl ? <OfertaMedia uri={r.imagenUrl} tipo="imagen" style={styles.imagePreview} /> : null}
            <Text style={styles.label}>{r.titulo}</Text>
            <Text style={styles.helperText}>Sorteo {fechaLegible(r.fechaSorteo)} · {r.vendidos.length} de {r.cantidadNumeros} vendidos</Text>
            <TouchableOpacity style={styles.publishButton} onPress={() => abrirGrilla(r.id, r.vendidos)}>
              <Text style={styles.publishButtonText}>Editar números</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dateButton} onPress={() => confirmar('¿Ya se sorteó?', 'La rifa deja de mostrarse y podés cargar otra.', () => actualizarRifa(r.id, { sorteada: true }))}>
              <Text style={styles.dateButtonText}>Marcar como sorteada</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => confirmar('¿Eliminar rifa?', 'No se puede deshacer.', () => eliminarRifa(r.id))}>
              <Text style={{ color: '#dc2626', textAlign: 'center', padding: 8 }}>Eliminar</Text>
            </TouchableOpacity>
          </View>
        ))}
        </>
        )}
      </View>
      {grilla ? (
        <GrillaNumeros
          visible
          titulo={grilla === 'nueva' ? titulo || 'Mi rifa' : misRifas.find((r) => r.id === grilla)?.titulo ?? ''}
          cantidad={grilla === 'nueva' ? cantidadNumero : misRifas.find((r) => r.id === grilla)?.cantidadNumeros ?? 0}
          vendidos={borrador}
          onCambiar={setBorrador}
          onCerrar={cerrarGrilla}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  content: {
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    marginRight: 12,
  },
  headerTextContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold' as const,
    color: '#111',
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  fieldGroup: {
    marginBottom: 20,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#374151',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    backgroundColor: '#f9fafb',
  },
  textArea: {
    minHeight: 100,
    paddingTop: 14,
  },
  helperText: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
    fontStyle: 'italic' as const,
  },
  note: {
    backgroundColor: '#dbeafe',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  noteText: {
    fontSize: 14,
    color: '#1e40af',
    lineHeight: 20,
  },
  publishButton: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#9dd9c1',
    alignItems: 'center',
  },
  publishButtonText: {
    fontSize: 16,
    fontWeight: 'bold' as const,
    color: '#fff',
  },
  imagePickerButton: {
    borderWidth: 2,
    borderColor: '#d1d5db',
    borderRadius: 12,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 200,
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    backgroundColor: '#f9fafb',
  },
  bloqueo: { alignItems: 'center', gap: 10, paddingHorizontal: 32, paddingVertical: 50 },
  bloqueoTitulo: { fontSize: 17, fontWeight: '700' as const, color: '#1a2332' },
  bloqueoTexto: { fontSize: 14, color: '#6b7280', textAlign: 'center' as const, lineHeight: 20 },
  imagePlaceholderText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6b7280',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    padding: 14,
    backgroundColor: '#f9fafb',
  },
  dateButtonText: {
    fontSize: 16,
    color: '#111',
    fontWeight: '500' as const,
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#9dd9c1',
  },
  locationButtonText: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600' as const,
    color: '#111',
  },
  modalDone: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: '#9dd9c1',
  },
  iosDatePicker: {
    height: 200,
    width: '100%',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
