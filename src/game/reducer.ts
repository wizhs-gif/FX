import { stepMarket } from './market';
import { closePosition, getUnrealizedPnlCents, openPosition, addToPosition, shouldLiquidate } from './trading';
import { settleDay, advanceToNextDay } from './settlement';
import { repayDebt } from './economy';
import { advanceChallenge, closeChallenge, startChallenge, tickChallenge } from './challenge';
import { createInitialState } from './initialState';
import { recordTransaction } from './ledger';
import { respondToRecommendation, stepWorld } from './world';
import { MARKET_PAIRS } from './config';
import type { GameState, PositionSide, Seed } from './types';

export type GameAction =
  | { type: 'TICK'; dtMs: number }
  | { type: 'SYNC_POSITION' }
  | { type: 'SELECT_SYMBOL'; symbol: GameState['selectedPair'] }
  | { type: 'OPEN_POSITION'; side: PositionSide; marginCents: number; leverage: number }
  | { type: 'ADD_POSITION'; marginCents: number }
  | { type: 'CLOSE_POSITION'; reason?: string }
  | { type: 'SETTLE_DAY' }
  | { type: 'REPAY_DEBT'; amountCents: number }
  | { type: 'ADVANCE_DAY' }
  | { type: 'CONFIRM_SETTLEMENT'; repaymentCents: number }
  | { type: 'START_CHALLENGE'; side: PositionSide; startedAtMs?: number }
  | { type: 'CLOSE_CHALLENGE'; nowMs?: number }
  | { type: 'CHALLENGE_TICK'; nowMs: number }
  | { type: 'SET_PAUSE'; reason: string; paused: boolean }
  | { type: 'RESPOND_RECOMMENDATION'; accepted: boolean }
  | { type: 'CLEAR_NOTICE' }
  | { type: 'RESTART'; seed?: Seed };

function syncPosition(state: GameState): GameState {
  const position = state.position;
  if (!position || state.challenge?.status === 'active') return state;
  const currentPrice = state.market.prices[position.pair];
  const unrealizedPnlCents = getUnrealizedPnlCents(position, currentPrice);
  const updated = { ...state, position: { ...position, unrealizedPnlCents } };
  return shouldLiquidate(updated.position, currentPrice) ? closePosition(updated, 'liquidation') : updated;
}

function challengeTransition(before: GameState, after: GameState): GameState {
  return before.challenge?.status === 'active' && after.challenge?.status === 'completed'
    ? recordTransaction(before, after, after.challenge.closeReason === 'liquidation' ? 'liquidation' : 'challenge-close', { reason: after.challenge.closeReason })
    : after;
}

function assertTrading(state: GameState): void {
  if (state.phase !== 'trading') throw new Error('请先完成结算，或在本局结束后重新开始');
  if (state.pauseReasons?.length) throw new Error('游戏已暂停，恢复后可继续操作');
}

function validateRepayment(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('还款金额须为不小于 0 的有效金额，最多两位小数');
}

function applyAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'TICK': {
      if (state.phase !== 'trading' || state.pauseReasons?.length || !Number.isFinite(action.dtMs) || action.dtMs < 250) return state;
      let next = state;
      for (let index = 0; index < Math.floor(action.dtMs / 250); index++) {
        next = stepWorld({ ...next, simulationTimeMs: (next.simulationTimeMs ?? 0) + 250 });
        next = challengeTransition(next, advanceChallenge(next, 250));
        next = syncPosition(stepMarket(next, 250));
      }
      return next;
    }
    case 'SET_PAUSE': {
      const reasons = new Set(state.pauseReasons ?? []);
      if (action.paused) reasons.add(action.reason); else reasons.delete(action.reason);
      return { ...state, pauseReasons: [...reasons] };
    }
    case 'RESTART': return createInitialState(action.seed ?? state.seed);
    case 'CLEAR_NOTICE': return { ...state, notice: undefined };
    case 'SYNC_POSITION':
      if (state.phase !== 'trading' || state.pauseReasons?.length) return state;
      return syncPosition(state);
    case 'SELECT_SYMBOL':
      if (!MARKET_PAIRS.some(({ pair }) => pair === action.symbol)) throw new Error('请选择有效的币种');
      return { ...state, selectedPair: action.symbol, market: { ...state.market, observedPair: action.symbol } };
    case 'OPEN_POSITION':
      assertTrading(state);
      return syncPosition(openPosition(state, { side: action.side, marginCents: action.marginCents, leverage: action.leverage }));
    case 'ADD_POSITION':
      assertTrading(state);
      return syncPosition(addToPosition(state, action.marginCents));
    case 'CLOSE_POSITION':
      assertTrading(state);
      return state.challenge?.status === 'active'
        ? challengeTransition(state, closeChallenge(state, state.simulationTimeMs ?? 0, 'manual'))
        : closePosition(state, action.reason ?? 'manual');
    case 'SETTLE_DAY':
      if (state.phase !== 'trading') return state;
      assertTrading(state);
      return settleDay(state).state;
    case 'REPAY_DEBT':
      if (state.phase !== 'settling') throw new Error('请在每日结算时处理还款');
      validateRepayment(action.amountCents);
      return repayDebt(state, action.amountCents);
    case 'ADVANCE_DAY': return advanceToNextDay(state);
    case 'CONFIRM_SETTLEMENT': {
      if (state.phase !== 'settling') return state;
      validateRepayment(action.repaymentCents);
      if (action.repaymentCents > state.cashCents) throw new Error('还款金额不能超过可用资金');
      return advanceToNextDay(repayDebt(state, action.repaymentCents));
    }
    case 'START_CHALLENGE': {
      assertTrading(state);
      const next = startChallenge(state, { side: action.side, startedAtMs: state.simulationTimeMs ?? 0 });
      return recordTransaction(state, next, 'challenge-open');
    }
    case 'CLOSE_CHALLENGE':
      assertTrading(state);
      return challengeTransition(state, closeChallenge(state, state.simulationTimeMs ?? 0, 'manual'));
    case 'CHALLENGE_TICK':
      if (state.phase !== 'trading' || state.pauseReasons?.length) return state;
      return challengeTransition(state, tickChallenge(state, action.nowMs));
    case 'RESPOND_RECOMMENDATION':
      assertTrading(state);
      return respondToRecommendation(state, action.accepted);
    default: return state;
  }
}

function readableError(error: unknown): string {
  const message = error instanceof Error ? error.message : '操作失败，请检查输入';
  if (message.includes('margin must')) return '保证金必须大于 0，最多两位小数';
  if (message.includes('insufficient available cash')) return '可用资金不足，请为保证金和手续费预留资金';
  if (message.includes('single position')) return '当前已有持仓，请先平仓或选择加仓';
  if (message.includes('leverage')) return '该杠杆档位暂不可用';
  if (message.includes('challenge')) return '挑战暂不可用：需要空仓、至少 ¥1,000 可用资金，且当天未使用';
  if (message.includes('no position')) return '当前没有可操作的持仓';
  return message;
}

/** Validation errors become state so React can render them safely. */
export function gameReducer(state: GameState, action: GameAction): GameState {
  try {
    const next = applyAction(state, action);
    return next !== state && action.type !== 'TICK' && action.type !== 'SET_PAUSE' && action.type !== 'CLEAR_NOTICE'
      ? { ...next, notice: undefined }
      : next;
  } catch (error) {
    return { ...state, notice: readableError(error) };
  }
}
