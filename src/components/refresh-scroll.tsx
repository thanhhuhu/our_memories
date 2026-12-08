import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useMemories } from '@/data/store';

import { haptic } from './effects';

const PULL = 70; // px to pull before letting go refreshes

type Props = ComponentProps<typeof ScrollView>;

/**
 * A ScrollView you can pull down to reload everything from the server.
 * iOS/Android use the built-in RefreshControl; on web (where that does nothing) a little heart follows your finger.
 */
export function RefreshScrollView(props: Props) {
  const { refresh, mode } = useMemories();
  const [refreshing, setRefreshing] = useState(false);

  const run = async () => {
    if (refreshing) return;
    setRefreshing(true);
    haptic('light');
    try {
      await Promise.all([refresh(), new Promise((r) => setTimeout(r, 600))]);
    } finally {
      setRefreshing(false);
    }
  };

  if (mode !== 'cloud') return <ScrollView {...props} />;
  if (Platform.OS !== 'web') {
    return (
      <ScrollView
        {...props}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={run} tintColor={colors.accent} colors={[colors.accent]} />}
      />
    );
  }
  return <WebPullScroll {...props} refreshing={refreshing} onRefresh={run} />;
}

function WebPullScroll({ refreshing, onRefresh, onScroll, ...props }: Props & { refreshing: boolean; onRefresh: () => Promise<void> }) {
  const top = useRef(0);
  const start = useRef<number | null>(null);
  const armed = useRef(false);
  const pull = useState(() => new Animated.Value(0))[0];
  const spin = useState(() => new Animated.Value(0))[0];
  const spinLoop = useRef<Animated.CompositeAnimation | null>(null);

  const settle = (to: number) => Animated.spring(pull, { toValue: to, useNativeDriver: false, bounciness: 6 }).start();

  const startSpin = () => {
    spin.setValue(0);
    spinLoop.current = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: false }));
    spinLoop.current.start();
  };

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.indicator,
          {
            opacity: pull.interpolate({ inputRange: [0, 20, PULL], outputRange: [0, 0.4, 1], extrapolate: 'clamp' }),
            transform: [
              { translateY: pull.interpolate({ inputRange: [0, PULL * 2], outputRange: [-30, PULL * 0.9], extrapolate: 'clamp' }) },
              { rotate: refreshing ? spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) : pull.interpolate({ inputRange: [0, PULL], outputRange: ['-90deg', '0deg'], extrapolate: 'clamp' }) },
            ],
          },
        ]}>
        <View style={styles.bubble}>
          <Ionicons name={refreshing ? 'sync' : 'heart'} size={18} color={colors.accent} />
        </View>
      </Animated.View>
      <ScrollView
        {...props}
        // Stop the browser's own pull-to-refresh / bounce from fighting ours.
        style={[props.style, { overscrollBehaviorY: 'contain' } as object]}
        scrollEventThrottle={16}
        onScroll={(e) => {
          top.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
        onTouchStart={(e) => {
          start.current = top.current <= 0 && !refreshing ? e.nativeEvent.pageY : null;
          armed.current = false;
        }}
        onTouchMove={(e) => {
          if (start.current === null) return;
          const d = e.nativeEvent.pageY - start.current;
          if (d <= 0 || top.current > 0) return pull.setValue(0);
          const eased = Math.min(PULL * 2, d * 0.55);
          pull.setValue(eased);
          if (!armed.current && eased >= PULL) {
            armed.current = true;
            haptic('light');
          }
        }}
        onTouchEnd={() => {
          if (start.current === null) return;
          start.current = null;
          if (armed.current) {
            armed.current = false;
            settle(PULL);
            startSpin();
            onRefresh().finally(() => {
              setTimeout(() => {
                spinLoop.current?.stop();
                settle(0);
              }, 700);
            });
          } else settle(0);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  indicator: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  bubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(0,0,0,0.15)',
  },
});
