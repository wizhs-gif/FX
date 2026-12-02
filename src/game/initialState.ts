import {
  DEFAULT_SEED,
  DEFAULT_SELECTED_PAIR,
  INITIAL_DAY,
  INITIAL_CASH_CENTS,
  MARKET_PAIRS,
  REGULAR_LEVERAGE_OPTIONS,
  TOTAL_CREDIT_LIMIT_CENTS,
  targetForDay,
} from "./config";
import type { GameState, Seed } from "./types";
import { createWorldState } from './world';

export function createInitialState(seed: Seed = DEFAULT_SEED): GameState {
  const prices = Object.fromEntries(
    MARKET_PAIRS.map(({ pair, initialPrice }) => [pair, initialPrice]),
  ) as GameState["market"]["prices"];

  return {
    seed,
    day: INITIAL_DAY,
    phase: "trading",
    cashCents: INITIAL_CASH_CENTS,
    position: null,
    dailyNetCents: 0,
    dailyTargetCents: targetForDay(INITIAL_DAY),
    debt: { principalCents: 0, unpaidInterestCents: 0 },
    creditLimitCents: TOTAL_CREDIT_LIMIT_CENTS,
    lifetimeBorrowedCents: 0,
    selectedPair: DEFAULT_SELECTED_PAIR,
    leverageOptions: [...REGULAR_LEVERAGE_OPTIONS],
    market: { prices, observedPair: DEFAULT_SELECTED_PAIR, stepIndex: 0 },
    simulationTimeMs: 0,
    pauseReasons: [],
    world: createWorldState(),
    tradeLog: [],
  };
}
