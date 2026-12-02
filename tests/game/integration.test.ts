import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { INITIAL_CASH_CENTS } from '../../src/game/config';
import { gameReducer } from '../../src/game/reducer';
import { closePosition, openPosition } from '../../src/game/trading';
import { selectEquity, selectLiquidationPrice } from '../../src/game/selectors';
import type { GameState } from '../../src/game/types';

const order = { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 } as const;
const fundedState = (seed?: string) => ({ ...createInitialState(seed), cashCents: 1_000_000 });

describe('runtime integration invariants', () => {
  it('invalid orders keep the account and return a visible error instead of throwing', () => {
    const state = createInitialState('validation');
    const next = gameReducer(state, { ...order, marginCents: -1 });
    expect(next.cashCents).toBe(state.cashCents);
    expect(next.position).toBeNull();
    expect(next.notice).toBeTruthy();
  });

  it.each(['settling', 'failed', 'completed'] as const)('freezes market and rejects orders in %s phase', (phase) => {
    const state = { ...createInitialState(), phase };
    expect(gameReducer(state, { type: 'TICK', dtMs: 250 })).toBe(state);
    const next = gameReducer(state, order);
    expect(next.cashCents).toBe(state.cashCents);
    expect(next.position).toBeNull();
  });

  it('preserves independent pause reasons and does not catch up after resuming', () => {
    let state = createInitialState();
    state = gameReducer(state, { type: 'SET_PAUSE', reason: 'hidden', paused: true });
    state = gameReducer(state, { type: 'SET_PAUSE', reason: 'settings', paused: true });
    state = gameReducer(state, { type: 'SET_PAUSE', reason: 'hidden', paused: false });
    expect(gameReducer(state, { type: 'TICK', dtMs: 250 })).toBe(state);
    state = gameReducer(state, { type: 'SET_PAUSE', reason: 'settings', paused: false });
    const next = gameReducer(state, { type: 'TICK', dtMs: 250 });
    expect(next.simulationTimeMs).toBe(250);
    expect(next.market.stepIndex).toBe(state.market.stepIndex + 1);
  });

  it('supports three days without deducting goals or adding borrowed cash', () => {
    let state = fundedState();
    state = gameReducer(state, { type: 'SETTLE_DAY' });
    expect(state.cashCents).toBe(1_000_000);
    expect(state.debt).toEqual({ principalCents: 60_000, unpaidInterestCents: 0 });
    expect(state.settlementSnapshot?.borrowedCents).toBe(60_000);
    expect(gameReducer(state, { type: 'SETTLE_DAY' })).toBe(state);
    state = gameReducer(state, { type: 'CONFIRM_SETTLEMENT', repaymentCents: 0 });
    expect(state.day).toBe(2);
    state = gameReducer(state, { type: 'SETTLE_DAY' });
    expect(state.cashCents).toBe(1_000_000);
    expect(state.debt).toEqual({ principalCents: 140_000, unpaidInterestCents: 3_000 });
    state = gameReducer(state, { type: 'CONFIRM_SETTLEMENT', repaymentCents: 10_000 });
    expect(state.day).toBe(3);
    expect(state.phase).toBe('trading');
    expect(state.cashCents).toBe(990_000);
    expect(state.debt).toEqual({ principalCents: 133_000, unpaidInterestCents: 0 });
    expect(state.lifetimeBorrowedCents).toBe(140_000);
    expect(state.dailyNetCents).toBe(0);
  });

  it('invalid repayment cannot advance day or clear the settlement snapshot', () => {
    const state = gameReducer(createInitialState(), { type: 'SETTLE_DAY' });
    const next = gameReducer(state, { type: 'CONFIRM_SETTLEMENT', repaymentCents: NaN });
    expect(next.phase).toBe('settling');
    expect(next.day).toBe(1);
    expect(next.debt).toEqual(state.debt);
    expect(next.settlementSnapshot).toBe(state.settlementSnapshot);
    expect(next.notice).toBeTruthy();
  });

  it('repaying all remaining cash triggers an explicit failure before next day', () => {
    const state = gameReducer({ ...createInitialState(), cashCents: 60_000 }, { type: 'SETTLE_DAY' });
    expect(state.phase).toBe('settling');
    const next = gameReducer(state, { type: 'CONFIRM_SETTLEMENT', repaymentCents: 60_000 });
    expect(next.phase).toBe('failed');
    expect(next.cashCents).toBe(0);
    expect(next.settlementSnapshot?.failureReason).toBe('trading-funds-exhausted');
    expect(next.settlementSnapshot?.cashCents).toBe(0);
    expect(next.settlementSnapshot?.debtAfterSettlement.principalCents).toBe(0);
  });

  it('uses the held pair for risk and records liquidation once when observing another coin', () => {
    let state = gameReducer(fundedState(), order);
    const liquidationPrice = selectLiquidationPrice(state)!;
    state = gameReducer(state, { type: 'SELECT_SYMBOL', symbol: 'PEPE' });
    expect(selectLiquidationPrice(state)).toBe(liquidationPrice);
    state = { ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: liquidationPrice * 0.999 } } };
    state = gameReducer(state, { type: 'SYNC_POSITION' });
    expect(state.position).toBeNull();
    expect(state.tradeLog?.filter((entry) => entry.action === 'liquidation')).toHaveLength(1);
  });

  it('logs opening, adding and closing with matching cash changes', () => {
    let state = gameReducer(fundedState(), order);
    state = gameReducer(state, { type: 'ADD_POSITION', marginCents: 20_000 });
    state = gameReducer(state, { type: 'CLOSE_POSITION' });
    expect(state.tradeLog?.map((entry) => entry.action)).toEqual(['open', 'add', 'close']);
    const cashDelta = state.tradeLog!.reduce((sum, entry) => sum + entry.cashDeltaCents, 0);
    expect(1_000_000 + cashDelta).toBe(state.cashCents);
  });

  it('caps actual losses and charged closing fee at isolated margin in a price gap', () => {
    const opened = openPosition(createInitialState(), { side: 'short', marginCents: 10_000, leverage: 500 });
    const closed = closePosition({ ...opened, market: { ...opened.market, prices: { ...opened.market.prices, BTC: opened.market.prices.BTC * 4 } } });
    expect(closed.dailyNetCents).toBe(selectEquity(closed) - INITIAL_CASH_CENTS);
    expect(closed.cashCents).toBe(opened.cashCents);
  });

  it('can restart a failed round with clean financial state and a chosen seed', () => {
    const failed: GameState = { ...createInitialState(), phase: 'failed', cashCents: 0 };
    const fresh = gameReducer(failed, { type: 'RESTART', seed: 'next-run' });
    expect(fresh.day).toBe(1);
    expect(fresh.seed).toBe('next-run');
    expect(fresh.cashCents).toBe(INITIAL_CASH_CENTS);
    expect(fresh.phase).toBe('trading');
    expect(fresh.tradeLog ?? []).toHaveLength(0);
  });
});
