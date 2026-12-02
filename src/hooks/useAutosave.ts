import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { writeSave, type SavePreferences } from '../game/save';
import type { GameState } from '../game/types';

export type SaveStatus = { status: 'idle' | 'saved' | 'error'; savedAt?: number; message?: string };

/** Keep the latest committed state; ticks are saved once per second, transactions immediately. */
export function useAutosave(state: GameState, preferences: SavePreferences, enabled: boolean, roundRevision = 0) {
  const latest = useRef({ state, preferences, enabled });
  const persisted = useRef<{ state: GameState; preferences: SavePreferences } | null>(null);
  const [result, setResult] = useState<SaveStatus>({ status: 'idle' });

  useLayoutEffect(() => { latest.current = { state, preferences, enabled }; }, [state, preferences, enabled]);

  const saveNow = useCallback(() => {
    const current = latest.current;
    if (!current.enabled) return false;
    const saved = writeSave(current.state, current.preferences);
    if (saved.ok) {
      persisted.current = current;
      setResult({ status: 'saved', savedAt: saved.savedAt });
    } else {
      setResult({ status: 'error', message: saved.message });
    }
    return saved.ok;
  }, []);

  const lastTransactionId = state.tradeLog?.at(-1)?.id ?? 0;
  useEffect(() => {
    if (enabled) saveNow();
  }, [enabled, state.day, state.phase, lastTransactionId, roundRevision, preferences, saveNow]);

  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      const current = latest.current;
      if (persisted.current?.state !== current.state || persisted.current?.preferences !== current.preferences) saveNow();
    };
    const visibility = () => { if (document.hidden) flush(); };
    const interval = window.setInterval(flush, 1000);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [enabled, saveNow]);

  return { ...result, saveNow };
}
