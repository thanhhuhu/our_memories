import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemoryRow, TimelineRow } from '@/components/timeline';
import { CouplePhotos } from '@/components/author';
import { AppText, IconButton, MemoryPhoto } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { byDateAsc, useMemories } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { formatRange, memoriesLabel } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

const COVER = 360;

export default function ChapterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { chapters, memories, deleteChapter } = useMemories();
  const insets = useSafeAreaInsets();
  const chapter = chapters.find((c) => c.id === id);

  if (!chapter) {
    return (
      <View style={styles.missing}>
        <AppText>Chapter not found.</AppText>
      </View>
    );
  }

  const items = memories.filter((m) => m.chapterId === chapter.id).sort(byDateAsc);

  const remove = async () => {
    const what = items.length ? `This also deletes its ${memoriesLabel(items.length)} and all their photos. ` : '';
    if (!(await confirm(`Delete "${chapter.title}"?`, `${what}This cannot be undone.`))) return;
    try {
      await deleteChapter(chapter.id);
      router.back();
    } catch (e) {
      notify('Could not delete', errorMessage(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 48 }}>
        <View style={{ height: COVER }}>
          <MemoryPhoto path={items.find((m) => m.photos.length)?.photos[0]} size="full" tone={chapter.tone} radius={0} iconSize={36} style={StyleSheet.absoluteFill} />
          <LinearGradient
            colors={['rgba(61,44,46,0.25)', 'rgba(61,44,46,0)', 'rgba(61,44,46,0.6)']}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.coverTitle}>
            <AppText variant="titleLarge" color={colors.onAccent}>
              {chapter.title}
            </AppText>
            <View style={styles.meta}>
              <Ionicons name="calendar-outline" size={15} color={colors.onAccent} />
              <AppText variant="caption" color={colors.onAccent}>
                {formatRange(chapter.startDate, chapter.endDate)} · {memoriesLabel(items.length)}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <AppText variant="titleMedium">Chapter journal</AppText>
            <CouplePhotos size={30} />
          </View>
          {chapter.description ? <AppText color={colors.textSecondary}>{chapter.description}</AppText> : null}
          <Pressable
            onPress={() => router.push({ pathname: '/new-memory', params: { chapterId: chapter.id } })}
            style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button">
            <Ionicons name="add" size={20} color={colors.accent} />
            <AppText variant="bodyBold" color={colors.accent}>
              Add a memory to this chapter
            </AppText>
          </Pressable>

          <View style={{ marginTop: 4 }}>
            {items.map((m, i) => (
              <TimelineRow key={m.id} last={i === items.length - 1}>
                <MemoryRow
                  memory={m}
                  onPress={() => router.push({ pathname: '/memory/[id]', params: { id: m.id } })}
                />
              </TimelineRow>
            ))}
            {items.length === 0 && (
              <AppText color={colors.textSecondary}>No memories here yet.</AppText>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <IconButton icon="chevron-back" size={40} background="rgba(255,255,255,0.85)" onPress={() => router.back()} accessibilityLabel="Back" />
        <View style={styles.actions}>
          <IconButton
            icon="create-outline"
            size={40}
            background="rgba(255,255,255,0.85)"
            onPress={() => router.push({ pathname: '/new-chapter', params: { id: chapter.id } })}
            accessibilityLabel="Edit chapter"
          />
          <IconButton icon="trash-outline" size={40} background="rgba(255,255,255,0.85)" onPress={remove} accessibilityLabel="Delete chapter" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  coverTitle: { position: 'absolute', left: spacing.screen, right: spacing.screen, bottom: 52, gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sheet: {
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.screen,
    paddingTop: 28,
    gap: 16,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.soft,
  },
  actions: { flexDirection: 'row', gap: 10 },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
