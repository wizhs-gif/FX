import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { EVENT_DEFINITIONS } from '../../src/game/eventData';
import type { GameState } from '../../src/game/types';
import type { WorldFeedEntry } from '../../src/game/world';
import { advanceEventAnnouncements, createEventAnnouncementTracker, dismissEventAnnouncement, reviewEventAnnouncement } from '../../src/game/eventAnnouncements';

function entry(id: string, eventId = 'E01', kind: WorldFeedEntry['kind'] = 'start', atMs = 250): WorldFeedEntry {
  const event = EVENT_DEFINITIONS.find(event => event.id === eventId)!;
  return { id, title: event.title, message: event.message, atMs, kind };
}
function feed(state: GameState, entries: WorldFeedEntry[], atMs = 250): GameState {
  return { ...state, simulationTimeMs: atMs, world: { ...state.world!, feed: entries } };
}

describe('market event announcements', () => {
  it('discards live backlog older than thirty simulation seconds while retaining explicit history', () => {
    const state = createInitialState();
    const started = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('one'), entry('two', 'E02')]));
    const later = advanceEventAnnouncements(started, feed(state, [entry('one'), entry('two', 'E02')], 31_000));
    expect(later.current).toBeNull();
    expect(later.queue).toEqual([]);
    const review = reviewEventAnnouncement(later, entry('one'));
    expect(advanceEventAnnouncements(review, feed(state, [entry('one')], 60_000)).current?.mode).toBe('history');
  });
  it('does not replay saved history on mount, but accepts the next new event', () => {
    const state = feed(createInitialState(), [entry('saved')]);
    const tracker = createEventAnnouncementTracker(state);
    expect(advanceEventAnnouncements(tracker, state).current).toBeNull();
    const next = advanceEventAnnouncements(tracker, feed(state, [...state.world!.feed, entry('new', 'E02', 'start', 500)], 500));
    expect(next.current?.definition.id).toBe('E02');
    expect(next.current?.mode).toBe('live');
  });

  it('queues simultaneous ordinary events and dismisses exactly one at a time', () => {
    const state = createInitialState();
    const next = feed(state, [entry('one'), entry('two', 'E02')]);
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), next);
    expect(first.current?.id).toBe('one');
    expect(first.queue.map(event => event.id)).toEqual(['two']);
    const repeated = advanceEventAnnouncements(first, next);
    expect(repeated.queue).toHaveLength(1);
    const second = dismissEventAnnouncement(repeated);
    expect(second.current?.id).toBe('two');
    expect(dismissEventAnnouncement(second).current).toBeNull();
    expect(next.cashCents).toBe(state.cashCents);
  });

  it('preempts an ordinary event with an extreme warning and resumes the displaced event later', () => {
    const state = createInitialState();
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('one')]));
    const warned = advanceEventAnnouncements(first, feed(state, [entry('one'), entry('warning', 'E15', 'warning', 500)], 500));
    expect(warned.current?.kind).toBe('warning');
    expect(warned.current?.definition.id).toBe('E15');
    expect(dismissEventAnnouncement(warned).current?.id).toBe('one');
  });

  it('upgrades a warning in place when that event begins, without a duplicate queued alert', () => {
    const state = createInitialState();
    const warning = entry('warning', 'E15', 'warning');
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [warning]));
    const started = advanceEventAnnouncements(first, feed(state, [warning, entry('started', 'E15', 'start', 2250)], 2250));
    expect(started.current?.id).toBe('started');
    expect(started.current?.kind).toBe('start');
    expect(started.queue).toHaveLength(0);
  });

  it('does not announce event endings, periodic recommendations or unknown feed rows', () => {
    const state = createInitialState();
    const next = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [
      entry('ended', 'E01', 'end'), entry('advice', 'E01', 'recommendation'),
      { ...entry('unknown'), title: '未定义消息' },
    ]));
    expect(next.current).toBeNull();
    expect(next.queue).toEqual([]);
  });

  it('allows the same definition to appear again as a distinct later occurrence', () => {
    const state = createInitialState();
    const first = dismissEventAnnouncement(advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('one')])));
    const next = advanceEventAnnouncements(first, feed(state, [entry('one'), entry('two', 'E01', 'start', 31_000)], 31_000));
    expect(next.current?.id).toBe('two');
  });

  it('drops transient announcements for settlement and clears old queue on restart', () => {
    const state = createInitialState();
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('one'), entry('two', 'E02')], 1000));
    expect(advanceEventAnnouncements(first, { ...feed(state, [entry('one')], 1000), phase: 'settling' }).current).toBeNull();
    const restarted = advanceEventAnnouncements(first, createInitialState());
    expect(restarted.current).toBeNull();
    expect(restarted.queue).toEqual([]);
  });

  it('reviews a historical ending without triggering prices or duplicating live queue', () => {
    const state = createInitialState();
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('one')]));
    const historical = reviewEventAnnouncement(first, entry('ended', 'E02', 'end'));
    expect(historical.current?.mode).toBe('history');
    expect(historical.current?.kind).toBe('end');
    expect(dismissEventAnnouncement(historical).current?.id).toBe('one');
    expect(state).toEqual(createInitialState());
  });

  it('uses stable event IDs when present and also supports older title-only feeds', () => {
    const state = createInitialState();
    const item = { ...entry('identified'), eventId: 'E03', title: '历史标题' } as WorldFeedEntry;
    const next = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [item]));
    expect(next.current?.definition.id).toBe('E03');
  });

  it('keeps an extreme warning visible when history is requested', () => {
    const state = createInitialState();
    const first = advanceEventAnnouncements(createEventAnnouncementTracker(state), feed(state, [entry('warning', 'E15', 'warning')]));
    const review = reviewEventAnnouncement(first, entry('old', 'E01', 'end'));
    expect(review.current?.kind).toBe('warning');
    expect(review.queue[0]?.mode).toBe('history');
  });
});
