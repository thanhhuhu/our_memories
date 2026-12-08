import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CouplePhotos, PersonAvatar } from '@/components/author';
import { PasswordForm } from '@/components/login';
import { PushSettings } from '@/components/push-settings';
import { ThemePicker } from '@/components/theme-picker';
import { AppText, Button, Card } from '@/components/ui';
import { couple } from '@/config';
import { colors, fonts, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { createMissingThumbs, pickAvatar } from '@/lib/photos';
import { notify } from '@/utils/confirm';
import { formatDate, memoriesLabel } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

export default function UsScreen() {
  const { mode, session, me: myId, chapters, memories, entries, bucket, people, signOut, changePassword, setMyName, setMyAvatar, error, missing } = useMemories();
  const [thumbs, setThumbs] = useState<string | null>(null);

  const optimizePhotos = async () => {
    const all = [...memories.flatMap((m) => m.photos), ...entries.flatMap((e) => e.photos)];
    setThumbs('Checking photos…');
    try {
      const made = await createMissingThumbs(all, (done, total) => setThumbs(total ? `Optimizing ${done}/${total}…` : 'Checking photos…'));
      setThumbs(made ? `Done — ${made} photos optimized ✨` : 'All photos are already optimized ✨');
    } catch (e) {
      setThumbs(null);
      notify('Could not optimize', errorMessage(e));
    }
  };
  const photos = memories.reduce((n, m) => n + m.photos.length, 0);
  const me = people[myId];
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const changeAvatar = async () => {
    try {
      const uri = await pickAvatar();
      if (!uri) return;
      setUploading(true);
      await setMyAvatar(uri);
    } catch (e) {
      notify('Could not update photo', errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    if (me) setName(me.name);
  }, [me?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveName = async () => {
    setSaving(true);
    try {
      await setMyName(name);
      notify('Saved', 'Your name now shows on the memories you add.');
    } catch (e) {
      notify('Could not save', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <CouplePhotos size={72} />
          <AppText variant="titleLarge">{couple.names}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Together since {formatDate(couple.startDate)}
          </AppText>
        </View>

        <Card style={styles.stats}>
          <Stat value={String(chapters.length)} label="chapters" />
          <Stat value={String(memories.length)} label={memoriesLabel(memories.length).split(' ')[1]} />
          <Stat value={String(photos)} label="photos" />
          <Stat value={`${bucket.filter((b) => b.done).length}/${bucket.length}`} label="wishes" />
        </Card>

        <Card style={styles.row}>
          <Ionicons
            name={mode === 'cloud' ? 'cloud-done-outline' : 'phone-portrait-outline'}
            size={22}
            color={colors.accent}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyBold">{mode === 'cloud' ? 'Synced with Supabase' : 'Local demo mode'}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {mode === 'cloud'
                ? `Signed in as ${session?.user.email ?? ''}`
                : 'Data stays on this device. Add Supabase keys to share with your partner.'}
            </AppText>
          </View>
        </Card>

        {me && (
          <Card style={styles.nameCard}>
            <AppText variant="bodyBold">Your profile</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Your photo and name show on the memories and notes you add.
            </AppText>
            <View style={styles.nameRow}>
              <Pressable onPress={changeAvatar} disabled={uploading} accessibilityLabel="Change profile photo">
                <PersonAvatar person={me} size={64} />
                <View style={styles.camera}>
                  {uploading ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <Ionicons name="camera" size={14} color={colors.onAccent} />
                  )}
                </View>
              </Pressable>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Anh / Em…"
                placeholderTextColor={colors.textSecondary}
                maxLength={24}
                style={styles.nameInput}
              />
            </View>
            <Button label={saving ? 'Saving…' : 'Save name'} variant="secondary" onPress={saveName} disabled={saving} />
          </Card>
        )}

        {mode === 'cloud' && <PushSettings />}

        <ThemePicker />

        {missing.length > 0 && (
          <Card style={[styles.row, { backgroundColor: colors.soft }]}>
            <Ionicons name="construct-outline" size={22} color={colors.accent} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
              Some features need a database update. In Supabase → SQL Editor, run: {missing.map((m) => `supabase/migrations/${m}`).join(', ')}
            </AppText>
          </Card>
        )}

        {error ? (
          <AppText variant="caption" color={colors.accent}>
            {error}
          </AppText>
        ) : null}

        {mode === 'cloud' && (
          <Card style={[styles.row, { alignItems: 'flex-start' }]}>
            <Ionicons name="flash-outline" size={22} color={colors.accent} />
            <View style={{ flex: 1, gap: 8 }}>
              <AppText variant="bodyBold">Speed up older photos</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                New photos get a small preview automatically. Run this once to make previews for photos added before — lists load much faster.
              </AppText>
              {thumbs ? (
                <AppText variant="caption" color={colors.accent}>
                  {thumbs}
                </AppText>
              ) : null}
              <Button
                label="Optimize photos"
                variant="secondary"
                onPress={optimizePhotos}
                disabled={!!thumbs && thumbs.endsWith('…')}
              />
            </View>
          </Card>
        )}

        {mode === 'cloud' && (
          <Card style={styles.nameCard}>
            <AppText variant="bodyBold">Change password</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Signed in as {session?.user.email}
            </AppText>
            <PasswordForm onSave={changePassword} />
          </Card>
        )}

        {mode === 'cloud' && <Button label="Sign out" variant="secondary" onPress={signOut} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <AppText variant="titleLarge" color={colors.accent}>
        {value}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 24, paddingBottom: spacing.tabBarSpace, gap: 16 },
  hero: { alignItems: 'center', gap: 8, marginBottom: 8 },
  stats: { flexDirection: 'row', paddingVertical: 18 },
  nameCard: { padding: 16, gap: 10 },
  camera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
});
