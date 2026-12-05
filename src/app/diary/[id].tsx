import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthorAvatar } from '@/components/author';
import { CommentThread, HeartBar } from '@/components/comments';
import { AppText, IconButton, MemoryPhoto } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { formatDay, formatTime } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

/** One diary entry: full text, photos, hearts and replies. */
export default function DiaryEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, people, me, deleteEntry } = useMemories();
  const entry = entries.find((e) => e.id === id);

  if (!entry) {
    return (
      <SafeAreaView style={styles.missing}>
        <AppText>Diary entry not found.</AppText>
        <Pressable onPress={() => router.replace('/diary')}>
          <AppText color={colors.accent}>Go to diary</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  const person = people[entry.userId];
  const mine = entry.userId === me;

  const remove = async () => {
    if (!(await confirm('Delete this diary entry?', 'Its photos and notes will be deleted too.'))) return;
    try {
      await deleteEntry(entry.id);
      router.back();
    } catch (e) {
      notify('Could not delete', errorMessage(e));
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.nav}>
        <IconButton icon="chevron-back" size={40} onPress={() => (router.canGoBack() ? router.back() : router.replace('/diary'))} accessibilityLabel="Back" />
        <AppText variant="titleMedium">{formatDay(entry.date)}</AppText>
        {mine ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton
              icon="create-outline"
              size={40}
              onPress={() => router.push({ pathname: '/diary-edit', params: { id: entry.id } })}
              accessibilityLabel="Edit diary"
            />
            <IconButton icon="trash-outline" size={40} onPress={remove} accessibilityLabel="Delete diary" />
          </View>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.author}>
          <AuthorAvatar userId={entry.userId} size={44} />
          <View>
            <AppText variant="bodyBold">{person?.name ?? 'Someone'}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {entry.date} · {formatTime(entry.createdAt)}
              {entry.updatedAt !== entry.createdAt ? ' · edited' : ''}
            </AppText>
          </View>
        </View>

        {entry.body ? (
          <AppText style={{ fontSize: 16, lineHeight: 26 }}>{entry.body}</AppText>
        ) : null}

        {entry.photos.length > 0 && (
          <View style={styles.grid}>
            {entry.photos.map((p, i) => (
              <Pressable
                key={p}
                style={entry.photos.length === 1 ? styles.single : styles.cell}
                onPress={() => router.push({ pathname: '/viewer/[id]', params: { id: entry.id, index: String(i), kind: 'entry' } })}
                accessibilityLabel="Open photo full screen">
                <MemoryPhoto path={p} size={entry.photos.length === 1 ? 'full' : 'thumb'} tone="rose" radius={16} style={{ width: '100%', height: '100%' }} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.divider} />
        <HeartBar kind="entry" id={entry.id} />
        <CommentThread
          kind="entry"
          id={entry.id}
          title="Replies"
          empty={mine ? 'Your partner can reply here.' : `Reply to ${person?.name ?? 'them'} ♡`}
          placeholder="Write a reply…"
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: 48, gap: 16 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%', aspectRatio: 1 },
  single: { width: '100%', aspectRatio: 4 / 3 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
});
