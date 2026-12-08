import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeIn } from '@/components/effects';
import { SnapPhoto, startSnap } from '@/components/snaps';
import { AppText, IconButton } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { useSnaps } from '@/data/snaps';
import { useMemories } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';

/** Every snap, newest first. */
export default function SnapsScreen() {
  const { snaps, deleteSnap } = useSnaps();
  const { me } = useMemories();

  const remove = async (id: string) => {
    if (!(await confirm('Delete this snap?', 'It will disappear for both of you.'))) return;
    deleteSnap(id).catch((e) => notify('Could not delete', errorMessage(e)));
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={styles.nav}>
        <IconButton icon="chevron-back" size={40} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityLabel="Back" />
        <AppText variant="titleMedium">Snaps</AppText>
        <IconButton icon="camera" size={40} color={colors.onAccent} background={colors.accent} onPress={() => startSnap('camera')} accessibilityLabel="Take a snap" />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {snaps.length === 0 && (
          <AppText color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 40 }}>
            No snaps yet. Tap the camera to send the first one 📸
          </AppText>
        )}
        {snaps.map((s, i) => (
          <FadeIn key={s.id} index={i}>
            <SnapPhoto snap={s} size="full" />
            {s.userId === me && (
              <Pressable onPress={() => remove(s.id)} style={styles.delete} hitSlop={8} accessibilityLabel="Delete snap">
                <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
              </Pressable>
            )}
          </FadeIn>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nav: { height: 56, paddingHorizontal: spacing.screen, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  list: { paddingHorizontal: 16, paddingBottom: 40, gap: 18 },
  delete: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
