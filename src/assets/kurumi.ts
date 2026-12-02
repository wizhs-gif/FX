import type { CharacterEmotion } from '../game/character';
import type { TradeFeedbackEvent } from '../game/tradeFeedback';
import type { AssetKey } from './manifest';

export const KURUMI_EMOTION_ASSETS = {
  calm: 'expression.jiurumi.neutral',
  focused: 'expression.jiurumi.focused',
  excited: 'expression.jiurumi.victory',
  worried: 'expression.jiurumi.tense',
  desperate: 'expression.jiurumi.panic',
  relieved: 'expression.jiurumi.relieved',
} as const satisfies Record<CharacterEmotion, AssetKey>;

export const KURUMI_REACTION_ASSETS = {
  victory: 'expression.jiurumi.victory',
  worried: 'expression.jiurumi.tense',
  panic: 'expression.jiurumi.panic',
  relieved: 'expression.jiurumi.relieved',
} as const satisfies Record<TradeFeedbackEvent['reaction'], AssetKey>;
