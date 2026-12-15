import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AuthorAvatar } from '@/components/author';
import { haptic } from '@/components/effects';
import { AppText, Card, MemoryPhoto, SectionHeader } from '@/components/ui';
import { colors, fonts, shadow } from '@/constants/theme';
import { useSnaps, type Snap } from '@/data/snaps';
import { useMemories } from '@/data/store';
import { takeSnapPhoto } from '@/lib/photos';
import { notify } from '@/utils/confirm';
import { timeAgo } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

// The photo just taken, waiting on the caption screen (too big to pass in the URL on web).
// It is kept (not cleared on read) because the screen can mount more than once; it's cleared after sending.
let pending: string | null = null;
export const pendingSnap = () => pending;
export const clearPendingSnap = () => {
  pending = null;
};

/** Opens the camera (or the library) and then the caption screen. Call it straight from a tap. */
export async function startSnap(source: 'camera' | 'library' = 'camera', replace = false) {
  haptic('light');
  try {
    const uri = await takeSnapPhoto(source);
    if (!uri) return;
    pending = uri;
    if (replace) router.replace('/snap');
    else router.push('/snap');
  } catch (e) {
    notify('Could not open the camera', errorMessage(e));
  }
}

/** A square snap with the caption floating on it, Locket-style. */
export function SnapPhoto({ snap, size = 'thumb', style, showMeta = true }: { snap: Snap; size?: 'thumb' | 'full'; style?: StyleProp<ViewStyle>; showMeta?: boolean }) {
  const { people } = useMemories();
  return (
    <View style={[styles.square, style]}>
      <MemoryPhoto path={snap.photo} tone="rose" size={size} radius={28} style={StyleSheet.absoluteFill} />
      {showMeta && (
        <View style={styles.meta}>
          <AuthorAvatar userId={snap.userId} size={26} />
          <AppText variant="label" color="#FFFFFF">
            {people[snap.userId]?.name ?? 'Someone'} · {timeAgo(snap.createdAt)}
          </AppText>
        </View>
      )}
      {snap.caption ? (
        <View style={styles.captionWrap}>
          <AppText style={styles.caption} color="#FFFFFF" numberOfLines={2}>
            {snap.caption}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/** Home: the newest snap (from either of you) and a big camera button. */
export function SnapCard() {
  const { snaps, available } = useSnaps();
  const { mode } = useMemories();
  if (mode === 'cloud' && !available) return null;
  const latest = snaps[0]; // always the newest one (the list is kept newest-first)

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title="Snaps" action={snaps.length ? 'See all' : undefined} onAction={() => router.push('/snaps')} />
      {latest ? (
        <Pressable onPress={() => router.push('/snaps')} style={({ pressed }) => pressed && { opacity: 0.9 }} accessibilityLabel="Open snaps">
          <SnapPhoto snap={latest} />
        </Pressable>
      ) : (
        <Card style={styles.empty}>
          <Ionicons name="camera-outline" size={28} color={colors.accent} />
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            Snap a moment and it lands on your partner&apos;s home screen right away.
          </AppText>
        </Card>
      )}
      <View style={styles.actions}>
        <Pressable
          onPress={() => startSnap('camera')}
          style={({ pressed }) => [styles.shutter, pressed && { transform: [{ scale: 0.95 }] }]}
          accessibilityRole="button"
          accessibilityLabel="Take a snap">
          <Ionicons name="camera" size={22} color={colors.onAccent} />
          <AppText variant="bodyBold" color={colors.onAccent}>
            Snap now
          </AppText>
        </Pressable>
        <Pressable onPress={() => startSnap('library')} style={styles.library} accessibilityRole="button" accessibilityLabel="Snap from photos">
          <Ionicons name="images-outline" size={22} color={colors.accent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  square: { width: '100%', aspectRatio: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.soft, ...shadow },
  meta: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 12,
    paddingLeft: 4,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  captionWrap: { position: 'absolute', left: 16, right: 16, bottom: 18, alignItems: 'center' },
  caption: {
    fontFamily: fonts.semiBold,
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  empty: { padding: 20, gap: 10, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  shutter: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...shadow,
  },
  library: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
});
