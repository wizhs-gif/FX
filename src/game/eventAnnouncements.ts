import { EVENT_DEFINITIONS, type EventDefinition } from './eventData';
import type { GameState } from './types';
import type { WorldFeedEntry } from './world';

export const EVENT_POPUP_DURATION_MS = 8_000;
const MAX_QUEUED_AGE_MS = 30_000;

export interface EventAnnouncement {
  id: string;
  definition: EventDefinition;
  kind: 'warning' | 'start' | 'end';
  description: string;
  atMs: number;
  mode: 'live' | 'history';
}
export interface EventAnnouncementTracker {
  seed: GameState['seed'];
  lastTimeMs: number;
  seenIds: Set<string>;
  current: EventAnnouncement | null;
  queue: EventAnnouncement[];
}

export function getFeedEvent(entry: WorldFeedEntry): EventDefinition | undefined {
  return EVENT_DEFINITIONS.find(event => entry.eventId ? event.id === entry.eventId : event.title === entry.title);
}

function announcement(entry: WorldFeedEntry, mode: EventAnnouncement['mode']): EventAnnouncement | null {
  if (entry.kind === 'recommendation') return null;
  const definition = getFeedEvent(entry);
  if (!definition) return null;
  // Correct an old presentation typo without invalidating saved event definitions.
  const description = entry.kind === 'end' ? entry.message : definition.id === 'E10'
    ? 'SOL 网络拥堵，链上转账和交易确认受阻，短线价格承压。'
    : definition.message;
  return { id: entry.id, definition, kind: entry.kind, description, atMs: entry.atMs, mode };
}

export function createEventAnnouncementTracker(state: GameState): EventAnnouncementTracker {
  return {
    seed: state.seed, lastTimeMs: state.simulationTimeMs ?? 0,
    seenIds: new Set((state.world?.feed ?? []).map(entry => entry.id)), current: null, queue: [],
  };
}

/** Observe real event occurrences. Never dispatch, reapply prices or change accounting. */
export function advanceEventAnnouncements(tracker: EventAnnouncementTracker, state: GameState): EventAnnouncementTracker {
  const nowMs = state.simulationTimeMs ?? 0;
  if (state.seed !== tracker.seed || nowMs < tracker.lastTimeMs) return createEventAnnouncementTracker(state);
  const feed = state.world?.feed ?? [];
  const seenIds = new Set(feed.map(entry => entry.id));
  if (state.phase !== 'trading') return { ...tracker, lastTimeMs: nowMs, seenIds, current: null, queue: [] };
  const relevant = (item: EventAnnouncement) => item.mode === 'history' || nowMs - item.atMs <= MAX_QUEUED_AGE_MS;
  let queue = tracker.queue.filter(relevant);
  let current = tracker.current && relevant(tracker.current) ? tracker.current : queue.shift() ?? null;
  for (const entry of feed) {
    if (tracker.seenIds.has(entry.id) || (entry.kind !== 'start' && entry.kind !== 'warning')) continue;
    const incoming = announcement(entry, 'live');
    if (!incoming) continue;
    const upgrades = (item: EventAnnouncement) => item.mode === 'live' && item.kind === 'warning' && item.definition.id === incoming.definition.id;
    if (incoming.kind === 'start') {
      const queuedWarning = queue.findIndex(upgrades);
      if (current && upgrades(current)) { current = incoming; queue = queue.filter(item => !upgrades(item)); continue; }
      if (queuedWarning >= 0) { queue[queuedWarning] = incoming; continue; }
    }
    if (!current) current = incoming;
    else if (incoming.kind === 'warning' || incoming.definition.extreme) {
      queue.unshift(current);
      current = incoming;
    } else queue.push(incoming);
  }
  return { ...tracker, lastTimeMs: nowMs, seenIds, current, queue };
}

export function dismissEventAnnouncement(tracker: EventAnnouncementTracker): EventAnnouncementTracker {
  return { ...tracker, current: tracker.queue[0] ?? null, queue: tracker.queue.slice(1) };
}

export function reviewEventAnnouncement(tracker: EventAnnouncementTracker, entry: WorldFeedEntry): EventAnnouncementTracker {
  const incoming = announcement(entry, 'history');
  if (!incoming) return tracker;
  const queue = tracker.queue.filter(item => item.mode === 'live');
  if (tracker.current?.kind === 'warning' && tracker.current.mode === 'live') return { ...tracker, queue: [incoming, ...queue] };
  if (tracker.current?.mode === 'live') queue.unshift(tracker.current);
  return { ...tracker, current: incoming, queue };
}
