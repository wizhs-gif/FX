import type { EventDefinition, EventId } from "./eventData";
import { EVENT_DEFINITIONS } from "./eventData";

export type { EventDefinition, EventEffect, EventId, EventTargetPair } from "./eventData";
export { EVENT_DEFINITIONS, EVENT_DATA } from "./eventData";

export const MAX_CALM_PERIOD_MS = 35_000;
const MIN_EVENT_INTERVAL_MS = 8_000;
const DAY_ONE_EVENT_INTERVAL_MS = 30_000;

export interface EventSchedulerOptions {
  day: number;
  nowMs: number;
  lastEventAtMs?: number | null;
  lastPriceImpactEventAtMs?: number | null;
  cooldowns?: Partial<Record<EventId, number>>;
  activeEventIds?: readonly EventId[];
  challengeUsedToday?: boolean;
  random?: () => number;
}

export interface EventSchedulerState {
  lastEventAtMs: number | null;
  lastPriceImpactEventAtMs: number | null;
  cooldowns: Partial<Record<EventId, number>>;
  activeEventIds: readonly EventId[];
}

export function eventIntervalMsForDay(day: number): number {
  const normalizedDay = Math.max(1, Math.floor(day));
  return Math.max(MIN_EVENT_INTERVAL_MS, DAY_ONE_EVENT_INTERVAL_MS - (normalizedDay - 1) * 3_000);
}

export function extremeEventProbabilityForDay(day: number): number {
  const normalizedDay = Math.max(1, Math.floor(day));
  return Math.min(0.2, 0.015 + (normalizedDay - 1) * 0.02);
}

export function isPriceImpactEvent(event: EventDefinition): boolean {
  return event.priceImpact;
}

function isCoolingDown(event: EventDefinition, options: EventSchedulerOptions): boolean {
  const readyAtMs = options.cooldowns?.[event.id];
  return typeof readyAtMs === "number" && options.nowMs < readyAtMs;
}

function hasActiveConflict(event: EventDefinition, activeEventIds: readonly EventId[]): boolean {
  if (activeEventIds.includes(event.id)) return true;
  if (!event.extreme) return false;
  return activeEventIds.some((activeId) => EVENT_DEFINITIONS.find((candidate) => candidate.id === activeId)?.extreme);
}

export function getAvailableEvents(options: EventSchedulerOptions): readonly EventDefinition[] {
  return EVENT_DEFINITIONS.filter((event) => {
    if (options.day < event.minDay) return false;
    if (options.challengeUsedToday && event.id === "E18") return false;
    if (isCoolingDown(event, options)) return false;
    if (hasActiveConflict(event, options.activeEventIds ?? [])) return false;
    return true;
  });
}

function weightedPick(events: readonly EventDefinition[], random: () => number): EventDefinition | null {
  if (events.length === 0) return null;
  const totalWeight = events.reduce((sum, event) => sum + event.weight, 0);
  let cursor = Math.min(0.999999999, Math.max(0, random())) * totalWeight;
  for (const event of events) {
    cursor -= event.weight;
    if (cursor < 0) return event;
  }
  return events[events.length - 1] ?? null;
}

export function drawEvent(options: EventSchedulerOptions): EventDefinition | null {
  const available = getAvailableEvents(options);
  if (available.length === 0) return null;

  const lastPriceImpactAt = options.lastPriceImpactEventAtMs ?? 0;
  const calmDuration = options.nowMs - lastPriceImpactAt;
  const priceImpactEvents = available.filter(isPriceImpactEvent);
  if (calmDuration >= MAX_CALM_PERIOD_MS && priceImpactEvents.length > 0) {
    // A forced calm-cap event must act immediately; extremes require advance warning.
    return weightedPick(priceImpactEvents.filter((event) => !event.extreme), options.random ?? Math.random);
  }

  const random = options.random ?? Math.random;
  const extremeEvents = available.filter((event) => event.extreme);
  if (extremeEvents.length > 0 && random() < extremeEventProbabilityForDay(options.day)) {
    return weightedPick(extremeEvents, random);
  }
  return weightedPick(available.filter((event) => !event.extreme), random);
}

export function shouldScheduleEvent(options: EventSchedulerOptions): boolean {
  if (options.nowMs - (options.lastPriceImpactEventAtMs ?? 0) >= MAX_CALM_PERIOD_MS) return true;
  const lastEventAtMs = options.lastEventAtMs;
  if (lastEventAtMs === null || lastEventAtMs === undefined) return true;
  return options.nowMs - lastEventAtMs >= eventIntervalMsForDay(options.day);
}

export function scheduleEvent(options: EventSchedulerOptions): EventDefinition | null {
  return shouldScheduleEvent(options) ? drawEvent(options) : null;
}

export function createEventSchedulerState(): EventSchedulerState {
  return { lastEventAtMs: null, lastPriceImpactEventAtMs: null, cooldowns: {}, activeEventIds: [] };
}

export function applyEventToScheduler(state: EventSchedulerState, event: EventDefinition, nowMs: number): EventSchedulerState {
  return {
    ...state,
    lastEventAtMs: nowMs,
    lastPriceImpactEventAtMs: event.resetsPriceImpactTimer ? nowMs : state.lastPriceImpactEventAtMs,
    cooldowns: { ...state.cooldowns, [event.id]: nowMs + event.cooldownMs },
    activeEventIds: [...state.activeEventIds, event.id],
  };
}
export function maxCalmPeriodMsForDay(_day: number): number {
  return MAX_CALM_PERIOD_MS;
}

export const getEventIntervalMs = eventIntervalMsForDay;
export const getExtremeEventProbability = extremeEventProbabilityForDay;
export const pickEvent = drawEvent;

