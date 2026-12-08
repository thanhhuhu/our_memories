import Ionicons from '@expo/vector-icons/Ionicons';
import { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro';
import { PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ConfettiHost, FadeIn } from '@/components/effects';
import { LoginScreen, NewPasswordScreen } from '@/components/login';
import { colors, withAlpha } from '@/constants/theme';
import { SnapsProvider } from '@/data/snaps';
import { MemoriesProvider, useMemories } from '@/data/store';
import { watchSystemTheme } from '@/lib/theme-prefs';

SplashScreen.preventAutoHideAsync();

// On web a 'modal' opened from a tab can sit under the floating tab bar, so use a normal full-screen card there.
const MODAL = Platform.OS === 'web' ? 'card' : 'modal';

// Web: install the service worker (production builds only) for instant start and offline viewing.
if (Platform.OS === 'web' && !__DEV__ && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const register = () =>
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // Hand over the app files this page already downloaded so the next start works offline.
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) && /\/(_expo|assets)\//.test(u));
        reg.active?.postMessage({ type: 'precache', urls });
      })
      .catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // Load the icon font up front: otherwise every <Ionicons> starts its own download,
    // and on a slow dev server that throws an uncaught "timed out" error.
    ...Ionicons.font,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  useEffect(() => watchSystemTheme(), []);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <MemoriesProvider>
    <SnapsProvider>
      <StatusBar style={colors.scheme === 'dark' ? 'light' : 'dark'} />
      {/* On a wide (desktop) browser the app sits in a phone-width column. */}
      <View style={styles.page}>
        <View style={styles.app}>
          <Gate />
          <ConfettiHost />
        </View>
      </View>
    </SnapsProvider>
    </MemoriesProvider>
    </GestureHandlerRootView>
  );
}

function Gate() {
  const { status, recovering } = useMemories();
  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (status === 'signedOut') return <LoginScreen />;
  if (recovering) return <NewPasswordScreen />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} screenLayout={screenLayout}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chapter/[id]" />
      <Stack.Screen name="memory/[id]" />
      <Stack.Screen name="new-memory" options={{ presentation: MODAL }} />
      <Stack.Screen name="new-chapter" options={{ presentation: MODAL }} />
      <Stack.Screen name="diary-edit" options={{ presentation: MODAL }} />
      <Stack.Screen name="diary/[id]" />
      <Stack.Screen name="wish/[id]" />
      <Stack.Screen name="search" options={{ animation: 'fade' }} />
      <Stack.Screen name="snap" options={{ presentation: MODAL }} />
      <Stack.Screen name="snaps" />
      <Stack.Screen name="viewer/[id]" options={{ presentation: Platform.OS === 'web' ? 'card' : 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}

// Web has no native screen transitions, so new screens fade and slide in instead.
const screenLayout =
  Platform.OS === 'web'
    ? ({ children }: { children: ReactNode }) => (
        <FadeIn distance={24} style={{ flex: 1 }}>
          {children}
        </FadeIn>
      )
    : undefined;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Platform.OS === 'web' ? colors.page : colors.bg, alignItems: 'center' },
  app: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 480 : undefined,
    backgroundColor: colors.bg,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? { boxShadow: `0px 0px 40px ${colors.scheme === 'dark' ? 'rgba(0, 0, 0, 0.5)' : withAlpha(colors.accent, 0.15)}` } : null),
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
