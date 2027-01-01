import React, { useCallback, useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, Image, Linking, Modal, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  LogOut,
  Store,
  FileText,
  Tag,
  List,
  Eye,
  AlertCircle,
  Settings,
  MessageCircle,
  Mail,
  Clock,
  Menu,
  MessageSquare,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useBusiness } from '../../context/BusinessContext';
import type { Comercio } from '../../types';
import LocationPermissionModal from '../../components/LocationPermissionModal';
import OfertaMedia from '../../components/OfertaMedia';

export default function ComercioDashboard() {
  const router = useRouter();
  const { user, logout, showLocationPrompt, requestLocationPermission, skipLocationPermission } = useAuth();
  const { getComercio, getOfertasByComercio, recargar } = useBusiness();
  const comercio = getComercio(user?.id || '') as Comercio;
  const [menuAbierto, setMenuAbierto] = useState(false);
  const misOfertas = getOfertasByComercio(user?.id || '');

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar])
  );

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const isFarmacia = comercio?.rubro === 'Salud y Cuidado Personal' &&
                     comercio?.subRubro === 'Farmacia';

  const acciones: { key: string; titulo: string; Icono: typeof Tag; color: string; ruta: string }[] = [
    ...(isFarmacia ? [{ key: 'turno', titulo: 'De Turno', Icono: AlertCircle, color: '#f59e0b', ruta: '/comercio/marcar-turno' }] : []),
    { key: 'cargar', titulo: 'Cargar Ofertas', Icono: Tag, color: '#16a34a', ruta: '/comercio/cargar-oferta' },
    { key: 'info', titulo: 'Información', Icono: FileText, color: '#2563eb', ruta: '/comercio/informacion' },
    { key: 'horarios', titulo: 'Horarios', Icono: Clock, color: '#0284c7', ruta: '/comercio/informacion' },
    { key: 'activas', titulo: 'Ofertas Activas', Icono: List, color: '#f59e0b', ruta: '/comercio/ofertas-activas' },
    { key: 'comentarios', titulo: 'Comentarios de clientes', Icono: MessageSquare, color: '#db2777', ruta: '/comercio/comentarios' },
    { key: 'cliente', titulo: 'Ver como Cliente', Icono: Eye, color: '#9333ea', ruta: '/cliente/perfil' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.logo}>Panel de Comercio</Text>
        <TouchableOpacity style={styles.headerLogoutButton} onPress={handleLogout}>
          <LogOut size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.profileCard}>
          {comercio?.fotoPerfil ? (
            <>
              <Image source={{ uri: comercio.fotoPerfil }} style={styles.fondoFoto} resizeMode="cover" />
              <LinearGradient
                colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.1)', 'rgba(255,255,255,0.8)']}
                locations={[0, 0.45, 0.75]}
                style={styles.fondoFoto}
              />
            </>
          ) : null}
          <View style={styles.profileHeader}>
            {comercio?.fotoPerfil ? (
              <Image source={{ uri: comercio.fotoPerfil }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarContainer}>
                <Store size={40} color="#1a2332" />
              </View>
            )}
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>{comercio?.nombre || user?.name}</Text>
              <Text style={styles.profileNumber}>N° {comercio?.numeroComercio}</Text>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actionsRow} style={styles.actionsScroll}>
            {acciones.map(({ key, titulo, Icono, color, ruta }) => (
              <TouchableOpacity key={key} style={styles.actionTile} onPress={() => router.push(ruta as any)}>
                <Icono size={24} color={color} />
                <Text style={styles.actionTitle} numberOfLines={2}>{titulo}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Tus ofertas</Text>
          <TouchableOpacity onPress={() => router.push('/comercio/ofertas-activas' as any)}>
            <Text style={styles.sectionLink}>Ver todas →</Text>
          </TouchableOpacity>
        </View>

        {misOfertas.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Todavía no cargaste ofertas.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ofertasRow}>
            {misOfertas.map(oferta => (
              <View key={oferta.id} style={styles.ofertaCard}>
                {oferta.imagenUrl ? (
                  <OfertaMedia uri={oferta.imagenUrl} style={styles.ofertaImage} />
                ) : (
                  <View style={[styles.ofertaImage, styles.ofertaSinFoto]}>
                    <Tag size={28} color="#9ca3af" />
                  </View>
                )}
                <View style={styles.ofertaInfo}>
                  <Text style={styles.ofertaTitulo} numberOfLines={1}>{oferta.titulo}</Text>
                  <Text style={styles.ofertaPrecio}>${oferta.precio}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          <TouchableOpacity style={styles.tabItem} onPress={() => router.push('/cliente/perfil' as any)}>
            <Eye size={24} color="#1a2332" />
            <Text style={styles.tabText}>Ver como cliente</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => router.push('/comercio/editar-perfil' as any)}>
            <Settings size={24} color="#1a2332" />
            <Text style={styles.tabTextChica} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>Configuración</Text>
          </TouchableOpacity>
          <View style={styles.tabLogo}>
            <Image
              source={{ uri: 'https://i.imgur.com/zpjLZai.png' }}
              style={styles.tabLogoImage}
              resizeMode="contain"
            />
          </View>
          <TouchableOpacity style={styles.tabItem} onPress={() => router.push('/comercio/cargar-oferta' as any)}>
            <Tag size={24} color="#1a2332" />
            <Text style={styles.tabText}>Cargar ofertas</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => setMenuAbierto(true)}>
            <Menu size={24} color="#1a2332" />
            <Text style={styles.tabText}>Más</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <Modal visible={menuAbierto} transparent animationType="slide" onRequestClose={() => setMenuAbierto(false)}>
        <Pressable style={styles.modalFondo} onPress={() => setMenuAbierto(false)}>
          <Pressable style={styles.modalHoja} onPress={() => {}}>
            <Text style={styles.modalTitulo}>Contactar al administrador</Text>
            <TouchableOpacity
              style={styles.contactButton}
              onPress={() => {
                setMenuAbierto(false);
                void Linking.openURL('https://wa.me/5493756441056');
              }}
            >
              <MessageCircle size={22} color="#25D366" />
              <Text style={styles.contactButtonText}>WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.contactButton}
              onPress={() => {
                setMenuAbierto(false);
                void Linking.openURL('mailto:info@al-toke.com');
              }}
            >
              <Mail size={22} color="#EA4335" />
              <Text style={styles.contactButtonText}>Correo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => {
                setMenuAbierto(false);
                void handleLogout();
              }}
            >
              <LogOut size={22} color="#dc2626" />
              <Text style={styles.logoutButtonText}>Cerrar sesión</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <LocationPermissionModal
        visible={showLocationPrompt}
        onAllow={requestLocationPermission}
        onSkip={skipLocationPermission}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 20,
    backgroundColor: '#1a2332',
  },
  headerLogoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
  },
  logo: { fontSize: 24, fontWeight: 'bold' as const, color: '#fff', letterSpacing: 0.5 },
  content: { flex: 1, padding: 16 },
  profileCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 20,
    marginBottom: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  fondoFoto: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  profileHeader: { alignItems: 'center', marginBottom: 16 },
  avatarContainer: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: '#e5e9f0',
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  avatarImage: { width: 80, height: 80, borderRadius: 40, marginBottom: 10 },
  profileInfo: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 16, paddingVertical: 4, borderRadius: 12 },
  profileName: { fontSize: 20, fontWeight: 'bold' as const, color: '#111', marginBottom: 2 },
  profileNumber: { fontSize: 14, color: '#6b7280' },
  actionsScroll: { flexGrow: 0 },
  actionsRow: { paddingHorizontal: 16, gap: 10 },
  actionTile: {
    width: 96,
    height: 84,
    borderRadius: 16,
    backgroundColor: '#e8eefc',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  actionTitle: { fontSize: 12, fontWeight: '600' as const, color: '#1a2332', textAlign: 'center' },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    marginBottom: 10, paddingHorizontal: 4,
  },
  sectionTitle: { fontSize: 20, fontWeight: 'bold' as const, color: '#111' },
  sectionLink: { fontSize: 14, fontWeight: '600' as const, color: '#3b4a8f' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, alignItems: 'center' },
  emptyText: { color: '#6b7280', fontSize: 14 },
  ofertasRow: { gap: 12, paddingRight: 8 },
  ofertaCard: { width: 170, backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', elevation: 2 },
  ofertaImage: { width: 170, height: 110 },
  ofertaSinFoto: { backgroundColor: '#eef0f4', alignItems: 'center', justifyContent: 'center' },
  ofertaInfo: { padding: 10 },
  ofertaTitulo: { fontSize: 14, fontWeight: '600' as const, color: '#111' },
  ofertaPrecio: { fontSize: 14, color: '#16a34a', fontWeight: '700' as const, marginTop: 2 },
  tabBarWrap: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e5e7eb' },
  tabBar: { flexDirection: 'row', paddingTop: 8, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
  tabLogo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLogoImage: { width: 76, height: 40 },
  tabText: { fontSize: 11, color: '#1a2332', fontWeight: '500' as const, textAlign: 'center' },
  tabTextChica: { fontSize: 9, color: '#1a2332', fontWeight: '500' as const, textAlign: 'center' },
  modalFondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalHoja: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 12 },
  modalTitulo: { fontSize: 18, fontWeight: 'bold' as const, color: '#111', marginBottom: 4 },
  contactButton: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9fafb',
    borderWidth: 2, borderColor: '#e5e7eb', padding: 16, borderRadius: 12, gap: 12,
  },
  contactButtonText: { fontSize: 16, fontWeight: '600' as const, color: '#374151' },
  logoutButton: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef2f2',
    borderWidth: 2, borderColor: '#fecaca', padding: 16, borderRadius: 12, gap: 12,
  },
  logoutButtonText: { fontSize: 16, fontWeight: '600' as const, color: '#dc2626' },
});
