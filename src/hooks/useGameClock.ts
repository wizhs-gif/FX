import { useEffect, type Dispatch } from 'react';
import type { GameAction } from '../game/reducer';

/** No wall-clock catch-up: hidden pages and overlays discard their elapsed time. */
export function useGameClock(dispatch: Dispatch<GameAction>, enabled: boolean): void {
  useEffect(() => {
    const syncVisibility = () => dispatch({ type: 'SET_PAUSE', reason: 'hidden', paused: document.hidden });
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, [dispatch]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) dispatch({ type: 'TICK', dtMs: 250 });
    }, 250);
    return () => window.clearInterval(timer);
  }, [dispatch, enabled]);
}
