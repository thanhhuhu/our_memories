// Shared helpers for the push-notification functions (files starting with "_" are not endpoints).
const webpush = require('web-push');
const { createClient } = require('@supabase/supabase-js');

function env(name) {
  const v = process.env[name] && process.env[name].trim();
  if (!v) throw new Error(`Missing environment variable ${name} (see README section 7)`);
  return v;
}

let db;
/** Supabase with the service-role key: can read everyone's subscriptions. Server only. */
function admin() {
  if (!db) {
    const url = new URL(env('EXPO_PUBLIC_SUPABASE_URL')).origin;
    db = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return db;
}

let vapidReady = false;
function setupVapid() {
  if (vapidReady) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:noreply@example.com',
    env('EXPO_PUBLIC_VAPID_PUBLIC_KEY'),
    env('VAPID_PRIVATE_KEY'),
  );
  vapidReady = true;
}

/**
 * Sends `message` ({ title, body, url, tag }) to every saved device, optionally only some users'.
 * Devices that no longer exist are removed. Returns how many were sent.
 */
async function sendToDevices(message, { onlyUser, exceptUser } = {}) {
  setupVapid();
  let q = admin().from('push_subscriptions').select('endpoint, p256dh, auth, user_id');
  if (onlyUser) q = q.eq('user_id', onlyUser);
  if (exceptUser) q = q.neq('user_id', exceptUser);
  const { data, error } = await q;
  if (error) throw error;
  const payload = JSON.stringify(message);
  let sent = 0;
  const gone = [];
  await Promise.all(
    (data || []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
        sent += 1;
      } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) gone.push(s.endpoint);
        else console.error('push failed', e && e.statusCode, e && e.body);
      }
    }),
  );
  if (gone.length) await admin().from('push_subscriptions').delete().in('endpoint', gone);
  return sent;
}

/** Reads a JSON body whether or not Vercel already parsed it. */
async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/** Constant-time-ish string compare. */
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

module.exports = { admin, env, sendToDevices, readJson, same };
