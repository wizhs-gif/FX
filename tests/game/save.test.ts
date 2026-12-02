import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { canStartChallenge } from '../../src/game/challenge';
import { SAVE_KEY, SAVE_VERSION, readSave, writeSave, type SavePreferences } from '../../src/game/save';
import type { GameState } from '../../src/game/types';

const preferences: SavePreferences = { reducedMotion: true, chartInterval: '15m' };
function memoryStorage() {
  const entries = new Map<string, string>();
  return { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
}
function resume(state: GameState) {
  const storage = memoryStorage();
  expect(writeSave(state, preferences, storage, 1_800_000_000_000)).toEqual({ ok: true, savedAt: 1_800_000_000_000 });
  const loaded = readSave(storage);
  expect(loaded.kind).toBe('ready');
  if (loaded.kind !== 'ready') throw new Error('Expected a restorable save');
  return loaded;
}
function rawSave(change: (value: any) => void) {
  const value = { version: SAVE_VERSION, savedAt: 1_800_000_000_000, state: createInitialState('corruption'), preferences: { ...preferences } };
  change(value);
  return readSave({ getItem: () => JSON.stringify(value) });
}
afterEach(() => vi.unstubAllGlobals());

describe('local save round trips', () => {
  it('restores both legacy title-only event feeds and feeds with stable event IDs', () => {
    const state = gameReducer(createInitialState('event-id-compatibility'), { type: 'TICK', dtMs: 250 });
    expect(state.world!.feed[0].eventId).toBeDefined();
    expect(resume(state).state.world!.feed[0].eventId).toBe(state.world!.feed[0].eventId);
    const legacy = { ...state, world: { ...state.world!, feed: state.world!.feed.map(({ eventId: _eventId, ...entry }) => entry) } };
    expect(resume(legacy).state.world!.feed[0].title).toBe(state.world!.feed[0].title);
  });
  it('distinguishes a missing save from invalid JSON', () => {
    expect(readSave(memoryStorage()).kind).toBe('empty');
    expect(readSave({ getItem: () => '{broken' }).kind).toBe('invalid');
  });

  it('preserves a real position, ledger, world history and preferences while clearing transient UI', () => {
    let state = gameReducer({ ...createInitialState('position-save'), cashCents: 1_000_000 }, { type: 'TICK', dtMs: 18_000 });
    state = gameReducer(state, { type: 'OPEN_POSITION', side: 'short', marginCents: 100_000, leverage: 10 });
    state = gameReducer(state, { type: 'TICK', dtMs: 750 });
    const paused = { ...state, pauseReasons: ['settings', 'hidden'], notice: '过期通知' };
    const loaded = resume(paused);
    expect(loaded.state).toEqual({ ...state, pauseReasons: [], notice: undefined });
    expect(loaded.state.position).not.toBeNull();
    expect(loaded.state.world?.feed.length).toBeGreaterThan(0);
    expect(loaded.preferences).toEqual(preferences);
    expect(loaded.savedAt).toBe(1_800_000_000_000);
    expect(paused.pauseReasons).toEqual(['settings', 'hidden']);
    expect(paused.notice).toBe('过期通知');
  });

  it('persists an active challenge with remaining warning, clock and exact next market moves', () => {
    let state = gameReducer(createInitialState('challenge-save'), { type: 'START_CHALLENGE', side: 'long' });
    state = gameReducer(state, { type: 'TICK', dtMs: 4_250 });
    const { state: restored } = resume(state);
    expect(restored.challenge?.status).toBe('active');
    expect(restored.challenge?.elapsedMs).toBe(4_250);
    expect(restored.challenge?.nextShockAtMs).toBe(6_000);
    expect(gameReducer(restored, { type: 'TICK', dtMs: 3_000 })).toEqual(gameReducer(state, { type: 'TICK', dtMs: 3_000 }));
  });

  it('preserves deterministic world events and future market prices without advancing offline time', () => {
    const state = gameReducer(createInitialState('future-save'), { type: 'TICK', dtMs: 33_250 });
    const restored = resume(state).state;
    expect(restored.simulationTimeMs).toBe(33_250);
    expect(gameReducer(restored, { type: 'TICK', dtMs: 45_000 })).toEqual(gameReducer(state, { type: 'TICK', dtMs: 45_000 }));
  });

  it('preserves a completed challenge and the once per day flag', () => {
    const active = gameReducer(createInitialState('once-save'), { type: 'START_CHALLENGE', side: 'long' });
    const closed = gameReducer(active, { type: 'CLOSE_CHALLENGE' });
    const restored = resume(closed).state;
    expect(restored.challenge).toEqual(closed.challenge);
    expect(canStartChallenge(restored)).toBe(false);
  });

  it('preserves settlement accounting and idempotency after a partial repayment', () => {
    const settled = gameReducer(createInitialState('settlement-save'), { type: 'SETTLE_DAY' });
    const repaid = gameReducer(settled, { type: 'REPAY_DEBT', amountCents: 30_000 });
    const restored = resume(repaid).state;
    expect(restored.phase).toBe('settling');
    expect(restored.settlementSnapshot).toEqual(repaid.settlementSnapshot);
    expect(gameReducer(restored, { type: 'SETTLE_DAY' })).toEqual(restored);
    expect(gameReducer(restored, { type: 'CONFIRM_SETTLEMENT', repaymentCents: 0 })).toEqual(gameReducer(repaid, { type: 'CONFIRM_SETTLEMENT', repaymentCents: 0 }));
  });

  it('preserves a failed game and its reason', () => {
    const initial = createInitialState('failed-save');
    const failed = gameReducer({ ...initial, creditLimitCents: 0 }, { type: 'SETTLE_DAY' });
    const restored = resume(failed).state;
    expect(restored.phase).toBe('failed');
    expect(restored.settlementSnapshot?.failureReason).toBe('credit-default');
    expect(restored).toEqual(failed);
  });

  it('also clears transient reasons and notices supplied by stored JSON', () => {
    const result = rawSave(value => { value.state.pauseReasons = ['hidden']; value.state.notice = '旧提示'; });
    expect(result.kind).toBe('ready');
    if (result.kind === 'ready') { expect(result.state.pauseReasons).toEqual([]); expect(result.state.notice).toBeUndefined(); }
  });

  it('accepts runtime optional world and market history fields before first initialization', () => {
    const state = createInitialState('optional-world');
    delete state.world;
    delete state.simulationTimeMs;
    delete state.tradeLog;
    expect(resume(state).state.world).toBeUndefined();
  });
});

describe('untrusted save validation', () => {
  it.each([
    ['missing state', (v: any) => { delete v.state; }],
    ['unsafe money', (v: any) => { v.state.cashCents = Number.MAX_SAFE_INTEGER + 1; }],
    ['fractional cents', (v: any) => { v.state.dailyNetCents = 0.5; }],
    ['negative debt', (v: any) => { v.state.debt.principalCents = -1; }],
    ['missing price', (v: any) => { delete v.state.market.prices.ETH; }],
    ['invalid price', (v: any) => { v.state.market.prices.BTC = 0; }],
    ['unknown pair', (v: any) => { v.state.selectedPair = 'JPY'; }],
    ['unknown phase', (v: any) => { v.state.phase = 'winning'; }],
    ['bad candle', (v: any) => { v.state.market.candles = { BTC: [{ timeMs: 0, open: 10, high: 1, low: 2, close: 10 }] }; }],
    ['bad ledger', (v: any) => { v.state.tradeLog = [{ action: 'close' }]; }],
    ['bad character', (v: any) => { v.state.world.character.lastRecommendation = { pair: 'BTC' }; }],
    ['bad scheduler', (v: any) => { v.state.world.scheduler.cooldowns.E01 = 'later'; }],
    ['bad active world event', (v: any) => { v.state.world.active = [{ definition: { id: 'E01' }, startedAtMs: 0, endsAtMs: 250 }]; }],
    ['bad pending event', (v: any) => { v.state.world.pending = { definition: null, startsAtMs: 2_000 }; }],
    ['bad feed', (v: any) => { v.state.world.feed = [{ title: 'missing kind' }]; }],
    ['bad frozen price', (v: any) => { v.state.world.frozenPrices.BTC = -1; }],
    ['bad preferences', (v: any) => { v.preferences.chartInterval = '1s'; }],
    ['bad wall clock', (v: any) => { v.savedAt = -1; }],
    ['missing settlement', (v: any) => { v.state.phase = 'settling'; }],
  ])('rejects %s instead of passing unusable data to the game', (_name, change) => {
    expect(rawSave(() => {}).kind).toBe('ready');
    expect(rawSave(change).kind).toBe('invalid');
  });

  it.each([
    ['margin', (s: any) => { s.position.marginCents += 1; }],
    ['direction', (s: any) => { s.position.side = 'short'; }],
    ['entry', (s: any) => { s.position.entryPrice *= 2; }],
    ['missing elapsed clock', (s: any) => { delete s.challenge.elapsedMs; }],
    ['unsafe quantity', (s: any) => { s.position.quantity = 1e300; }],
    ['finished clock', (s: any) => { s.challenge.elapsedMs = 12_000; }],
    ['half warning', (s: any) => { delete s.challenge.nextShockAtMs; }],
  ])('rejects active challenge with incompatible %s', (_name, change) => {
    const state = gameReducer(createInitialState('challenge-validation'), { type: 'START_CHALLENGE', side: 'long' });
    expect(rawSave(v => { v.state = state; }).kind).toBe('ready');
    expect(rawSave(v => { v.state = state; change(v.state); }).kind).toBe('invalid');
  });

  it('rejects a missing current mark on a position', () => {
    const state = gameReducer({ ...createInitialState('mark-validation'), cashCents: 1_000_000 }, { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
    expect(rawSave(v => { v.state = state; v.state.position.unrealizedPnlCents = 99_999; }).kind).toBe('invalid');
  });

  it('rejects corrupted saved event effects and settlement nested debt', () => {
    const state = gameReducer(createInitialState('event-validation'), { type: 'TICK', dtMs: 250 });
    expect(state.world!.active.length).toBeGreaterThan(0);
    expect(rawSave(v => { v.state = structuredClone(state); v.state.world.active[0].definition.effect.magnitude = 1e100; }).kind).toBe('invalid');
    const settled = gameReducer(createInitialState('snapshot-validation'), { type: 'SETTLE_DAY' });
    expect(rawSave(v => { v.state = settled; v.state.settlementSnapshot.debtAfterSettlement = {}; }).kind).toBe('invalid');
  });

  it('rejects an incompatible active challenge rather than rebuilding its position', () => {
    const state = gameReducer(createInitialState('incompatible'), { type: 'START_CHALLENGE', side: 'long' });
    expect(rawSave(v => { v.state = state; v.state.position.pair = 'ETH'; }).kind).toBe('invalid');
    expect(rawSave(v => { v.state = { ...state, position: null }; }).kind).toBe('invalid');
  });

  it('explicitly rejects future and older unsupported versions', () => {
    expect(rawSave(v => { v.version = SAVE_VERSION + 1; }).kind).toBe('unsupported');
    expect(rawSave(v => { v.version = 0; }).kind).toBe('unsupported');
    expect(rawSave(v => { delete v.version; }).kind).toBe('invalid');
  });

  it('does not overwrite a good save with an invalid runtime state', () => {
    const storage = memoryStorage();
    const state = createInitialState('safe-write');
    expect(writeSave(state, preferences, storage, 123).ok).toBe(true);
    const original = storage.getItem(SAVE_KEY);
    expect(writeSave({ ...state, cashCents: NaN }, preferences, storage).ok).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBe(original);
  });

  it('returns explicit failures when read or write storage throws', () => {
    expect(readSave({ getItem: () => { throw new Error('blocked'); } }).kind).toBe('unavailable');
    expect(writeSave(createInitialState(), preferences, { setItem: () => { throw new Error('quota'); } }).ok).toBe(false);
  });

  it('uses browser storage when no storage is supplied', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    expect(writeSave(createInitialState('browser-default'), preferences, null, 123)).toEqual({ ok: true, savedAt: 123 });
    const restored = readSave();
    expect(restored.kind).toBe('ready');
    if (restored.kind === 'ready') expect(restored.state.seed).toBe('browser-default');
  });

  it('handles a throwing browser localStorage property without crashing', () => {
    vi.stubGlobal('localStorage', undefined);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('privacy mode'); } });
    expect(readSave().kind).toBe('unavailable');
    expect(writeSave(createInitialState(), preferences).ok).toBe(false);
  });
});
