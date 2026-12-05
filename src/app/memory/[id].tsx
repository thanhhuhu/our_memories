import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthorChip } from '@/components/author';
import { CommentThread, HeartBar } from '@/components/comments';
import { SongPlayer } from '@/components/song-player';
import { AppText, IconButton, MemoryPhoto, MetaChip } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/date';

const HEIGHT = 430;

export default function MemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { memories, chapters, deleteMemory } = useMemories();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const memory = memories.find((m) => m.id === id);

  if (!memory) {
    return (
      <View style={styles.missing}>
        <AppText>Memory not found.</AppText>
        <Pressable onPress={() => router.replace('/home')}>
          <AppText color={colors.accent}>Go home</AppText>
        </Pressable>
      </View>
    );
  }

  const chapter = chapters.find((c) => c.id === memory.chapterId);
  const slides: (string | undefined)[] = memory.photos.length ? memory.photos : [undefined];

  const remove = async () => {
    if (!(await confirm('Delete this memory?', 'This also deletes its photos. It cannot be undone.'))) return;
    try {
      await deleteMemory(memory.id);
      router.back();
    } catch (e) {
      notify('Could not delete', errorMessage(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 48 }}>
        <View style={{ height: HEIGHT }}>
          {width > 0 && (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              scrollEventThrottle={32}>
              {slides.map((path, i) => (
                <Pressable
                  key={path ?? i}
                  disabled={!path}
                  onPress={() => router.push({ pathname: '/viewer/[id]', params: { id: memory.id, index: String(i), kind: 'memory' } })}
                  accessibilityLabel="Open photo full screen">
                  <MemoryPhoto path={path} size="full" tone={memory.tone} radius={0} iconSize={36} style={{ width, height: HEIGHT }} />
                </Pressable>
              ))}
            </ScrollView>
          )}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(61,44,46,0.25)', 'rgba(61,44,46,0)', 'rgba(61,44,46,0.45)']}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />
          {slides.length > 1 && (
            <View pointerEvents="none" style={styles.dots}>
              {slides.map((_, i) => (
                <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
              ))}
            </View>
          )}
        </View>

        <View style={styles.sheet}>
          <View style={styles.chips}>
            <AuthorChip userId={memory.createdBy} />
            <MetaChip icon="calendar-outline" label={formatDate(memory.date)} />
            {memory.location ? <MetaChip icon="location-outline" label={memory.location} /> : null}
            {chapter ? <MetaChip icon="time-outline" label={chapter.title} /> : null}
          </View>
          <AppText variant="titleLarge">{memory.title}</AppText>
          {memory.story ? <AppText color={colors.textSecondary}>{memory.story}</AppText> : null}

          {(memory.song || memory.songUrl) && <SongPlayer title={memory.song} url={memory.songUrl} />}

          {memory.photos.length > 1 && (
            <AppText variant="caption" color={colors.textSecondary}>
              {memory.photos.length} photos · swipe or tap the picture to view
            </AppText>
          )}

          <View style={styles.divider} />
          <HeartBar kind="memory" id={memory.id} />
          <CommentThread kind="memory" id={memory.id} />
        </View>
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <IconButton icon="chevron-back" size={40} background="rgba(255,255,255,0.85)" onPress={() => router.back()} accessibilityLabel="Back" />
        <View style={styles.actions}>
          <IconButton
            icon="create-outline"
            size={40}
            background="rgba(255,255,255,0.85)"
            onPress={() => router.push({ pathname: '/new-memory', params: { id: memory.id } })}
            accessibilityLabel="Edit memory"
          />
          <IconButton icon="trash-outline" size={40} background="rgba(255,255,255,0.85)" onPress={remove} accessibilityLabel="Delete memory" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  dots: { position: 'absolute', bottom: 46, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotActive: { width: 20, backgroundColor: colors.onAccent },
  sheet: {
    marginTop: -26,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.screen,
    paddingTop: 28,
    gap: 14,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
  actions: { flexDirection: 'row', gap: 10 },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
