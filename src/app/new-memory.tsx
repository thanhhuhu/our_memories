import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { StickerPicker } from '@/components/sticker-picker';
import { AppText, Button, Chip, MemoryPhoto, type IconName } from '@/components/ui';
import { colors, fonts, spacing, type Tone } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { pickPhotos, uploadPhoto } from '@/lib/photos';
import { parseSongUrl, youtubeSearchUrl } from '@/lib/song';
import { notify } from '@/utils/confirm';
import { isValidISO, toISO, today } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

const TONES: Tone[] = ['rose', 'peach', 'lavender', 'sky', 'sage', 'sunset'];
const MAX_PHOTOS = 10;

/** A photo in the form: either already saved (`path`) or newly picked (`uri`). */
type FormPhoto = { key: string; path?: string; uri?: string; gif?: boolean };

/** 06 · Add memory — or edit one with `/new-memory?id=…` */
export default function MemoryFormScreen() {
  const params = useLocalSearchParams<{ id?: string; chapterId?: string; title?: string; bucketId?: string }>();
  const { id } = params;
  const { chapters, memories, addMemory, updateMemory, setBucketDone } = useMemories();
  const editing = id ? memories.find((m) => m.id === id) : undefined;
  const ongoing = chapters.find((c) => !c.endDate) ?? chapters[chapters.length - 1];

  const [title, setTitle] = useState(editing?.title ?? params.title ?? '');
  const [date, setDate] = useState(editing?.date ?? toISO(today()));
  const [location, setLocation] = useState(editing?.location ?? '');
  const [story, setStory] = useState(editing?.story ?? '');
  const [song, setSong] = useState(editing?.song ?? '');
  const [songUrl, setSongUrl] = useState(editing?.songUrl ?? '');
  const presetChapter = params.chapterId && chapters.some((c) => c.id === params.chapterId) ? params.chapterId : undefined;
  const [chapterId, setChapterId] = useState(editing?.chapterId ?? presetChapter ?? ongoing?.id ?? '');
  const [photos, setPhotos] = useState<FormPhoto[]>(() => (editing?.photos ?? []).map((path) => ({ key: path, path })));
  const [picking, setPicking] = useState(false);
  const [gifPicker, setGifPicker] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const todayISO = toISO(today());
  const dateOk = isValidISO(date) && date <= todayISO;
  const canSave = title.trim().length > 0 && dateOk && !!chapterId && progress === null;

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
      let uploaded = 0;
      for (const p of photos) {
        if (p.path) {
          paths.push(p.path);
        } else if (p.uri) {
          uploaded += 1;
          setProgress(`Uploading photo ${uploaded}/${newCount}…`);
          paths.push(await uploadPhoto(p.uri, chapterId, { gif: p.gif }));
        }
      }
      setProgress('Saving…');
      const input = {
        chapterId,
        title: title.trim(),
        date,
        location: location.trim(),
        story: story.trim(),
        song: song.trim() || undefined,
        songUrl: songUrl.trim() || undefined,
        tone: editing?.tone ?? TONES[Math.floor(Math.random() * TONES.length)],
        photos: paths,
      };
      if (editing) {
        const removed = editing.photos.filter((p) => !paths.includes(p));
        await updateMemory(editing.id, input, removed);
        router.back();
      } else {
        const created = await addMemory(input);
        if (params.bucketId) await setBucketDone(params.bucketId, true, created.id);
        router.replace({ pathname: '/memory/[id]', params: { id: created.id } });
      }
    } catch (e) {
      setProgress(null);
      notify('Could not save', errorMessage(e));
    }
  };

  if (id && !editing) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <AppText>Memory not found.</AppText>
        <Pressable onPress={() => router.back()}>
          <AppText color={colors.accent}>Go back</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (chapters.length === 0) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <AppText variant="titleMedium">Create a chapter first</AppText>
        <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
          Every memory belongs to a chapter of your story.
        </AppText>
        <Button label="New chapter" onPress={() => router.replace('/new-chapter')} />
        <Pressable onPress={() => router.back()}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={8} disabled={progress !== null}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
        <AppText variant="titleMedium">{editing ? 'Edit memory' : 'New memory'}</AppText>
        <Pressable onPress={save} disabled={!canSave} hitSlop={8}>
          <AppText variant="bodyBold" color={canSave ? colors.accent : colors.border}>
            Save
          </AppText>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.length < MAX_PHOTOS && (
              <Pressable onPress={addPhotos} disabled={picking} style={styles.addPhoto}>
                <Ionicons name={picking ? 'hourglass-outline' : 'add'} size={26} color={colors.accent} />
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
                <MemoryPhoto path={p.path ?? p.uri} tone="rose" radius={18} style={styles.photo} />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  style={styles.remove}
                  hitSlop={6}
                  accessibilityLabel="Remove photo">
                  <Ionicons name="close" size={14} color={colors.onAccent} />
                </Pressable>
                {i === 0 && (
                  <View style={styles.coverTag}>
                    <AppText variant="label" color={colors.onAccent}>
                      Cover
                    </AppText>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>

          <Field label="Title" icon="create-outline" value={title} onChangeText={setTitle} placeholder="Picnic at Saigon Zoo" />

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Date
            </AppText>
            <DateField value={date} onChange={setDate} max={todayISO} invalid={!dateOk} />
          </View>

          <Field label="Location" icon="location-outline" value={location} onChangeText={setLocation} placeholder="Saigon Zoo, District 1" />

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Chapter
            </AppText>
            <View style={styles.chips}>
              {chapters.map((c) => (
                <Chip key={c.id} label={c.title} active={c.id === chapterId} onPress={() => setChapterId(c.id)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Story
            </AppText>
            <TextInput
              value={story}
              onChangeText={setStory}
              placeholder="What happened? How did it feel?"
              placeholderTextColor={colors.textSecondary}
              multiline
              textAlignVertical="top"
              style={[styles.box, styles.textarea]}
            />
          </View>

          <Field label="Our song (optional)" icon="musical-notes-outline" value={song} onChangeText={setSong} placeholder="Song – Artist" />
          <View style={{ gap: 8 }}>
            <Field
              label="Song link — YouTube or Spotify (optional)"
              icon="logo-youtube"
              value={songUrl}
              onChangeText={setSongUrl}
              placeholder="https://youtu.be/…"
              autoCapitalize="none"
              keyboardType="url"
            />
            {songUrl.trim() && !parseSongUrl(songUrl) ? (
              <AppText variant="label" color={colors.accent}>
                This doesn&apos;t look like a YouTube or Spotify link — it will open as a normal link.
              </AppText>
            ) : null}
            {song.trim() && !songUrl.trim() ? (
              <Pressable onPress={() => Linking.openURL(youtubeSearchUrl(song))} hitSlop={6}>
                <AppText variant="caption" color={colors.accent}>
                  🔎 Find “{song.trim()}” on YouTube, then copy the link here
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {progress ? (
            <AppText variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
              {progress}
            </AppText>
          ) : null}
          <Button label={editing ? 'Save changes' : 'Save memory'} onPress={save} disabled={!canSave} />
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

type FieldProps = ComponentProps<typeof TextInput> & { label: string; icon: IconName };

function Field({ label, icon, ...input }: FieldProps) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={[styles.box, styles.fieldRow]}>
        <Ionicons name={icon} size={20} color={colors.accent} />
        <TextInput placeholderTextColor={colors.textSecondary} style={styles.input} {...input} />
      </View>
    </View>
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
  form: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: 32, gap: 16 },
  addPhoto: {
    width: 100,
    height: 100,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photo: { width: 100, height: 100 },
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
  coverTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(61,44,46,0.6)',
  },
  box: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 52 },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textarea: { minHeight: 110, padding: 16, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 40, backgroundColor: colors.bg },
});
