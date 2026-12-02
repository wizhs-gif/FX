import { DAILY_INTEREST_RATE } from "./config";
import { selectEquity, selectTotalDebt } from "./selectors";
import type { Cents, GameState } from "./types";
import { recordTransaction } from './ledger';

function assertNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer number of cents`);
  }
}

/** Returns the amount by which today's target is still short. */
export function calculateGoalGap(
  dailyTargetCents: Cents,
  dailyNetCents: Cents,
): Cents {
  assertNonNegativeInteger(dailyTargetCents, "daily target");
  if (!Number.isInteger(dailyNetCents)) {
    throw new Error("daily net must be an integer number of cents");
  }
  return Math.max(0, dailyTargetCents - dailyNetCents);
}

/** Returns daily interest rounded to whole cents. Unpaid interest is excluded. */
export function calculateDailyInterest(
  principalCents: Cents,
  rate = DAILY_INTEREST_RATE,
): Cents {
  assertNonNegativeInteger(principalCents, "principal");
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error("interest rate must be non-negative");
  }
  return Math.round(principalCents * rate);
}

export function getRemainingCreditCents(state: GameState): Cents {
  return Math.max(0, state.creditLimitCents - state.lifetimeBorrowedCents);
}

/** Adds principal to debt and consumes cumulative credit. Cash is deliberately unchanged. */
export function borrowGap(state: GameState, gapCents: Cents): GameState {
  assertNonNegativeInteger(gapCents, "borrowing gap");
  if (gapCents > getRemainingCreditCents(state)) {
    throw new Error("credit limit exceeded");
  }
  if (gapCents === 0) {
    return state;
  }
  return recordTransaction(state, {
    ...state,
    debt: {
      ...state.debt,
      principalCents: state.debt.principalCents + gapCents,
    },
    lifetimeBorrowedCents: state.lifetimeBorrowedCents + gapCents,
  }, 'borrow');
}

/** Repays at most available cash and total debt, applying payment to interest first. */
export function repayDebt(state: GameState, requestedCents: Cents): GameState {
  assertNonNegativeInteger(requestedCents, "repayment");
  const totalDebtCents = selectTotalDebt(state);
  const paymentCents = Math.min(requestedCents, state.cashCents, totalDebtCents);
  if (paymentCents === 0) return state;
  const interestPaymentCents = Math.min(
    paymentCents,
    state.debt.unpaidInterestCents,
  );
  const principalPaymentCents = paymentCents - interestPaymentCents;

  return recordTransaction(state, {
    ...state,
    cashCents: state.cashCents - paymentCents,
    debt: {
      principalCents: state.debt.principalCents - principalPaymentCents,
      unpaidInterestCents: state.debt.unpaidInterestCents - interestPaymentCents,
    },
  }, 'repay');
}

export function getNetWorthCents(state: GameState): Cents {
  return selectEquity(state) - selectTotalDebt(state);
}
