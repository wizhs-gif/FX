import { useCallback, useEffect, useRef, useState } from 'react';
import { advanceEventAnnouncements, createEventAnnouncementTracker, dismissEventAnnouncement, EVENT_POPUP_DURATION_MS, reviewEventAnnouncement, type EventAnnouncement, type EventAnnouncementTracker } from '../game/eventAnnouncements';
import type { GameState } from '../game/types';
import type { WorldFeedEntry } from '../game/world';

export function useEventAnnouncements(state: GameState, suspended: boolean) {
  const tracker = useRef<EventAnnouncementTracker | null>(null);
  const lifetime = useRef({ key: '', remainingMs: EVENT_POPUP_DURATION_MS });
  const [view, setView] = useState<{ announcement: EventAnnouncement | null; queuedCount: number }>({ announcement: null, queuedCount: 0 });
  const publish = useCallback(() => {
    const next = tracker.current;
    if (next) setView(previous => previous.announcement === next.current && previous.queuedCount === next.queue.length ? previous : { announcement: next.current, queuedCount: next.queue.length });
  }, []);
  useEffect(() => {
    tracker.current = tracker.current ? advanceEventAnnouncements(tracker.current, state) : createEventAnnouncementTracker(state);
    publish();
  }, [state, publish]);
  const dismiss = useCallback(() => {
    if (tracker.current) tracker.current = dismissEventAnnouncement(tracker.current);
    publish();
  }, [publish]);
  const review = useCallback((entry: WorldFeedEntry) => {
    if (tracker.current) tracker.current = reviewEventAnnouncement(tracker.current, entry);
    publish();
  }, [publish]);
  const key = view.announcement ? `${view.announcement.id}:${view.announcement.mode}` : '';
  useEffect(() => {
    if (!key || view.announcement?.mode !== 'live') return;
    if (lifetime.current.key !== key) lifetime.current = { key, remainingMs: EVENT_POPUP_DURATION_MS };
    if (suspended) return;
    const started = Date.now();
    const timer = window.setTimeout(() => {
      const current = tracker.current?.current;
      if (current && `${current.id}:${current.mode}` === key) dismiss();
    }, lifetime.current.remainingMs);
    return () => {
      window.clearTimeout(timer);
      lifetime.current.remainingMs = Math.max(0, lifetime.current.remainingMs - (Date.now() - started));
    };
  }, [key, view.announcement?.mode, suspended, dismiss]);
  return { ...view, dismiss, review };
}
