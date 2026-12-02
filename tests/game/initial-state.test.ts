import { describe, expect, it } from "vitest";
import {
  INITIAL_CASH_CENTS,
  INITIAL_DAY,
  REGULAR_LEVERAGE_OPTIONS,
  TARGET_CURVE_CENTS,
  TOTAL_CREDIT_LIMIT_CENTS,
} from "../../src/game/config";
import { createInitialState } from "../../src/game/initialState";
import {
  selectAvailableCash,
  selectEquity,
  selectGoalProgress,
  selectTotalDebt,
} from "../../src/game/selectors";

describe("createInitialState", () => {
  it("creates the first day with the frozen financial baseline", () => {
    const state = createInitialState("seed-001");
    expect(state.day).toBe(INITIAL_DAY);
    expect(state.phase).toBe("trading");
    expect(state.seed).toBe("seed-001");
    expect(INITIAL_CASH_CENTS).toBe(100_000);
    expect(state.cashCents).toBe(INITIAL_CASH_CENTS);
    expect(state.position).toBeNull();
    expect(state.dailyNetCents).toBe(0);
    expect(state.debt).toEqual({ principalCents: 0, unpaidInterestCents: 0 });
    expect(state.lifetimeBorrowedCents).toBe(0);
    expect(state.creditLimitCents).toBe(TOTAL_CREDIT_LIMIT_CENTS);
    expect(state.dailyTargetCents).toBe(TARGET_CURVE_CENTS[0]);
    expect(state.selectedPair).toBe("BTC");
    expect(state.leverageOptions).toEqual(REGULAR_LEVERAGE_OPTIONS);
    expect(state).toEqual(JSON.parse(JSON.stringify(state)));
  });

  it("returns a fresh state for each call while preserving the seed", () => {
    const first = createInitialState(42);
    const second = createInitialState(42);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first.seed).toBe(42);
  });
});

describe("initial-state selectors", () => {
  it("derives values without mutating state", () => {
    const state = createInitialState("selectors");
    const snapshot = JSON.stringify(state);
    expect(selectEquity(state)).toBe(INITIAL_CASH_CENTS);
    expect(selectAvailableCash(state)).toBe(INITIAL_CASH_CENTS);
    expect(selectTotalDebt(state)).toBe(0);
    expect(selectGoalProgress(state)).toEqual({
      targetCents: TARGET_CURVE_CENTS[0],
      achievedCents: 0,
      ratio: 0,
      remainingCents: TARGET_CURVE_CENTS[0],
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});

