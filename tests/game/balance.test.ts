import { describe, expect, it } from 'vitest';
import { runBalanceSimulation, runBalanceSuite, BALANCE_SEEDS } from '../../src/game/balance';
import { CHALLENGE_DURATION_MS, CHALLENGE_WARNING_MS } from '../../src/game/config';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { getChallengeRiskSpace } from '../../src/game/challenge';

describe('reproducible reducer balance simulation', () => {
  it('repeats the same observed-price policy exactly for a fixed seed', () => {
    const options = { seed: 'repeatable-balance', strategy: 'cautious' as const, maxDays: 2, dayDurationMs: 30_000 };
    const first = runBalanceSimulation(options);
    expect(first).toEqual(runBalanceSimulation(options));
    expect(first.days).toHaveLength(2);
    expect(first.stopReason).toBe('game-failed');
    expect(first.finalState.day).toBe(2);
    expect(first.finalState.phase).toBe('failed');
    expect(first.ledgerEntries).toBeGreaterThan(0);
    expect(first.invariantViolations).toEqual([]);
  });

  it('counts actual failed settlement separately from a simulation limit', () => {
    const result = runBalanceSimulation({ seed: 'debt-pressure', strategy: 'daily-challenge', maxDays: 20 });
    expect(result.stopReason).toBe('game-failed');
    expect(result.failureReason).toMatch(/insolvent|credit-default|trading-funds-exhausted/);
    expect(result.settledDays).toBe(result.survivedDays + 1);
    expect(result.finalState.phase).toBe('failed');
    expect(result.finalState.position).toBeNull();
    expect(result.invariantViolations).toEqual([]);
    expect(result.feesCents).toBe(0);
    expect(result.challenges.length).toBeGreaterThan(0);
    expect(result.challenges.length).toBeLessThanOrEqual(result.settledDays);
  });

  it('compares a candidate target curve through the same settlement without changing cash', () => {
    const common = { seed: 'candidate-curve', strategy: 'daily-challenge' as const, maxDays: 2, dayDurationMs: 30_000 };
    const baseline = runBalanceSimulation(common);
    const candidate = runBalanceSimulation({ ...common, targetCurveCents: [0, 50_000] });
    expect(candidate.days.map((day) => day.targetCents)).toEqual([0, 50_000]);
    expect(candidate.days[0].cashCents).toBe(baseline.days[0].cashCents);
    expect(candidate.days[0].debtCents).toBeLessThan(baseline.days[0].debtCents);
    expect(candidate.invariantViolations).toEqual([]);
  });

  it('collects a multi-seed comparison without confusing fees with returned margin', () => {
    const suite = runBalanceSuite({ seeds: BALANCE_SEEDS.slice(0, 3), maxDays: 2, dayDurationMs: 30_000 });
    expect(suite).toHaveLength(3);
    for (const group of suite) {
      expect(group.runs).toHaveLength(3);
      expect(group.totalSettledDays).toBe(group.runs.reduce((sum, run) => sum + run.settledDays, 0));
      expect(group.runs.every((run) => run.settledDays >= 1 && run.settledDays <= 2)).toBe(true);
      expect(group.targetHitRate).toBeGreaterThanOrEqual(0);
      expect(group.targetHitRate).toBeLessThanOrEqual(1);
      expect(group.runs.every((run) => run.invariantViolations.length === 0)).toBe(true);
      expect(group.totalFeesCents).toBeGreaterThanOrEqual(0);
    }
    expect(suite.find((group) => group.strategy === 'frequent')!.totalFeesCents)
      .toBeGreaterThan(suite.find((group) => group.strategy === 'cautious')!.totalFeesCents);
    expect(suite.find((group) => group.strategy === 'daily-challenge')!.totalFeesCents).toBe(0);
  });

  it('preserves a real operation window, warning and margin loss cap across 30 seeds and both directions', () => {
    for (const seed of BALANCE_SEEDS) for (const side of ['long', 'short'] as const) {
      const initial = createInitialState(seed);
      let state = gameReducer(initial, { type: 'START_CHALLENGE', side });
      const margin = state.challenge!.marginCents;
      expect(state.challenge!.nextShockAtMs! - state.challenge!.warningStartedAtMs!).toBeGreaterThanOrEqual(2_000);
      expect(CHALLENGE_WARNING_MS).toBeGreaterThanOrEqual(2_000);
      // Every path remains manually actionable through the entire first shock warning.
      for (let elapsed = 250; elapsed <= 5_750; elapsed += 250) {
        state = gameReducer(state, { type: 'TICK', dtMs: 250 });
        expect(state.challenge?.status).toBe('active');
        if (elapsed >= 4_000) expect(getChallengeRiskSpace(state, elapsed).warning).toBe(true);
      }
      const manual = gameReducer(state, { type: 'CLOSE_CHALLENGE' });
      expect(manual.challenge?.closeReason).toBe('manual');
      expect(manual.cashCents).toBeGreaterThanOrEqual(initial.cashCents - margin);
      state = gameReducer(state, { type: 'TICK', dtMs: CHALLENGE_DURATION_MS - 5_750 });
      expect(state.challenge?.status).toBe('completed');
      expect(state.challenge!.realizedPnlCents!).toBeGreaterThanOrEqual(-margin);
      expect(state.cashCents).toBeGreaterThanOrEqual(initial.cashCents - margin);
      expect(state.challenge!.elapsedMs!).toBeGreaterThanOrEqual(6_000);
      expect(state.challenge!.elapsedMs!).toBeLessThanOrEqual(CHALLENGE_DURATION_MS);
    }
  });
});
