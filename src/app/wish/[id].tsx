import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthorAvatar } from '@/components/author';
import { CommentThread } from '@/components/comments';
import { DateField } from '@/components/date-field';
import { celebrate } from '@/components/effects';
import { AppText, Button, Card, IconButton, type IconName } from '@/components/ui';
import { colors, fonts, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { confirm, notify } from '@/utils/confirm';
import { daysBetween, formatDate, isValidISO, parseISO, today } from '@/utils/date';
import { errorMessage } from '@/utils/errors';
import { formatVND, parseVND } from '@/utils/money';

/** Everything about one wish: where, when, how much to save, what to buy, and notes from both of you. */
export default function WishScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useMemories();
  const { bucket, todos, savings, people, me } = store;
  const item = bucket.find((b) => b.id === id);

  // Detail form (saved with one button).
  const [title, setTitle] = useState(item?.title ?? '');
  const [place, setPlace] = useState(item?.place ?? '');
  const [targetDate, setTargetDate] = useState(item?.targetDate ?? '');
  const [budget, setBudget] = useState(item?.budget ? String(item.budget) : '');
  const [link, setLink] = useState(item?.link ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [savingDetails, setSavingDetails] = useState(false);

  // Add money / add thing to buy.
  const [amount, setAmount] = useState('');
  const [amountNote, setAmountNote] = useState('');
  const [todoTitle, setTodoTitle] = useState('');
  const [todoPrice, setTodoPrice] = useState('');

  if (!item) {
    return (
      <SafeAreaView style={styles.missing}>
        <AppText>Wish not found.</AppText>
        <Pressable onPress={() => router.replace('/bucket')}>
          <AppText color={colors.accent}>Go to wishes</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  const myTodos = todos.filter((t) => t.itemId === item.id);
  const mySavings = savings.filter((s) => s.itemId === item.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const saved = mySavings.reduce((n, s) => n + s.amount, 0);
  const goal = item.budget ?? 0;
  const pct = goal > 0 ? Math.min(1, Math.max(0, saved / goal)) : 0;
  const toBuyTotal = myTodos.reduce((n, t) => n + (t.price ?? 0), 0);
  const toBuyLeft = myTodos.filter((t) => !t.done).reduce((n, t) => n + (t.price ?? 0), 0);
  const byPerson = Object.values(people).map((p) => ({
    person: p,
    total: mySavings.filter((s) => s.userId === p.id).reduce((n, s) => n + s.amount, 0),
  }));
  const daysLeft = item.targetDate ? daysBetween(today(), parseISO(item.targetDate)) : undefined;

  const budgetValue = budget.trim() ? parseVND(budget) : undefined;
  const budgetOk = !budget.trim() || budgetValue !== undefined;
  const dateOk = !targetDate || isValidISO(targetDate);
  const dirty =
    title.trim() !== item.title ||
    place.trim() !== (item.place ?? '') ||
    targetDate !== (item.targetDate ?? '') ||
    budgetValue !== item.budget ||
    link.trim() !== (item.link ?? '') ||
    note.trim() !== (item.note ?? '');

  const run = (p: Promise<unknown>, what = 'Could not save') => p.catch((e) => notify(what, errorMessage(e)));

  const saveDetails = async () => {
    if (!title.trim() || !budgetOk || !dateOk) return;
    setSavingDetails(true);
    await run(
      store.updateBucketItem(item.id, {
        title: title.trim(),
        place: place.trim() || undefined,
        targetDate: targetDate || undefined,
        budget: budgetValue,
        link: link.trim() || undefined,
        note: note.trim() || undefined,
      }),
    );
    setSavingDetails(false);
  };

  const addMoney = async () => {
    const value = parseVND(amount);
    if (!value) return notify('Amount?', 'Type an amount like 500k, 1,5tr or 2.000.000. Use "-" to take money out.');
    await run(store.addSaving(item.id, value, amountNote));
    setAmount('');
    setAmountNote('');
  };

  const addTodo = async () => {
    if (!todoTitle.trim()) return;
    const price = todoPrice.trim() ? parseVND(todoPrice) : undefined;
    if (todoPrice.trim() && price === undefined) return notify('Price?', 'Type a price like 350k or 1,2tr — or leave it empty.');
    await run(store.addTodo(item.id, todoTitle, price));
    setTodoTitle('');
    setTodoPrice('');
  };

  const remove = async () => {
    if (!(await confirm(`Delete "${item.title}"?`, 'Its notes, savings and to-buy list will be deleted too.'))) return;
    await run(store.deleteBucketItem(item.id).then(() => router.back()), 'Could not delete');
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.nav}>
        <IconButton icon="chevron-back" size={40} onPress={() => (router.canGoBack() ? router.back() : router.replace('/bucket'))} accessibilityLabel="Back" />
        <AppText variant="titleMedium">Wish</AppText>
        <IconButton icon="trash-outline" size={40} onPress={remove} accessibilityLabel="Delete wish" />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Title + done */}
          <View style={styles.titleRow}>
            <Pressable
              onPress={() => {
                if (!item.done) celebrate();
                run(store.setBucketDone(item.id, !item.done));
              }}
              style={[styles.check, item.done && styles.checkOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              hitSlop={8}>
              {item.done && <Ionicons name="checkmark" size={20} color={colors.onAccent} />}
            </Pressable>
            <TextInput value={title} onChangeText={setTitle} style={styles.titleInput} multiline maxLength={200} />
          </View>
          <View style={styles.badges}>
            <AuthorAvatar userId={item.createdBy} size={20} />
            {item.done && item.doneAt ? <Badge icon="checkmark-circle" text={`Done ${formatDate(item.doneAt)}`} /> : null}
            {daysLeft !== undefined && !item.done ? (
              <Badge icon="time-outline" text={daysLeft >= 0 ? `${daysLeft} days to go` : `${-daysLeft} days late`} />
            ) : null}
          </View>
          {item.done &&
            (item.memoryId ? (
              <Button label="View the memory" variant="secondary" onPress={() => router.push({ pathname: '/memory/[id]', params: { id: item.memoryId! } })} />
            ) : (
              <Button label="Turn into a memory" variant="secondary" onPress={() => router.push({ pathname: '/new-memory', params: { title: item.title, bucketId: item.id } })} />
            ))}

          {/* Savings */}
          <Card style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="wallet-outline" size={20} color={colors.accent} />
              <AppText variant="titleMedium">Savings</AppText>
            </View>
            <AppText variant="titleSerif" color={colors.accent}>
              {formatVND(saved)}
              {goal > 0 ? <AppText variant="body" color={colors.textSecondary}>{`  /  ${formatVND(goal)}`}</AppText> : null}
            </AppText>
            {goal > 0 ? (
              <>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct * 100}%` }]} />
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {saved >= goal ? 'Goal reached! 🎉' : `${Math.round(pct * 100)}% · ${formatVND(goal - saved)} to go`}
                </AppText>
              </>
            ) : (
              <AppText variant="caption" color={colors.textSecondary}>
                Set a budget below to track progress.
              </AppText>
            )}
            {byPerson.length > 1 && (
              <View style={styles.people}>
                {byPerson.map(({ person, total }) => (
                  <View key={person.id} style={styles.personChip}>
                    <AuthorAvatar userId={person.id} size={22} />
                    <AppText variant="caption">{formatVND(total)}</AppText>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.addRow}>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="500k, 1,5tr…"
                placeholderTextColor={colors.textSecondary}
                keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
                style={[styles.input, { flex: 0.9 }]}
              />
              <TextInput
                value={amountNote}
                onChangeText={setAmountNote}
                placeholder="Note (optional)"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { flex: 1.1 }]}
                onSubmitEditing={addMoney}
              />
              <Pressable onPress={addMoney} style={styles.addBtn} accessibilityLabel="Add savings">
                <Ionicons name="add" size={24} color={colors.onAccent} />
              </Pressable>
            </View>
            {mySavings.slice(0, 8).map((s) => (
              <View key={s.id} style={styles.line}>
                <AuthorAvatar userId={s.userId} size={22} />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyBold" color={s.amount < 0 ? colors.textSecondary : colors.text}>
                    {s.amount > 0 ? '+' : ''}
                    {formatVND(s.amount)}
                  </AppText>
                  <AppText variant="label" color={colors.textSecondary}>
                    {formatDate(new Date(s.createdAt))}
                    {s.note ? ` · ${s.note}` : ''}
                  </AppText>
                </View>
                {s.userId === me && (
                  <Pressable onPress={() => run(store.deleteSaving(s.id), 'Could not delete')} hitSlop={8} accessibilityLabel="Delete entry">
                    <Ionicons name="close" size={16} color={colors.textSecondary} />
                  </Pressable>
                )}
              </View>
            ))}
          </Card>

          {/* Things to buy / prepare */}
          <Card style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="bag-handle-outline" size={20} color={colors.accent} />
              <AppText variant="titleMedium" style={{ flex: 1 }}>
                To buy & prepare
              </AppText>
              {toBuyTotal > 0 && (
                <AppText variant="caption" color={colors.textSecondary}>
                  {formatVND(toBuyLeft)} left
                </AppText>
              )}
            </View>
            {myTodos.map((t) => (
              <View key={t.id} style={styles.line}>
                <Pressable
                  onPress={() => run(store.toggleTodo(t.id))}
                  style={[styles.smallCheck, t.done && styles.checkOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: t.done }}
                  accessibilityLabel={t.title}
                  hitSlop={8}>
                  {t.done && <Ionicons name="checkmark" size={14} color={colors.onAccent} />}
                </Pressable>
                <AppText style={[{ flex: 1 }, t.done && styles.doneText]}>{t.title}</AppText>
                {t.price !== undefined && (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {formatVND(t.price)}
                  </AppText>
                )}
                <Pressable onPress={() => run(store.deleteTodo(t.id), 'Could not delete')} hitSlop={8} accessibilityLabel={`Remove ${t.title}`}>
                  <Ionicons name="close" size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            ))}
            <View style={styles.addRow}>
              <TextInput
                value={todoTitle}
                onChangeText={setTodoTitle}
                placeholder="Vé máy bay, đồ bơi…"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { flex: 1.4 }]}
                onSubmitEditing={addTodo}
              />
              <TextInput
                value={todoPrice}
                onChangeText={setTodoPrice}
                placeholder="Price"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { flex: 0.8 }]}
                onSubmitEditing={addTodo}
              />
              <Pressable onPress={addTodo} style={styles.addBtn} accessibilityLabel="Add item to buy">
                <Ionicons name="add" size={24} color={colors.onAccent} />
              </Pressable>
            </View>
          </Card>

          {/* Details */}
          <Card style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="information-circle-outline" size={20} color={colors.accent} />
              <AppText variant="titleMedium">Details</AppText>
            </View>
            <Field icon="location-outline" label="Where" value={place} onChangeText={setPlace} placeholder="Đà Nẵng, Hội An…" />
            <View style={{ gap: 6 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                When (target date)
              </AppText>
              <DateField value={targetDate} onChange={setTargetDate} invalid={!dateOk} />
              {targetDate ? (
                <Pressable onPress={() => setTargetDate('')} hitSlop={6}>
                  <AppText variant="label" color={colors.accent}>
                    Clear date
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <Field
              icon="cash-outline"
              label="Budget goal"
              value={budget}
              onChangeText={setBudget}
              placeholder="10tr, 5.000.000…"
              hint={budgetValue !== undefined ? formatVND(budgetValue) : budget.trim() ? 'Not a number I understand' : undefined}
            />
            <View style={{ gap: 6 }}>
              <Field icon="link-outline" label="Link (hotel, ticket, recipe…)" value={link} onChangeText={setLink} placeholder="https://…" autoCapitalize="none" keyboardType="url" />
              {item.link ? (
                <Pressable onPress={() => Linking.openURL(item.link!)} hitSlop={6}>
                  <AppText variant="label" color={colors.accent}>
                    Open link ↗
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <Field icon="document-text-outline" label="Plan / note" value={note} onChangeText={setNote} placeholder="Ideas, plan, things to remember…" multiline />
            <Button
              label={savingDetails ? 'Saving…' : dirty ? 'Save details' : 'Saved'}
              onPress={saveDetails}
              disabled={!dirty || savingDetails || !title.trim() || !budgetOk || !dateOk}
            />
          </Card>

          <CommentThread kind="wish" id={item.id} title="Notes & ideas" empty="Plans, ideas, links — talk it through here." placeholder="Add a note…" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Badge({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.badge}>
      <Ionicons name={icon} size={14} color={colors.accent} />
      <AppText variant="label" color={colors.accent}>
        {text}
      </AppText>
    </View>
  );
}

function Field({
  icon,
  label,
  hint,
  multiline,
  ...input
}: ComponentProps<typeof TextInput> & { icon: IconName; label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={[styles.field, multiline && { alignItems: 'flex-start', paddingVertical: 12, height: undefined, minHeight: 90 }]}>
        <Ionicons name={icon} size={18} color={colors.accent} style={multiline ? { marginTop: 2 } : null} />
        <TextInput
          placeholderTextColor={colors.textSecondary}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[styles.fieldInput, multiline && { minHeight: 66 }]}
          {...input}
        />
      </View>
      {hint ? (
        <AppText variant="label" color={colors.accent}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  content: { paddingHorizontal: spacing.screen, paddingTop: 4, paddingBottom: 48, gap: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titleInput: { flex: 1, fontFamily: fonts.serifBold, fontSize: 26, lineHeight: 32, color: colors.text, padding: 0 },
  check: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  smallCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  doneText: { textDecorationLine: 'line-through', color: colors.textSecondary },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: colors.soft,
  },
  card: { padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.soft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
  people: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  personChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 3,
    paddingRight: 10,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    height: 44,
    minWidth: 0,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  fieldInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
});
