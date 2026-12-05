import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, shadow, spacing } from '@/constants/theme';
import { useMemories, type Memory } from '@/data/store';
import { daysBetween, formatDate, parseISO, toISO, today } from '@/utils/date';

import { AppText, MemoryPhoto, SectionHeader } from './ui';

/** Same day & month in earlier years, newest first. */
export function memoriesOnThisDay(memories: Memory[], now: Date = today()): Memory[] {
  const md = toISO(now).slice(5); // "MM-DD"
  const year = now.getFullYear();
  return memories
    .filter((m) => m.date.slice(5) === md && Number(m.date.slice(0, 4)) < year)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** A different older memory each day (stable for the whole day). */
function memoryOfTheDay(memories: Memory[], now: Date): Memory | undefined {
  const older = memories.filter((m) => daysBetween(parseISO(m.date), now) >= 30);
  if (older.length === 0) return undefined;
  const seed = Number(toISO(now).replace(/-/g, ''));
  return [...older].sort((a, b) => a.id.localeCompare(b.id))[seed % older.length];
}

function yearsAgo(m: Memory, now: Date) {
  const n = now.getFullYear() - Number(m.date.slice(0, 4));
  return n === 1 ? '1 year ago' : `${n} years ago`;
}

/** Home section: "On this day" — or, if nothing happened on this date, a memory from the archive. */
export function OnThisDay() {
  const { memories } = useMemories();
  const now = today();
  const onThisDay = memoriesOnThisDay(memories, now);
  const fallback = onThisDay.length === 0 ? memoryOfTheDay(memories, now) : undefined;

  if (onThisDay.length === 0 && !fallback) return null;

  const open = (m: Memory) => router.push({ pathname: '/memory/[id]', params: { id: m.id } });

  if (fallback) {
    return (
      <View style={{ gap: 12 }}>
        <SectionHeader title="From our archive" />
        <Card memory={fallback} label={`${formatDate(fallback.date)} · ${daysBetween(parseISO(fallback.date), now)} days ago`} onPress={() => open(fallback)} />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.titleRow}>
        <Ionicons name="sparkles" size={18} color={colors.accent} />
        <AppText variant="titleMedium">On this day</AppText>
      </View>
      {onThisDay.length === 1 ? (
        <Card memory={onThisDay[0]} label={`${yearsAgo(onThisDay[0], now)} · ${formatDate(onThisDay[0].date)}`} onPress={() => open(onThisDay[0])} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row}>
          {onThisDay.map((m) => (
            <View key={m.id} style={{ width: 280 }}>
              <Card memory={m} label={`${yearsAgo(m, now)} · ${formatDate(m.date)}`} onPress={() => open(m)} />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Card({ memory, label, onPress }: { memory: Memory; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
      <MemoryPhoto path={memory.photos[0]} size="full" tone={memory.tone} radius={0} iconSize={32} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={['rgba(61,44,46,0)', 'rgba(61,44,46,0.65)']}
        locations={[0.35, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.caption}>
        <AppText variant="label" color="rgba(255,255,255,0.9)">
          {label.toUpperCase()}
        </AppText>
        <AppText variant="titleSerif" color={colors.onAccent} numberOfLines={2}>
          {memory.title}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bleed: { marginHorizontal: -spacing.screen },
  row: { paddingHorizontal: spacing.screen, gap: 14 },
  card: { height: 190, borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', ...shadow },
  caption: { padding: 18, gap: 4 },
});
