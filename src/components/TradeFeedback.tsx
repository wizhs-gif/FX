import type { CSSProperties } from 'react';
import { formatYuan } from '../game/format';
import type { TradeFeedbackEvent } from '../game/tradeFeedback';
import { getAssetPath } from '../assets/manifest';
import { KURUMI_REACTION_ASSETS } from '../assets/kurumi';
import { CurrencyIcon } from './CurrencyIcon';
import { AssetEffect } from './AssetEffect';

export type TradeFeedbackProps = { feedback: TradeFeedbackEvent | null; paused?: boolean; reducedMotion?: boolean };

const PARTICLES = Array.from({ length: 24 }, (_, index) => ({
  '--particle-angle': `${index * 137.5}deg`,
  '--particle-distance': `${150 + index % 5 * 38}px`,
  '--particle-delay': `${index % 4 * 35}ms`,
  '--particle-rotation': `${index * 31}deg`,
} as CSSProperties));

/** Decorative, pointer-transparent layer. CSS owns motion, paused/reduced modes are explicit. */
export function TradeFeedback({ feedback, paused = false, reducedMotion = false }: TradeFeedbackProps) {
  if (!feedback) return null;
  const motion = reducedMotion ? 'reduced' : paused ? 'paused' : 'running';
  const sign = feedback.amountCents < 0 ? '−' : '+';
  return <div key={feedback.id}
    className={`trade-feedback trade-feedback--${feedback.tone} trade-feedback--${feedback.kind}`}
    data-testid="trade-feedback" data-kind={feedback.kind} data-tone={feedback.tone}
    data-accounting={feedback.accounting} data-motion={motion} data-placement={feedback.placement}
    data-transaction-id={feedback.transactionId} data-event-id={feedback.id}
    style={{ pointerEvents: 'none' }}
  >
    <div className="trade-feedback__stage">
      <AssetEffect asset={feedback.kind === 'liquidation' ? 'market.effect.liquidationFlash' : feedback.tone === 'profit' ? 'settlement.effect.success' : feedback.tone === 'loss' ? 'settlement.effect.failure' : 'market.effect.pricePulse'} paused={paused} reducedMotion={reducedMotion} className="trade-feedback__asset" />
      {feedback.tone === 'profit' && !reducedMotion ? <AssetEffect asset="settlement.effect.rewardParticles" paused={paused} className="trade-feedback__asset-particles" /> : null}
      {!reducedMotion ? <div className="trade-feedback__decoration" aria-hidden="true">
        <span className="trade-feedback__rays" />
        <span className="trade-feedback__ring" />
        <span className="trade-feedback__shock" />
        <span className="trade-feedback__particles" data-feedback-particles>
          {PARTICLES.map((style, index) => <i key={index} style={style} />)}
        </span>
      </div> : null}
      <div className="trade-feedback__card" role="status" aria-live="polite" aria-atomic="true">
        <div className="trade-feedback__receipt">{feedback.pair ? <CurrencyIcon symbol={feedback.pair} /> : null}{feedback.accounting === 'realized' ? '✓ 平仓确认 · 已入账' : '未入账 · 浮动行情'}{feedback.pair ? ` / ${feedback.pair}` : ''}</div>
        <strong className="trade-feedback__title">{feedback.title}</strong>
        <span className="trade-feedback__amount" data-feedback-amount data-testid="feedback-amount">{sign}{formatYuan(Math.abs(feedback.amountCents))}</span>
        <span className="trade-feedback__label">{feedback.amountLabel}</span>
        <small className="trade-feedback__note">{feedback.note}</small>
      </div>
      <div className="trade-feedback__character" data-character-reaction={feedback.reaction} aria-hidden="true">
        <img className="trade-feedback__portrait" src={getAssetPath(KURUMI_REACTION_ASSETS[feedback.reaction])} width={512} height={448} alt="" draggable={false} />
        <span className="trade-feedback__speech"><b>久留美</b>{feedback.characterLine}</span>
      </div>
    </div>
  </div>;
}
