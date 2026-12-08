import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { forgetPhotoUrl, getPhotoUrl, isDirectUri, photosWithoutThumb, thumbPathOf } from './photo-urls';
import { PHOTO_BUCKET, supabase } from './supabase';

/** `gif: true` = an animated GIF kept as-is (not turned into a still JPEG). */
export type PickedPhoto = { uri: string; gif?: boolean };

const MAX_SIDE = 1600; // px — keeps each photo around 200–400 KB
const MAX_GIF_BYTES = 8 * 1024 * 1024; // bigger GIFs become a still photo instead

const isGifAsset = (a: ImagePicker.ImagePickerAsset) =>
  a.mimeType === 'image/gif' || /\.gif$/i.test(a.fileName ?? '') || a.uri.startsWith('data:image/gif');

/** Opens the photo library and returns compressed JPEGs (animated GIFs are kept as they are). */
export async function pickPhotos(limit = 10): Promise<PickedPhoto[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 1,
  });
  if (result.canceled) return [];

  const out: PickedPhoto[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    if (isGifAsset(asset) && (asset.fileSize ?? 0) <= MAX_GIF_BYTES) {
      out.push({ uri: asset.uri, gif: true });
      continue;
    }
    const ctx = ImageManipulator.manipulate(asset.uri);
    const { width = 0, height = 0 } = asset;
    if (width > MAX_SIDE || height > MAX_SIDE) {
      ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
    out.push({ uri: saved.uri });
  }
  return out;
}

const THUMB_SIDE = 400; // px, the shorter side — sharp enough for cards and grids
const CACHE_FOREVER = '31536000'; // photo paths never change, so browsers may keep them for a year

/** Makes a small JPEG (shorter side 400px) from a local/remote image URI. */
async function makeThumb(uri: string): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).renderAsync();
  const { width, height } = ref;
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height && Math.min(width, height) > THUMB_SIDE) {
    ctx.resize(width <= height ? { width: THUMB_SIDE } : { height: THUMB_SIDE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return saved.uri;
}

async function putObject(path: string, uri: string, upsert = false, contentType = 'image/jpeg') {
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase!.storage.from(PHOTO_BUCKET).upload(path, body, {
    contentType,
    cacheControl: CACHE_FOREVER,
    upsert,
  });
  if (error) throw error;
}

/** Animated GIFs get no still thumbnail, so lists show them moving too. */
export const isGifPath = (path: string) => /\.gif$/i.test(path);

/**
 * Uploads one compressed photo (+ its 400px thumbnail) to Supabase Storage
 * and returns the photo's storage path. GIFs are uploaded unchanged, without a thumbnail.
 */
export async function uploadPhoto(uri: string, folder: string, opts: { gif?: boolean } = {}): Promise<string> {
  if (!supabase) return uri; // local mode: keep the local URI
  const name = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (opts.gif) {
    const path = `${name}.gif`;
    await putObject(path, uri, false, 'image/gif');
    return path;
  }
  const path = `${name}.jpg`;
  await putObject(path, uri);
  try {
    await putObject(thumbPathOf(path), await makeThumb(uri));
  } catch {
    // A missing thumbnail is fine: lists fall back to the original.
  }
  return path;
}

/** Deletes photos together with their thumbnails. */
export async function deletePhotos(paths: string[]) {
  const stored = paths.filter((p) => !isDirectUri(p));
  if (!supabase || stored.length === 0) return;
  await supabase.storage.from(PHOTO_BUCKET).remove([...stored, ...stored.map(thumbPathOf)]);
}

/**
 * Creates thumbnails for photos uploaded before thumbnails existed.
 * Returns how many were created. `onProgress(done, total)` is called as it goes.
 */
export async function createMissingThumbs(paths: string[], onProgress?: (done: number, total: number) => void) {
  if (!supabase) return 0;
  const todo = await photosWithoutThumb([...new Set(paths.filter((p) => !isDirectUri(p) && !isGifPath(p)))]);
  let done = 0;
  onProgress?.(0, todo.length);
  for (const path of todo) {
    const url = await getPhotoUrl(path, 'full');
    if (url) {
      try {
        // Load the original through a local object URL so image processing works on web.
        const blob = await (await fetch(url)).blob();
        const local = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : url;
        await putObject(thumbPathOf(path), await makeThumb(local), true);
        if (local !== url) URL.revokeObjectURL(local);
        forgetPhotoUrl(thumbPathOf(path));
      } catch {
        // skip this one, keep going
      }
    }
    done += 1;
    onProgress?.(done, todo.length);
  }
  return todo.length;
}

/** Picks one photo and returns a 400×400 centre-cropped JPEG for a profile picture. */
export async function pickAvatar(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const { uri, width = 0, height = 0 } = result.assets[0];
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height) {
    const side = Math.min(width, height);
    ctx.crop({ originX: Math.round((width - side) / 2), originY: Math.round((height - side) / 2), width: side, height: side });
  }
  ctx.resize({ width: 400 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

const SNAP_SIDE = 1080;

/**
 * Takes a photo with the camera (or picks one) for a snap: centre-cropped square, 1080px JPEG.
 * On a phone's browser `camera` opens the camera app straight away.
 */
export async function takeSnapPhoto(source: 'camera' | 'library'): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    // Web: open the camera straight from the tap (no awaits before it, or Safari may block it).
    const perm = Platform.OS === 'web' ? null : await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (perm && !perm.granted && perm.canAskAgain === false) throw new Error('Camera access is off. Turn it on in Settings.');
    result = await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.back });
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets[0]) return null;
  const { uri, width = 0, height = 0 } = result.assets[0];
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height) {
    const side = Math.min(width, height);
    ctx.crop({ originX: Math.round((width - side) / 2), originY: Math.round((height - side) / 2), width: side, height: side });
    if (side > SNAP_SIDE) ctx.resize({ width: SNAP_SIDE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}
