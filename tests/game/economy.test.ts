import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import {
  borrowGap,
  calculateDailyInterest,
  calculateGoalGap,
  getNetWorthCents,
  getRemainingCreditCents,
  repayDebt,
} from "../../src/game/economy";

function stateWith(overrides: Partial<ReturnType<typeof createInitialState>>) {
  return { ...createInitialState("economy-test"), ...overrides };
}

describe("economy", () => {
  it("calculates only the positive target gap", () => {
    expect(calculateGoalGap(120_000, 150_000)).toBe(0);
    expect(calculateGoalGap(120_000, 80_000)).toBe(40_000);
    expect(calculateGoalGap(120_000, -20_000)).toBe(140_000);
  });

  it("borrows a gap into debt without adding cash or account equity", () => {
    const state = stateWith({ cashCents: 500_000 });
    const next = borrowGap(state, 120_000);

    expect(next.cashCents).toBe(500_000);
    expect(next.debt).toEqual({ principalCents: 120_000, unpaidInterestCents: 0 });
    expect(next.lifetimeBorrowedCents).toBe(120_000);
    expect(getRemainingCreditCents(next)).toBe(1_080_000);
    expect(getNetWorthCents(next)).toBe(380_000);
  });

  it("rejects cumulative borrowing beyond the credit limit", () => {
    const state = stateWith({ lifetimeBorrowedCents: 1_100_000 });
    expect(() => borrowGap(state, 100_001)).toThrow(/credit/i);
  });

  it("charges daily interest on old principal only", () => {
    expect(calculateDailyInterest(100_001)).toBe(5_000);
    const state = stateWith({
      debt: { principalCents: 100_000, unpaidInterestCents: 12_345 },
    });
    const afterNewBorrow = borrowGap(state, 50_000);

    expect(afterNewBorrow.debt).toEqual({
      principalCents: 150_000,
      unpaidInterestCents: 12_345,
    });
    expect(calculateDailyInterest(state.debt.principalCents)).toBe(5_000);
  });

  it("repays unpaid interest before principal and never spends more than cash or debt", () => {
    const state = stateWith({
      cashCents: 30_000,
      debt: { principalCents: 100_000, unpaidInterestCents: 20_000 },
    });
    const partial = repayDebt(state, 25_000);
    expect(partial.cashCents).toBe(5_000);
    expect(partial.debt).toEqual({ principalCents: 95_000, unpaidInterestCents: 0 });

    const capped = repayDebt(partial, 999_999);
    expect(capped.cashCents).toBe(0);
    expect(capped.debt).toEqual({ principalCents: 90_000, unpaidInterestCents: 0 });
  });

  it("does not restore cumulative credit after repayment", () => {
    const borrowed = borrowGap(stateWith({ cashCents: 200_000 }), 100_000);
    const repaid = repayDebt({ ...borrowed, cashCents: 150_000 }, 100_000);

    expect(repaid.debt).toEqual({ principalCents: 0, unpaidInterestCents: 0 });
    expect(repaid.lifetimeBorrowedCents).toBe(100_000);
    expect(getRemainingCreditCents(repaid)).toBe(1_100_000);
  });
});
