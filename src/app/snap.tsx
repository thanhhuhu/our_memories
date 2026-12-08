import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { celebrate } from '@/components/effects';
import { clearPendingSnap, pendingSnap, startSnap } from '@/components/snaps';
import { AppText } from '@/components/ui';
import { colors, fonts, spacing } from '@/constants/theme';
import { useSnaps } from '@/data/snaps';
import { notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';

const MAX_CAPTION = 60;

/** Caption screen after taking a snap: write a few words, send. */
export default function SnapScreen() {
  const uri = pendingSnap();
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const { sendSnap } = useSnaps();

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const send = async () => {
    if (!uri || sending) return;
    setSending(true);
    try {
      await sendSnap(uri, caption);
      clearPendingSnap();
      celebrate();
      close();
    } catch (e) {
      setSending(false);
      notify('Could not send', errorMessage(e));
    }
  };

  if (!uri) {
    return (
      <SafeAreaView style={styles.empty}>
        <AppText color={colors.textSecondary}>No photo yet.</AppText>
        <Pressable onPress={() => startSnap('camera', true)} style={styles.send}>
          <Ionicons name="camera" size={26} color={colors.onAccent} />
        </Pressable>
        <Pressable onPress={close}>
          <AppText color={colors.textSecondary}>Back</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <Pressable onPress={close} hitSlop={8} disabled={sending} accessibilityLabel="Cancel">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <AppText variant="titleMedium">New snap</AppText>
        <View style={{ width: 26 }} />
      </View>

      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.square}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.captionWrap}>
            <TextInput
              value={caption}
              onChangeText={(t) => setCaption(t.slice(0, MAX_CAPTION))}
              placeholder="Add a message…"
              placeholderTextColor="rgba(255,255,255,0.75)"
              style={styles.caption}
              maxLength={MAX_CAPTION}
              returnKeyType="send"
              onSubmitEditing={send}
              autoFocus={Platform.OS === 'web'}
            />
          </View>
        </View>

        <View style={styles.controls}>
          <Pressable onPress={() => startSnap('camera', true)} disabled={sending} style={styles.side} accessibilityLabel="Retake">
            <Ionicons name="refresh" size={24} color={colors.accent} />
          </Pressable>
          <Pressable
            onPress={send}
            disabled={sending}
            style={({ pressed }) => [styles.send, pressed && { transform: [{ scale: 0.94 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Send snap">
            {sending ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="send" size={28} color={colors.onAccent} />}
          </Pressable>
          <View style={styles.side}>
            <AppText variant="label" color={colors.textSecondary}>
              {caption.length}/{MAX_CAPTION}
            </AppText>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  nav: { height: 52, paddingHorizontal: spacing.screen, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  body: { flex: 1, paddingHorizontal: 16, justifyContent: 'center', gap: 28 },
  square: { width: '100%', aspectRatio: 1, borderRadius: 36, overflow: 'hidden', backgroundColor: colors.soft },
  captionWrap: { position: 'absolute', left: 16, right: 16, bottom: 18, alignItems: 'center' },
  caption: {
    minWidth: 180,
    maxWidth: '100%',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    color: '#FFFFFF',
    fontFamily: fonts.semiBold,
    fontSize: 16,
    textAlign: 'center',
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  side: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  send: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: colors.primary,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, backgroundColor: colors.bg },
});
