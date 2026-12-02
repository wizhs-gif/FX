import { CHALLENGE_DURATION_MS, CHALLENGE_LEVERAGE, MARKET_PAIRS, REGULAR_LEVERAGE_OPTIONS } from './config';
import { EVENT_DEFINITIONS, type EventDefinition, type EventEffect, type EventId, type EventSchedulerState } from './events';
import type { CharacterState, RecommendationRecord } from './character';
import type { SettlementSnapshot } from './settlement';
import type { ActiveWorldEvent, WorldFeedEntry, WorldState } from './world';
import type { Candle, ChallengeState, CurrencyPair, Debt, GameState, MarketState, Position, TradeRecord } from './types';

export const SAVE_KEY = 'fx-last-trade.save';
export const SAVE_VERSION = 1;
export interface SavePreferences {
  reducedMotion: boolean;
  chartInterval: '1m' | '5m' | '15m' | '1h';
}
export type SaveReadResult =
  | { kind: 'ready'; state: GameState; preferences: SavePreferences; savedAt: number }
  | { kind: 'empty' | 'invalid' | 'unsupported' | 'unavailable'; message?: string };
export type SaveWriteResult = { ok: true; savedAt: number } | { ok: false; message: string };

type Guard<T> = (value: unknown) => value is T;
const record: Guard<Record<string, unknown>> = (v): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text: Guard<string> = (v): v is string => typeof v === 'string';
const bool: Guard<boolean> = (v): v is boolean => typeof v === 'boolean';
const finite: Guard<number> = (v): v is number => typeof v === 'number' && Number.isFinite(v);
const integer: Guard<number> = (v): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const nonnegative: Guard<number> = (v): v is number => integer(v) && v >= 0;
const positiveInteger: Guard<number> = (v): v is number => nonnegative(v) && v > 0;
const positive: Guard<number> = (v): v is number => finite(v) && v > 0;
const optional = <T>(guard: Guard<T>): Guard<T | undefined> => (v): v is T | undefined => v === undefined || guard(v);
const nullable = <T>(guard: Guard<T>): Guard<T | null> => (v): v is T | null => v === null || guard(v);
const oneOf = <T extends string | number>(values: readonly T[]): Guard<T> => (v): v is T => values.some(value => value === v);
const array = <T>(guard: Guard<T>): Guard<T[]> => (v): v is T[] => Array.isArray(v) && v.every(guard);

/** Every domain field must have a validator, including optional fields. */
function object<T extends object>(fields: { [K in keyof T]-?: Guard<T[K]> }): Guard<T> {
  return (value): value is T => record(value) && Object.entries(fields).every(([key, guard]) => (guard as Guard<unknown>)(value[key]));
}
function dictionary<K extends string, V>(keys: readonly K[], guard: Guard<V>): Guard<Partial<Record<K, V>>> {
  return (value): value is Partial<Record<K, V>> => record(value) && Object.entries(value).every(([key, entry]) => keys.some(allowed => allowed === key) && guard(entry));
}
const pairs = MARKET_PAIRS.map(({ pair }) => pair);
const pair = oneOf(pairs);
const side = oneOf(['long', 'short'] as const);
const eventIds = EVENT_DEFINITIONS.map(({ id }) => id);
const eventId = oneOf(eventIds);
const timeOrNull = nullable(nonnegative);
const debtShape = object<Debt>({ principalCents: nonnegative, unpaidInterestCents: nonnegative });
const debt: Guard<Debt> = (v): v is Debt => debtShape(v) && integer(v.principalCents + v.unpaidInterestCents);
const position = object<Position>({ pair, side, entryPrice: positive, quantity: positive, leverage: positiveInteger, marginCents: positiveInteger, unrealizedPnlCents: integer });
const candleShape = object<Candle>({ timeMs: nonnegative, open: positive, high: positive, low: positive, close: positive });
const candle: Guard<Candle> = (v): v is Candle => candleShape(v) && v.low <= Math.min(v.open, v.close) && v.high >= Math.max(v.open, v.close);
const candleHistory: Guard<Candle[]> = (v): v is Candle[] => array(candle)(v) && v.every((entry, index) => index === 0 || entry.timeMs > v[index - 1].timeMs);
const partialPrices = dictionary(pairs, positive);
const prices: Guard<Record<CurrencyPair, number>> = (v): v is Record<CurrencyPair, number> => partialPrices(v) && pairs.every(key => positive(v[key]));
const market = object<MarketState>({ prices, observedPair: pair, stepIndex: nonnegative, candles: optional(dictionary(pairs, candleHistory)) });
const challenge = object<ChallengeState>({
  status: oneOf(['active', 'completed'] as const), day: positiveInteger, pair, side, marginCents: positiveInteger, entryPrice: positive,
  startedAtMs: nonnegative, endsAtMs: nonnegative, realizedPnlCents: optional(integer), closedAtMs: optional(nonnegative),
  closeReason: optional(oneOf(['manual', 'timeout', 'liquidation', 'settlement'] as const)), elapsedMs: optional(nonnegative),
  lastMarketAtMs: optional(nonnegative), nextShockAtMs: optional(nonnegative), shockDirection: optional(side), warningStartedAtMs: optional(nonnegative),
});
const trade = object<TradeRecord>({
  id: positiveInteger, day: positiveInteger, atMs: nonnegative,
  action: oneOf(['open', 'add', 'close', 'liquidation', 'challenge-open', 'challenge-close', 'borrow', 'interest', 'repay'] as const),
  pair: optional(pair), side: optional(side), quantity: optional(positive), marginCents: optional(positiveInteger), price: optional(positive),
  cashDeltaCents: integer, dailyNetDeltaCents: integer, debtDeltaCents: integer, reason: optional(text),
});
const settlement = object<SettlementSnapshot>({
  day: positiveInteger, dailyTargetCents: nonnegative, dailyNetCents: integer, goalGapCents: nonnegative, borrowedCents: nonnegative,
  interestCents: nonnegative, debtBeforeSettlement: debt, debtAfterSettlement: debt, cashCents: nonnegative, netWorthCents: integer,
  failureReason: optional(oneOf(['trading-funds-exhausted', 'credit-default', 'insolvent'] as const)),
});
const recommendation = object<RecommendationRecord>({
  id: text, pair, action: oneOf(['long', 'short', 'observe'] as const), reason: text, createdAtMs: nonnegative,
  referencePrice: optional(positive), accepted: nullable(bool), acceptedAtMs: optional(nonnegative), outcomeCents: optional(integer),
  resolvedAtMs: optional(nonnegative), priceReturnPercent: optional(finite),
});
const character = object<CharacterState>({
  emotion: oneOf(['calm', 'focused', 'excited', 'worried', 'desperate', 'relieved'] as const),
  acceptedRecommendations: nonnegative, rejectedRecommendations: nonnegative, lastRecommendation: nullable(recommendation),
});
const effect: Guard<EventEffect> = (v): v is EventEffect => record(v)
  && oneOf(['rise', 'fall', 'volatility', 'reversal', 'pause', 'signal', 'feeDiscount', 'challengeInvite'] as const)(v.type)
  && finite(v.magnitude) && v.magnitude >= 0 && (v.type !== 'signal' || side(v.direction));
const effectType = oneOf(['rise', 'fall', 'volatility', 'reversal', 'pause', 'signal', 'feeDiscount', 'challengeInvite'] as const);
const targetPair = oneOf([...pairs, 'all'] as const);
const eventShape = object<EventDefinition>({
  id: eventId, title: text, message: text, soundKey: text, targetPair, effect, weight: positive, minDay: positiveInteger,
  durationMs: positiveInteger, cooldownMs: nonnegative, extreme: bool, priceImpact: bool,
  effectType: optional(effectType), intensity: optional(finite), pair: optional(targetPair), resetsPriceImpactTimer: bool,
});
const eventDefinition: Guard<EventDefinition> = (v): v is EventDefinition => {
  if (!eventShape(v)) return false;
  const known = EVENT_DEFINITIONS.find(entry => entry.id === v.id);
  // Preserve the saved definition, but refuse incompatible event rules.
  return !!known && Object.entries(known).every(([key, value]) => key === 'effect'
    ? v.effect.type === known.effect.type && v.effect.magnitude === known.effect.magnitude && (v.effect.type !== 'signal' || known.effect.type === 'signal' && v.effect.direction === known.effect.direction)
    : v[key as keyof EventDefinition] === value);
};
const activeEventShape = object<ActiveWorldEvent>({ definition: eventDefinition, startedAtMs: nonnegative, endsAtMs: nonnegative });
const activeEvent: Guard<ActiveWorldEvent> = (v): v is ActiveWorldEvent => activeEventShape(v) && v.endsAtMs - v.startedAtMs === v.definition.durationMs;
const scheduler = object<EventSchedulerState>({ lastEventAtMs: timeOrNull, lastPriceImpactEventAtMs: timeOrNull, cooldowns: dictionary<EventId, number>(eventIds, nonnegative), activeEventIds: array(eventId) });
const feedEntry = object<WorldFeedEntry>({ id: text, eventId: optional(eventId), title: text, message: text, atMs: nonnegative, kind: oneOf(['warning', 'start', 'end', 'recommendation'] as const) });
const world = object<WorldState>({
  character, feed: array(feedEntry), scheduler, active: array(activeEvent),
  pending: nullable(object<NonNullable<WorldState['pending']>>({ definition: eventDefinition, startsAtMs: nonnegative })),
  lastRecommendationAtMs: nonnegative, randomIndex: nonnegative, message: text, frozenPrices: partialPrices,
});
const preferencesShape = object<SavePreferences>({ reducedMotion: bool, chartInterval: oneOf(['1m', '5m', '15m', '1h'] as const) });
const seed: Guard<GameState['seed']> = (v): v is GameState['seed'] => text(v) || finite(v);
const stateShape = object<GameState>({
  seed, day: positiveInteger, phase: oneOf(['trading', 'settling', 'failed', 'completed'] as const), cashCents: nonnegative,
  position: nullable(position), challenge: optional(challenge), dailyNetCents: integer, dailyTargetCents: nonnegative,
  debt, creditLimitCents: nonnegative, lifetimeBorrowedCents: nonnegative, selectedPair: pair,
  leverageOptions: array(oneOf(REGULAR_LEVERAGE_OPTIONS)), market, lastSettledDay: optional(positiveInteger), simulationTimeMs: optional(nonnegative),
  pauseReasons: optional(array(text)), world: optional(world), notice: optional(text), settlementSnapshot: optional(settlement), tradeLog: optional(array(trade)),
});

function validState(value: unknown): value is GameState {
  if (!stateShape(value)) return false;
  const s = value;
  if (!s.leverageOptions.length || new Set(s.leverageOptions).size !== s.leverageOptions.length) return false;
  if (s.lifetimeBorrowedCents > s.creditLimitCents || s.debt.principalCents > s.lifetimeBorrowedCents) return false;
  if (!integer(s.cashCents - s.debt.principalCents - s.debt.unpaidInterestCents) || !integer(s.dailyTargetCents - s.dailyNetCents)) return false;
  if (s.lastSettledDay !== undefined && s.lastSettledDay > s.day) return false;
  if (s.settlementSnapshot && (s.settlementSnapshot.day !== s.day || s.lastSettledDay !== s.day)) return false;
  if ((s.phase === 'settling' || s.phase === 'failed') && (!s.settlementSnapshot || s.lastSettledDay !== s.day || s.position !== null)) return false;
  if (s.phase === 'trading' && (s.lastSettledDay === s.day || s.settlementSnapshot)) return false;
  if (s.tradeLog?.some((entry, index, log) => entry.day > s.day || index > 0 && entry.id <= log[index - 1].id)) return false;
  if (s.world && (new Set(s.world.active.map(event => event.definition.id)).size !== s.world.active.length
    || s.world.scheduler.activeEventIds.length !== s.world.active.length
    || s.world.active.some(event => !s.world!.scheduler.activeEventIds.includes(event.definition.id)))) return false;

  const c = s.challenge;
  if (c) {
    if (c.day > s.day || c.endsAtMs - c.startedAtMs !== CHALLENGE_DURATION_MS || (c.elapsedMs ?? 0) > CHALLENGE_DURATION_MS) return false;
    if (c.lastMarketAtMs !== undefined && (c.lastMarketAtMs < c.startedAtMs || c.lastMarketAtMs > c.endsAtMs)) return false;
    if (c.status === 'completed') {
      if (c.realizedPnlCents === undefined || c.closedAtMs === undefined || !c.closeReason || c.closedAtMs < c.startedAtMs || c.realizedPnlCents < -c.marginCents) return false;
    } else {
      const p = s.position;
      if (s.phase !== 'trading' || c.day !== s.day || !p || p.leverage !== CHALLENGE_LEVERAGE
        || p.pair !== c.pair || p.side !== c.side || p.entryPrice !== c.entryPrice || p.marginCents !== c.marginCents
        || c.elapsedMs === undefined || c.lastMarketAtMs === undefined || c.shockDirection === undefined || c.elapsedMs >= CHALLENGE_DURATION_MS
        || c.closedAtMs !== undefined || c.closeReason !== undefined || c.realizedPnlCents !== undefined) return false;
      if ((c.nextShockAtMs === undefined) !== (c.warningStartedAtMs === undefined)) return false;
      if (c.nextShockAtMs !== undefined && (c.nextShockAtMs > c.endsAtMs || c.warningStartedAtMs! < c.startedAtMs || c.warningStartedAtMs! >= c.nextShockAtMs)) return false;
    }
  }
  const p = s.position;
  if (p) {
    if (s.phase !== 'trading' || (c?.status !== 'active' && !s.leverageOptions.includes(p.leverage))) return false;
    const notional = p.quantity * p.entryPrice * 100;
    const expectedNotional = p.marginCents * p.leverage;
    if (!Number.isSafeInteger(expectedNotional) || !Number.isSafeInteger(Math.round(notional))
      || Math.abs(notional - expectedNotional) > Math.max(0.000001, expectedNotional * 1e-10)) return false;
    const mark = s.market.prices[p.pair];
    const markedPnl = Math.round((p.side === 'long' ? 1 : -1) * (mark - p.entryPrice) * p.quantity * 100);
    if (!integer(markedPnl) || p.unrealizedPnlCents !== markedPnl || !integer(Math.round(mark * p.quantity * 100))) return false;
    if (!integer(s.cashCents + p.marginCents + p.unrealizedPnlCents)) return false;
  }
  return true;
}

function sanitize(state: GameState): GameState {
  return { ...state, pauseReasons: [], notice: undefined };
}

/** Parsing never advances the simulation or recreates a position from current rules. */
export function decodeSave(raw: string): SaveReadResult {
  let envelope: unknown;
  try { envelope = JSON.parse(raw); } catch { return { kind: 'invalid', message: '本地存档已损坏，无法读取。' }; }
  if (!record(envelope) || !nonnegative(envelope.version)) return { kind: 'invalid', message: '本地存档缺少有效的版本信息。' };
  if (envelope.version !== SAVE_VERSION) return { kind: 'unsupported', message: `本地存档版本 ${envelope.version} 暂不受支持，请使用兼容版本打开。` };
  if (!nonnegative(envelope.savedAt) || !preferencesShape(envelope.preferences) || !validState(envelope.state)) {
    return { kind: 'invalid', message: '本地存档数据不完整或不兼容，无法安全恢复。' };
  }
  return { kind: 'ready', state: sanitize(envelope.state), preferences: envelope.preferences, savedAt: envelope.savedAt };
}

export function readSave(storage?: Pick<Storage, 'getItem'> | null): SaveReadResult {
  try {
    const raw = (storage ?? globalThis.localStorage).getItem(SAVE_KEY);
    return raw === null ? { kind: 'empty' } : decodeSave(raw);
  } catch { return { kind: 'unavailable', message: '浏览器暂时无法读取本地存档，请检查存储权限。' }; }
}

export function writeSave(state: GameState, preferences: SavePreferences, storage?: Pick<Storage, 'setItem'> | null, savedAt = Date.now()): SaveWriteResult {
  try {
    if (!validState(state) || !preferencesShape(preferences) || !nonnegative(savedAt)) return { ok: false, message: '当前数据无法安全保存，原存档已保留。' };
    const raw = JSON.stringify({ version: SAVE_VERSION, savedAt, state: sanitize(state), preferences });
    // Verify the actual serialized payload before replacing an existing good save.
    if (decodeSave(raw).kind !== 'ready') return { ok: false, message: '存档校验未通过，原存档已保留。' };
    (storage ?? globalThis.localStorage).setItem(SAVE_KEY, raw);
    return { ok: true, savedAt };
  } catch { return { ok: false, message: '保存失败：浏览器存储不可用或空间不足。' }; }
}
