import type { GameState, TradeRecord } from './types';

export const TRADE_FEEDBACK_DURATION_MS = 2400;
const MILESTONE_COOLDOWN_MS = 4000;
const MILESTONES = [10, 25, 50] as const;

export type TradeFeedbackKind = 'close-profit' | 'close-loss' | 'close-flat' | 'challenge-close' | 'liquidation' | 'unrealized-profit' | 'unrealized-loss';

/** Ephemeral UI data only. amountCents never includes returned margin. */
export interface TradeFeedbackEvent {
  id: string;
  kind: TradeFeedbackKind;
  tone: 'profit' | 'loss' | 'flat';
  accounting: 'realized' | 'unrealized';
  title: string;
  amountCents: number;
  amountLabel: string;
  note: string;
  pair?: GameState['selectedPair'];
  transactionId?: number;
  thresholdPercent?: number;
  reaction: 'victory' | 'worried' | 'panic' | 'relieved';
  characterLine: string;
  placement: 'center' | 'settlement';
  startedAtMs: number;
}

export interface TradeFeedbackTracker {
  seed: GameState['seed'];
  lastTimeMs: number;
  lastRecordId: number;
  openingId: number;
  positionPresent: boolean;
  seenProfit: number;
  seenLoss: number;
  lastMilestoneAtMs: number;
  serial: number;
  feedback: TradeFeedbackEvent | null;
}

function openingId(state: GameState): number {
  return state.tradeLog?.slice().reverse().find(row => row.action === 'open' || row.action === 'challenge-open')?.id ?? 0;
}

function reachedThreshold(state: GameState): number {
  const position = state.position;
  if (!position || position.marginCents <= 0) return 0;
  const percent = Math.abs(position.unrealizedPnlCents) / position.marginCents * 100;
  return [...MILESTONES].reverse().find(threshold => percent >= threshold) ?? 0;
}

/** Baseline an existing save without replaying its rows or current floating PnL. */
export function createTradeFeedbackTracker(state: GameState): TradeFeedbackTracker {
  const pnl = state.position?.unrealizedPnlCents ?? 0;
  return {
    seed: state.seed,
    lastTimeMs: state.simulationTimeMs ?? 0,
    lastRecordId: state.tradeLog?.at(-1)?.id ?? 0,
    openingId: openingId(state),
    positionPresent: !!state.position,
    seenProfit: pnl > 0 ? reachedThreshold(state) : 0,
    seenLoss: pnl < 0 ? reachedThreshold(state) : 0,
    lastMilestoneAtMs: -Infinity,
    serial: 0,
    feedback: null,
  };
}

function closingFeedback(row: TradeRecord, state: GameState, id: string): TradeFeedbackEvent {
  const amount = row.dailyNetDeltaCents;
  const liquidated = row.action === 'liquidation';
  const challenge = row.action === 'challenge-close' || (liquidated && state.challenge?.closeReason === 'liquidation' && state.challenge.closedAtMs === row.atMs);
  const tone = amount > 0 ? 'profit' : amount < 0 ? 'loss' : 'flat';
  return {
    id,
    kind: liquidated ? 'liquidation' : challenge ? 'challenge-close' : amount > 0 ? 'close-profit' : amount < 0 ? 'close-loss' : 'close-flat',
    tone: liquidated ? 'loss' : tone,
    accounting: 'realized',
    title: liquidated ? '强 制 平 仓' : challenge ? '挑战结束 · 已平仓' : amount > 0 ? '盈利落袋！' : amount < 0 ? '亏损已结算' : '平仓完成',
    amountCents: amount,
    amountLabel: challenge ? '本次挑战平仓净额（免手续费）' : '本次平仓净额（已扣平仓费）',
    note: challenge ? '挑战免手续费 · 退回保证金不计为盈利' : '开仓 / 加仓费已单独入账 · 退回保证金不计为盈利',
    pair: row.pair,
    transactionId: row.id,
    reaction: liquidated ? 'panic' : amount > 0 ? 'victory' : amount < 0 ? 'worried' : 'relieved',
    characterLine: liquidated ? '先停下来，重新找回节奏。' : amount > 0 ? '收到了！这一笔，落袋为安。' : amount < 0 ? '我在。下一笔，先把风险算清。' : '仓位归零，呼吸也稳下来了。',
    placement: state.phase === 'trading' ? 'center' : 'settlement',
    startedAtMs: state.simulationTimeMs ?? 0,
  };
}

/** Consume only newly appended ledger rows; realized closes always bypass cooldown. */
export function advanceTradeFeedback(previous: TradeFeedbackTracker, state: GameState): TradeFeedbackTracker {
  const now = state.simulationTimeMs ?? 0;
  const lastRecordId = state.tradeLog?.at(-1)?.id ?? 0;
  if (state.seed !== previous.seed || now < previous.lastTimeMs || lastRecordId < previous.lastRecordId) return createTradeFeedbackTracker(state);

  const tracker = { ...previous, lastTimeMs: now, lastRecordId };
  const newRows = state.tradeLog?.filter(row => row.id > previous.lastRecordId) ?? [];
  const nextOpeningId = openingId(state);
  if (nextOpeningId !== previous.openingId || (!!state.position && !previous.positionPresent)) {
    tracker.openingId = nextOpeningId;
    tracker.seenProfit = 0;
    tracker.seenLoss = 0;
    tracker.lastMilestoneAtMs = -Infinity;
  }
  tracker.positionPresent = !!state.position;
  if (tracker.feedback && now - tracker.feedback.startedAtMs >= TRADE_FEEDBACK_DURATION_MS) tracker.feedback = null;

  const close = newRows.slice().reverse().find(row => row.action === 'close' || row.action === 'challenge-close' || row.action === 'liquidation');
  if (close) {
    tracker.serial += 1;
    tracker.feedback = closingFeedback(close, state, `trade-${close.day}-${close.id}-${tracker.serial}`);
    return tracker;
  }

  if (tracker.feedback && tracker.feedback.placement !== (state.phase === 'trading' ? 'center' : 'settlement')) {
    tracker.feedback = { ...tracker.feedback, placement: state.phase === 'trading' ? 'center' : 'settlement' };
  }
  if (!state.position || state.phase !== 'trading' || state.pauseReasons?.length) return tracker;
  // A close confirmation owns its full lifetime even if a new position opens immediately.
  if (tracker.feedback?.accounting === 'realized') return tracker;
  const pnl = state.position.unrealizedPnlCents;
  const threshold = reachedThreshold(state);
  const seen = pnl > 0 ? tracker.seenProfit : tracker.seenLoss;
  if (threshold <= seen || now - tracker.lastMilestoneAtMs < MILESTONE_COOLDOWN_MS) return tracker;

  tracker.serial += 1;
  if (pnl > 0) tracker.seenProfit = threshold; else tracker.seenLoss = threshold;
  tracker.lastMilestoneAtMs = now;
  tracker.feedback = {
    id: `floating-${nextOpeningId}-${tracker.serial}`,
    kind: pnl > 0 ? 'unrealized-profit' : 'unrealized-loss',
    tone: pnl > 0 ? 'profit' : 'loss',
    accounting: 'unrealized',
    title: pnl > 0 ? '浮盈起飞！' : '浮亏扩大！',
    amountCents: pnl,
    amountLabel: '持仓浮动盈亏 · 尚未平仓',
    note: `保证金收益率突破 ${pnl > 0 ? '+' : '−'}${threshold}% · 未扣平仓费`,
    pair: state.position.pair,
    thresholdPercent: threshold,
    reaction: pnl > 0 ? 'victory' : 'worried',
    characterLine: pnl > 0 ? '看到了！先想好什么时候收手。' : '别急，看一眼保证金和强平线。',
    placement: 'center',
    startedAtMs: now,
  };
  return tracker;
}
