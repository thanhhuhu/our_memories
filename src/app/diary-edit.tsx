import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { StickerPicker } from '@/components/sticker-picker';
import { AppText, Button, MemoryPhoto } from '@/components/ui';
import { colors, fonts, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { pickPhotos, uploadPhoto } from '@/lib/photos';
import { notify } from '@/utils/confirm';
import { isValidISO, toISO, today } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

const MAX_PHOTOS = 10;
type FormPhoto = { key: string; path?: string; uri?: string; gif?: boolean };

/** Write (or edit) my diary for a day: `/diary-edit?date=YYYY-MM-DD` or `/diary-edit?id=…` */
export default function DiaryEditScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const { entries, me, saveEntry } = useMemories();
  const editing = params.id ? entries.find((e) => e.id === params.id && e.userId === me) : undefined;
  const todayISO = toISO(today());

  const [date, setDate] = useState(editing?.date ?? params.date ?? todayISO);
  const [body, setBody] = useState(editing?.body ?? '');
  const [photos, setPhotos] = useState<FormPhoto[]>(() => (editing?.photos ?? []).map((p) => ({ key: p, path: p })));
  const [picking, setPicking] = useState(false);
  const [gifPicker, setGifPicker] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const dateOk = isValidISO(date) && date <= todayISO;
  // Only one entry per person per day: if I already wrote on that date, send me there instead.
  const clash = !editing ? entries.find((e) => e.userId === me && e.date === date) : entries.find((e) => e.userId === me && e.date === date && e.id !== editing.id);
  const canSave = dateOk && !clash && (body.trim().length > 0 || photos.length > 0) && progress === null;

  const addPhotos = async () => {
    setPicking(true);
    try {
      const picked = await pickPhotos(MAX_PHOTOS - photos.length);
      setPhotos((prev) => [...prev, ...picked.map((p) => ({ key: p.uri, uri: p.uri, gif: p.gif }))].slice(0, MAX_PHOTOS));
    } catch (e) {
      notify('Could not open photos', errorMessage(e));
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (!canSave) return;
    try {
      const paths: string[] = [];
      const newCount = photos.filter((p) => p.uri).length;
      let n = 0;
      for (const p of photos) {
        if (p.path) paths.push(p.path);
        else if (p.uri) {
          n += 1;
          setProgress(`Uploading photo ${n}/${newCount}…`);
          paths.push(await uploadPhoto(p.uri, `diary/${me}`, { gif: p.gif }));
        }
      }
      setProgress('Saving…');
      const removed = editing ? editing.photos.filter((p) => !paths.includes(p)) : [];
      const saved = await saveEntry({ id: editing?.id, date, body: body.trim(), photos: paths }, removed);
      if (editing) router.back();
      else router.replace({ pathname: '/diary/[id]', params: { id: saved.id } });
    } catch (e) {
      setProgress(null);
      notify('Could not save', errorMessage(e));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={8} disabled={progress !== null}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
        <AppText variant="titleMedium">{editing ? 'Edit diary' : 'Dear diary'}</AppText>
        <Pressable onPress={save} disabled={!canSave} hitSlop={8}>
          <AppText variant="bodyBold" color={canSave ? colors.accent : colors.border}>
            Save
          </AppText>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <DateField value={date} onChange={setDate} max={todayISO} invalid={!dateOk || !!clash} />
          {clash && (
            <Pressable
              onPress={() => router.replace({ pathname: '/diary-edit', params: { id: clash.id } })}
              style={styles.clash}>
              <Ionicons name="information-circle-outline" size={18} color={colors.accent} />
              <AppText variant="caption" color={colors.accent} style={{ flex: 1 }}>
                You already wrote on this day. Tap to edit that entry instead.
              </AppText>
            </Pressable>
          )}

          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={'How was your day?\nWhat made you smile, what did you miss…'}
            placeholderTextColor={colors.textSecondary}
            multiline
            autoFocus={!editing}
            textAlignVertical="top"
            style={styles.body}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.length < MAX_PHOTOS && (
              <Pressable onPress={addPhotos} disabled={picking} style={styles.addPhoto}>
                <Ionicons name={picking ? 'hourglass-outline' : 'images-outline'} size={24} color={colors.accent} />
                <AppText variant="label" color={colors.accent}>
                  {picking ? 'Preparing…' : 'Add photos'}
                </AppText>
              </Pressable>
            )}
            {photos.length < MAX_PHOTOS && (
              <Pressable onPress={() => setGifPicker(true)} style={styles.addPhoto} accessibilityLabel="Add a GIF or sticker">
                <Ionicons name="happy-outline" size={24} color={colors.accent} />
                <AppText variant="label" color={colors.accent}>
                  GIF / sticker
                </AppText>
              </Pressable>
            )}
            {photos.map((p, i) => (
              <View key={p.key}>
                <MemoryPhoto path={p.path ?? p.uri} tone="rose" radius={16} style={styles.photo} />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  style={styles.remove}
                  hitSlop={6}
                  accessibilityLabel="Remove photo">
                  <Ionicons name="close" size={14} color={colors.onAccent} />
                </Pressable>
              </View>
            ))}
          </ScrollView>

          {progress ? (
            <AppText variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
              {progress}
            </AppText>
          ) : null}
          <Button label={editing ? 'Save changes' : 'Save diary'} onPress={save} disabled={!canSave} />
        </ScrollView>
      </KeyboardAvoidingView>

      <StickerPicker
        visible={gifPicker}
        initialTab="gifs"
        onClose={() => setGifPicker(false)}
        onPick={(g) => setPhotos((prev) => [...prev, { key: g.url, path: g.url }].slice(0, MAX_PHOTOS))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nav: {
    height: 52,
    paddingHorizontal: spacing.screen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  form: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: 32, gap: 14 },
  clash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
  body: {
    minHeight: 220,
    padding: 18,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 26,
    color: colors.text,
  },
  addPhoto: {
    width: 96,
    height: 96,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photo: { width: 96, height: 96 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(61,44,46,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
