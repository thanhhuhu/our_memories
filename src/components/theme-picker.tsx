import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/components/effects';
import { AppText, Card, Chip } from '@/components/ui';
import { accents, colors, themePrefs, type AccentName, type ThemeMode } from '@/constants/theme';
import { applyTheme, canChooseTheme } from '@/lib/theme-prefs';

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: 'Auto' },
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
];

/** Light / dark / follow the phone, plus the app's main colour. */
export function ThemePicker() {
  if (!canChooseTheme) {
    return (
      <Card style={styles.card}>
        <AppText variant="bodyBold">Appearance</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          The app follows your phone&apos;s light / dark setting.
        </AppText>
      </Card>
    );
  }

  const pick = (mode: ThemeMode, accent: AccentName) => {
    haptic('light');
    applyTheme({ mode, accent });
  };

  return (
    <Card style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="color-palette-outline" size={20} color={colors.accent} />
        <AppText variant="bodyBold">Appearance</AppText>
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        Auto follows your phone&apos;s dark mode. Changing it reloads the app.
      </AppText>
      <View style={styles.row}>
        {MODES.map((m) => (
          <Chip key={m.mode} label={m.label} active={themePrefs.mode === m.mode} onPress={() => pick(m.mode, themePrefs.accent)} />
        ))}
      </View>
      <View style={styles.row}>
        {(Object.keys(accents) as AccentName[]).map((name) => {
          const a = accents[name];
          const active = themePrefs.accent === name;
          return (
            <Pressable
              key={name}
              onPress={() => pick(themePrefs.mode, name)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={a.label}
              style={styles.swatchWrap}>
              <View style={[styles.swatch, { backgroundColor: a.accent, borderColor: active ? colors.text : 'transparent' }]}>
                {active && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
              </View>
              <AppText variant="label" color={active ? colors.text : colors.textSecondary}>
                {a.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatchWrap: { alignItems: 'center', gap: 4 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
});
