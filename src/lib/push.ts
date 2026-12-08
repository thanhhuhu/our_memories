// Web push notifications: the browser gives us a "subscription" (an address on Apple's / Google's push
// service), we store it in Supabase, and the server in api/ sends notifications to it.
import { Platform } from 'react-native';

import { supabase } from './supabase';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY?.trim();

export type PushState =
  | 'unsupported' // native app, old browser, or not set up (no key)
  | 'needs-install' // iPhone/iPad: only works after "Add to Home Screen"
  | 'denied' // the person blocked notifications for this site
  | 'off'
  | 'on';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const isIOS = () => isWeb && /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  isWeb && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

export const pushConfigured = !!VAPID_PUBLIC_KEY && !!supabase;

function base64UrlToBytes(s: string) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  // The service worker is only installed in the deployed app (not in `expo start`).
  const now = await navigator.serviceWorker.getRegistration();
  if (now) return now;
  // Right after the first load it may still be installing: wait a moment.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
}

export async function getPushState(): Promise<PushState> {
  if (!isWeb || !pushConfigured) return 'unsupported';
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Asks for permission (must be called from a tap) and saves this device. */
export async function enablePush(): Promise<PushState> {
  if (!isWeb || !pushConfigured || !supabase) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = await registration();
  if (!reg) throw new Error('The app is still installing. Reload the page and try again.');
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY!) }));
  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: json.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' },
  );
  if (error) throw error;
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const reg = isWeb ? await registration() : null;
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe().catch(() => false);
  }
  return 'off';
}

/** Asks the server to send a test notification to this account's devices. */
export async function sendTestPush() {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (!token) throw new Error('Sign in first.');
  const res = await fetch('/api/push-test', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  const body = (await res.json().catch(() => ({}))) as { sent?: number; error?: string };
  if (!res.ok) throw new Error(body.error ?? `Server error (${res.status})`);
  return body.sent ?? 0;
}
