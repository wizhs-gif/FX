import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { openPosition } from '../../src/game/trading';
import { gameReducer } from '../../src/game/reducer';

describe('game reducer trading ticks', () => {
  it('advances market prices and updates an open position on TICK', () => {
    const opened = openPosition({ ...createInitialState('reducer-seed'), cashCents: 1_000_000 }, { side: 'long', marginCents: 100_000, leverage: 10 });
    const next = gameReducer(opened, { type: 'TICK', dtMs: 250 });
    expect(next.market.prices.BTC).not.toBe(opened.market.prices.BTC);
    expect(next.position?.unrealizedPnlCents).not.toBe(0);
  });

  it('closes the position when a tick reaches the liquidation line', () => {
    const opened = openPosition({ ...createInitialState('liquidation-reducer'), cashCents: 1_000_000 }, { side: 'long', marginCents: 100_000, leverage: 10 });
    const forced = { ...opened, market: { ...opened.market, prices: { ...opened.market.prices, BTC: 80 } } };
    const next = gameReducer(forced, { type: 'SYNC_POSITION' });
    expect(next.position).toBeNull();
    expect(next.dailyNetCents).toBeLessThan(0);
  });
});
