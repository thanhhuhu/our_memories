import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeIn } from '@/components/effects';
import { RefreshScrollView } from '@/components/refresh-scroll';
import { AuthorAvatar } from '@/components/author';
import { EntryCard } from '@/components/entry-card';
import { AppText, Card } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { useMemories, type Entry } from '@/data/store';
import { formatDate, formatDay, toISO, today } from '@/utils/date';

/** Both of you write a few lines every day — the other one can heart and reply. */
export default function DiaryScreen() {
  const { entries, people, me } = useMemories();
  const todayISO = toISO(today());
  const mineToday = entries.find((e) => e.userId === me && e.date === todayISO);
  const others = Object.values(people).filter((p) => p.id !== me);

  // Group by day, newest first.
  const days: { date: string; items: Entry[] }[] = [];
  for (const e of [...entries].sort((a, b) => b.date.localeCompare(a.date) || a.createdAt.localeCompare(b.createdAt))) {
    const last = days[days.length - 1];
    if (last?.date === e.date) last.items.push(e);
    else days.push({ date: e.date, items: [e] });
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <RefreshScrollView contentContainerStyle={styles.content}>
        <View style={{ gap: 2 }}>
          <AppText variant="titleLarge">Our diary</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {days.length} {days.length === 1 ? 'day' : 'days'} written together
          </AppText>
        </View>

        {/* Today */}
        <Card style={styles.today}>
          <View style={styles.todayHead}>
            <Ionicons name="sunny-outline" size={18} color={colors.accent} />
            <AppText variant="bodyBold">Today · {formatDate(todayISO)}</AppText>
          </View>
          {others.map((p) => {
            const wrote = entries.some((e) => e.userId === p.id && e.date === todayISO);
            return (
              <View key={p.id} style={styles.status}>
                <AuthorAvatar userId={p.id} size={22} />
                <AppText variant="caption" color={wrote ? colors.accent : colors.textSecondary}>
                  {wrote ? `${p.name} wrote today 💌` : `${p.name} hasn't written yet`}
                </AppText>
              </View>
            );
          })}
          <Pressable
            onPress={() =>
              mineToday
                ? router.push({ pathname: '/diary-edit', params: { id: mineToday.id } })
                : router.push({ pathname: '/diary-edit', params: { date: todayISO } })
            }
            style={({ pressed }) => [styles.write, pressed && { opacity: 0.85 }]}
            accessibilityRole="button">
            <Ionicons name={mineToday ? 'create-outline' : 'pencil'} size={18} color={colors.onAccent} />
            <AppText variant="bodyBold" color={colors.onAccent}>
              {mineToday ? 'Edit my diary for today' : "Write today's diary"}
            </AppText>
          </Pressable>
          <Pressable onPress={() => router.push('/diary-edit')} hitSlop={6} style={{ alignSelf: 'center' }}>
            <AppText variant="caption" color={colors.accent}>
              Write for another day
            </AppText>
          </Pressable>
        </Card>

        {days.length === 0 && (
          <AppText color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 12 }}>
            No diary yet. A few lines a day is enough — what made you smile today?
          </AppText>
        )}

        {days.map((d) => (
          <View key={d.date} style={{ gap: 10 }}>
            <AppText variant="caption" color={colors.textSecondary} style={styles.dayLabel}>
              {formatDay(d.date).toUpperCase()}
            </AppText>
            {d.items.map((e, i) => (
              <FadeIn key={e.id} index={i}>
                <EntryCard entry={e} />
              </FadeIn>
            ))}
          </View>
        ))}
      </RefreshScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.tabBarSpace, gap: 18 },
  today: { padding: 16, gap: 10 },
  todayHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  write: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accent,
    marginTop: 4,
  },
  dayLabel: { letterSpacing: 0.5 },
});
