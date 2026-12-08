import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { deletePhotos, uploadPhoto } from '@/lib/photos';
import { supabase } from '@/lib/supabase';

import { useMemories } from './store';

/** A quick photo + caption sent straight to your partner (like Locket). */
export type Snap = { id: string; userId: string; photo: string; caption: string; createdAt: string };

type SnapStore = {
  snaps: Snap[];
  /** False until migration 005 has been run. */
  available: boolean;
  sendSnap: (uri: string, caption: string) => Promise<Snap>;
  deleteSnap: (id: string) => Promise<void>;
};

const Ctx = createContext<SnapStore | null>(null);
const LOCAL_KEY = 'our-memories/snaps/v1';
const MAX_SNAPS = 300;

type Row = { id: string; user_id: string; photo_path: string; caption: string; created_at: string };
const toSnap = (r: Row): Snap => ({ id: r.id, userId: r.user_id, photo: r.photo_path, caption: r.caption ?? '', createdAt: r.created_at });
const newestFirst = (a: Snap, b: Snap) => b.createdAt.localeCompare(a.createdAt);

export function SnapsProvider({ children }: { children: ReactNode }) {
  const { session, me, mode } = useMemories();
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [available, setAvailable] = useState(true);
  const userId = session?.user.id;

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('snaps').select('*').order('created_at', { ascending: false }).limit(MAX_SNAPS);
    if (error) {
      setAvailable(false);
      return;
    }
    setAvailable(true);
    setSnaps((data as Row[]).map(toSnap));
  }, []);

  // Cloud: load, then follow changes live.
  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    load();
    const channel = client
      .channel('snaps')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'snaps' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as { id: string }).id;
          setSnaps((prev) => prev.filter((s) => s.id !== id));
        } else {
          const s = toSnap(payload.new as Row);
          setSnaps((prev) => [s, ...prev.filter((x) => x.id !== s.id)].sort(newestFirst));
        }
      })
      .subscribe();
    return () => {
      client.removeChannel(channel);
      setSnaps([]); // signed out / switched account
    };
  }, [userId, load]);

  // Demo mode: keep them on this device.
  useEffect(() => {
    if (mode !== 'local') return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => raw && setSnaps(JSON.parse(raw) as Snap[]))
      .catch(() => {});
  }, [mode]);
  const saveLocal = (next: Snap[]) => {
    // Local photo URIs from the web don't survive a reload, so only keep the latest few.
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(next.slice(0, 20))).catch(() => {});
  };

  const sendSnap = async (uri: string, caption: string) => {
    const text = caption.trim().slice(0, 120);
    if (!supabase) {
      const s: Snap = { id: `s${Date.now()}`, userId: me, photo: uri, caption: text, createdAt: new Date().toISOString() };
      setSnaps((prev) => {
        const next = [s, ...prev];
        saveLocal(next);
        return next;
      });
      return s;
    }
    const path = await uploadPhoto(uri, `snaps/${me}`);
    const { data, error } = await supabase.from('snaps').insert({ photo_path: path, caption: text }).select().single();
    if (error) {
      await deletePhotos([path]).catch(() => {});
      throw error;
    }
    const s = toSnap(data as Row);
    setSnaps((prev) => [s, ...prev.filter((x) => x.id !== s.id)]);
    return s;
  };

  const deleteSnap = async (id: string) => {
    const snap = snaps.find((s) => s.id === id);
    setSnaps((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (!supabase) saveLocal(next);
      return next;
    });
    if (!supabase) return;
    const { error } = await supabase.from('snaps').delete().eq('id', id);
    if (error) {
      if (snap) setSnaps((prev) => [snap, ...prev].sort(newestFirst));
      throw error;
    }
    if (snap) await deletePhotos([snap.photo]).catch(() => {});
  };

  return <Ctx.Provider value={{ snaps, available, sendSnap, deleteSnap }}>{children}</Ctx.Provider>;
}

export function useSnaps() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSnaps must be used inside <SnapsProvider>');
  return v;
}
