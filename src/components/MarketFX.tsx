import type { CSSProperties } from 'react';
import { FrameAnimation } from './FrameAnimation';
import { UiIcon } from './UiIcon';

export type MarketFXState =
  | 'up'
  | 'down'
  | 'liquidation-warning'
  | 'liquidated'
  | 'profit'
  | 'recommendation';

export type MarketFXProps = {
  states?: readonly MarketFXState[];
  message?: string;
  profitLabel?: string;
  recommendation?: string;
  paused?: boolean;
  reducedMotion?: boolean;
};

type ParticleStyle = CSSProperties & {
  '--fx-delay': string;
  '--fx-x': string;
  '--fx-y': string;
  '--fx-size': string;
};

const particles: ParticleStyle[] = [
  { '--fx-delay': '0ms', '--fx-x': '8%', '--fx-y': '70%', '--fx-size': '4px' },
  { '--fx-delay': '180ms', '--fx-x': '18%', '--fx-y': '50%', '--fx-size': '3px' },
  { '--fx-delay': '360ms', '--fx-x': '32%', '--fx-y': '76%', '--fx-size': '5px' },
  { '--fx-delay': '520ms', '--fx-x': '46%', '--fx-y': '42%', '--fx-size': '3px' },
  { '--fx-delay': '740ms', '--fx-x': '58%', '--fx-y': '66%', '--fx-size': '4px' },
  { '--fx-delay': '900ms', '--fx-x': '70%', '--fx-y': '36%', '--fx-size': '3px' },
  { '--fx-delay': '1.1s', '--fx-x': '82%', '--fx-y': '58%', '--fx-size': '5px' },
  { '--fx-delay': '1.3s', '--fx-x': '92%', '--fx-y': '28%', '--fx-size': '3px' },
];

const stateClassNames: Record<MarketFXState, string> = {
  up: 'market-fx--up',
  down: 'market-fx--down',
  'liquidation-warning': 'market-fx--liquidation-warning',
  liquidated: 'market-fx--liquidated',
  profit: 'market-fx--profit',
  recommendation: 'market-fx--recommendation',
};

export function MarketFX({
  states = [],
  message,
  profitLabel = '+¥ 0',
  recommendation = '顺势观察，等待更好的入场点',
  paused = false,
  reducedMotion = false,
}: MarketFXProps) {
  const activeStates = states.filter((state, index) => states.indexOf(state) === index);
  const has = (state: MarketFXState) => activeStates.includes(state);
  const stateClasses = activeStates.map((state) => stateClassNames[state]).join(' ');
  const warning = has('liquidation-warning');
  const liquidated = has('liquidated');
  const showTrend = has('up') || has('down');

  return (
    <div
      className={`market-fx ${stateClasses}`.trim()}
      data-states={activeStates.join(' ')}
      aria-hidden={activeStates.length === 0}
    >
      <span className="market-fx__glow" aria-hidden="true" />
      <span className="market-fx__scanline" aria-hidden="true" />

      {showTrend ? (
        <div className="market-fx__trend" aria-hidden="true">
          <span>{has('up') ? '↗' : '↘'}</span>
          <small>{has('up') ? 'MOMENTUM UP' : 'MOMENTUM DOWN'}</small>
        </div>
      ) : null}

      {warning || liquidated ? (
        <div className="market-fx__alert" role="status">
          <span className="market-fx__alert-mark" aria-hidden="true"><UiIcon name="warning" /></span>
          <span>
            <strong>{liquidated ? 'POSITION LIQUIDATED' : 'LIQUIDATION WARNING'}</strong>
            <small>{message ?? (liquidated ? '仓位已被强制平仓' : '保证金率接近强平线')}</small>
          </span>
        </div>
      ) : null}

      {has('profit') ? (
        <div className="market-fx__profit" role="status">
          <span className="market-fx__profit-label">REALIZED PNL</span>
          <strong>{profitLabel}</strong>
          <FrameAnimation frames={['✦', '✧', '⋆', '✧']} fps={6} paused={paused} reducedMotion={reducedMotion} ariaLabel="盈利反馈动画" className="profit-sparkle" />
          <span className="market-fx__particles" aria-hidden="true">
            {particles.map((style, index) => <i key={index} style={style} />)}
          </span>
        </div>
      ) : null}

      {has('recommendation') ? (
        <div className="market-fx__recommendation" role="status">
          <span className="market-fx__recommendation-mark" aria-hidden="true">◆</span>
          <span><small>TACTICAL NOTE</small><strong>{recommendation}</strong></span>
        </div>
      ) : null}
    </div>
  );
}

export default MarketFX;
