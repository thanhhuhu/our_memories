import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageStyle } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { couple } from '@/config';
import { colors, fonts, shadow, tones, type Tone } from '@/constants/theme';
import { cachedPhotoUrl, getPhotoUrl, type PhotoSize } from '@/lib/photo-urls';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------- Text ----------
const textVariants = StyleSheet.create({
  hero: { fontFamily: fonts.serifBold, fontSize: 44, lineHeight: 50 },
  titleLarge: { fontFamily: fonts.serifBold, fontSize: 28, lineHeight: 34 },
  titleSerif: { fontFamily: fonts.serifSemiBold, fontSize: 20, lineHeight: 26 },
  titleMedium: { fontFamily: fonts.semiBold, fontSize: 18, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.semiBold, fontSize: 15, lineHeight: 21 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.semiBold, fontSize: 11, lineHeight: 14 },
});

type AppTextProps = TextProps & {
  variant?: keyof typeof textVariants;
  color?: string;
  style?: StyleProp<TextStyle>;
};

export function AppText({ variant = 'body', color = colors.text, style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[textVariants[variant], { color }, style]} />;
}

// ---------- Photo placeholder ----------
type PhotoProps = { tone: Tone; style?: StyleProp<ViewStyle>; radius?: number; iconSize?: number };

/** Gradient stand-in for a photo. Replace with <Image source={{ uri }} /> from expo-image later. */
export function Photo({ tone, style, radius = 16, iconSize = 28 }: PhotoProps) {
  return (
    <LinearGradient
      colors={tones[tone]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.photo, { borderRadius: radius }, style]}>
      <Ionicons name="image-outline" size={iconSize} color="rgba(255,255,255,0.75)" />
    </LinearGradient>
  );
}

/**
 * A real photo (storage path or URI) with the gradient placeholder while loading / when missing.
 * `size="thumb"` (default) loads the 400px version — use `size="full"` for big/full-screen images.
 */
export function MemoryPhoto({
  path,
  fit = 'cover',
  size = 'thumb',
  ...props
}: PhotoProps & { path?: string; fit?: 'cover' | 'contain'; size?: PhotoSize }) {
  // Start from an already-known link so cached photos appear on the first frame.
  const [url, setUrl] = useState<string | null | undefined>(() => (path ? cachedPhotoUrl(path, size) : null));

  useEffect(() => {
    let alive = true;
    if (!path) {
      setUrl(null);
      return;
    }
    const known = cachedPhotoUrl(path, size);
    setUrl(known);
    if (known === undefined) getPhotoUrl(path, size).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [path, size]);

  if (!path || !url) return <Photo {...props} />;
  return (
    <Image
      source={{ uri: url }}
      contentFit={fit}
      transition={150}
      cachePolicy="memory-disk"
      recyclingKey={`${path}:${size}`}
      style={[{ borderRadius: props.radius ?? 16, overflow: 'hidden', backgroundColor: colors.soft }, props.style as StyleProp<ImageStyle>]}
    />
  );
}

// ---------- Avatars ----------
export function Avatar({ letter, tone, size = 56 }: { letter: string; tone: Tone; size?: number }) {
  return (
    <LinearGradient
      colors={tones[tone]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, size / 18) },
      ]}>
      <AppText variant="titleSerif" color={colors.onAccent} style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}>
        {letter}
      </AppText>
    </LinearGradient>
  );
}

export function CoupleAvatars({ size = 56 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <Avatar letter={couple.initials[0]} tone="sky" size={size} />
      <View style={{ marginLeft: -size * 0.3 }}>
        <Avatar letter={couple.initials[1]} tone="rose" size={size} />
      </View>
    </View>
  );
}

// ---------- Buttons ----------
type IconButtonProps = {
  icon: IconName;
  onPress?: () => void;
  size?: number;
  color?: string;
  background?: string;
  elevated?: boolean;
  accessibilityLabel?: string;
};

export function IconButton({
  icon,
  onPress,
  size = 44,
  color = colors.text,
  background = colors.surface,
  elevated,
  accessibilityLabel,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? icon}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
        elevated && shadow,
        pressed && { opacity: 0.7 },
      ]}>
      <Ionicons name={icon} size={size * 0.5} color={color} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: primary ? colors.accent : colors.soft },
        primary && shadow,
        (pressed || disabled) && { opacity: disabled ? 0.5 : 0.85 },
      ]}>
      <AppText variant="bodyBold" color={primary ? colors.onAccent : colors.accent}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active
          ? { backgroundColor: colors.accent, borderColor: colors.accent }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <AppText variant="caption" color={active ? colors.onAccent : colors.textSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function MetaChip({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.metaChip}>
      <Ionicons name={icon} size={14} color={colors.accent} />
      <AppText variant="caption" color={colors.accent}>
        {label}
      </AppText>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="titleMedium">{title}</AppText>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <AppText variant="caption" color={colors.accent}>
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatar: { alignItems: 'center', justifyContent: 'center', borderColor: colors.surface },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  button: {
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
  card: { backgroundColor: colors.surface, borderRadius: 20, ...shadow },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
