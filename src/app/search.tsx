import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { noteSummary } from '@/lib/gifs';
import { DateField } from '@/components/date-field';
import { EntryCard } from '@/components/entry-card';
import { MemoryRow } from '@/components/timeline';
import { AppText, Chip, IconButton } from '@/components/ui';
import { colors, fonts, shadow, spacing } from '@/constants/theme';
import { useMemories, type BucketItem, type Entry, type Memory } from '@/data/store';
import { formatDate, formatDay, isValidISO, parseISO, toISO, today } from '@/utils/date';

type Scope = 'all' | 'memories' | 'diary' | 'wishes';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Đà Lạt" and "da lat" should match. */
const norm = (s?: string) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

/** Search across memories, diary and wishes — or see one date across all the years. */
export default function SearchScreen() {
  const { memories, entries, bucket, chapters, comments, todos } = useMemories();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [day, setDay] = useState(toISO(today()));

  const q = norm(query.trim());
  const words = q.split(/\s+/).filter(Boolean);
  const matches = (...fields: (string | undefined)[]) => {
    const hay = norm(fields.join(' '));
    return words.every((w) => hay.includes(w));
  };

  const results = useMemo(() => {
    if (!words.length) return { memories: [] as Memory[], entries: [] as Entry[], wishes: [] as BucketItem[] };
    const notesFor = (kind: string, id: string) =>
      comments.filter((c) => c.kind === kind && c.targetId === id).map((c) => noteSummary(c.body)).join(' ');
    return {
      memories: memories
        .filter((m) =>
          matches(
            m.title,
            m.location,
            m.story,
            m.song,
            m.date,
            formatDate(m.date),
            chapters.find((c) => c.id === m.chapterId)?.title,
            notesFor('memory', m.id),
          ),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
      entries: entries
        .filter((e) => matches(e.body, e.date, formatDate(e.date), notesFor('entry', e.id)))
        .sort((a, b) => b.date.localeCompare(a.date)),
      wishes: bucket.filter((b) =>
        matches(
          b.title,
          b.place,
          b.note,
          notesFor('wish', b.id),
          todos.filter((t) => t.itemId === b.id).map((t) => t.title).join(' '),
        ),
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, memories, entries, bucket, chapters, comments, todos]);

  // "This day across the years"
  const md = isValidISO(day) ? day.slice(5) : '';
  const sameDayMemories = memories.filter((m) => m.date.slice(5) === md).sort((a, b) => b.date.localeCompare(a.date));
  const sameDayEntries = entries.filter((e) => e.date.slice(5) === md).sort((a, b) => b.date.localeCompare(a.date));
  const dayLabel = isValidISO(day) ? `${MONTHS[parseISO(day).getMonth()]} ${parseISO(day).getDate()}` : '';

  const show = (s: Scope) => scope === 'all' || scope === s;
  const total = results.memories.length + results.entries.length + results.wishes.length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" size={40} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityLabel="Back" />
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search memories, diary, wishes…"
            placeholderTextColor={colors.textSecondary}
            autoFocus
            returnKeyType="search"
            style={styles.input}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(
            [
              ['all', 'All'],
              ['memories', 'Memories'],
              ['diary', 'Diary'],
              ['wishes', 'Wishes'],
            ] as const
          ).map(([k, label]) => (
            <Chip key={k} label={label} active={scope === k} onPress={() => setScope(k)} />
          ))}
        </ScrollView>

        {!words.length ? (
          <>
            {/* Same date across every year */}
            <View style={styles.dayCard}>
              <View style={styles.row}>
                <Ionicons name="calendar-outline" size={18} color={colors.accent} />
                <AppText variant="titleMedium">This day across the years</AppText>
              </View>
              <DateField value={day} onChange={setDay} />
              <View style={styles.row}>
                <Chip label="Today" active={day === toISO(today())} onPress={() => setDay(toISO(today()))} />
              </View>
            </View>

            {md && sameDayMemories.length + sameDayEntries.length === 0 ? (
              <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
                Nothing saved on {dayLabel} yet.
              </AppText>
            ) : null}

            {show('memories') && sameDayMemories.length > 0 && (
              <Section title={`Memories on ${dayLabel}`}>
                {sameDayMemories.map((m) => (
                  <View key={m.id} style={{ gap: 4 }}>
                    <AppText variant="label" color={colors.accent}>
                      {m.date.slice(0, 4)}
                    </AppText>
                    <MemoryRow memory={m} onPress={() => router.push({ pathname: '/memory/[id]', params: { id: m.id } })} />
                  </View>
                ))}
              </Section>
            )}
            {show('diary') && sameDayEntries.length > 0 && (
              <Section title={`Diary on ${dayLabel}`}>
                {sameDayEntries.map((e) => (
                  <EntryCard key={e.id} entry={e} showDate={e.date.slice(0, 4)} />
                ))}
              </Section>
            )}
          </>
        ) : (
          <>
            <AppText variant="caption" color={colors.textSecondary}>
              {total === 0 ? `No results for “${query.trim()}”` : `${total} result${total === 1 ? '' : 's'}`}
            </AppText>

            {show('memories') && results.memories.length > 0 && (
              <Section title="Memories">
                {results.memories.map((m) => (
                  <MemoryRow key={m.id} memory={m} onPress={() => router.push({ pathname: '/memory/[id]', params: { id: m.id } })} />
                ))}
              </Section>
            )}
            {show('diary') && results.entries.length > 0 && (
              <Section title="Diary">
                {results.entries.map((e) => (
                  <EntryCard key={e.id} entry={e} showDate={formatDay(e.date)} />
                ))}
              </Section>
            )}
            {show('wishes') && results.wishes.length > 0 && (
              <Section title="Wishes">
                {results.wishes.map((b) => (
                  <Pressable
                    key={b.id}
                    onPress={() => router.push({ pathname: '/wish/[id]', params: { id: b.id } })}
                    style={({ pressed }) => [styles.wish, pressed && { opacity: 0.9 }]}>
                    <Ionicons name={b.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.accent} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyBold">{b.title}</AppText>
                      {b.place ? (
                        <AppText variant="caption" color={colors.textSecondary}>
                          {b.place}
                        </AppText>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </Section>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <AppText variant="titleMedium">{title}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  content: { paddingHorizontal: spacing.screen, paddingTop: 4, paddingBottom: 48, gap: 18 },
  dayCard: { padding: 16, gap: 12, borderRadius: 20, backgroundColor: colors.surface, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wish: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    ...shadow,
  },
});
