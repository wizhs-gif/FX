import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { addToPosition, closePosition, openPosition } from '../../src/game/trading';
import { advanceTradeFeedback, createTradeFeedbackTracker } from '../../src/game/tradeFeedback';
import type { GameState } from '../../src/game/types';

function mark(state: GameState, pnl: number, time: number): GameState {
  return { ...state, simulationTimeMs: time, position: state.position ? { ...state.position, unrealizedPnlCents: pnl } : null };
}
function fundedState(seed?: string): GameState {
  return { ...createInitialState(seed), cashCents: 1_000_000 };
}

describe('trade feedback accounting and event detection', () => {
  it('shows the signed net close delta, excluding returned margin and separating opening fees', () => {
    const initial = fundedState('feedback');
    const opened = openPosition(initial, { side: 'long', marginCents: 100_000, leverage: 10 });
    const tracker = advanceTradeFeedback(createTradeFeedbackTracker(initial), opened);
    expect(tracker.feedback).toBeNull();
    const priced = { ...opened, market: { ...opened.market, prices: { ...opened.market.prices, BTC: opened.market.prices.BTC * 1.02 } } };
    const closed = closePosition(priced);
    const feedback = advanceTradeFeedback(tracker, closed).feedback!;
    expect(closed.tradeLog!.at(-1)!.cashDeltaCents).toBeGreaterThan(100_000);
    expect(feedback).toMatchObject({ kind: 'close-profit', amountCents: closed.tradeLog!.at(-1)!.dailyNetDeltaCents, accounting: 'realized', tone: 'profit' });
    expect(feedback.amountCents).toBeLessThan(100_000);
    expect(feedback.amountLabel).toBe('本次平仓净额（已扣平仓费）');
    expect(feedback.note).toContain('开仓 / 加仓费已单独入账');
  });

  it('announces losing and exactly flat closes, regardless of cash recovered', () => {
    for (const amount of [-1234, 0]) {
      const state = createInitialState();
      const next: GameState = { ...state, tradeLog: [{ id: 1, day: 1, atMs: 0, action: 'close', cashDeltaCents: 100_000 + amount, dailyNetDeltaCents: amount, debtDeltaCents: 0 }] };
      expect(advanceTradeFeedback(createTradeFeedbackTracker(state), next).feedback).toMatchObject({
        amountCents: amount, kind: amount < 0 ? 'close-loss' : 'close-flat', accounting: 'realized',
      });
    }
  });

  it('does not replay saved ledger rows or replay a transaction when state changes', () => {
    const opened = openPosition(fundedState(), { side: 'long', marginCents: 100_000, leverage: 10 });
    const saved = closePosition(opened);
    let tracker = createTradeFeedbackTracker(saved);
    expect(tracker.feedback).toBeNull();
    tracker = advanceTradeFeedback(tracker, { ...saved, simulationTimeMs: 1000 });
    expect(tracker.feedback).toBeNull();
    const reopened = openPosition(saved, { side: 'long', marginCents: 100_000, leverage: 10 });
    tracker = advanceTradeFeedback(tracker, reopened);
    const closedAgain = closePosition(reopened);
    tracker = advanceTradeFeedback(tracker, closedAgain);
    expect(tracker.feedback?.transactionId).toBe(4);
    const eventId = tracker.feedback?.id;
    tracker = advanceTradeFeedback(tracker, { ...closedAgain, cashCents: closedAgain.cashCents + 1 });
    expect(tracker.feedback?.id).toBe(eventId);
  });

  it('ignores opening, adding and unrelated ledger rows for realized effects', () => {
    const state = fundedState();
    const added = addToPosition(openPosition(state, { side: 'long', marginCents: 100_000, leverage: 10 }), 10_000);
    expect(advanceTradeFeedback(createTradeFeedbackTracker(state), added).feedback).toBeNull();
  });

  it('finds the actual close row even when settlement appends borrow and interest rows', () => {
    const opened = openPosition(fundedState(), { side: 'long', marginCents: 100_000, leverage: 10 });
    const settled = gameReducer(opened, { type: 'SETTLE_DAY' });
    const feedback = advanceTradeFeedback(createTradeFeedbackTracker(opened), settled).feedback!;
    expect(feedback).toMatchObject({ kind: 'close-loss', amountCents: settled.tradeLog!.find(row => row.action === 'close')!.dailyNetDeltaCents, placement: 'settlement' });
  });

  it('distinguishes fee exempt challenge close and an extreme liquidation', () => {
    const state = createInitialState();
    const started = gameReducer(state, { type: 'START_CHALLENGE', side: 'long' });
    const closed = gameReducer(started, { type: 'CLOSE_CHALLENGE' });
    const feedback = advanceTradeFeedback(createTradeFeedbackTracker(started), closed).feedback!;
    expect(feedback).toMatchObject({ kind: 'challenge-close', amountCents: 0, accounting: 'realized' });
    expect(feedback.note).toContain('免手续费');
    const funded = fundedState();
    const liquidated = closePosition(openPosition(funded, { side: 'long', marginCents: 100_000, leverage: 10 }), 'liquidation');
    expect(advanceTradeFeedback(createTradeFeedbackTracker(funded), liquidated).feedback).toMatchObject({ kind: 'liquidation', tone: 'loss' });
  });
});

describe('unrealized milestones', () => {
  it('labels floating PnL and requires a higher unseen threshold after the four second cooldown', () => {
    const opened = openPosition(fundedState(), { side: 'long', marginCents: 100_000, leverage: 10 });
    let tracker = createTradeFeedbackTracker(opened);
    tracker = advanceTradeFeedback(tracker, mark(opened, 10_000, 1000));
    expect(tracker.feedback).toMatchObject({ kind: 'unrealized-profit', amountCents: 10_000, accounting: 'unrealized', thresholdPercent: 10 });
    const id = tracker.feedback!.id;
    tracker = advanceTradeFeedback(tracker, mark(opened, 9000, 1500));
    tracker = advanceTradeFeedback(tracker, mark(opened, 11_000, 2000));
    expect(tracker.feedback?.id).toBe(id);
    tracker = advanceTradeFeedback(tracker, mark(opened, 26_000, 2500));
    expect(tracker.feedback?.id).toBe(id);
    tracker = advanceTradeFeedback(tracker, mark(opened, 27_000, 5000));
    expect(tracker.feedback).toMatchObject({ thresholdPercent: 25, accounting: 'unrealized' });
  });

  it('shows losses independently, prevents oscillation repeats, and resets on a new position', () => {
    const opened = openPosition(fundedState(), { side: 'long', marginCents: 100_000, leverage: 10 });
    let tracker = createTradeFeedbackTracker(opened);
    tracker = advanceTradeFeedback(tracker, mark(opened, -50_000, 1000));
    expect(tracker.feedback).toMatchObject({ kind: 'unrealized-loss', thresholdPercent: 50, amountCents: -50_000 });
    tracker = advanceTradeFeedback(tracker, mark(opened, -9000, 5500));
    tracker = advanceTradeFeedback(tracker, mark(opened, -50_000, 6000));
    expect(tracker.feedback).toBeNull();
    const closed = closePosition({ ...opened, simulationTimeMs: 6500 });
    const reopened = openPosition(closed, { side: 'long', marginCents: 100_000, leverage: 10 });
    tracker = advanceTradeFeedback(tracker, reopened);
    expect(tracker.feedback?.accounting).toBe('realized');
    tracker = advanceTradeFeedback(tracker, mark(reopened, -12_000, 9500));
    expect(tracker.feedback).toMatchObject({ kind: 'unrealized-loss', thresholdPercent: 10 });
  });

  it('suppresses already passed milestones on loading and clears stale effects on a new run', () => {
    const saved = mark(openPosition(fundedState(), { side: 'long', marginCents: 100_000, leverage: 10 }), 30_000, 10_000);
    let tracker = createTradeFeedbackTracker(saved);
    tracker = advanceTradeFeedback(tracker, mark(saved, 31_000, 14_000));
    expect(tracker.feedback).toBeNull();
    tracker = advanceTradeFeedback(tracker, mark(saved, 51_000, 15_000));
    expect(tracker.feedback?.thresholdPercent).toBe(50);
    tracker = advanceTradeFeedback(tracker, createInitialState());
    expect(tracker.feedback).toBeNull();
  });
});
