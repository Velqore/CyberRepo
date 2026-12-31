import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Collection } from '@/lib/collections';

/**
 * Google sign-in + cross-device bookmarks/collections sync via Supabase.
 * Graceful fallback: with no VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY,
 * `configured` is false and the site keeps working on localStorage only.
 * Setup: docs/SUPABASE_AUTH_SETUP.md · SQL: supabase/migrations/
 */
export const authConfigured = supabase !== null;

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(authConfigured);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
    });
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  return { user, authLoading, signInWithGoogle, signOut };
}

interface LibraryRow {
  bookmarks: string[];
  collections: Collection[];
}

function mergeLibrary(
  localBookmarks: Set<string>,
  localCollections: Collection[],
  remote: LibraryRow | null
): { bookmarks: Set<string>; collections: Collection[] } {
  const bookmarks = new Set<string>([...localBookmarks, ...(remote?.bookmarks ?? [])]);
  const byId = new Map<string, Collection>();
  for (const c of [...(remote?.collections ?? []), ...localCollections]) {
    const existing = byId.get(c.id);
    if (existing) {
      existing.repos = [...new Set([...existing.repos, ...c.repos])];
    } else {
      byId.set(c.id, { ...c, repos: [...c.repos] });
    }
  }
  return { bookmarks, collections: [...byId.values()] };
}

/**
 * On sign-in: fetch the user's row, merge with local (nothing lost),
 * write merged back. Afterwards, debounced upsert on every change.
 * RLS (user_id = auth.uid()) keeps each user's library private.
 */
export function useLibrarySync(opts: {
  user: User | null;
  bookmarks: Set<string>;
  collections: Collection[];
  applyMerged: (bookmarks: Set<string>, collections: Collection[]) => void;
  onSynced: () => void;
}) {
  const { user, bookmarks, collections, applyMerged, onSynced } = opts;
  const mergedForRef = useRef<string | null>(null);
  const stateRef = useRef({ bookmarks, collections });
  stateRef.current = { bookmarks, collections };

  // Merge once per sign-in.
  useEffect(() => {
    if (!supabase || !user || mergedForRef.current === user.id) return;
    mergedForRef.current = user.id;
    (async () => {
      const { data } = await supabase
        .from('user_library')
        .select('bookmarks, collections')
        .eq('user_id', user.id)
        .maybeSingle();
      const merged = mergeLibrary(
        stateRef.current.bookmarks,
        stateRef.current.collections,
        (data as LibraryRow | null) ?? null
      );
      applyMerged(merged.bookmarks, merged.collections);
      await supabase.from('user_library').upsert({
        user_id: user.id,
        bookmarks: [...merged.bookmarks],
        collections: merged.collections,
        updated_at: new Date().toISOString(),
      });
      onSynced();
    })().catch(() => {
      /* table not created yet / offline — local library keeps working */
      mergedForRef.current = null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Debounced push on change (after the initial merge for this user).
  useEffect(() => {
    if (!supabase || !user || mergedForRef.current !== user.id) return;
    const client = supabase;
    const t = setTimeout(() => {
      client
        .from('user_library')
        .upsert({
          user_id: user.id,
          bookmarks: [...bookmarks],
          collections,
          updated_at: new Date().toISOString(),
        })
        .then(() => {}, () => {});
    }, 800);
    return () => clearTimeout(t);
  }, [user, bookmarks, collections]);
}
