import { settleDay, advanceToNextDay } from './settlement';
import { repayDebt } from './economy';
import type { GameAction } from './reducer';
import type { GameState } from './types';

export type ExtendedGameAction = GameAction
  | { type: 'SETTLE_DAY' }
  | { type: 'REPAY_DEBT'; amountCents: number }
  | { type: 'ADVANCE_DAY' };

export function extendedGameReducer(state: GameState, action: ExtendedGameAction): GameState {
  switch (action.type) {
    case 'SETTLE_DAY':
      return settleDay(state).state;
    case 'REPAY_DEBT':
      return repayDebt(state, action.amountCents);
    case 'ADVANCE_DAY':
      return advanceToNextDay(state);
    default:
      return state;
  }
}
