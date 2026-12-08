import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/theme';

const native = Platform.OS !== 'web';

// ---------- Haptics ----------
/** A small vibration. On web it uses the Vibration API (Android browsers; iPhones ignore it). */
export function haptic(kind: 'light' | 'medium' | 'success' = 'light') {
  const run =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}

// ---------- Floating hearts ----------
type Floater = { id: number; x: number; size: number; delay: number; drift: number; icon: 'heart' | 'sparkles' };

/**
 * Little hearts that float up and fade. Put it inside a `position: relative` parent and bump `burst`
 * (any changing number) to send a new wave.
 */
export function FloatingHearts({ burst, color = colors.accent }: { burst: number; color?: string }) {
  const [items, setItems] = useState<Floater[]>([]);
  const next = useRef(0);

  useEffect(() => {
    if (!burst) return;
    const wave: Floater[] = Array.from({ length: 7 }, (_, i) => ({
      id: next.current++,
      x: (Math.random() - 0.5) * 40,
      size: 12 + Math.random() * 12,
      delay: i * 55,
      drift: (Math.random() - 0.5) * 50,
      icon: i % 4 === 3 ? 'sparkles' : 'heart',
    }));
    setItems((prev) => [...prev, ...wave]);
    const ids = new Set(wave.map((w) => w.id));
    const t = setTimeout(() => setItems((prev) => prev.filter((p) => !ids.has(p.id))), 1500);
    return () => clearTimeout(t);
  }, [burst]);

  return (
    <View pointerEvents="none" style={styles.floatLayer}>
      {items.map((it) => (
        <FloatingHeart key={it.id} item={it} color={color} />
      ))}
    </View>
  );
}

function FloatingHeart({ item, color }: { item: Floater; color: string }) {
  const p = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(p, {
      toValue: 1,
      duration: 1100,
      delay: item.delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: native,
    }).start();
  }, [p, item.delay]);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: item.x,
        opacity: p.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.9, 0] }),
        transform: [
          { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -110] }) },
          { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, item.drift] }) },
          { scale: p.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.15, 0.9] }) },
        ],
      }}>
      <Ionicons name={item.icon} size={item.size} color={color} />
    </Animated.View>
  );
}

// ---------- Confetti ----------
type Listener = () => void;
const listeners = new Set<Listener>();

/** Showers the screen with confetti (needs <ConfettiHost /> mounted once near the root). */
export function celebrate() {
  haptic('success');
  listeners.forEach((l) => l());
}

const CONFETTI_COLORS = ['#F7A8B8', '#FFD166', '#7BDFF2', '#B8F2C9', '#C3B1E8', '#FF8FA3', '#FFFFFF'];
type Piece = { id: number; x: number; w: number; h: number; color: string; delay: number; spin: number; sway: number; round: boolean; heart: boolean };

export function ConfettiHost() {
  const [waves, setWaves] = useState<{ id: number; pieces: Piece[] }[]>([]);
  const { width } = useWindowDimensions();
  const counter = useRef(0);
  const appWidth = Math.min(width, Platform.OS === 'web' ? 480 : width);

  useEffect(() => {
    const fire = () => {
      const id = counter.current++;
      const palette = [...CONFETTI_COLORS, colors.accent, colors.primary];
      const pieces: Piece[] = Array.from({ length: 70 }, (_, i) => ({
        id: i,
        x: Math.random() * appWidth,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        color: palette[i % palette.length],
        delay: Math.random() * 500,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
        sway: (Math.random() - 0.5) * 120,
        round: Math.random() < 0.25,
        heart: Math.random() < 0.15,
      }));
      setWaves((prev) => [...prev, { id, pieces }]);
      setTimeout(() => setWaves((prev) => prev.filter((w) => w.id !== id)), 3600);
    };
    listeners.add(fire);
    return () => {
      listeners.delete(fire);
    };
  }, [appWidth]);

  if (waves.length === 0) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {waves.flatMap((w) => w.pieces.map((p) => <ConfettiPiece key={`${w.id}-${p.id}`} piece={p} />))}
    </View>
  );
}

function ConfettiPiece({ piece }: { piece: Piece }) {
  const p = useState(() => new Animated.Value(0))[0];
  const { height } = useWindowDimensions();
  useEffect(() => {
    Animated.timing(p, {
      toValue: 1,
      duration: 2600 + Math.random() * 600,
      delay: piece.delay,
      easing: Easing.in(Easing.quad),
      useNativeDriver: native,
    }).start();
  }, [p, piece.delay]);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: -30,
        left: piece.x,
        opacity: p.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, height + 60] }) },
          { translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, piece.sway, piece.sway * 0.3] }) },
          { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] }) },
        ],
      }}>
      {piece.heart ? (
        <Ionicons name="heart" size={piece.h + 4} color={piece.color} />
      ) : (
        <View style={{ width: piece.w, height: piece.round ? piece.w : piece.h, borderRadius: piece.round ? piece.w : 2, backgroundColor: piece.color }} />
      )}
    </Animated.View>
  );
}

// ---------- Heartbeat ----------
/** A heart that gently beats (lub-dub), forever. */
export function Heartbeat({ size = 18, color = colors.onAccent }: { size?: number; color?: string }) {
  const s = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const beat = (to: number, ms: number) => Animated.timing(s, { toValue: to, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([beat(1.25, 140), beat(1, 140), beat(1.18, 130), beat(1, 260), Animated.delay(330)]));
    loop.start();
    return () => loop.stop();
  }, [s]);
  return (
    <Animated.View style={{ transform: [{ scale: s }] }}>
      <Ionicons name="heart" size={size} color={color} />
    </Animated.View>
  );
}

// ---------- Fade in ----------
/** Fades + slides its children in when they first appear. `index` staggers items in a list. */
export function FadeIn({ children, index = 0, style, distance = 14 }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const p = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(p, {
      toValue: 1,
      duration: 380,
      delay: Math.min(index, 8) * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    }).start();
  }, [p, index]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: p,
          transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatLayer: { position: 'absolute', left: '50%', top: 0, width: 0, height: 0, overflow: 'visible', zIndex: 10 },
});
