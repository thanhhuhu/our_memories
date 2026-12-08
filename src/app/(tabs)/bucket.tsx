import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { celebrate, FadeIn, haptic } from '@/components/effects';
import { RefreshScrollView } from '@/components/refresh-scroll';
import { AuthorAvatar } from '@/components/author';
import { AppText, Card, Chip } from '@/components/ui';
import { colors, fonts, shadow, spacing } from '@/constants/theme';
import { useMemories, type BucketItem } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { formatDate } from '@/utils/date';
import { formatVNDShort } from '@/utils/money';
import { errorMessage } from '@/utils/errors';

const IDEAS = ['Đi Đà Nẵng', 'Học nấu phở', 'Ngắm bình minh cùng nhau', 'Chụp ảnh photobooth', 'Đi xem concert'];

/** Things we want to do together. Tick them off — and turn them into memories. */
export default function BucketScreen() {
  const { bucket, savings, todos, comments, addBucketItem, setBucketDone, deleteBucketItem } = useMemories();
  const [text, setText] = useState('');
  const [tab, setTab] = useState<'todo' | 'done'>('todo');
  const [adding, setAdding] = useState(false);

  const todo = bucket.filter((b) => !b.done);
  const done = bucket.filter((b) => b.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const list = tab === 'todo' ? todo : done;

  const add = async (title = text) => {
    if (!title.trim() || adding) return;
    setAdding(true);
    try {
      await addBucketItem(title);
      setText('');
      setTab('todo');
    } catch (e) {
      notify('Could not add', errorMessage(e));
    } finally {
      setAdding(false);
    }
  };

  const toggle = (item: BucketItem) => {
    if (!item.done) celebrate();
    else haptic('light');
    setBucketDone(item.id, !item.done).catch((e) => notify('Could not save', errorMessage(e)));
  };

  const remove = async (item: BucketItem) => {
    if (!(await confirm(`Remove "${item.title}"?`, 'It will disappear from the list for both of you.', 'Remove'))) return;
    deleteBucketItem(item.id).catch((e) => notify('Could not delete', errorMessage(e)));
  };

  const makeMemory = (item: BucketItem) =>
    router.push({ pathname: '/new-memory', params: { title: item.title, bucketId: item.id } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <RefreshScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 2 }}>
          <AppText variant="titleLarge">Our wishes</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {todo.length} to do · {done.length} done together
          </AppText>
        </View>

        <View style={styles.addRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Something to do together…"
            placeholderTextColor={colors.textSecondary}
            onSubmitEditing={() => add()}
            returnKeyType="done"
            maxLength={200}
            style={styles.input}
          />
          <Pressable
            onPress={() => add()}
            disabled={!text.trim() || adding}
            style={[styles.addBtn, (!text.trim() || adding) && { opacity: 0.4 }]}
            accessibilityLabel="Add wish">
            <Ionicons name="add" size={26} color={colors.onAccent} />
          </Pressable>
        </View>

        <View style={styles.tabs}>
          <Chip label={`To do (${todo.length})`} active={tab === 'todo'} onPress={() => setTab('todo')} />
          <Chip label={`Done (${done.length})`} active={tab === 'done'} onPress={() => setTab('done')} />
        </View>

        {list.length === 0 && tab === 'todo' && (
          <Card style={styles.empty}>
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              Nothing on the list yet. Some ideas:
            </AppText>
            <View style={styles.ideas}>
              {IDEAS.map((idea) => (
                <Chip key={idea} label={`+ ${idea}`} onPress={() => add(idea)} />
              ))}
            </View>
          </Card>
        )}
        {list.length === 0 && tab === 'done' && (
          <AppText color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 24 }}>
            Tick something off and it will show up here 💕
          </AppText>
        )}

        {list.map((item, i) => (
          <FadeIn key={item.id} index={i} style={styles.item}>
            <Pressable
              onPress={() => toggle(item)}
              hitSlop={8}
              style={[styles.check, item.done && styles.checkOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              accessibilityLabel={item.title}>
              {item.done && <Ionicons name="checkmark" size={18} color={colors.onAccent} />}
            </Pressable>

            <View style={{ flex: 1, gap: 4 }}>
              <Pressable
                onPress={() => router.push({ pathname: '/wish/[id]', params: { id: item.id } })}
                style={{ gap: 4 }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.title}`}>
                <AppText variant="bodyBold" style={item.done && styles.doneText}>
                  {item.title}
                </AppText>
                <WishSummary
                  item={item}
                  saved={savings.filter((x) => x.itemId === item.id).reduce((n, x) => n + x.amount, 0)}
                  todoCount={todos.filter((t) => t.itemId === item.id && !t.done).length}
                  noteCount={comments.filter((c) => c.kind === 'wish' && c.targetId === item.id).length}
                />
              </Pressable>
              <View style={styles.meta}>
                <AuthorAvatar userId={item.createdBy} size={18} />
                {item.done && item.doneAt ? (
                  <AppText variant="label" color={colors.textSecondary}>
                    Done {formatDate(item.doneAt)}
                  </AppText>
                ) : null}
              </View>
              {item.done &&
                (item.memoryId ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/memory/[id]', params: { id: item.memoryId! } })}
                    hitSlop={6}>
                    <AppText variant="caption" color={colors.accent}>
                      View memory →
                    </AppText>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => makeMemory(item)} hitSlop={6} style={styles.memoryBtn}>
                    <Ionicons name="camera-outline" size={16} color={colors.accent} />
                    <AppText variant="caption" color={colors.accent}>
                      Turn into a memory
                    </AppText>
                  </Pressable>
                ))}
            </View>

            <View style={{ alignItems: 'center', gap: 14 }}>
              <Pressable onPress={() => remove(item)} hitSlop={8} accessibilityLabel="Remove wish">
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
              <Pressable onPress={() => router.push({ pathname: '/wish/[id]', params: { id: item.id } })} hitSlop={8} accessibilityLabel="Details">
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          </FadeIn>
        ))}
      </RefreshScrollView>
    </SafeAreaView>
  );
}

/** One line under a wish: place · date · savings progress · open items · notes. */
function WishSummary({ item, saved, todoCount, noteCount }: { item: BucketItem; saved: number; todoCount: number; noteCount: number }) {
  const bits: string[] = [];
  if (item.place) bits.push(`📍 ${item.place}`);
  if (item.targetDate && !item.done) bits.push(`🗓 ${formatDate(item.targetDate)}`);
  if (item.budget) bits.push(`💰 ${formatVNDShort(saved)}/${formatVNDShort(item.budget)}`);
  else if (saved) bits.push(`💰 ${formatVNDShort(saved)}`);
  if (todoCount) bits.push(`🛍 ${todoCount}`);
  if (noteCount) bits.push(`💬 ${noteCount}`);
  const pct = item.budget ? Math.min(1, Math.max(0, saved / item.budget)) : 0;
  if (!bits.length) {
    return (
      <AppText variant="label" color={colors.textSecondary}>
        Tap to add details, budget, things to buy…
      </AppText>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color={colors.textSecondary}>
        {bits.join('  ·  ')}
      </AppText>
      {item.budget ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct * 100}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, backgroundColor: colors.soft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.tabBarSpace, gap: 16 },
  addRow: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  addBtn: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', gap: 8 },
  empty: { padding: 18, gap: 12 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
    ...shadow,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  doneText: { textDecorationLine: 'line-through', color: colors.textSecondary },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  memoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
});
