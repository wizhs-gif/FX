import { OPEN_CLOSE_FEE_RATE } from './config';
import { getNetWorthCents } from './economy';
import { createInitialState } from './initialState';
import { gameReducer, type GameAction } from './reducer';
import type { FailureReason } from './settlement';
import { getUnrealizedPnlCents } from './trading';
import type { GameState, Seed } from './types';

export const BALANCE_SEEDS = Array.from({ length: 30 }, (_, index) => `balance-v1-${String(index + 1).padStart(2, '0')}`);
export const BALANCE_STRATEGIES = ['cautious', 'frequent', 'daily-challenge'] as const;
/** Experiment only; the game itself continues to read config.ts. */
export const SMOOTHER_TARGET_CANDIDATE_CENTS = [60_000, 80_000, 120_000, 180_000, 240_000, 360_000, 600_000] as const;
export type BalanceStrategy = typeof BALANCE_STRATEGIES[number];

export interface BalanceOptions {
  seed: Seed;
  strategy: BalanceStrategy;
  maxDays?: number;
  dayDurationMs?: number;
  targetCurveCents?: readonly number[];
}

export interface BalanceDay {
  day: number;
  targetCents: number;
  realizedNetCents: number;
  targetHit: boolean;
  cashCents: number;
  debtCents: number;
  netWorthCents: number;
  decisionStop: 'daily-target' | 'daily-loss-limit' | 'window-ended';
  failureReason?: FailureReason;
}

export interface BalanceRun {
  seed: Seed;
  strategy: BalanceStrategy;
  stopReason: 'game-failed' | 'day-limit';
  failureReason?: FailureReason;
  settledDays: number;
  /** Failed settlement days are attempted, but are not survived days. */
  survivedDays: number;
  feesCents: number;
  ordinaryClosedTrades: number;
  ordinaryLiquidations: number;
  ledgerEntries: number;
  invariantViolations: string[];
  challenges: { day: number; pnlCents: number; reason: string; elapsedMs: number }[];
  days: BalanceDay[];
  finalState: GameState;
}

export interface BalanceGroup {
  strategy: BalanceStrategy;
  runs: BalanceRun[];
  totalSettledDays: number;
  targetHitRate: number;
  totalFeesCents: number;
}

/**
 * Drives the real reducer in 250ms increments. Decisions see only the current
 * quote, previous observed quote, visible extreme warning and own account.
 * No policy reads seed, scheduler, random index, shock direction or future prices.
 * A "day" is a player-selected trading window, not an automatic game deadline.
 */
export function runBalanceSimulation(options: BalanceOptions): BalanceRun {
  const maxDays = options.maxDays ?? 20;
  const dayDurationMs = options.dayDurationMs ?? 120_000;
  if (!Number.isInteger(maxDays) || maxDays < 1 || !Number.isInteger(dayDurationMs) || dayDurationMs < 15_000 || dayDurationMs % 250 !== 0) {
    throw new Error('Use positive whole days and a trading window >= 15000ms divisible by 250');
  }
  if (!BALANCE_STRATEGIES.includes(options.strategy)) throw new Error('Unknown balance strategy');
  if (options.targetCurveCents && (!options.targetCurveCents.length || options.targetCurveCents.some((target) => !Number.isSafeInteger(target) || target < 0))) {
    throw new Error('Candidate targets must be nonnegative safe integer cents');
  }
  let state = createInitialState(options.seed);
  const days: BalanceDay[] = [];
  const challenges: BalanceRun['challenges'] = [];
  const invariantViolations: string[] = [];
  let feesCents = 0;
  let ordinaryClosedTrades = 0;
  let ordinaryLiquidations = 0;
  let ledgerEntries = 0;

  function dispatch(action: GameAction): void {
    const before = state;
    state = gameReducer(state, action);
    if (state.notice) throw new Error(`Simulation action ${action.type} rejected: ${state.notice}`);
    const lastId = before.tradeLog?.at(-1)?.id ?? 0;
    const records = (state.tradeLog ?? []).filter((record) => record.id > lastId);
    ledgerEntries += records.length;
    const cashDelta = records.reduce((sum, record) => sum + record.cashDeltaCents, 0);
    if (state.cashCents - before.cashCents !== cashDelta) invariantViolations.push(`day ${state.day}: unlogged cash change`);
    for (const record of records) {
      if (record.action === 'borrow' && (record.cashDeltaCents !== 0 || record.dailyNetDeltaCents !== 0)) {
        invariantViolations.push(`day ${state.day}: borrowing changed trading cash/profit`);
      }
      if (record.action === 'open' || record.action === 'add') feesCents -= record.dailyNetDeltaCents;
      const closing = record.action === 'close' || record.action === 'liquidation';
      if (closing && before.challenge?.status !== 'active') {
        ordinaryClosedTrades++;
        if (record.action === 'liquidation') ordinaryLiquidations++;
        // Report fees actually debited. A margin exhausted by a gap cannot pay
        // the entire nominal close fee, because production caps recovery at 0.
        if (before.position && record.price !== undefined) {
          const pnl = Math.max(-before.position.marginCents, getUnrealizedPnlCents(before.position, record.price));
          feesCents += pnl - record.dailyNetDeltaCents;
        }
      }
    }
    if (!Number.isSafeInteger(state.cashCents) || state.cashCents < 0) invariantViolations.push(`day ${state.day}: invalid cash`);
    if (before.challenge?.status === 'active' && state.challenge?.status === 'completed') {
      const challenge = state.challenge;
      challenges.push({ day: challenge.day, pnlCents: challenge.realizedPnlCents ?? 0, reason: challenge.closeReason ?? '', elapsedMs: challenge.elapsedMs ?? 0 });
      if ((challenge.realizedPnlCents ?? 0) < -challenge.marginCents) invariantViolations.push(`day ${state.day}: challenge exceeded margin loss`);
    }
  }

  for (let dayIndex = 0; dayIndex < maxDays; dayIndex++) {
    if (options.targetCurveCents) {
      state = { ...state, dailyTargetCents: options.targetCurveCents[Math.min(state.day - 1, options.targetCurveCents.length - 1)] };
    }
    const dayCash = state.cashCents;
    let previousObservedPrice = state.market.prices.BTC;
    let openedAt = 0;
    let lastClosedAt = -6_000;
    let openedCount = 0;
    let stopped = false;
    let decisionStop: BalanceDay['decisionStop'] = 'window-ended';

    for (let elapsed = 250; elapsed <= dayDurationMs; elapsed += 250) {
      const hadPosition = state.position !== null;
      dispatch({ type: 'TICK', dtMs: 250 });
      if (hadPosition && !state.position) lastClosedAt = elapsed;
      // Both ordinary policies sample once per 2 seconds; all intra-sample
      // liquidation still runs in the real reducer, including world events.
      if (elapsed % 2_000 !== 0) continue;
      const price = state.market.prices.BTC;
      const side = price >= previousObservedPrice ? 'long' : 'short';
      previousObservedPrice = price;
      if (options.strategy === 'daily-challenge') {
        if (openedCount === 0 && state.cashCents >= 100_000) {
          dispatch({ type: 'START_CHALLENGE', side });
          openedCount++;
        }
        continue;
      }
      const cautious = options.strategy === 'cautious';
      const lossLimit = Math.round(dayCash * (cautious ? 0.05 : 0.5));
      if (state.position) {
        const margin = state.position.marginCents;
        const pnl = state.position.unrealizedPnlCents;
        if (!cautious || pnl <= -margin * 0.2 || pnl >= margin * 0.4 || elapsed - openedAt >= 12_000 || state.world?.pending) {
          dispatch({ type: 'CLOSE_POSITION', reason: 'balance-policy' });
          lastClosedAt = elapsed;
        }
      }
      if (state.dailyNetCents >= state.dailyTargetCents) {
        stopped = true;
        decisionStop = 'daily-target';
      } else if (state.dailyNetCents <= -lossLimit) {
        stopped = true;
        decisionStop = 'daily-loss-limit';
      }
      if (stopped || state.position || (cautious && (openedCount >= 4 || elapsed - lastClosedAt < 6_000 || state.world?.pending))) continue;
      const leverage = cautious ? 25 : 100;
      const marginCents = Math.floor(state.cashCents * (cautious ? 0.2 : 0.4));
      if (marginCents < 100 || marginCents + Math.round(marginCents * leverage * OPEN_CLOSE_FEE_RATE) > state.cashCents) continue;
      dispatch({ type: 'OPEN_POSITION', side, marginCents, leverage });
      openedAt = elapsed;
      openedCount++;
    }
    // Close through reducer before settlement, so target/borrowing changes can
    // be checked independently of returned margin and trading profit.
    if (state.position) dispatch({ type: 'CLOSE_POSITION', reason: 'balance-day-end' });
    const cashBeforeSettlement = state.cashCents;
    const profitBeforeSettlement = state.dailyNetCents;
    dispatch({ type: 'SETTLE_DAY' });
    if (state.cashCents !== cashBeforeSettlement || state.dailyNetCents !== profitBeforeSettlement) {
      invariantViolations.push(`day ${state.day}: target settlement changed cash/profit`);
    }
    const snapshot = state.settlementSnapshot!;
    days.push({ day: state.day, targetCents: state.dailyTargetCents, realizedNetCents: state.dailyNetCents, targetHit: state.dailyNetCents >= state.dailyTargetCents, cashCents: state.cashCents, debtCents: state.debt.principalCents + state.debt.unpaidInterestCents, netWorthCents: getNetWorthCents(state), decisionStop, failureReason: snapshot.failureReason });
    if (state.phase === 'failed' || dayIndex === maxDays - 1) break;
    // Fixed repayment policy: preserve cash; all three policies accrue the same
    // production interest and cumulative-credit rules. This is not optimal play.
    dispatch({ type: 'CONFIRM_SETTLEMENT', repaymentCents: 0 });
  }
  return {
    seed: options.seed, strategy: options.strategy,
    stopReason: state.phase === 'failed' ? 'game-failed' : 'day-limit',
    failureReason: state.settlementSnapshot?.failureReason,
    settledDays: days.length, survivedDays: days.filter((day) => !day.failureReason).length,
    feesCents, ordinaryClosedTrades, ordinaryLiquidations, ledgerEntries,
    invariantViolations, challenges, days, finalState: state,
  };
}

export function runBalanceSuite(options: { seeds?: readonly Seed[]; maxDays?: number; dayDurationMs?: number; targetCurveCents?: readonly number[] } = {}): BalanceGroup[] {
  return BALANCE_STRATEGIES.map((strategy) => {
    const runs = (options.seeds ?? BALANCE_SEEDS).map((seed) => runBalanceSimulation({ ...options, seed, strategy }));
    const totalSettledDays = runs.reduce((sum, run) => sum + run.settledDays, 0);
    const hits = runs.reduce((sum, run) => sum + run.days.filter((day) => day.targetHit).length, 0);
    return { strategy, runs, totalSettledDays, targetHitRate: totalSettledDays ? hits / totalSettledDays : 0, totalFeesCents: runs.reduce((sum, run) => sum + run.feesCents, 0) };
  });
}
