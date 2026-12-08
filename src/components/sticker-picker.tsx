import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/components/effects';
import { AppText, Chip } from '@/components/ui';
import { colors, fonts } from '@/constants/theme';
import { gifSearchEnabled, searchGifs, STICKERS, stickerUrl, type Gif } from '@/lib/gifs';
import { errorMessage } from '@/utils/errors';

export type Picked = { kind: 'sticker'; code: string; url: string } | { kind: 'gif'; url: string; width: number; height: number };

/**
 * Bottom sheet with animated stickers and (when a GIPHY key is set) GIF search.
 * Stickers show as plain emoji here and come alive once sent — keeps the sheet light on data.
 */
export function StickerPicker({
  visible,
  onClose,
  onPick,
  initialTab = 'stickers',
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (p: Picked) => void;
  initialTab?: 'stickers' | 'gifs';
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'stickers' | 'gifs'>(initialTab);
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounced search (trending when empty).
  useEffect(() => {
    if (!visible || tab !== 'gifs' || !gifSearchEnabled) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      searchGifs(query, ctrl.signal)
        .then(setGifs)
        .catch((e) => {
          if (!ctrl.signal.aborted) setError(errorMessage(e));
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [visible, tab, query]);

  const pick = (p: Picked) => {
    haptic('light');
    onPick(p);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.handle} />
        <View style={styles.tabs}>
          <Chip label="✨ Stickers" active={tab === 'stickers'} onPress={() => setTab('stickers')} />
          <Chip label="GIF" active={tab === 'gifs'} onPress={() => setTab('gifs')} />
          <View style={{ flex: 1 }} />
          <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={colors.textSecondary} />
          </Pressable>
        </View>

        {tab === 'stickers' ? (
          <ScrollView contentContainerStyle={styles.grid}>
            {STICKERS.map((s) => (
              <Pressable
                key={s.code}
                onPress={() => pick({ kind: 'sticker', code: s.code, url: stickerUrl(s.code) })}
                style={({ pressed }) => [styles.sticker, pressed && { transform: [{ scale: 1.2 }] }]}
                accessibilityLabel={`Sticker ${s.char}`}>
                <AppText style={styles.emoji}>{s.char}</AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : !gifSearchEnabled ? (
          <View style={styles.empty}>
            <Ionicons name="film-outline" size={28} color={colors.accent} />
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              GIF search needs a free GIPHY key. Add EXPO_PUBLIC_GIPHY_API_KEY to .env and to Vercel (see README).
            </AppText>
          </View>
        ) : (
          <View style={{ flex: 1, gap: 10 }}>
            <View style={styles.search}>
              <Ionicons name="search" size={18} color={colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search GIPHY — love, hug, cute…"
                placeholderTextColor={colors.textSecondary}
                style={styles.input}
                autoCorrect={false}
              />
              {loading && <ActivityIndicator size="small" color={colors.accent} />}
            </View>
            {error ? (
              <AppText variant="caption" color={colors.accent}>
                {error}
              </AppText>
            ) : null}
            <ScrollView contentContainerStyle={styles.gifGrid}>
              {gifs.map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => pick({ kind: 'gif', url: g.url, width: g.width, height: g.height })}
                  style={({ pressed }) => [styles.gifCell, pressed && { opacity: 0.7 }]}
                  accessibilityLabel={g.title || 'GIF'}>
                  <Image source={{ uri: g.preview }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                </Pressable>
              ))}
            </ScrollView>
            <AppText variant="label" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              Powered by GIPHY
            </AppText>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    marginHorizontal: 'auto',
    width: '100%',
    maxWidth: 480,
    height: '58%',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 12,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6, paddingBottom: 12 },
  sticker: { width: '14%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 32, lineHeight: 40 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text, height: '100%' },
  gifGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 12 },
  gifCell: { width: '32%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft },
});
