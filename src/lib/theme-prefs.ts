import { reloadAppAsync } from 'expo';
import { Appearance, Platform } from 'react-native';

import { THEME_KEY, isDark, themePrefs, type ThemePrefs } from '@/constants/theme';

/** Theme switching is web-only for now: there the choice is read synchronously before the first render. */
export const canChooseTheme = Platform.OS === 'web';

/** Saves the new theme and restarts the app so every screen picks up the new colours. */
export function applyTheme(next: ThemePrefs) {
  if (next.mode === themePrefs.mode && next.accent === themePrefs.accent) return;
  if (Platform.OS === 'web') {
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(next));
    } catch {
      // storage full / private mode: nothing we can do
    }
    window.location.reload();
  }
}

/** When following the phone's setting, restart once the phone switches between light and dark. */
export function watchSystemTheme() {
  if (themePrefs.mode !== 'system') return () => {};
  if (Platform.OS === 'web') {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined;
    if (!mq) return () => {};
    const onChange = () => {
      if (mq.matches !== isDark) window.location.reload();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }
  const sub = Appearance.addChangeListener(({ colorScheme }) => {
    if ((colorScheme === 'dark') !== isDark) reloadAppAsync().catch(() => {});
  });
  return () => sub.remove();
}
