import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { couple } from '@/config';
import type { Tone } from '@/constants/theme';
import { clearPhotoUrlCache } from '@/lib/photo-urls';
import { deletePhotos, uploadPhoto } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { toISO, today } from '@/utils/date';

import { seedChapters, seedMemories, type Chapter, type Memory } from './seed';

export type { Chapter, Memory };
export type Mode = 'cloud' | 'local';
export type Status = 'loading' | 'signedOut' | 'ready';
export type Person = { id: string; name: string; initial: string; tone: Tone; avatar?: string };

/** Things that can have notes. Hearts work on memories and diary entries. */
export type Target = 'memory' | 'entry' | 'wish';
export type HeartTarget = Exclude<Target, 'wish'>;
export type Comment = { id: string; kind: Target; targetId: string; userId: string; body: string; createdAt: string };
export type Heart = { kind: HeartTarget; targetId: string; userId: string };

export type Entry = {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  body: string;
  photos: string[];
  createdAt: string;
  updatedAt: string;
};

export type BucketItem = {
  id: string;
  title: string;
  done: boolean;
  doneAt?: string;
  memoryId?: string;
  createdBy?: string;
  createdAt: string;
  place?: string;
  targetDate?: string;
  /** Money goal in VND. */
  budget?: number;
  link?: string;
  note?: string;
};
export type WishTodo = { id: string; itemId: string; title: string; price?: number; done: boolean; createdBy?: string };
export type Saving = { id: string; itemId: string; userId: string; amount: number; note?: string; createdAt: string };
export type BucketDetails = Partial<Pick<BucketItem, 'title' | 'place' | 'targetDate' | 'budget' | 'link' | 'note'>>;

type ChapterInput = Omit<Chapter, 'id'>;
type MemoryInput = Omit<Memory, 'id' | 'createdBy'>;

type Store = {
  mode: Mode;
  status: Status;
  session: Session | null;
  /** Current user id ("local" in demo mode). */
  me: string;
  chapters: Chapter[];
  memories: Memory[];
  entries: Entry[];
  comments: Comment[];
  hearts: Heart[];
  bucket: BucketItem[];
  todos: WishTodo[];
  savings: Saving[];
  /** The two of you, keyed by user id, in the order you joined. */
  people: Record<string, Person>;
  error: string | null;
  /** Names of migrations that seem not to have been run yet. */
  missing: string[];
  addChapter: (c: ChapterInput) => Promise<Chapter>;
  updateChapter: (id: string, c: ChapterInput) => Promise<void>;
  deleteChapter: (id: string) => Promise<void>;
  addMemory: (m: MemoryInput) => Promise<Memory>;
  /** `removedPhotos` are deleted from storage after the update succeeds. */
  updateMemory: (id: string, m: MemoryInput, removedPhotos?: string[]) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  /** Creates or updates *my* entry for that date. */
  saveEntry: (e: { id?: string; date: string; body: string; photos: string[] }, removedPhotos?: string[]) => Promise<Entry>;
  deleteEntry: (id: string) => Promise<void>;
  addComment: (kind: Target, targetId: string, body: string) => Promise<void>;
  deleteComment: (id: string) => Promise<void>;
  toggleHeart: (kind: HeartTarget, targetId: string) => Promise<void>;
  addBucketItem: (title: string) => Promise<void>;
  updateBucketItem: (id: string, patch: BucketDetails) => Promise<void>;
  setBucketDone: (id: string, done: boolean, memoryId?: string) => Promise<void>;
  deleteBucketItem: (id: string) => Promise<void>;
  addTodo: (itemId: string, title: string, price?: number) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  addSaving: (itemId: string, amount: number, note?: string) => Promise<void>;
  deleteSaving: (id: string) => Promise<void>;
  setMyName: (name: string) => Promise<void>;
  setMyAvatar: (uri: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Email a password-reset link. Returns an error message or null. */
  sendPasswordReset: (email: string) => Promise<string | null>;
  /** Set a new password for the signed-in user. Returns an error message or null. */
  changePassword: (password: string) => Promise<string | null>;
  /** The user opened a password-reset link and must choose a new password. */
  recovering: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const LOCAL_KEY = 'our-memories/v1';
const LOCAL_ME = 'local';
const PERSON_TONES: Tone[] = ['sky', 'rose'];
const CACHE_PREFIX = 'our-memories/cache/';
const SNAPSHOT_VERSION = 1;
type Snapshot = {
  v: number;
  chapters: Chapter[];
  memories: Memory[];
  entries: Entry[];
  comments: Comment[];
  hearts: Heart[];
  bucket: BucketItem[];
  todos: WishTodo[];
  savings: Saving[];
  people: Record<string, Person>;
};
/** A Supabase Realtime change for one row. */
type Change = { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Row; old: Row };

/** Replace the item matching `same` (or add it), optionally keeping the list sorted. */
function upsertBy<T>(list: T[], item: T, same: (x: T) => boolean, sort?: (a: T, b: T) => number): T[] {
  const i = list.findIndex(same);
  const next = i < 0 ? [...list, item] : list.map((x, j) => (j === i ? item : x));
  return sort ? next.sort(sort) : next;
}
const localId = (p: string) => `${p}${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

const COMMENT_TABLES: Record<Target, { table: string; fk: string }> = {
  memory: { table: 'comments', fk: 'memory_id' },
  entry: { table: 'entry_comments', fk: 'entry_id' },
  wish: { table: 'bucket_comments', fk: 'item_id' },
};
const HEART_TABLES: Record<HeartTarget, { table: string; fk: string }> = {
  memory: { table: 'reactions', fk: 'memory_id' },
  entry: { table: 'entry_reactions', fk: 'entry_id' },
};

// ---------- DB row mapping ----------
type Row = Record<string, unknown>;
type ChapterRow = { id: string; title: string; start_date: string; end_date: string | null; tone: string; description: string };
type MemoryRow = {
  id: string;
  chapter_id: string;
  title: string;
  date: string;
  location: string;
  story: string;
  tone: string;
  song: string | null;
  song_url?: string | null;
  photos: string[] | null;
  created_by: string | null;
};
type MemberRow = { user_id: string; name?: string | null; avatar_path?: string | null };

const s = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const n = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  title: r.title,
  startDate: r.start_date,
  endDate: r.end_date ?? undefined,
  tone: r.tone as Tone,
  description: r.description,
});
const chapterRow = (c: ChapterInput) => ({
  title: c.title,
  start_date: c.startDate,
  end_date: c.endDate ?? null,
  tone: c.tone,
  description: c.description,
});
const toMemory = (r: MemoryRow): Memory => ({
  id: r.id,
  chapterId: r.chapter_id,
  title: r.title,
  date: r.date,
  location: r.location,
  story: r.story,
  tone: r.tone as Tone,
  song: r.song ?? undefined,
  songUrl: r.song_url ?? undefined,
  photos: r.photos ?? [],
  createdBy: r.created_by ?? undefined,
});
const memoryRow = (m: MemoryInput, withSongUrl: boolean) => ({
  chapter_id: m.chapterId,
  title: m.title,
  date: m.date,
  location: m.location,
  story: m.story,
  tone: m.tone,
  song: m.song ?? null,
  ...(withSongUrl ? { song_url: m.songUrl ?? null } : null),
  photos: m.photos,
});
const toEntry = (r: Row): Entry => ({
  id: r.id as string,
  userId: r.user_id as string,
  date: r.date as string,
  body: (r.body as string) ?? '',
  photos: (r.photos as string[] | null) ?? [],
  createdAt: r.created_at as string,
  updatedAt: (r.updated_at as string) ?? (r.created_at as string),
});
const toBucket = (r: Row): BucketItem => ({
  id: r.id as string,
  title: r.title as string,
  done: !!r.done,
  doneAt: s(r.done_at),
  memoryId: s(r.memory_id),
  createdBy: s(r.created_by),
  createdAt: r.created_at as string,
  place: s(r.place),
  targetDate: s(r.target_date),
  budget: n(r.budget),
  link: s(r.link),
  note: s(r.note),
});
const bucketPatchRow = (p: BucketDetails) => {
  const out: Row = {};
  if ('title' in p) out.title = p.title;
  if ('place' in p) out.place = p.place || null;
  if ('targetDate' in p) out.target_date = p.targetDate || null;
  if ('budget' in p) out.budget = p.budget ?? null;
  if ('link' in p) out.link = p.link || null;
  if ('note' in p) out.note = p.note || null;
  return out;
};
const toTodo = (r: Row): WishTodo => ({
  id: r.id as string,
  itemId: r.item_id as string,
  title: r.title as string,
  price: n(r.price),
  done: !!r.done,
  createdBy: s(r.created_by),
});
const toSaving = (r: Row): Saving => ({
  id: r.id as string,
  itemId: r.item_id as string,
  userId: r.user_id as string,
  amount: Number(r.amount),
  note: s(r.note),
  createdAt: r.created_at as string,
});
const toComment = (kind: Target, r: Row): Comment => ({
  id: r.id as string,
  kind,
  targetId: r[COMMENT_TABLES[kind].fk] as string,
  userId: r.user_id as string,
  body: r.body as string,
  createdAt: r.created_at as string,
});

function toPeople(rows: MemberRow[], me?: { id: string; email?: string }): Record<string, Person> {
  const out: Record<string, Person> = {};
  rows.forEach((r, i) => {
    const fallback = r.user_id === me?.id ? (me.email?.split('@')[0] ?? 'Me') : (couple.initials[i] ?? '?');
    const name = r.name?.trim() || fallback;
    out[r.user_id] = {
      id: r.user_id,
      name,
      initial: name.charAt(0).toUpperCase(),
      tone: PERSON_TONES[i % 2],
      avatar: r.avatar_path ?? undefined,
    };
  });
  return out;
}

const LOCAL_PEOPLE: Record<string, Person> = {
  [LOCAL_ME]: { id: LOCAL_ME, name: 'You', initial: couple.initials[0], tone: 'sky' },
};

type LocalState = Partial<{
  chapters: Chapter[];
  memories: Memory[];
  entries: Entry[];
  comments: Comment[];
  hearts: Heart[];
  bucket: BucketItem[];
  todos: WishTodo[];
  savings: Saving[];
  people: Record<string, Person>;
}>;

/**
 * One store, two backends:
 * - cloud: Supabase (shared between both of you, live sync) — when env vars are set
 * - local: AsyncStorage/localStorage on this device only — demo mode
 */
export function MemoriesProvider({ children }: { children: ReactNode }) {
  const mode: Mode = supabase ? 'cloud' : 'local';
  const [status, setStatus] = useState<Status>('loading');
  const [recovering, setRecovering] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [bucket, setBucket] = useState<BucketItem[]>([]);
  const [todos, setTodos] = useState<WishTodo[]>([]);
  const [savings, setSavings] = useState<Saving[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>(supabase ? {} : LOCAL_PEOPLE);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const localLoaded = useRef(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  const hasSongUrl = useRef(true);
  /** Fresh data has arrived from the server for this user (so the cached copy must not overwrite it). */
  const serverLoaded = useRef(false);
  const lastRefresh = useRef(0);
  const me = session?.user.id ?? LOCAL_ME;

  // ---------- cloud ----------
  const refresh = useCallback(async () => {
    if (!supabase) return;
    const db = supabase;
    const [c, m] = await Promise.all([
      db.from('chapters').select('*').order('start_date'),
      db.from('memories').select('*').order('date', { ascending: false }),
    ]);
    if (c.error || m.error) {
      setError((c.error ?? m.error)!.message);
      return;
    }
    setError(null);
    setChapters((c.data as ChapterRow[]).map(toChapter));
    const memRows = m.data as MemoryRow[];
    setMemories(memRows.map(toMemory));

    // Everything below needs the migrations; degrade gracefully if they haven't been run.
    const miss = new Set<string>();
    hasSongUrl.current = !(memRows.length && !('song_url' in memRows[0]));
    if (!hasSongUrl.current) miss.add('003_together.sql');

    let members = await db.from('members').select('user_id, name, avatar_path').order('created_at');
    if (members.error) {
      miss.add('003_together.sql');
      members = (await db.from('members').select('user_id, name').order('created_at')) as typeof members;
    }
    if (members.error) {
      miss.add('002_member_names.sql');
      members = (await db.from('members').select('user_id').order('created_at')) as typeof members;
    }
    if (!members.error && members.data) {
      const user = sessionRef.current?.user;
      setPeople(toPeople(members.data as MemberRow[], user ? { id: user.id, email: user.email } : undefined));
    }

    const q = (table: string, order = 'created_at', ascending = true) =>
      db.from(table).select('*').order(order, { ascending });
    const [cm, rx, bk, en, ec, er, td, sv, bc] = await Promise.all([
      q('comments'),
      db.from('reactions').select('memory_id, user_id'),
      q('bucket_items', 'created_at', false),
      q('journal_entries', 'date', false),
      q('entry_comments'),
      db.from('entry_reactions').select('entry_id, user_id'),
      q('bucket_todos'),
      q('bucket_savings'),
      q('bucket_comments'),
    ]);
    if (cm.error || rx.error || bk.error) miss.add('003_together.sql');
    if (en.error || ec.error || er.error || td.error || sv.error || bc.error) miss.add('004_diary_wish_details.sql');

    const rows = (r: { data: unknown; error: unknown }) => (r.error ? [] : ((r.data ?? []) as Row[]));
    setComments([
      ...rows(cm).map((r) => toComment('memory', r)),
      ...rows(ec).map((r) => toComment('entry', r)),
      ...rows(bc).map((r) => toComment('wish', r)),
    ]);
    setHearts([
      ...rows(rx).map((r) => ({ kind: 'memory' as const, targetId: r.memory_id as string, userId: r.user_id as string })),
      ...rows(er).map((r) => ({ kind: 'entry' as const, targetId: r.entry_id as string, userId: r.user_id as string })),
    ]);
    setBucket(rows(bk).map(toBucket));
    setEntries(rows(en).map(toEntry));
    setTodos(rows(td).map(toTodo));
    setSavings(rows(sv).map(toSaving));
    setMissing([...miss]);
    serverLoaded.current = true;
    lastRefresh.current = Date.now();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? 'ready' : 'signedOut');
    });
    const { data: sub } = client.auth.onAuthStateChange((event, sess) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(sess);
      setStatus(sess ? 'ready' : 'signedOut');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  /** Remove comments and hearts that belonged to deleted items. */
  const dropTargets = (kind: Target, ids: Set<string>) => {
    setComments((prev) => prev.filter((c) => !(c.kind === kind && ids.has(c.targetId))));
    setHearts((prev) => prev.filter((h) => !(h.kind === kind && ids.has(h.targetId))));
  };

  // ---------- instant start + live sync ----------
  useEffect(() => {
    if (!supabase || !session) return;
    const client = supabase;
    const key = `${CACHE_PREFIX}${session.user.id}`;
    serverLoaded.current = false;

    // 1) Show what we had last time straight away (unless the server already answered)…
    AsyncStorage.getItem(key).then(
      (raw) => {
        if (!raw || serverLoaded.current) return;
        try {
          const snap = JSON.parse(raw) as Snapshot;
          if (snap.v !== SNAPSHOT_VERSION) return;
          setChapters(snap.chapters);
          setMemories(snap.memories);
          setEntries(snap.entries);
          setComments(snap.comments);
          setHearts(snap.hearts);
          setBucket(snap.bucket);
          setTodos(snap.todos);
          setSavings(snap.savings);
          setPeople(snap.people);
        } catch {
          // ignore a broken cache
        }
      },
      () => {},
    );
    // 2) …then fetch fresh data in the background.
    refresh();

    // 3) Live sync: apply each change your partner makes to just that row.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 400);
    };
    const channel = client.channel('db-changes');
    const on = (table: string, handler: (c: Change) => void) =>
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => handler(payload as unknown as Change));
    const isDelete = (c: Change) => c.eventType === 'DELETE';
    const oldId = (c: Change) => c.old.id as string;
    const byId = (id: string) => (x: { id: string }) => x.id === id;

    on('chapters', (c) => {
      if (isDelete(c)) {
        setChapters((prev) => prev.filter((x) => x.id !== oldId(c)));
        setMemories((prev) => prev.filter((m) => m.chapterId !== oldId(c)));
      } else {
        const ch = toChapter(c.new as unknown as ChapterRow);
        setChapters((prev) => upsertBy(prev, ch, byId(ch.id), (a, b) => a.startDate.localeCompare(b.startDate)));
      }
    });
    on('memories', (c) => {
      if (isDelete(c)) {
        setMemories((prev) => prev.filter((x) => x.id !== oldId(c)));
        dropTargets('memory', new Set([oldId(c)]));
      } else {
        const m = toMemory(c.new as unknown as MemoryRow);
        setMemories((prev) => upsertBy(prev, m, byId(m.id), (a, b) => b.date.localeCompare(a.date)));
      }
    });
    on('journal_entries', (c) => {
      if (isDelete(c)) {
        setEntries((prev) => prev.filter((x) => x.id !== oldId(c)));
        dropTargets('entry', new Set([oldId(c)]));
      } else {
        const e = toEntry(c.new);
        setEntries((prev) => upsertBy(prev, e, byId(e.id), (a, b) => b.date.localeCompare(a.date)));
      }
    });
    (Object.keys(COMMENT_TABLES) as Target[]).forEach((kind) =>
      on(COMMENT_TABLES[kind].table, (c) => {
        if (isDelete(c)) setComments((prev) => prev.filter((x) => x.id !== oldId(c)));
        else {
          const cm = toComment(kind, c.new);
          setComments((prev) => upsertBy(prev, cm, byId(cm.id), (a, b) => a.createdAt.localeCompare(b.createdAt)));
        }
      }),
    );
    (Object.keys(HEART_TABLES) as HeartTarget[]).forEach((kind) =>
      on(HEART_TABLES[kind].table, (c) => {
        const row = isDelete(c) ? c.old : c.new;
        const h: Heart = { kind, targetId: row[HEART_TABLES[kind].fk] as string, userId: row.user_id as string };
        const same = (x: Heart) => x.kind === h.kind && x.targetId === h.targetId && x.userId === h.userId;
        setHearts((prev) => (isDelete(c) ? prev.filter((x) => !same(x)) : prev.some(same) ? prev : [...prev, h]));
      }),
    );
    on('bucket_items', (c) => {
      if (isDelete(c)) {
        const id = oldId(c);
        setBucket((prev) => prev.filter((x) => x.id !== id));
        setTodos((prev) => prev.filter((t) => t.itemId !== id));
        setSavings((prev) => prev.filter((x) => x.itemId !== id));
        dropTargets('wish', new Set([id]));
      } else {
        const b = toBucket(c.new);
        setBucket((prev) => upsertBy(prev, b, byId(b.id), (x, y) => y.createdAt.localeCompare(x.createdAt)));
      }
    });
    on('bucket_todos', (c) => {
      if (isDelete(c)) setTodos((prev) => prev.filter((x) => x.id !== oldId(c)));
      else {
        const t = toTodo(c.new);
        setTodos((prev) => upsertBy(prev, t, byId(t.id)));
      }
    });
    on('bucket_savings', (c) => {
      if (isDelete(c)) setSavings((prev) => prev.filter((x) => x.id !== oldId(c)));
      else {
        const sv = toSaving(c.new);
        setSavings((prev) => upsertBy(prev, sv, byId(sv.id)));
      }
    });
    on('members', refreshSoon); // names / avatars: rare, just reload

    let subscribedOnce = false;
    channel.subscribe((state) => {
      if (state === 'SUBSCRIBED') {
        // After a dropped connection we may have missed changes: catch up once.
        if (subscribedOnce) refreshSoon();
        subscribedOnce = true;
      }
    });

    // 4) Coming back to the app after a while (phone was locked, tab in background): catch up.
    const catchUp = () => {
      if (Date.now() - lastRefresh.current > 30_000) refresh();
    };
    let stopListening = () => {};
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisibility = () => document.visibilityState === 'visible' && catchUp();
      document.addEventListener('visibilitychange', onVisibility);
      stopListening = () => document.removeEventListener('visibilitychange', onVisibility);
    } else {
      const sub = AppState.addEventListener('change', (st) => st === 'active' && catchUp());
      stopListening = () => sub.remove();
    }

    return () => {
      clearTimeout(timer);
      stopListening();
      client.removeChannel(channel);
    };
    // Only re-subscribe when the signed-in user changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, refresh]);

  // Keep a copy of the latest data on this device for the next instant start.
  useEffect(() => {
    if (!supabase || !session || !serverLoaded.current) return;
    const key = `${CACHE_PREFIX}${session.user.id}`;
    const t = setTimeout(() => {
      const snap: Snapshot = { v: SNAPSHOT_VERSION, chapters, memories, entries, comments, hearts, bucket, todos, savings, people };
      AsyncStorage.setItem(key, JSON.stringify(snap)).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, chapters, memories, entries, comments, hearts, bucket, todos, savings, people]);

  // ---------- local ----------
  useEffect(() => {
    if (supabase) return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => {
        const saved: LocalState = raw ? JSON.parse(raw) : {};
        setChapters(saved.chapters ?? seedChapters);
        setMemories(saved.memories ?? seedMemories);
        setEntries(saved.entries ?? []);
        // Older demo data stored comments/hearts with `memoryId`.
        setComments(
          (saved.comments ?? []).map((c) =>
            c.kind ? c : { ...c, kind: 'memory' as const, targetId: (c as unknown as { memoryId: string }).memoryId },
          ),
        );
        setHearts(
          (saved.hearts ?? []).map((h) =>
            h.kind ? h : { kind: 'memory' as const, targetId: (h as unknown as { memoryId: string }).memoryId, userId: h.userId },
          ),
        );
        setBucket(saved.bucket ?? []);
        setTodos(saved.todos ?? []);
        setSavings(saved.savings ?? []);
        if (saved.people) setPeople(saved.people);
      })
      .catch(() => {
        setChapters(seedChapters);
        setMemories(seedMemories);
      })
      .finally(() => {
        localLoaded.current = true;
        setStatus('ready');
      });
  }, []);

  useEffect(() => {
    if (supabase || !localLoaded.current) return;
    // Local photo URIs don't survive a reload on web, so they aren't persisted.
    const keep = (p?: string) => !!p && !/^(blob:|data:)/.test(p);
    const state: LocalState = {
      chapters,
      memories: memories.map((m) => ({ ...m, photos: m.photos.filter(keep) })),
      entries: entries.map((e) => ({ ...e, photos: e.photos.filter(keep) })),
      comments,
      hearts,
      bucket,
      todos,
      savings,
      people: Object.fromEntries(
        Object.entries(people).map(([k, p]) => [k, { ...p, avatar: keep(p.avatar) ? p.avatar : undefined }]),
      ),
    };
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(state)).catch(() => {});
  }, [chapters, memories, entries, comments, hearts, bucket, todos, savings, people]);


  // ---------- chapters ----------
  const sortChapters = (list: Chapter[]) => [...list].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const addChapter = async (c: ChapterInput) => {
    let created: Chapter = { ...c, id: localId('c') };
    if (supabase) {
      const { data, error: e } = await supabase.from('chapters').insert(chapterRow(c)).select().single();
      if (e) throw e;
      created = toChapter(data as ChapterRow);
    }
    setChapters((prev) => sortChapters([...prev.filter((x) => x.id !== created.id), created]));
    return created;
  };

  const updateChapter = async (id: string, c: ChapterInput) => {
    let updated: Chapter = { ...c, id };
    if (supabase) {
      const { data, error: e } = await supabase.from('chapters').update(chapterRow(c)).eq('id', id).select().single();
      if (e) throw e;
      updated = toChapter(data as ChapterRow);
    }
    setChapters((prev) => sortChapters(prev.map((x) => (x.id === id ? updated : x))));
  };

  const deleteChapter = async (id: string) => {
    const gone = new Set(memories.filter((m) => m.chapterId === id).map((m) => m.id));
    const photos = memories.filter((m) => gone.has(m.id)).flatMap((m) => m.photos);
    if (supabase) {
      // Memories, notes and hearts are removed by "on delete cascade".
      const { error: e } = await supabase.from('chapters').delete().eq('id', id);
      if (e) throw e;
      await deletePhotos(photos);
    }
    setChapters((prev) => prev.filter((c) => c.id !== id));
    setMemories((prev) => prev.filter((m) => m.chapterId !== id));
    dropTargets('memory', gone);
  };

  // ---------- memories ----------
  const addMemory = async (m: MemoryInput) => {
    let created: Memory = { ...m, id: localId('m'), createdBy: supabase ? undefined : LOCAL_ME };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('memories')
        .insert(memoryRow(m, hasSongUrl.current))
        .select()
        .single();
      if (e) throw e;
      created = toMemory(data as MemoryRow);
    }
    setMemories((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    return created;
  };

  const updateMemory = async (id: string, m: MemoryInput, removedPhotos: string[] = []) => {
    const current = memories.find((x) => x.id === id);
    let updated: Memory = { ...m, id, createdBy: current?.createdBy };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('memories')
        .update(memoryRow(m, hasSongUrl.current))
        .eq('id', id)
        .select()
        .single();
      if (e) throw e;
      updated = toMemory(data as MemoryRow);
      await deletePhotos(removedPhotos);
    }
    setMemories((prev) => prev.map((x) => (x.id === id ? updated : x)));
  };

  const deleteMemory = async (id: string) => {
    const target = memories.find((m) => m.id === id);
    if (supabase) {
      const { error: e } = await supabase.from('memories').delete().eq('id', id);
      if (e) throw e;
      if (target) await deletePhotos(target.photos);
    }
    setMemories((prev) => prev.filter((m) => m.id !== id));
    dropTargets('memory', new Set([id]));
  };

  // ---------- diary ----------
  const saveEntry = async (e: { id?: string; date: string; body: string; photos: string[] }, removedPhotos: string[] = []) => {
    const now = new Date().toISOString();
    const existing = e.id ? entries.find((x) => x.id === e.id) : entries.find((x) => x.userId === me && x.date === e.date);
    let saved: Entry = {
      id: existing?.id ?? localId('e'),
      userId: me,
      date: e.date,
      body: e.body,
      photos: e.photos,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (supabase) {
      const row = { date: e.date, body: e.body, photos: e.photos, updated_at: now };
      const res = existing
        ? await supabase.from('journal_entries').update(row).eq('id', existing.id).select().single()
        : await supabase.from('journal_entries').insert(row).select().single();
      if (res.error) {
        if (res.error.code === '23505') throw new Error('You already wrote a diary entry for that day — open it to edit.');
        throw res.error;
      }
      saved = toEntry(res.data as Row);
      await deletePhotos(removedPhotos);
    }
    setEntries((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)));
    return saved;
  };

  const deleteEntry = async (id: string) => {
    const target = entries.find((x) => x.id === id);
    if (supabase) {
      const { error: e } = await supabase.from('journal_entries').delete().eq('id', id);
      if (e) throw e;
      if (target) await deletePhotos(target.photos);
    }
    setEntries((prev) => prev.filter((x) => x.id !== id));
    dropTargets('entry', new Set([id]));
  };

  // ---------- notes & hearts ----------
  const addComment = async (kind: Target, targetId: string, body: string) => {
    const text = body.trim();
    if (!text) return;
    let created: Comment = { id: localId('cm'), kind, targetId, userId: me, body: text, createdAt: new Date().toISOString() };
    if (supabase) {
      const { table, fk } = COMMENT_TABLES[kind];
      const { data, error: e } = await supabase.from(table).insert({ [fk]: targetId, body: text } as never).select().single();
      if (e) throw e;
      created = toComment(kind, data as Row);
    }
    setComments((prev) => [...prev.filter((c) => c.id !== created.id), created]);
  };

  const deleteComment = async (id: string) => {
    const target = comments.find((c) => c.id === id);
    if (supabase && target) {
      const { error: e } = await supabase.from(COMMENT_TABLES[target.kind].table).delete().eq('id', id);
      if (e) throw e;
    }
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleHeart = async (kind: HeartTarget, targetId: string) => {
    const isMine = (h: Heart) => h.kind === kind && h.targetId === targetId && h.userId === me;
    const mine = hearts.some(isMine);
    // Optimistic: flip first, roll back on error.
    const flip = (on: boolean) =>
      setHearts((prev) => (on ? [...prev.filter((h) => !isMine(h)), { kind, targetId, userId: me }] : prev.filter((h) => !isMine(h))));
    flip(!mine);
    if (!supabase) return;
    const { table, fk } = HEART_TABLES[kind];
    const { error: e } = mine
      ? await supabase.from(table).delete().eq(fk, targetId).eq('user_id', me)
      : await supabase.from(table).insert({ [fk]: targetId } as never);
    if (e) {
      flip(mine);
      throw e;
    }
  };

  // ---------- bucket list ----------
  const addBucketItem = async (title: string) => {
    const text = title.trim();
    if (!text) return;
    let created: BucketItem = { id: localId('b'), title: text, done: false, createdBy: me, createdAt: new Date().toISOString() };
    if (supabase) {
      const { data, error: e } = await supabase.from('bucket_items').insert({ title: text }).select().single();
      if (e) throw e;
      created = toBucket(data as Row);
    }
    setBucket((prev) => [created, ...prev.filter((b) => b.id !== created.id)]);
  };

  const updateBucketItem = async (id: string, patch: BucketDetails) => {
    if (supabase) {
      const { error: e } = await supabase.from('bucket_items').update(bucketPatchRow(patch)).eq('id', id);
      if (e) throw e;
    }
    setBucket((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const setBucketDone = async (id: string, done: boolean, memoryId?: string) => {
    const patch = {
      done,
      done_at: done ? toISO(today()) : null,
      ...(memoryId !== undefined ? { memory_id: memoryId } : null),
    };
    if (supabase) {
      const { error: e } = await supabase.from('bucket_items').update(patch).eq('id', id);
      if (e) throw e;
    }
    setBucket((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, done, doneAt: patch.done_at ?? undefined, memoryId: memoryId !== undefined ? memoryId : b.memoryId }
          : b,
      ),
    );
  };

  const deleteBucketItem = async (id: string) => {
    if (supabase) {
      const { error: e } = await supabase.from('bucket_items').delete().eq('id', id);
      if (e) throw e;
    }
    setBucket((prev) => prev.filter((b) => b.id !== id));
    setTodos((prev) => prev.filter((t) => t.itemId !== id));
    setSavings((prev) => prev.filter((x) => x.itemId !== id));
    dropTargets('wish', new Set([id]));
  };

  const addTodo = async (itemId: string, title: string, price?: number) => {
    const text = title.trim();
    if (!text) return;
    let created: WishTodo = { id: localId('t'), itemId, title: text, price, done: false, createdBy: me };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('bucket_todos')
        .insert({ item_id: itemId, title: text, price: price ?? null })
        .select()
        .single();
      if (e) throw e;
      created = toTodo(data as Row);
    }
    setTodos((prev) => [...prev.filter((t) => t.id !== created.id), created]);
  };

  const toggleTodo = async (id: string) => {
    const t = todos.find((x) => x.id === id);
    if (!t) return;
    setTodos((prev) => prev.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
    if (!supabase) return;
    const { error: e } = await supabase.from('bucket_todos').update({ done: !t.done }).eq('id', id);
    if (e) {
      setTodos((prev) => prev.map((x) => (x.id === id ? { ...x, done: t.done } : x)));
      throw e;
    }
  };

  const deleteTodo = async (id: string) => {
    if (supabase) {
      const { error: e } = await supabase.from('bucket_todos').delete().eq('id', id);
      if (e) throw e;
    }
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const addSaving = async (itemId: string, amount: number, note?: string) => {
    if (!amount) return;
    let created: Saving = { id: localId('s'), itemId, userId: me, amount, note: note?.trim() || undefined, createdAt: new Date().toISOString() };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('bucket_savings')
        .insert({ item_id: itemId, amount, note: note?.trim() || null })
        .select()
        .single();
      if (e) throw e;
      created = toSaving(data as Row);
    }
    setSavings((prev) => [...prev.filter((x) => x.id !== created.id), created]);
  };

  const deleteSaving = async (id: string) => {
    if (supabase) {
      const { error: e } = await supabase.from('bucket_savings').delete().eq('id', id);
      if (e) throw e;
    }
    setSavings((prev) => prev.filter((x) => x.id !== id));
  };

  // ---------- people & auth ----------
  const setMyName = async (name: string) => {
    if (!supabase) {
      setPeople((prev) => ({
        ...prev,
        [LOCAL_ME]: { ...prev[LOCAL_ME], name: name.trim() || 'You', initial: (name.trim() || 'Y').charAt(0).toUpperCase() },
      }));
      return;
    }
    if (!session) return;
    const { error: e } = await supabase.from('members').update({ name: name.trim() || null }).eq('user_id', session.user.id);
    if (e) throw e;
    await refresh();
  };

  const setMyAvatar = async (uri: string) => {
    if (!supabase) {
      setPeople((prev) => ({ ...prev, [LOCAL_ME]: { ...prev[LOCAL_ME], avatar: uri } }));
      return;
    }
    if (!session) return;
    const old = people[session.user.id]?.avatar;
    const path = await uploadPhoto(uri, `avatars/${session.user.id}`);
    const { error: e } = await supabase.from('members').update({ avatar_path: path }).eq('user_id', session.user.id);
    if (e) {
      await deletePhotos([path]);
      throw e;
    }
    if (old) await deletePhotos([old]);
    await refresh();
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) return null;
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    return e ? e.message : null;
  };

  const sendPasswordReset = async (email: string) => {
    if (!supabase) return null;
    const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    return e ? e.message : null;
  };

  const changePassword = async (password: string) => {
    if (!supabase) return null;
    const { error: e } = await supabase.auth.updateUser({ password });
    if (e) return e.message;
    setRecovering(false);
    return null;
  };

  const signOut = async () => {
    if (!supabase) return;
    setRecovering(false);
    const uid = session?.user.id;
    await supabase.auth.signOut();
    serverLoaded.current = false;
    if (uid) AsyncStorage.removeItem(`${CACHE_PREFIX}${uid}`).catch(() => {});
    clearPhotoUrlCache();
    setChapters([]);
    setMemories([]);
    setEntries([]);
    setComments([]);
    setHearts([]);
    setBucket([]);
    setTodos([]);
    setSavings([]);
    setPeople({});
  };

  return (
    <Ctx.Provider
      value={{
        mode,
        status,
        session,
        me,
        chapters,
        memories,
        entries,
        comments,
        hearts,
        bucket,
        todos,
        savings,
        people,
        error,
        missing,
        addChapter,
        updateChapter,
        deleteChapter,
        addMemory,
        updateMemory,
        deleteMemory,
        saveEntry,
        deleteEntry,
        addComment,
        deleteComment,
        toggleHeart,
        addBucketItem,
        updateBucketItem,
        setBucketDone,
        deleteBucketItem,
        addTodo,
        toggleTodo,
        deleteTodo,
        addSaving,
        deleteSaving,
        setMyName,
        setMyAvatar,
        signIn,
        sendPasswordReset,
        changePassword,
        recovering,
        signOut,
        refresh,
      }}>
      {children}
    </Ctx.Provider>
  );
}

export function useMemories() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useMemories must be used inside <MemoriesProvider>');
  return ctx;
}

export const byDateDesc = (a: Memory, b: Memory) => b.date.localeCompare(a.date);
export const byDateAsc = (a: Memory, b: Memory) => a.date.localeCompare(b.date);
