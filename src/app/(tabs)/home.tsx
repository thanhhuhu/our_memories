import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RefreshScrollView } from '@/components/refresh-scroll';
import { AuthorAvatar, PersonAvatar } from '@/components/author';
import { FadeIn } from '@/components/effects';
import { LoveCounter } from '@/components/love-counter';
import { SnapCard } from '@/components/snaps';
import { AppText, Button, Card, IconButton, MemoryPhoto, SectionHeader } from '@/components/ui';
import { OnThisDay } from '@/components/on-this-day';
import { couple } from '@/config';
import { colors, spacing } from '@/constants/theme';
import { byDateDesc, useMemories } from '@/data/store';
import { formatDate, greeting, nextAnniversary, ordinal, today } from '@/utils/date';

export default function HomeScreen() {
  const { memories, people, me } = useMemories();
  const now = today();
  const next = nextAnniversary(couple.startDate, now);
  const recent = [...memories].sort(byDateDesc).slice(0, 6);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <RefreshScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {greeting()}
            </AppText>
            <AppText variant="titleLarge">{couple.names}</AppText>
          </View>
          <Pressable onPress={() => router.navigate('/us')} accessibilityRole="button" accessibilityLabel="Profile & settings" hitSlop={6}>
            {people[me] ? (
              <PersonAvatar person={people[me]} size={44} />
            ) : (
              <IconButton icon="person-circle-outline" elevated onPress={() => router.navigate('/us')} />
            )}
          </Pressable>
        </View>

        {/* Days together — ticks every second */}
        <FadeIn>
          <LoveCounter />
        </FadeIn>

        {/* Upcoming anniversary */}
        <FadeIn index={1}>
        <Card style={styles.anniversary}>
          <View style={styles.annIcon}>
            <Ionicons name="calendar-outline" size={22} color={colors.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyBold">Our {ordinal(next.years)} anniversary</AppText>
            <AppText variant="caption" color={colors.accent}>
              {formatDate(next.date)} · {next.daysLeft === 0 ? 'today!' : `in ${next.daysLeft} days`}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </Card>
        </FadeIn>

        <FadeIn index={2}>
          <SnapCard />
        </FadeIn>

        <OnThisDay />

        <SectionHeader title="Recent memories" action="See all" onAction={() => router.navigate('/journey')} />

        {recent.length === 0 && (
          <Card style={styles.empty}>
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              No memories yet. Let&apos;s save the first one!
            </AppText>
            <Button label="Add a memory" onPress={() => router.push('/new-memory')} />
          </Card>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.tiles}>
          {recent.map((m, i) => (
            <FadeIn key={m.id} index={i + 2}>
            <Pressable
              onPress={() => router.push({ pathname: '/memory/[id]', params: { id: m.id } })}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
              <View>
                <MemoryPhoto path={m.photos[0]} tone={m.tone} radius={20} style={{ width: 150, height: 180 }} />
                <View style={styles.tileAuthor}>
                  <AuthorAvatar userId={m.createdBy} size={26} />
                </View>
              </View>
              <AppText variant="bodyBold" numberOfLines={1}>
                {m.title}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {formatDate(m.date)}
              </AppText>
            </Pressable>
            </FadeIn>
          ))}
        </ScrollView>
      </RefreshScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.tabBarSpace, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  anniversary: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  bleed: { marginHorizontal: -spacing.screen },
  empty: { padding: 20, gap: 14 },
  tiles: { paddingHorizontal: spacing.screen, gap: 14 },
  tile: { width: 150, gap: 6 },
  tileAuthor: { position: 'absolute', left: 8, top: 8 },
  annIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
