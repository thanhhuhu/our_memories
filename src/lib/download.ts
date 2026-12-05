import { Linking, Platform } from 'react-native';

import { getPhotoUrl } from './photo-urls';

/** "Sunset at Tuyền Lâm" → "sunset-at-tuyen-lam" */
export function safeFileName(text: string) {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'photo'
  );
}

/**
 * Saves the original photo.
 * - Phone browsers (iPhone Safari, Android Chrome): opens the share sheet → "Save Image" / "Save to Photos".
 * - Desktop browsers: downloads the file.
 * - Native app: opens the photo in the browser, where it can be saved.
 */
export async function downloadPhoto(path: string, name: string) {
  const url = await getPhotoUrl(path, 'full');
  if (!url) throw new Error('Could not get the photo link.');
  const fileName = `${safeFileName(name)}.jpg`;

  if (Platform.OS !== 'web') {
    await Linking.openURL(url);
    return;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });

  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (isTouch && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // user closed the sheet
      // otherwise fall through to a normal download
    }
  }

  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
