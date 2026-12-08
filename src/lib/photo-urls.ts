import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { PHOTO_BUCKET, supabase } from './supabase';

/**
 * Links to private photos.
 *
 * - Every photo has a small version next to it: "a/123.jpg" → "a/123.thumb.jpg" (400px).
 *   Lists ask for `thumb`, the full-screen viewer for `full`. Old photos without a
 *   thumbnail fall back to the original automatically.
 * - Links are requested in batches (one request for a whole screen of photos) and are
 *   valid for 7 days. We keep reusing the *same* link for 6 days, so the browser and the
 *   service worker can serve the image from cache instead of downloading it again.
 */
export type PhotoSize = 'thumb' | 'full';

const VALID_SECONDS = 7 * 24 * 3600;
const REUSE_MS = 6 * 24 * 3600 * 1000;
const MISSING_MS = 24 * 3600 * 1000; // remember "no thumbnail" for a day
const STORE_KEY = 'our-memories/photo-urls/v1';
const BATCH = 100;

type Entry = { url: string | null; until: number };
const cache = new Map<string, Entry>();

export const isDirectUri = (p: string) => /^(https?:|data:|blob:|file:)/.test(p);
const isGif = (p: string) => /\.gif$/i.test(p);
export const thumbPathOf = (path: string) => path.replace(/(\.[a-z0-9]+)?$/i, '.thumb.jpg');

// ---------- persistence ----------
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const now = Date.now();
    const obj: Record<string, Entry> = {};
    cache.forEach((v, k) => {
      if (v.until > now) obj[k] = v;
    });
    const raw = JSON.stringify(obj);
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(STORE_KEY, raw);
      } catch {
        // storage full or blocked — the in-memory cache still works
      }
    } else {
      AsyncStorage.setItem(STORE_KEY, raw).catch(() => {});
    }
  }, 500);
}

function hydrate(raw: string | null) {
  if (!raw) return;
  try {
    const now = Date.now();
    for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, Entry>)) {
      if (v && v.until > now && !cache.has(k)) cache.set(k, v);
    }
  } catch {
    // ignore a corrupt cache
  }
}

if (Platform.OS === 'web') {
  try {
    hydrate(typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_KEY) : null);
  } catch {
    // private mode etc.
  }
} else {
  AsyncStorage.getItem(STORE_KEY).then(hydrate, () => {});
}

export function clearPhotoUrlCache() {
  cache.clear();
  if (Platform.OS === 'web') {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {}
  } else {
    AsyncStorage.removeItem(STORE_KEY).catch(() => {});
  }
}

/** Forget one object's link (e.g. after a thumbnail was just created). */
export function forgetPhotoUrl(storagePath: string) {
  cache.delete(storagePath);
  persist();
}

// ---------- batching ----------
let pending = new Map<string, ((url: string | null) => void)[]>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;

async function flush() {
  flushTimer = undefined;
  const batch = pending;
  pending = new Map();
  const paths = [...batch.keys()];
  for (let i = 0; i < paths.length; i += BATCH) {
    const chunk = paths.slice(i, i + BATCH);
    let results: { path: string | null; signedUrl: string | null; error: string | null }[] = [];
    try {
      const { data, error } = await supabase!.storage.from(PHOTO_BUCKET).createSignedUrls(chunk, VALID_SECONDS);
      if (error) throw error;
      results = (data ?? []) as typeof results;
    } catch {
      // Network error: don't remember anything, just answer "no link" for now.
      chunk.forEach((p) => batch.get(p)?.forEach((r) => r(null)));
      continue;
    }
    const now = Date.now();
    chunk.forEach((p, j) => {
      const item = results.find((x) => x.path === p) ?? results[j];
      const url = item && !item.error && item.signedUrl ? item.signedUrl : null;
      cache.set(p, { url, until: now + (url ? REUSE_MS : MISSING_MS) });
      batch.get(p)?.forEach((r) => r(url));
    });
  }
  persist();
}

function resolveObject(storagePath: string): Promise<string | null> {
  const hit = cache.get(storagePath);
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.url);
  return new Promise((resolve) => {
    const list = pending.get(storagePath) ?? [];
    list.push(resolve);
    pending.set(storagePath, list);
    if (!flushTimer) flushTimer = setTimeout(flush, 16); // gather everything one render asks for
  });
}

// ---------- public API ----------
/** Already known link (no request). `undefined` = not known yet. */
export function cachedPhotoUrl(path: string, size: PhotoSize = 'thumb'): string | null | undefined {
  if (isDirectUri(path)) return path;
  if (isGif(path)) size = 'full'; // GIFs have no thumbnail
  if (!supabase) return null;
  const now = Date.now();
  if (size === 'thumb') {
    const t = cache.get(thumbPathOf(path));
    if (t && t.until > now) {
      if (t.url) return t.url;
      const f = cache.get(path);
      return f && f.until > now ? f.url : undefined;
    }
    return undefined;
  }
  const f = cache.get(path);
  return f && f.until > now ? f.url : undefined;
}

/** Link to a photo; the thumbnail falls back to the original when it doesn't exist. */
export async function getPhotoUrl(path: string, size: PhotoSize = 'full'): Promise<string | null> {
  if (isDirectUri(path)) return path;
  if (isGif(path)) size = 'full'; // GIFs have no thumbnail
  if (!supabase) return null;
  if (size === 'thumb') {
    const thumb = await resolveObject(thumbPathOf(path));
    if (thumb) return thumb;
  }
  return resolveObject(path);
}

/** Which of these photos have no thumbnail yet (one batched request). */
export async function photosWithoutThumb(paths: string[]): Promise<string[]> {
  const results = await Promise.all(paths.map((p) => resolveObject(thumbPathOf(p)).then((u) => (u ? null : p))));
  return results.filter((p): p is string => !!p);
}
