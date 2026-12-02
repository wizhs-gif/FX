import type { Cents, GameState, GoalProgress } from "./types";
import { LIQUIDATION_EQUITY_RATIO } from './config';
import { closePosition } from './trading';

export function selectEquity(state: GameState): Cents {
  const marginCents = state.position?.marginCents ?? 0;
  const unrealizedPnlCents = state.position?.unrealizedPnlCents ?? 0;
  return state.cashCents + marginCents + unrealizedPnlCents;
}

export function selectAvailableCash(state: GameState): Cents {
  return state.cashCents;
}

export function selectTotalDebt(state: GameState): Cents {
  return state.debt.principalCents + state.debt.unpaidInterestCents;
}

export function selectLiquidationPrice(state: GameState): number | null {
  const position = state.position;
  if (!position) return null;
  const priceDistance = position.marginCents * (1 - LIQUIDATION_EQUITY_RATIO) / (position.quantity * 100);
  return position.entryPrice + (position.side === 'long' ? -priceDistance : priceDistance);
}

export function selectNetWorth(state: GameState): Cents {
  return selectEquity(state) - selectTotalDebt(state);
}

export function selectProjectedDailyNet(state: GameState): Cents {
  if (!state.position) return state.dailyNetCents;
  if (state.challenge?.status === 'active') {
    return state.dailyNetCents + Math.max(-state.position.marginCents, state.position.unrealizedPnlCents);
  }
  return closePosition(state).dailyNetCents;
}

export function selectGoalProgress(state: GameState): GoalProgress {
  const targetCents = state.dailyTargetCents;
  const achievedCents = state.dailyNetCents;
  const remainingCents = Math.max(0, targetCents - achievedCents);
  const ratio = targetCents > 0 ? Math.max(0, Math.min(1, achievedCents / targetCents)) : 1;
  return { targetCents, achievedCents, ratio, remainingCents };
}
