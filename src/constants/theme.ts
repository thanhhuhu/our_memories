// Design tokens — mirrors the "Colors" variables and text styles in the Figma file.
//
// The colours below depend on the theme the person picked (light / dark / follow the phone, plus an accent colour).
// Styles across the app read `colors` once when their file loads, so changing the theme saves the choice and
// restarts the app (see `applyTheme` in src/lib/theme-prefs.ts). On web the choice is read synchronously from
// localStorage before anything renders; on iOS/Android the app follows the phone's light/dark setting.

import { Appearance, Platform } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentName = 'rose' | 'lavender' | 'ocean' | 'sage' | 'sunset';
export type ThemePrefs = { mode: ThemeMode; accent: AccentName };

export const THEME_KEY = 'om.theme.v1';
export const DEFAULT_THEME: ThemePrefs = { mode: 'system', accent: 'rose' };

type Accent = {
  label: string;
  primary: string;
  accent: string;
  soft: string;
  border: string;
  bg: string;
  page: string;
  heroStart: string;
};

/** Accent palettes for the light theme. Dark versions are derived from these. */
export const accents: Record<AccentName, Accent> = {
  rose: { label: 'Rose', primary: '#E8A0A8', accent: '#C96B7A', soft: '#FBE9E7', border: '#F0DCD8', bg: '#FFF8F5', page: '#F6E1DF', heroStart: '#EBA6AE' },
  lavender: { label: 'Lavender', primary: '#C3B1E8', accent: '#8E6CC9', soft: '#EFE8FA', border: '#E2D8F2', bg: '#FBF8FF', page: '#E9E1F6', heroStart: '#B9A2E6' },
  ocean: { label: 'Ocean', primary: '#9CC4E8', accent: '#4F86C0', soft: '#E5F0FA', border: '#D6E4F2', bg: '#F7FAFD', page: '#DDE9F5', heroStart: '#8DB8E6' },
  sage: { label: 'Sage', primary: '#A8D0B2', accent: '#5E9A72', soft: '#E6F3E9', border: '#D5E8DA', bg: '#F7FBF8', page: '#DCEDE1', heroStart: '#93C7A3' },
  sunset: { label: 'Sunset', primary: '#F5B48F', accent: '#E0784F', soft: '#FDEDE3', border: '#F4DCCD', bg: '#FFF9F5', page: '#F8E3D6', heroStart: '#F3A57F' },
};

// ---------- colour helpers ----------
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Mixes `b` into `a` by `t` (0 = a, 1 = b). */
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [hex(a), hex(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
export const withAlpha = (h: string, a: number) => {
  const [r, g, b] = hex(h);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

// ---------- read the saved choice ----------
function readPrefs(): ThemePrefs {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      const saved = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null') as Partial<ThemePrefs> | null;
      if (saved) {
        return {
          mode: saved.mode === 'light' || saved.mode === 'dark' ? saved.mode : 'system',
          accent: saved.accent && saved.accent in accents ? saved.accent : DEFAULT_THEME.accent,
        };
      }
    } catch {
      // ignore broken storage
    }
  }
  return DEFAULT_THEME;
}

function systemIsDark() {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  }
  return Appearance.getColorScheme() === 'dark';
}

export const themePrefs: ThemePrefs = readPrefs();
export const isDark = themePrefs.mode === 'dark' || (themePrefs.mode === 'system' && systemIsDark());

function build(name: AccentName, dark: boolean) {
  const a = accents[name];
  if (!dark) {
    return {
      bg: a.bg,
      surface: '#FFFFFF',
      soft: a.soft,
      primary: a.primary,
      accent: a.accent,
      text: '#3D2C2E',
      textSecondary: '#8C7B78',
      onAccent: '#FFFFFF',
      border: a.border,
      page: a.page,
      heroStart: a.heroStart,
      /** Round buttons sitting on top of photos. */
      overlayButton: 'rgba(255,255,255,0.85)',
      scheme: 'light' as 'light' | 'dark',
    };
  }
  return {
    bg: mix('#141113', a.accent, 0.06),
    surface: mix('#1F1B1D', a.accent, 0.08),
    soft: mix('#1F1B1D', a.accent, 0.24),
    primary: mix(a.primary, '#000000', 0.25),
    accent: mix(a.accent, '#FFFFFF', 0.12),
    text: '#F4ECEE',
    textSecondary: '#A99D9F',
    onAccent: '#FFFFFF',
    border: mix('#2B2528', a.accent, 0.14),
    page: mix('#0B090A', a.accent, 0.05),
    heroStart: mix(a.heroStart, '#000000', 0.18),
    overlayButton: 'rgba(31,27,29,0.82)',
    scheme: 'dark' as 'light' | 'dark',
  };
}

export const colors = build(themePrefs.accent, isDark);

export type Tone = 'rose' | 'peach' | 'lavender' | 'sky' | 'sage' | 'sunset';

/** Gradient placeholders used until real photos are added. */
export const tones: Record<Tone, readonly [string, string]> = {
  rose: ['#F8C8CD', '#E8A0A8'],
  peach: ['#FFDCC8', '#F2A58E'],
  lavender: ['#E6D9F7', '#B7A3E0'],
  sky: ['#D3E7F8', '#93B8E3'],
  sage: ['#DCEEDF', '#9FCAAD'],
  sunset: ['#FFD0B0', '#C96B7A'],
};

export const fonts = {
  serifBold: 'PlayfairDisplay_700Bold',
  serifSemiBold: 'PlayfairDisplay_600SemiBold',
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semiBold: 'BeVietnamPro_600SemiBold',
} as const;

export const shadow = {
  boxShadow: isDark ? '0px 8px 24px rgba(0, 0, 0, 0.35)' : `0px 8px 24px ${withAlpha(accents[themePrefs.accent].accent, 0.12)}`,
} as const;

export const spacing = {
  screen: 24,
  tabBarSpace: 120, // bottom padding so content clears the floating tab bar
} as const;

// Web: paint the page behind the app in the theme colour straight away (no pink flash in dark mode).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.style.background = colors.page;
  document.documentElement.style.colorScheme = colors.scheme;
  if (document.body) document.body.style.background = colors.page;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.page);
}
