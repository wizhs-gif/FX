import { useEffect, useRef, useState } from 'react';
import { advanceTradeFeedback, createTradeFeedbackTracker, TRADE_FEEDBACK_DURATION_MS, type TradeFeedbackEvent, type TradeFeedbackTracker } from '../game/tradeFeedback';
import type { GameState } from '../game/types';

/** Read-only observer: never save this transient feedback or dispatch accounting actions. */
export function useTradeFeedback(state: GameState): TradeFeedbackEvent | null {
  const tracker = useRef<TradeFeedbackTracker | null>(null);
  const lifetime = useRef({ id: '', remainingMs: TRADE_FEEDBACK_DURATION_MS });
  const [feedback, setFeedback] = useState<TradeFeedbackEvent | null>(null);
  const paused = !!state.pauseReasons?.length;

  useEffect(() => {
    tracker.current = tracker.current ? advanceTradeFeedback(tracker.current, state) : createTradeFeedbackTracker(state);
    setFeedback(tracker.current.feedback);
  }, [state]);

  useEffect(() => {
    if (!feedback) return;
    if (lifetime.current.id !== feedback.id) lifetime.current = { id: feedback.id, remainingMs: TRADE_FEEDBACK_DURATION_MS };
    if (paused) return;
    const started = Date.now();
    const id = feedback.id;
    const timer = window.setTimeout(() => {
      if (tracker.current?.feedback?.id === id) tracker.current.feedback = null;
      setFeedback(current => current?.id === id ? null : current);
    }, lifetime.current.remainingMs);
    return () => {
      window.clearTimeout(timer);
      lifetime.current.remainingMs = Math.max(0, lifetime.current.remainingMs - (Date.now() - started));
    };
  }, [feedback?.id, paused]);

  return feedback;
}
