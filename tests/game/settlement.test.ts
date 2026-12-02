import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import { closePosition, openPosition } from "../../src/game/trading";
import { settleDay, advanceToNextDay } from "../../src/game/settlement";
import type { GameState } from "../../src/game/types";

function stateAt(price: number, overrides: Partial<GameState> = {}): GameState {
  const state = createInitialState("settlement-test");
  return {
    ...state,
    cashCents: 1_000_000,
    market: {
      ...state.market,
      prices: { ...state.market.prices, BTC: price },
    },
    ...overrides,
  };
}

describe("settlement", () => {
  it("auto closes, borrows the target gap, charges old debt interest, and enters repayment", () => {
    const opened = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });
    const result = settleDay({
      ...opened,
      dailyTargetCents: 120_000,
      debt: { principalCents: 100_000, unpaidInterestCents: 0 },
      market: { ...opened.market, prices: { ...opened.market.prices, BTC: 110 } },
    });

    expect(result.state.phase).toBe("settling");
    expect(result.state.position).toBeNull();
    expect(result.state.debt).toEqual({ principalCents: 120_210, unpaidInterestCents: 5_000 });
    expect(result.state.lifetimeBorrowedCents).toBe(20_210);
    expect(result.snapshot).toMatchObject({
      day: 1,
      dailyNetCents: 99_790,
      goalGapCents: 20_210,
      borrowedCents: 20_210,
      interestCents: 5_000,
    });

    const nextDay = advanceToNextDay(result.state);
    expect(nextDay.phase).toBe("trading");
    expect(nextDay.day).toBe(2);
    expect(nextDay.dailyNetCents).toBe(0);
    expect(nextDay.dailyTargetCents).toBe(80_000);
  });

  it("is idempotent when settlement is requested twice for the same day", () => {
    const state = stateAt(100, { dailyNetCents: 120_000 });
    const first = settleDay(state);
    const second = settleDay(first.state);

    expect(second.state).toEqual(first.state);
    expect(second.snapshot).toBeNull();
  });

  it("reports credit default when the target gap exceeds cumulative credit", () => {
    const result = settleDay(stateAt(100, {
      dailyNetCents: -1_000_000,
      lifetimeBorrowedCents: 1_199_999,
    }));

    expect(result.state.phase).toBe("failed");
    expect(result.snapshot?.failureReason).toBe("credit-default");
  });

  it("reports trading-funds exhaustion when cash is depleted", () => {
    const result = settleDay(stateAt(100, { cashCents: 0 }));

    expect(result.state.phase).toBe("failed");
    expect(result.snapshot?.failureReason).toBe("trading-funds-exhausted");
  });

  it("reports insolvency after debt exceeds settled cash", () => {
    const result = settleDay(stateAt(100, {
      cashCents: 10_000,
      dailyNetCents: -1_000,
      debt: { principalCents: 20_000, unpaidInterestCents: 0 },
    }));

    expect(result.state.phase).toBe("failed");
    expect(result.snapshot?.failureReason).toBe("insolvent");
  });

  it("does not allow advancing a trading or failed state", () => {
    expect(() => advanceToNextDay(stateAt(100))).toThrow(/settling/i);
    expect(() => advanceToNextDay({ ...stateAt(100), phase: "failed" })).toThrow(/settling/i);
  });
});



