import { targetForDay } from "./config";
import {
  borrowGap,
  calculateDailyInterest,
  calculateGoalGap,
  getNetWorthCents,
  getRemainingCreditCents,
} from "./economy";
import { closePosition } from "./trading";
import { closeChallenge } from './challenge';
import { recordTransaction } from './ledger';
import type { Cents, GamePhase, GameState } from "./types";

export type FailureReason =
  | "trading-funds-exhausted"
  | "credit-default"
  | "insolvent";

export interface SettlementSnapshot {
  day: number;
  dailyTargetCents: Cents;
  dailyNetCents: Cents;
  goalGapCents: Cents;
  borrowedCents: Cents;
  interestCents: Cents;
  debtBeforeSettlement: GameState["debt"];
  debtAfterSettlement: GameState["debt"];
  cashCents: Cents;
  netWorthCents: Cents;
  failureReason?: FailureReason;
}

export interface SettlementResult {
  state: GameState;
  snapshot: SettlementSnapshot | null;
}

function setFailure(
  state: GameState,
  snapshot: SettlementSnapshot,
  failureReason: FailureReason,
): SettlementResult {
  return {
    state: {
      ...state,
      phase: "failed",
      lastSettledDay: state.day,
      settlementSnapshot: { ...snapshot, failureReason },
    },
    snapshot: { ...snapshot, failureReason },
  };
}

function isPhaseTrading(phase: GamePhase): boolean {
  return phase === "trading";
}

/**
 * Settles one trading day exactly once. It closes any open position, accrues
 * interest on old principal, borrows the target gap, and enters repayment.
 */
export function settleDay(state: GameState): SettlementResult {
  if (!isPhaseTrading(state.phase) || state.lastSettledDay === state.day) {
    return { state, snapshot: null };
  }

  const challengeClosed = state.challenge?.status === 'active'
    ? recordTransaction(state, closeChallenge(state, state.challenge.startedAtMs + (state.challenge.elapsedMs ?? 0), 'settlement'), 'challenge-close', { reason: 'settlement' })
    : state;
  const closedState = challengeClosed.position === null ? challengeClosed : closePosition(challengeClosed, "settlement");
  const debtBeforeSettlement = closedState.debt;
  const interestCents = calculateDailyInterest(debtBeforeSettlement.principalCents);
  const accruedState: GameState = {
    ...closedState,
    debt: {
      ...debtBeforeSettlement,
      unpaidInterestCents:
        debtBeforeSettlement.unpaidInterestCents + interestCents,
    },
  };
  const interestState = interestCents > 0 ? recordTransaction(closedState, accruedState, 'interest') : accruedState;
  const goalGapCents = calculateGoalGap(
    interestState.dailyTargetCents,
    interestState.dailyNetCents,
  );
  const baseSnapshot: SettlementSnapshot = {
    day: state.day,
    dailyTargetCents: interestState.dailyTargetCents,
    dailyNetCents: interestState.dailyNetCents,
    goalGapCents,
    borrowedCents: 0,
    interestCents,
    debtBeforeSettlement,
    debtAfterSettlement: interestState.debt,
    cashCents: interestState.cashCents,
    netWorthCents: getNetWorthCents(interestState),
  };

  if (goalGapCents > getRemainingCreditCents(interestState)) {
    return setFailure(interestState, baseSnapshot, "credit-default");
  }

  const borrowedState = borrowGap(interestState, goalGapCents);
  const settledState: GameState = {
    ...borrowedState,
    phase: "settling",
    lastSettledDay: state.day,
  };
  const snapshot: SettlementSnapshot = {
    ...baseSnapshot,
    borrowedCents: goalGapCents,
    debtAfterSettlement: settledState.debt,
    cashCents: settledState.cashCents,
    netWorthCents: getNetWorthCents(settledState),
  };

  if (settledState.cashCents <= 0) {
    return setFailure(settledState, snapshot, "trading-funds-exhausted");
  }
  if (snapshot.netWorthCents < 0) {
    return setFailure(settledState, snapshot, "insolvent");
  }

  return { state: { ...settledState, settlementSnapshot: snapshot }, snapshot };
}

/** Applies the next-day transition after the user has handled repayment. */
export function advanceToNextDay(state: GameState): GameState {
  if (state.phase !== "settling") {
    throw new Error("next day is available only during settling");
  }
  const nextDay = state.day + 1;
  if (state.cashCents <= 0 && state.settlementSnapshot) {
    return setFailure(state, {
      ...state.settlementSnapshot,
      cashCents: state.cashCents,
      debtAfterSettlement: state.debt,
      netWorthCents: getNetWorthCents(state),
    }, 'trading-funds-exhausted').state;
  }
  return {
    ...state,
    day: nextDay,
    phase: "trading",
    dailyNetCents: 0,
    dailyTargetCents: targetForDay(nextDay),
    lastSettledDay: undefined,
    settlementSnapshot: undefined,
  };
}
