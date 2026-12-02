import type { AssetSymbol, Seed } from "./types";

export const INITIAL_DAY = 1;
export const INITIAL_CASH_CENTS = 100_000;
export const TOTAL_CREDIT_LIMIT_CENTS = 1_200_000;
export const DAILY_INTEREST_RATE = 0.05;
export const OPEN_CLOSE_FEE_RATE = 0.0001;
export const LIQUIDATION_EQUITY_RATIO = 0.2;

/** 1000x last-gamble challenge rules. */
export const CHALLENGE_LEVERAGE = 1_000;
export const CHALLENGE_DURATION_MS = 12_000;
export const CHALLENGE_UPDATE_INTERVAL_MS = 500;
export const CHALLENGE_WARNING_MS = 2_000;
export const CHALLENGE_MIN_CASH_CENTS = 100_000;
export const CHALLENGE_MAX_MARGIN_CENTS = 10_000;
export const CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP = 0.0001;
export const CHALLENGE_MAX_SHOCK_RELATIVE_MOVE = 0.0002;

/** Daily realized-profit targets in integer yuan cents. */
export const TARGET_CURVE_CENTS = [
  60_000,
  80_000,
  120_000,
  180_000,
  240_000,
  360_000,
  600_000,
] as const;

export const REGULAR_LEVERAGE_OPTIONS = [10, 25, 50, 100, 200, 500] as const;

export interface MarketPairConfig {
  pair: AssetSymbol;
  initialPrice: number;
  maxRelativeMovePerStep: number;
}

export const MARKET_PAIRS: readonly MarketPairConfig[] = [
  { pair: "BTC", initialPrice: 95_000, maxRelativeMovePerStep: 0.0012 },
  { pair: "ETH", initialPrice: 3_400, maxRelativeMovePerStep: 0.0014 },
  { pair: "SOL", initialPrice: 240, maxRelativeMovePerStep: 0.0018 },
  { pair: "DOGE", initialPrice: 0.32, maxRelativeMovePerStep: 0.0024 },
  { pair: "SHIB", initialPrice: 0.000018, maxRelativeMovePerStep: 0.0032 },
  { pair: "PEPE", initialPrice: 0.000012, maxRelativeMovePerStep: 0.0036 },
] as const;

export const DEFAULT_SELECTED_PAIR: AssetSymbol = "BTC";
export const DEFAULT_SEED: Seed = "久留美-首局";

export function targetForDay(day: number): number {
  const index = Math.max(0, Math.floor(day) - INITIAL_DAY);
  return TARGET_CURVE_CENTS[Math.min(index, TARGET_CURVE_CENTS.length - 1)];
}

