import type { SettlementSnapshot } from './settlement';
import type { WorldState } from './world';

/** All monetary values are integer Chinese yuan cents. */
export type Cents = number;
export type Seed = string | number;

export type AssetSymbol = "BTC" | "ETH" | "SOL" | "DOGE" | "SHIB" | "PEPE";
/** Backward-compatible domain name for the asset field used by game state. */
export type CurrencyPair = AssetSymbol;

export type PositionSide = "long" | "short";
export type GamePhase = "trading" | "settling" | "failed" | "completed";

export interface Position {
  pair: CurrencyPair;
  side: PositionSide;
  entryPrice: number;
  quantity: number;
  leverage: number;
  marginCents: Cents;
  unrealizedPnlCents: Cents;
}

export interface Debt {
  principalCents: Cents;
  unpaidInterestCents: Cents;
}

export interface ChallengeState {
  status: "active" | "completed";
  day: number;
  pair: CurrencyPair;
  side: PositionSide;
  marginCents: Cents;
  entryPrice: number;
  startedAtMs: number;
  endsAtMs: number;
  realizedPnlCents?: Cents;
  closedAtMs?: number;
  closeReason?: "manual" | "timeout" | "liquidation" | "settlement";
  elapsedMs?: number;
  lastMarketAtMs?: number;
  nextShockAtMs?: number;
  shockDirection?: PositionSide;
  warningStartedAtMs?: number;
}

export interface Candle {
  timeMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface TradeRecord {
  id: number;
  day: number;
  atMs: number;
  action: 'open' | 'add' | 'close' | 'liquidation' | 'challenge-open' | 'challenge-close' | 'borrow' | 'interest' | 'repay';
  pair?: CurrencyPair;
  side?: PositionSide;
  quantity?: number;
  marginCents?: Cents;
  price?: number;
  cashDeltaCents: Cents;
  dailyNetDeltaCents: Cents;
  debtDeltaCents: Cents;
  reason?: string;
}

export interface MarketState {
  prices: Record<CurrencyPair, number>;
  observedPair: CurrencyPair;
  stepIndex: number;
  candles?: Partial<Record<CurrencyPair, Candle[]>>;
}

export interface GameState {
  seed: Seed;
  day: number;
  phase: GamePhase;
  cashCents: Cents;
  position: Position | null;
  challenge?: ChallengeState;
  dailyNetCents: Cents;
  dailyTargetCents: Cents;
  debt: Debt;
  creditLimitCents: Cents;
  lifetimeBorrowedCents: Cents;
  selectedPair: CurrencyPair;
  leverageOptions: readonly number[];
  market: MarketState;
  /** Day already processed by settleDay, used for idempotency. */
  lastSettledDay?: number;
  simulationTimeMs?: number;
  pauseReasons?: string[];
  world?: WorldState;
  notice?: string;
  settlementSnapshot?: SettlementSnapshot;
  tradeLog?: TradeRecord[];
}

export interface GoalProgress {
  targetCents: Cents;
  achievedCents: Cents;
  ratio: number;
  remainingCents: Cents;
}




