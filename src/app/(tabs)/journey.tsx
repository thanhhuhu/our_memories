import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeIn } from '@/components/effects';
import { RefreshScrollView } from '@/components/refresh-scroll';
import { ChapterCard, TimelineRow } from '@/components/timeline';
import { AppText, Button, Card, Chip, IconButton } from '@/components/ui';
import { couple } from '@/config';
import { colors, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { memoriesLabel, parseISO, today } from '@/utils/date';

export default function JourneyScreen() {
  const { chapters, memories } = useMemories();
  const [year, setYear] = useState<number | 'all'>('all');

  const firstYear = parseISO(couple.startDate).getFullYear();
  const years = Array.from({ length: today().getFullYear() - firstYear + 1 }, (_, i) => firstYear + i);

  const visible = [...chapters]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter((c) => {
      if (year === 'all') return true;
      const start = parseISO(c.startDate).getFullYear();
      const end = c.endDate ? parseISO(c.endDate).getFullYear() : today().getFullYear();
      return start <= year && year <= end;
    });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <RefreshScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <AppText variant="titleLarge">Journey</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {chapters.length} chapters · {memoriesLabel(memories.length)}
            </AppText>
          </View>
          <IconButton icon="add" elevated color={colors.accent} accessibilityLabel="New chapter" onPress={() => router.push('/new-chapter')} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.chips}>
          <Chip label="All" active={year === 'all'} onPress={() => setYear('all')} />
          {years.map((y) => (
            <Chip key={y} label={String(y)} active={year === y} onPress={() => setYear(y)} />
          ))}
        </ScrollView>

        <View>
          {visible.map((c, i) => (
            <TimelineRow key={c.id} dotOffset={22} last={i === visible.length - 1}>
              <FadeIn index={i} style={{ paddingTop: 14, paddingBottom: 4 }}>
                <ChapterCard
                  chapter={c}
                  count={memories.filter((m) => m.chapterId === c.id).length}
                  coverPath={memories.filter((m) => m.chapterId === c.id && m.photos.length).sort((a, b) => a.date.localeCompare(b.date))[0]?.photos[0]}
                  onPress={() => router.push({ pathname: '/chapter/[id]', params: { id: c.id } })}
                />
              </FadeIn>
            </TimelineRow>
          ))}
          {chapters.length === 0 ? (
            <Card style={{ padding: 20, gap: 14 }}>
              <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
                Chapters are the periods of your story — “Our first year”, “Đà Lạt trip”…
              </AppText>
              <Button label="Create the first chapter" onPress={() => router.push('/new-chapter')} />
            </Card>
          ) : visible.length === 0 ? (
            <AppText color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 40 }}>
              No chapters in {year} yet.
            </AppText>
          ) : null}
        </View>
      </RefreshScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.tabBarSpace, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bleed: { marginHorizontal: -spacing.screen },
  chips: { paddingHorizontal: spacing.screen, gap: 8 },
});
