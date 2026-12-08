import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { couple } from '@/config';
import { colors, fonts } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { formatDate } from '@/utils/date';

import { AppText, Button, CoupleAvatars } from './ui';

/** 01 · Unlock — sign in with one of your two Supabase accounts. */
export function LoginScreen() {
  const { signIn, sendPasswordReset } = useMemories();
  const [info, setInfo] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email || !password) return;
    setBusy(true);
    setError(null);
    const err = await signIn(email.trim(), password);
    setBusy(false);
    if (err) setError(err === 'Invalid login credentials' ? 'Wrong email or password' : err);
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Type your email above first, then tap “Forgot password?”');
      return;
    }
    setBusy(true);
    const err = await sendPasswordReset(email.trim());
    setBusy(false);
    if (err) setError(err);
    else setInfo('Check your inbox — we sent a link to set a new password.');
  };

  return (
    <LinearGradient colors={[colors.soft, colors.bg]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.hero}>
            <CoupleAvatars size={88} />
            <AppText variant="hero" style={{ marginTop: 10 }}>
              Our Memories
            </AppText>
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              A home for all our days together
            </AppText>
            <View style={styles.since}>
              <Ionicons name="heart" size={14} color={colors.accent} />
              <AppText variant="caption" color={colors.accent}>
                {couple.names} · since {formatDate(couple.startDate)}
              </AppText>
            </View>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Ionicons name="mail-outline" size={20} color={colors.accent} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                style={styles.input}
              />
            </View>
            <View style={styles.field}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.accent} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry
                autoComplete="current-password"
                onSubmitEditing={submit}
                style={styles.input}
              />
            </View>
            {error ? (
              <AppText variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
                {error}
              </AppText>
            ) : null}
            {info ? (
              <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                {info}
              </AppText>
            ) : null}
            {busy ? (
              <ActivityIndicator color={colors.accent} style={{ height: 54 }} />
            ) : (
              <Button label="Unlock" onPress={submit} disabled={!email || !password} />
            )}
            <Pressable onPress={forgot} disabled={busy} style={styles.link} accessibilityRole="button">
              <AppText variant="caption" color={colors.accent}>
                Forgot password?
              </AppText>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

/** Shown after opening a password-reset link: choose a new password. */
export function NewPasswordScreen() {
  const { changePassword, signOut } = useMemories();
  return (
    <LinearGradient colors={[colors.soft, colors.bg]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={[styles.wrap, { justifyContent: 'center' }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ alignItems: 'center', gap: 8, marginBottom: 24 }}>
            <Ionicons name="key-outline" size={40} color={colors.accent} />
            <AppText variant="titleLarge">Set a new password</AppText>
          </View>
          <PasswordForm onSave={changePassword} label="Save new password" />
          <Pressable onPress={signOut} style={styles.link}>
            <AppText variant="caption" color={colors.textSecondary}>
              Cancel
            </AppText>
          </Pressable>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

/** Two password fields + save button. Used on the reset screen and in the Us tab. */
export function PasswordForm({ onSave, label = 'Change password' }: { onSave: (pw: string) => Promise<string | null>; label?: string }) {
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const save = async () => {
    setMsg(null);
    if (pw.length < 6) return setMsg({ text: 'Use at least 6 characters', ok: false });
    if (pw !== again) return setMsg({ text: 'The two passwords don’t match', ok: false });
    setBusy(true);
    const err = await onSave(pw);
    setBusy(false);
    if (err) setMsg({ text: err, ok: false });
    else {
      setPw('');
      setAgain('');
      setMsg({ text: 'Password updated ✨', ok: true });
    }
  };

  return (
    <View style={styles.form}>
      {[
        { value: pw, set: setPw, placeholder: 'New password' },
        { value: again, set: setAgain, placeholder: 'Repeat new password' },
      ].map((f) => (
        <View key={f.placeholder} style={styles.field}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.accent} />
          <TextInput
            value={f.value}
            onChangeText={f.set}
            placeholder={f.placeholder}
            placeholderTextColor={colors.textSecondary}
            secureTextEntry
            autoComplete="new-password"
            style={styles.input}
          />
        </View>
      ))}
      {msg ? (
        <AppText variant="caption" color={msg.ok ? colors.textSecondary : colors.accent} style={{ textAlign: 'center' }}>
          {msg.text}
        </AppText>
      ) : null}
      {busy ? <ActivityIndicator color={colors.accent} style={{ height: 54 }} /> : <Button label={label} variant="secondary" onPress={save} disabled={!pw || !again} />}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  wrap: { flex: 1, paddingHorizontal: 24, paddingBottom: 32 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  since: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  form: { gap: 12 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
});
