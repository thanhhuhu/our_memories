import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { gifNote, parseNote, stickerNote } from '@/lib/gifs';
import { useMemories, type HeartTarget, type Target } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { timeAgo } from '@/utils/date';
import { errorMessage } from '@/utils/errors';

import { AuthorAvatar, PersonAvatar } from './author';
import { FloatingHearts, haptic } from './effects';
import { StickerPicker } from './sticker-picker';
import { AppText } from './ui';

/** Heart button + who hearted it. */
export function HeartBar({ kind, id }: { kind: HeartTarget; id: string }) {
  const { hearts, comments, people, me, toggleHeart } = useMemories();
  const mine = hearts.filter((h) => h.kind === kind && h.targetId === id);
  const liked = mine.some((h) => h.userId === me);
  const count = comments.filter((c) => c.kind === kind && c.targetId === id).length;

  const [burst, setBurst] = useState(0);
  const toggle = () => {
    if (!liked) {
      setBurst((b) => b + 1);
      haptic('medium');
    } else haptic('light');
    toggleHeart(kind, id).catch((e) => notify('Could not save', errorMessage(e)));
  };

  return (
    <View style={styles.bar}>
      <View>
      <FloatingHearts burst={burst} />
      <Pressable
        onPress={toggle}
        style={({ pressed }) => [styles.heartBtn, liked && styles.heartOn, pressed && { transform: [{ scale: 0.94 }] }]}
        accessibilityRole="button"
        accessibilityLabel={liked ? 'Remove heart' : 'Add heart'}>
        <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.onAccent : colors.accent} />
        <AppText variant="bodyBold" color={liked ? colors.onAccent : colors.accent}>
          {mine.length}
        </AppText>
      </Pressable>
      </View>
      <View style={styles.likers}>
        {mine.map((h, i) =>
          people[h.userId] ? (
            <View key={h.userId} style={i ? { marginLeft: -6 } : null}>
              <PersonAvatar person={people[h.userId]} size={24} />
            </View>
          ) : null,
        )}
      </View>
      <View style={{ flex: 1 }} />
      <Ionicons name="chatbubble-outline" size={18} color={colors.textSecondary} />
      <AppText variant="caption" color={colors.textSecondary}>
        {count}
      </AppText>
    </View>
  );
}

/** Thread of notes from both of you under a memory. */
export function CommentThread({
  kind,
  id,
  title = 'Our notes',
  empty = 'How did this day feel? Leave a little note for each other.',
  placeholder = 'Write a note…',
}: {
  kind: Target;
  id: string;
  title?: string;
  empty?: string;
  placeholder?: string;
}) {
  const { comments, people, me, addComment, deleteComment } = useMemories();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [picker, setPicker] = useState(false);
  const thread = comments.filter((c) => c.kind === kind && c.targetId === id);

  const send = async (body = text) => {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      await addComment(kind, id, body);
      if (body === text) setText('');
    } catch (e) {
      notify('Could not send', errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    if (!(await confirm('Delete this note?', 'It will disappear for both of you.'))) return;
    deleteComment(id).catch((e) => notify('Could not delete', errorMessage(e)));
  };

  return (
    <View style={{ gap: 12 }}>
      <AppText variant="titleMedium">{title}</AppText>

      {thread.length === 0 && (
        <AppText variant="caption" color={colors.textSecondary}>
          {empty}
        </AppText>
      )}

      {thread.map((c) => {
        const person = people[c.userId];
        const own = c.userId === me;
        return (
          <View key={c.id} style={[styles.row, own && styles.rowOwn]}>
            <AuthorAvatar userId={c.userId} size={32} />
            {(() => {
              const note = parseNote(c.body);
              if (note.kind !== 'text') {
                // Stickers and GIFs float on their own, without a bubble.
                const w = note.kind === 'sticker' ? 110 : Math.min(220, note.width);
                const h = note.kind === 'sticker' ? 110 : (w * note.height) / Math.max(1, note.width);
                return (
                  <View style={[styles.media, own && { alignItems: 'flex-end' }]}>
                    <Image
                      source={{ uri: note.url }}
                      style={{ width: w, height: h, borderRadius: note.kind === 'gif' ? 16 : 0 }}
                      contentFit="contain"
                      transition={200}
                      accessibilityLabel={note.kind === 'sticker' ? 'Sticker' : 'GIF'}
                    />
                    <AppText variant="label" color={colors.textSecondary}>
                      {person?.name ?? 'Someone'} · {timeAgo(c.createdAt)}
                    </AppText>
                  </View>
                );
              }
              return (
                <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                  <View style={styles.meta}>
                    <AppText variant="label" color={own ? colors.onAccent : colors.accent}>
                      {person?.name ?? 'Someone'}
                    </AppText>
                    <AppText variant="label" color={own ? 'rgba(255,255,255,0.75)' : colors.textSecondary}>
                      {timeAgo(c.createdAt)}
                    </AppText>
                  </View>
                  <AppText color={own ? colors.onAccent : colors.text}>{c.body}</AppText>
                </View>
              );
            })()}
            {own && (
              <Pressable onPress={() => remove(c.id)} hitSlop={8} accessibilityLabel="Delete note">
                <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        );
      })}

      <View style={styles.composer}>
        <Pressable
          onPress={() => setPicker(true)}
          style={({ pressed }) => [styles.stickerBtn, pressed && { opacity: 0.7 }]}
          accessibilityLabel="Send a sticker or GIF">
          <Ionicons name="happy-outline" size={22} color={colors.accent} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          multiline
          maxLength={2000}
          style={styles.input}
          onKeyPress={(e) => {
            // Enter sends on web; Shift+Enter makes a new line.
            const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
            if (ev.key === 'Enter' && !ev.shiftKey) {
              (e as unknown as { preventDefault?: () => void }).preventDefault?.();
              send();
            }
          }}
        />
        <Pressable
          onPress={() => send()}
          disabled={!text.trim() || sending}
          style={[styles.send, (!text.trim() || sending) && { opacity: 0.4 }]}
          accessibilityLabel="Send note">
          <Ionicons name="send" size={18} color={colors.onAccent} />
        </Pressable>
      </View>

      <StickerPicker
        visible={picker}
        onClose={() => setPicker(false)}
        onPick={(p) => send(p.kind === 'sticker' ? stickerNote(p.code) : gifNote(p))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  heartOn: { backgroundColor: colors.accent },
  likers: { flexDirection: 'row' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  rowOwn: { flexDirection: 'row-reverse' },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, gap: 2 },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  bubbleOther: { backgroundColor: colors.surface, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.border },
  meta: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  media: { maxWidth: '78%', gap: 4 },
  stickerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
