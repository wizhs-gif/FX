import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { advanceChallenge, closeChallenge, getChallengeRiskSpace, startChallenge, tickChallenge } from '../../src/game/challenge';
import type { GameState, PositionSide } from '../../src/game/types';

function started(side: PositionSide = 'long', seed = 'challenge-runtime'): GameState {
  const state = createInitialState(seed);
  state.market.prices.BTC = 100;
  return startChallenge(state, side, 7_000);
}

function atPrice(state: GameState, price: number): GameState {
  return { ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: price } } };
}

describe('isolated challenge runtime', () => {
  it('accumulates small deltas and changes price only on each 500ms boundary', () => {
    const initial = started();
    const first = advanceChallenge(initial, 200);
    expect(first.challenge?.elapsedMs).toBe(200);
    expect(first.market.prices.BTC).toBe(100);
    const second = advanceChallenge(first, 299);
    expect(second.challenge?.elapsedMs).toBe(499);
    expect(second.market.prices.BTC).toBe(100);
    const third = advanceChallenge(second, 1);
    expect(third.challenge?.elapsedMs).toBe(500);
    expect(third.market.prices.BTC).not.toBe(100);
    expect(third.challenge?.lastMarketAtMs).toBe(7_500);
  });

  it('produces the same seeded market across different frame sizes', () => {
    const batch = advanceChallenge(started(), 4_750);
    let frames = started();
    for (let frame = 0; frame < 19; frame += 1) frames = advanceChallenge(frames, 250);
    expect(frames).toEqual(batch);
    expect(advanceChallenge(started('long', 'other-seed'), 4_750).market.prices.BTC).not.toBe(batch.market.prices.BTC);
  });

  it('bounds normal and shock moves and warns at least 2 seconds before the shock', () => {
    let state = started();
    const shockAt = state.challenge!.nextShockAtMs!;
    expect(shockAt).toBeGreaterThan(7_000);
    const warningAt = state.challenge!.warningStartedAtMs!;
    expect(shockAt - warningAt).toBeGreaterThanOrEqual(2_000);
    expect(getChallengeRiskSpace(state, warningAt - 1).warning).toBe(false);
    expect(getChallengeRiskSpace(state, warningAt).warning).toBe(true);
    let sawShock = false;
    for (let elapsed = 500; elapsed <= 9_000; elapsed += 500) {
      const before = state.market.prices.BTC;
      const shock = 7_000 + elapsed === shockAt;
      state = advanceChallenge(state, 500);
      const move = Math.abs(state.market.prices.BTC / before - 1);
      expect(move).toBeLessThanOrEqual((shock ? 0.0002 : 0.0001) + 1e-12);
      if (shock) {
        sawShock = true;
        expect(move).toBeGreaterThan(0.0001);
      }
      expect(state.market.prices.ETH).toBe(3_400);
    }
    expect(sawShock).toBe(true);
  });

  it.each<PositionSide>(['long', 'short'])('closes %s exactly at its accumulated deadline and does not resume after closure', (side) => {
    const before = advanceChallenge(started(side), 11_999);
    expect(before.challenge?.status).toBe('active');
    const closed = advanceChallenge(before, 250);
    expect(closed.challenge?.closeReason).toBe('timeout');
    expect(closed.challenge?.closedAtMs).toBe(19_000);
    expect(closed.challenge?.elapsedMs).toBe(12_000);
    expect(closed.position).toBeNull();
    expect(advanceChallenge(closed, 500)).toBe(closed);
  });

  it.each<PositionSide>(['long', 'short'])('liquidates %s on the challenge pair even after changing the selected pair', (side) => {
    const initial = started(side);
    const moved = atPrice({ ...initial, selectedPair: 'ETH' }, side === 'long' ? 99.91 : 100.09);
    const closed = tickChallenge(moved, 7_500);
    expect(closed.challenge?.closeReason).toBe('liquidation');
    expect(closed.challenge?.realizedPnlCents).toBe(-900);
    expect(closed.cashCents).toBe(99_100);
    expect(closed.position).toBeNull();
  });

  it.each<PositionSide>(['long', 'short'])('caps an extreme %s loss at margin without charging challenge fees', (side) => {
    const initial = started(side);
    expect(initial.cashCents).toBe(99_000);
    expect(initial.dailyNetCents).toBe(0);
    const closed = tickChallenge(atPrice(initial, side === 'long' ? 1 : 1_000), 7_500);
    expect(closed.challenge?.realizedPnlCents).toBe(-1_000);
    expect(closed.cashCents).toBe(99_000);
    expect(closed.dailyNetCents).toBe(-1_000);
  });

  it.each([
    ['long', 'manual'], ['short', 'manual'], ['long', 'settlement'], ['short', 'settlement'],
  ] as const)('completes a %s %s close and preserves the fee exemption', (side, reason) => {
    const initial = advanceChallenge(started(side), 200);
    const closed = closeChallenge(atPrice(initial, side === 'long' ? 100.01 : 99.99), 7_200, reason);
    expect(closed.challenge?.status).toBe('completed');
    expect(closed.challenge?.closeReason).toBe(reason);
    expect(closed.challenge?.realizedPnlCents).toBe(100);
    expect(closed.dailyNetCents).toBe(100);
    expect(closed.cashCents).toBe(100_100);
    expect(closed.position).toBeNull();
  });
});
