import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Image,
  Linking,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Href } from 'expo-router';
import { LogIn, User, Store, X, Eye, EyeOff, Fingerprint, MessageCircle, Mail, Utensils, ShoppingBag, Coffee, Pizza, Cross, PawPrint, Sandwich, Package, Wrench } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import LocationPermissionModal from '../components/LocationPermissionModal';
import { trpc } from '@/lib/trpc';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { signIn, signInWithGoogle, signInWithApple } from '../lib/supabase-auth';
import { getPerfil } from '../lib/supabase-db';
import type { Cliente, Comercio } from '../types';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '../components/LanguageSelector';

const ADMIN_TOKEN_KEY = '@altoke_admin_token';

const PINES = [
  { Icon: Utensils, top: 14, left: 8 },
  { Icon: ShoppingBag, top: 12, left: 62 },
  { Icon: Coffee, top: 24, left: 84 },
  { Icon: Pizza, top: 34, left: 6 },
  { Icon: Cross, top: 6, left: 40 },
  { Icon: PawPrint, top: 44, left: 88 },
  { Icon: Sandwich, top: 48, left: 4 },
  { Icon: Package, top: 56, left: 80 },
  { Icon: Wrench, top: 64, left: 12 },
];

export default function LandingPage() {
  const router = useRouter();
  const auth = useAuth();
  const { login, isBiometricEnabled, isBiometricAvailable, authenticateWithBiometric, showLocationPrompt, requestLocationPermission, skipLocationPermission, enableBiometric, getCredentials } = auth;
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const logoRef = useRef<any>(null);
  const [logoBox, setLogoBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const measureLogo = () => {
    logoRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
      if (w > 0) setLogoBox({ x, y, w, h });
    });
  };
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const { t } = useTranslation();

  const adminLoginMutation = trpc.admin.auth.login.useMutation();

  const offerBiometricSetup = () => {
    Alert.alert(
      t('biometricSetupTitle'),
      t('biometricSetupMessage'),
      [
        {
          text: t('notNow'),
          style: 'cancel',
        },
        {
          text: t('activate'),
          onPress: async () => {
            const success = await enableBiometric();
            if (success) {
              Alert.alert(t('ready'), t('biometricSuccess'));
            }
          },
        },
      ]
    );
  };

  const handleGoogleLogin = async () => {
    try {
      const { user: usuarioAuth, error: authError } = await signInWithGoogle();

      if (authError) {
        Alert.alert(t('error'), authError || 'Error al iniciar sesión con Google');
        return;
      }
      if (!usuarioAuth) {
        // OAuth web: redirigiendo al proveedor; la sesión se retoma al volver.
        return;
      }

      const { data: userData } = await getPerfil(usuarioAuth.uid);
      if (userData) {
        await login(userData as Cliente | Comercio);
        setShowLoginModal(false);
        
        if (userData.type === 'cliente') {
          router.replace('/cliente/perfil' as any);
        } else if (userData.type === 'comercio') {
          router.replace('/comercio/dashboard' as any);
        }
        return;
      }

      Alert.alert(t('error'), 'No se encontró una cuenta asociada. Por favor regístrate primero.');
    } catch (error: any) {
      Alert.alert(t('error'), error.message || 'Error al iniciar sesión con Google');
    }
  };

  const handleAppleLogin = async () => {
    try {
      const { user: usuarioAuth, error: authError } = await signInWithApple();

      if (authError) {
        Alert.alert(t('error'), authError || 'Error al iniciar sesión con Apple');
        return;
      }
      if (!usuarioAuth) {
        // OAuth web: redirigiendo al proveedor; la sesión se retoma al volver.
        return;
      }

      const { data: userData } = await getPerfil(usuarioAuth.uid);
      if (userData) {
        await login(userData as Cliente | Comercio);
        setShowLoginModal(false);
        
        if (userData.type === 'cliente') {
          router.replace('/cliente/perfil' as any);
        } else if (userData.type === 'comercio') {
          router.replace('/comercio/dashboard' as any);
        }
        return;
      }

      Alert.alert(t('error'), 'No se encontró una cuenta asociada. Por favor regístrate primero.');
    } catch (error: any) {
      Alert.alert(t('error'), error.message || 'Error al iniciar sesión con Apple');
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('error'), t('emailPassword'));
      return;
    }

    try {
      const adminResult = await adminLoginMutation.mutateAsync({ email, password });
      
      if (adminResult && adminResult.token) {
        await AsyncStorage.setItem(ADMIN_TOKEN_KEY, adminResult.token);
        setShowLoginModal(false);
        Alert.alert(t('success'), t('welcome_name', { name: adminResult.nombre }));
        router.replace('/admin/dashboard' as Href);
        return;
      }
    } catch {
      console.log('No es administrador, verificando con Supabase...');
    }

    try {
      const { user: usuarioAuth, error: authError } = await signIn(email, password);
      
      if (authError || !usuarioAuth) {
        Alert.alert(t('error'), authError || t('userNotFound'));
        return;
      }

      const { data: userData } = await getPerfil(usuarioAuth.uid);
      if (userData) {
        await login(userData as Cliente | Comercio, { email, password, type: userData.type });
        setShowLoginModal(false);
        
        if (isBiometricAvailable && !isBiometricEnabled) {
          setTimeout(() => offerBiometricSetup(), 500);
        }
        
        if (userData.type === 'cliente') {
          router.replace('/cliente/perfil' as any);
        } else if (userData.type === 'comercio') {
          router.replace('/comercio/dashboard' as any);
        }
        return;
      }

      Alert.alert(t('error'), 'No se encontró una cuenta asociada. Por favor regístrate primero.');
    } catch (error: any) {
      Alert.alert(t('error'), error.message || t('loginError'));
    }
  };

  const handleBiometricLogin = async () => {
    const credentials = await getCredentials();
    
    if (!credentials) {
      Alert.alert(t('error'), t('noCredentials'));
      return;
    }

    const success = await authenticateWithBiometric();
    if (success) {
      try {
        if (credentials.type === 'admin') {
          const adminResult = await adminLoginMutation.mutateAsync({
            email: credentials.email,
            password: credentials.password,
          });
          
          if (adminResult && adminResult.token) {
            await AsyncStorage.setItem(ADMIN_TOKEN_KEY, adminResult.token);
            setShowLoginModal(false);
            router.replace('/admin/dashboard' as Href);
            return;
          }
        } else {
          const { user: usuarioAuth, error: authError } = await signIn(credentials.email, credentials.password);
          
          if (authError || !usuarioAuth) {
            Alert.alert(t('error'), authError || t('loginError'));
            return;
          }

          const { data: userData } = await getPerfil(usuarioAuth.uid);
          if (userData) {
            await login(userData as Cliente | Comercio);
            setShowLoginModal(false);
            
            if (userData.type === 'cliente') {
              router.replace('/cliente/perfil');
            } else if (userData.type === 'comercio') {
              router.replace('/comercio/dashboard');
            }
            return;
          }
        }
      } catch (error: any) {
        Alert.alert(t('error'), error.message || t('loginError'));
      }
    }
  };

  return (
    <View style={styles.background}>
      <LocationPermissionModal
        visible={showLocationPrompt}
        onAllow={requestLocationPermission}
        onSkip={skipLocationPermission}
      />
      <Image
        source={require('../assets/images/mapa-fondo.png')}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.85)', '#ffffff']}
        locations={[0, 0.35, 0.7]}
        style={styles.bottomFade}
      />
      <View style={styles.container}>
        {PINES.map((p, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={[styles.pin, { top: `${p.top}%` as any, left: `${p.left}%` as any }]}
          >
            <p.Icon size={18} color="#fff" />
          </View>
        ))}
        {logoBox && (() => {
          // Ruta siguiendo las avenidas del mapa de fondo (coordenadas de la imagen 864x1536, resizeMode cover)
          const k = Math.max(winW / 864, winH / 1536);
          const offX = (winW - 864 * k) / 2;
          const offY = (winH - 1536 * k) / 2;
          const mx = (x: number) => offX + x * k;
          const my = (y: number) => offY + y * k;
          const sx = logoBox.x + logoBox.w * 0.66;
          const sy = logoBox.y + logoBox.h * 0.3;
          const ex = winW * 0.08 + 18;
          const ey = winH * 0.14 + 18;
          const avenida: [number, number][] = [[200, 735], [250, 540], [290, 450], [360, 326]];
          const syImg = Math.min(735, Math.max(326, (sy - offY) / k));
          let ax = avenida[0][0];
          for (let i = 0; i < avenida.length - 1; i++) {
            const [x1, y1] = avenida[i];
            const [x2, y2] = avenida[i + 1];
            if (syImg <= y1 && syImg >= y2) {
              ax = x1 + ((y1 - syImg) / (y1 - y2)) * (x2 - x1);
            }
          }
          const pts: [number, number][] = [[sx, sy], [mx(ax), sy]];
          avenida.forEach(([x, y]) => {
            if (y < syImg) pts.push([mx(x), my(y)]);
          });
          pts.push([mx(260), my(215)], [mx(181), my(105)], [mx(110), my(165)], [ex, ey]);
          const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
          return (
            <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={winW} height={winH}>
              <Path
                d={d}
                stroke="#2f7be5"
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <Circle cx={sx} cy={sy} r={7} fill="#2f7be5" stroke="#fff" strokeWidth={3} />
            </Svg>
          );
        })()}

        <View style={[styles.languageSelector, { top: insets.top + 12 }]}>
          <LanguageSelector />
        </View>

        <TouchableOpacity
          style={[styles.loginButton, { top: insets.top + 12 }]}
          onPress={() => setShowLoginModal(true)}
        >
          <LogIn size={18} color="#fff" />
          <Text style={styles.loginButtonText}>{t('login')}</Text>
        </TouchableOpacity>

        <View style={styles.content}>
          <View style={styles.logoContainer}>
            <View ref={logoRef} onLayout={() => setTimeout(measureLogo, 50)} collapsable={false}>
              <Image
                source={require('../assets/images/logo-altoke.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.tagline}>{t('welcome')}</Text>
          </View>

          <View style={styles.buttonsContainer}>
            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.cardWrapper}
              onPress={() => router.push('/registro-cliente' as any)}
            >
              <LinearGradient
                colors={['#7fd6c2', '#3fb8b0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.registerButton}
              >
                <View style={styles.cardIcon}>
                  <User size={26} color="#fff" />
                </View>
                <Text style={styles.registerButtonText}>{t('client')}</Text>
                <Text style={styles.registerSub}>{t('clientSub')}</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.cardWrapper}
              onPress={() => router.push('/registro-comercio' as any)}
            >
              <View style={[styles.registerButton, styles.comercioButton]}>
                <View style={styles.cardIcon}>
                  <Store size={26} color="#fff" />
                </View>
                <Text style={styles.registerButtonText}>{t('business')}</Text>
                <Text style={styles.registerSub}>{t('businessSub')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.footerContainer, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.contactIconsContainer}>
            <TouchableOpacity
              style={styles.contactIcon}
              onPress={() => Linking.openURL('https://wa.me/5493756441056')}
            >
              <MessageCircle size={26} color="#25D366" />
            </TouchableOpacity>
            <View style={styles.contactDivider} />
            <TouchableOpacity
              style={styles.contactIcon}
              onPress={() => Linking.openURL('mailto:info@al-toke.com')}
            >
              <Mail size={26} color="#EA4335" />
            </TouchableOpacity>
          </View>

          <View style={styles.legalLinks}>
            <TouchableOpacity onPress={() => router.push('/terminos-condiciones' as any)}>
              <Text style={styles.legalLinkText}>{t('terms')}</Text>
            </TouchableOpacity>
            <Text style={styles.legalSeparator}>•</Text>
            <TouchableOpacity onPress={() => router.push('/politica-privacidad' as any)}>
              <Text style={styles.legalLinkText}>{t('privacy')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <Modal
        visible={showLoginModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLoginModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('loginTitle')}</Text>
              <TouchableOpacity onPress={() => setShowLoginModal(false)}>
                <X size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.label}>{t('email')}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="tu@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.label}>{t('password')}</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeIcon}
                >
                  {showPassword ? (
                    <EyeOff size={20} color="#6b7280" />
                  ) : (
                    <Eye size={20} color="#6b7280" />
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.submitButton} onPress={handleLogin}>
                <Text style={styles.submitButtonText}>{t('enter')}</Text>
              </TouchableOpacity>

              {isBiometricEnabled && isBiometricAvailable && (
                <TouchableOpacity 
                  style={styles.biometricButton} 
                  onPress={handleBiometricLogin}
                >
                  <Fingerprint size={24} color="#1a2332" />
                  <Text style={styles.biometricButtonText}>
                    {t('biometricLogin')}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>{t('or')}</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialButtons}>
                <TouchableOpacity 
                  style={styles.socialButton}
                  onPress={handleGoogleLogin}
                >
                  <Image
                    source={{ uri: 'https://www.google.com/favicon.ico' }}
                    style={styles.socialIcon}
                  />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.socialButton}
                  onPress={handleAppleLogin}
                >
                  <Image
                    source={{ uri: 'https://www.apple.com/favicon.ico' }}
                    style={styles.socialIcon}
                  />
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
  },
  languageSelector: {
    position: 'absolute' as const,
    left: 16,
    zIndex: 10,
  },
  loginButton: {
    position: 'absolute' as const,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a2332',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 16,
    gap: 8,
    zIndex: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600' as const,
  },
  pin: {
    position: 'absolute' as const,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2f7be5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  dotRoute: {
    position: 'absolute' as const,
    left: '30%',
    top: '30%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  routeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#2f7be5',
    opacity: 0.6,
  },
  youDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#2f7be5',
    borderWidth: 3,
    borderColor: '#fff',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  bottomFade: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    bottom: 0,
    height: '48%',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoImage: {
    width: 190,
    height: 82,
    marginBottom: 8,
  },
  tagline: {
    fontSize: 26,
    color: '#1a2332',
    textAlign: 'center',
    fontWeight: '800' as const,
    lineHeight: 32,
    maxWidth: 300,
  },
  buttonsContainer: {
    flexDirection: 'row',
    gap: 14,
    width: '100%',
    maxWidth: 340,
    marginTop: 30,
  },
  cardWrapper: {
    flex: 1,
  },
  registerButton: {
    minHeight: 150,
    paddingVertical: 16,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 24,
    alignItems: 'center',
    gap: 8,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  comercioButton: {
    backgroundColor: '#1a2332',
  },
  registerButtonText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: 'bold' as const,
    textAlign: 'center',
  },
  registerSub: {
    color: 'rgba(255,255,255,0.95)',
    fontSize: 12,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 450,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold' as const,
    color: '#111',
  },
  modalBody: {
    padding: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600' as const,
    marginBottom: 8,
    color: '#374151',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: '#f9fafb',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: '#f9fafb',
  },
  passwordInput: {
    flex: 1,
    padding: 14,
    fontSize: 16,
  },
  eyeIcon: {
    padding: 14,
  },
  submitButton: {
    backgroundColor: '#1a2332',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold' as const,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e5e7eb',
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 14,
    color: '#6b7280',
  },
  socialButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 8,
  },
  socialButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  socialIcon: {
    width: 24,
    height: 24,
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: '#1a2332',
    padding: 14,
    borderRadius: 12,
    marginTop: 12,
    backgroundColor: '#f9fafb',
  },
  biometricButtonText: {
    color: '#1a2332',
    fontSize: 16,
    fontWeight: '600' as const,
  },
  footerContainer: {
    position: 'absolute' as const,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingTop: 8,
  },
  contactIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 32,
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  contactIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#d1d5db',
  },
  legalLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalLinkText: {
    fontSize: 13,
    color: '#6b7280',
    textDecorationLine: 'underline' as const,
  },
  legalSeparator: {
    fontSize: 13,
    color: '#6b7280',
    marginHorizontal: 4,
  },
});
