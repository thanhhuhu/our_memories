// Animated stickers (Google's Noto Animated Emoji, CC BY 4.0) and GIF search (GIPHY, optional).

/** Love-themed animated emoji. `code` is the Noto file name, `char` is shown in the picker. */
export const STICKERS: { code: string; char: string }[] = [
  { code: '1f970', char: '🥰' },
  { code: '1f60d', char: '😍' },
  { code: '1f618', char: '😘' },
  { code: '1f917', char: '🤗' },
  { code: '1f60a', char: '😊' },
  { code: '1f97a', char: '🥺' },
  { code: '1f633', char: '😳' },
  { code: '1f92d', char: '🤭' },
  { code: '1f602', char: '😂' },
  { code: '1f923', char: '🤣' },
  { code: '1f61c', char: '😜' },
  { code: '1f60e', char: '😎' },
  { code: '1f929', char: '🤩' },
  { code: '1f973', char: '🥳' },
  { code: '1f62d', char: '😭' },
  { code: '1f620', char: '😠' },
  { code: '1f914', char: '🤔' },
  { code: '1f634', char: '😴' },
  { code: '1f924', char: '🤤' },
  { code: '1f63b', char: '😻' },
  { code: '2764_fe0f', char: '❤️' },
  { code: '1f496', char: '💖' },
  { code: '1f495', char: '💕' },
  { code: '1f493', char: '💓' },
  { code: '1f498', char: '💘' },
  { code: '1f48c', char: '💌' },
  { code: '1f48b', char: '💋' },
  { code: '1f339', char: '🌹' },
  { code: '1f382', char: '🎂' },
  { code: '1f381', char: '🎁' },
  { code: '1f389', char: '🎉' },
  { code: '2728', char: '✨' },
  { code: '1f31f', char: '🌟' },
  { code: '1f308', char: '🌈' },
  { code: '1f525', char: '🔥' },
  { code: '1f4af', char: '💯' },
  { code: '1f44d', char: '👍' },
  { code: '1f44f', char: '👏' },
  { code: '1f64f', char: '🙏' },
  { code: '1f37b', char: '🍻' },
  { code: '1f431', char: '🐱' },
];

const STICKER_CODES = new Set(STICKERS.map((s) => s.code));

export const stickerUrl = (code: string) => `https://fonts.gstatic.com/s/e/notoemoji/latest/${code}/512.webp`;

// ---------- GIF search ----------
const GIPHY_KEY = process.env.EXPO_PUBLIC_GIPHY_API_KEY?.trim();
export const gifSearchEnabled = !!GIPHY_KEY;

export type Gif = { id: string; title: string; preview: string; url: string; width: number; height: number };

type GiphyImage = { url?: string; width?: string; height?: string };
type GiphyItem = { id: string; title?: string; images: Record<string, GiphyImage | undefined> };

/** Trending GIFs when `query` is empty. */
export async function searchGifs(query: string, signal?: AbortSignal): Promise<Gif[]> {
  if (!GIPHY_KEY) return [];
  const q = query.trim();
  const params = new URLSearchParams({ api_key: GIPHY_KEY, limit: '24', rating: 'pg-13' });
  if (q) params.set('q', q);
  const res = await fetch(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${params}`, { signal });
  if (!res.ok) throw new Error(`GIF search failed (${res.status})`);
  const json = (await res.json()) as { data?: GiphyItem[] };
  return (json.data ?? []).flatMap((g) => {
    const full = g.images.fixed_width ?? g.images.downsized;
    const small = g.images.fixed_width_small ?? full;
    if (!full?.url || !small?.url) return [];
    return [
      {
        id: g.id,
        title: g.title ?? '',
        preview: small.url,
        url: full.url,
        width: Number(full.width) || 200,
        height: Number(full.height) || 200,
      },
    ];
  });
}

// ---------- In notes (comments) ----------
// A note that is only a sticker or a GIF is stored as text, so no database change is needed:
//   [sticker:1f970]    [gif:200x150:https://media.giphy.com/…]

export type RichNote =
  | { kind: 'sticker'; code: string; url: string }
  | { kind: 'gif'; url: string; width: number; height: number }
  | { kind: 'text'; text: string };

export const stickerNote = (code: string) => `[sticker:${code}]`;
export const gifNote = (g: { url: string; width: number; height: number }) => `[gif:${Math.round(g.width)}x${Math.round(g.height)}:${g.url}]`;

const SAFE_GIF_HOST = /^https:\/\/([a-z0-9-]+\.)*(giphy\.com|gstatic\.com)\//i;

export function parseNote(body: string): RichNote {
  const t = body.trim();
  const s = /^\[sticker:([0-9a-f_]+)\]$/i.exec(t);
  if (s && STICKER_CODES.has(s[1])) return { kind: 'sticker', code: s[1], url: stickerUrl(s[1]) };
  const g = /^\[gif:(\d+)x(\d+):(\S+)\]$/.exec(t);
  if (g && SAFE_GIF_HOST.test(g[3])) return { kind: 'gif', width: Number(g[1]), height: Number(g[2]), url: g[3] };
  return { kind: 'text', text: body };
}

/** Short text for previews/search results. */
export function noteSummary(body: string) {
  const n = parseNote(body);
  if (n.kind === 'sticker') return STICKERS.find((s) => s.code === n.code)?.char ?? 'Sticker';
  if (n.kind === 'gif') return 'GIF';
  return body;
}
