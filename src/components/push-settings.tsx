import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { colors } from '@/constants/theme';
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from '@/lib/push';
import { notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';

const HINT: Record<PushState, string> = {
  unsupported: 'Notifications work in the web app once it is deployed and set up (README section 7).',
  'needs-install': 'On iPhone: open this site in Safari, tap Share → Add to Home Screen, then open the app from your home screen and turn this on.',
  denied: 'Notifications are blocked for this site. Allow them in your browser / phone settings, then come back.',
  off: 'Get a ping when your partner sends a snap, writes in the diary, adds a memory, leaves a note or a heart — and a reminder before your anniversary.',
  on: 'This device gets notifications. Turn them on on each phone you use.',
};

/** Us screen: turn notifications on/off for this device. */
export function PushSettings() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState('unsupported'));
    return () => {
      alive = false;
    };
  }, []);

  const run = async (fn: () => Promise<PushState>) => {
    setBusy(true);
    try {
      setState(await fn());
    } catch (e) {
      notify('Notifications', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      const n = await sendTestPush();
      notify('Sent', n ? `Test sent to ${n} device${n > 1 ? 's' : ''}.` : 'No device of yours has notifications on yet.');
    } catch (e) {
      notify('Could not send', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <Card style={styles.card}>
      <View style={styles.title}>
        <Ionicons name={state === 'on' ? 'notifications' : 'notifications-outline'} size={20} color={colors.accent} />
        <AppText variant="bodyBold" style={{ flex: 1 }}>
          Notifications
        </AppText>
        {state === 'on' && (
          <AppText variant="label" color={colors.accent}>
            ON
          </AppText>
        )}
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {HINT[state]}
      </AppText>
      {state === 'off' && <Button label={busy ? 'Turning on…' : 'Turn on notifications'} onPress={() => run(enablePush)} disabled={busy} />}
      {state === 'on' && (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button label="Send a test" variant="secondary" onPress={test} disabled={busy} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Turn off" variant="secondary" onPress={() => run(disablePush)} disabled={busy} />
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
});
