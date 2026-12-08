import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CouplePhotos } from '@/components/author';
import { celebrate, FloatingHearts, haptic, Heartbeat } from '@/components/effects';
import { AppText } from '@/components/ui';
import { couple } from '@/config';
import { colors, fonts, shadow } from '@/constants/theme';
import { breakdown, daysBetween, formatDate, formatNumber, nextAnniversary, parseISO, toISO, today } from '@/utils/date';

const CELEBRATED_KEY = 'om.celebrated';

/** The next round number of days worth a party: every 100 days. */
export function nextMilestone(days: number) {
  const target = (Math.floor(days / 100) + 1) * 100;
  return { target, daysLeft: target - days };
}

/** Why today is special, or null. */
export function todaysOccasion(days: number, startISO: string, now: Date = today()): string | null {
  const ann = nextAnniversary(startISO, now);
  if (ann.daysLeft === 0 && ann.years > 0) return `Happy ${ann.years} year anniversary!`;
  if (days > 0 && days % 1000 === 0) return `${formatNumber(days)} days together!`;
  if (days > 0 && days % 100 === 0) return `${formatNumber(days)} days together!`;
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Big "together for" card: days, then hours : minutes : seconds ticking live, with a beating heart. */
export function LoveCounter() {
  const [now, setNow] = useState(() => new Date());
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const start = parseISO(couple.startDate);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = daysBetween(start, midnight);
  const { years, months, days: d } = breakdown(couple.startDate, midnight);
  const secs = Math.floor((now.getTime() - midnight.getTime()) / 1000);
  const occasion = todaysOccasion(days, couple.startDate, midnight);
  const next = nextMilestone(days);

  // Confetti once a day on special days.
  useEffect(() => {
    if (!occasion) return;
    const key = toISO(midnight);
    AsyncStorage.getItem(CELEBRATED_KEY)
      .then((last) => {
        if (last === key) return;
        AsyncStorage.setItem(CELEBRATED_KEY, key).catch(() => {});
        setTimeout(celebrate, 600);
      })
      .catch(() => {});
  }, [occasion]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = () => {
    haptic('light');
    setBurst((b) => b + 1);
    if (occasion) celebrate();
  };

  return (
    <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel={`Together for ${days} days`}>
      {({ pressed }) => (
        <LinearGradient
          colors={[colors.heroStart, colors.accent]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, pressed && { transform: [{ scale: 0.985 }] }]}>
          <Ionicons name="heart" size={150} color="rgba(255,255,255,0.14)" style={styles.heroDeco} />
          <View style={styles.row}>
            <CouplePhotos size={32} />
            <AppText variant="bodyBold" color={colors.onAccent}>
              Together for
            </AppText>
            <View style={{ flex: 1 }} />
            <View>
              <Heartbeat size={22} />
              <FloatingHearts burst={burst} color="#FFFFFF" />
            </View>
          </View>
          <View style={[styles.row, { alignItems: 'baseline', gap: 8 }]}>
            <AppText variant="hero" color={colors.onAccent}>
              {formatNumber(days)}
            </AppText>
            <AppText variant="titleSerif" color={colors.onAccent}>
              days
            </AppText>
          </View>

          <View style={styles.clock}>
            <Unit value={String(years)} label="yrs" />
            <Unit value={String(months)} label="mos" />
            <Unit value={String(d)} label="days" />
            <Unit value={pad(Math.floor(secs / 3600))} label="hrs" />
            <Unit value={pad(Math.floor(secs / 60) % 60)} label="min" />
            <Unit value={pad(secs % 60)} label="sec" />
          </View>

          <AppText variant="caption" color={colors.onAccent} style={{ opacity: 0.92 }}>
            {occasion ? `🎉 ${occasion} Tap to celebrate` : `Since ${formatDate(couple.startDate)} · ${formatNumber(next.target)} days in ${next.daysLeft} ${next.daysLeft === 1 ? 'day' : 'days'} ✨`}
          </AppText>
        </LinearGradient>
      )}
    </Pressable>
  );
}

function Unit({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.unit}>
      <AppText style={styles.unitValue} color={colors.onAccent}>
        {value}
      </AppText>
      <AppText variant="label" color={colors.onAccent} style={{ opacity: 0.85 }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 28, padding: 24, gap: 8, overflow: 'hidden', ...shadow },
  heroDeco: { position: 'absolute', right: -10, top: -14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clock: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  unit: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  unitValue: { fontFamily: fonts.semiBold, fontSize: 18, lineHeight: 22, fontVariant: ['tabular-nums'] },
});
