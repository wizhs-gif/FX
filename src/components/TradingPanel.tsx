import { useState, type FormEvent } from 'react';
import type { PositionSide } from '../game/types';
import { OPEN_CLOSE_FEE_RATE } from '../game/config';
import { formatYuan } from '../game/format';
import { CurrencyIcon } from './CurrencyIcon';
import { UiIcon } from './UiIcon';

export type TradingPositionSnapshot = {
  pair?: string;
  side: PositionSide;
  quantity?: string;
  margin?: string;
  leverage?: number;
  entryPrice?: string;
  unrealizedPnl?: string;
  liquidationPrice?: string;
};

export type TradingOrderRequest = {
  symbol: string;
  side: PositionSide;
  margin: string;
  leverage: number;
};

export type TradingPanelProps = {
  symbol: string;
  price?: string;
  availableMargin?: string;
  leverageOptions?: readonly number[];
  position?: TradingPositionSnapshot | null;
  disabled?: boolean;
  availableCashCents?: number;
  onOpenPosition?: (order: TradingOrderRequest) => void;
  onClosePosition?: () => void;
  onAddPosition?: (order: TradingOrderRequest) => void;
};

const defaultLeverageOptions = [10, 25, 50, 100, 200, 500] as const;

export function TradingPanel({
  symbol,
  price = '—',
  availableMargin = '—',
  leverageOptions = defaultLeverageOptions,
  position = null,
  disabled = false,
  availableCashCents = Infinity,
  onOpenPosition,
  onClosePosition,
  onAddPosition,
}: TradingPanelProps) {
  const [side, setSide] = useState<PositionSide>(position?.side ?? 'long');
  const [margin, setMargin] = useState('');
  const [leverage, setLeverage] = useState<number>(leverageOptions[0] ?? 10);
  const marginCents = Math.round(Number(margin) * 100);
  const effectiveSide = position?.side ?? side;
  const effectiveLeverage = position?.leverage ?? leverage;
  const feeCents = Math.round(marginCents * effectiveLeverage * OPEN_CLOSE_FEE_RATE);
  const validation = !margin.trim() ? '请输入保证金金额'
    : !Number.isSafeInteger(marginCents) || marginCents <= 0 || !/^\d+(\.\d{1,2})?$/.test(margin) ? '保证金须大于 0，最多两位小数'
    : marginCents + feeCents > availableCashCents ? '资金不足：需要同时预留保证金和手续费'
    : '';
  const actionDisabled = disabled || !!validation;

  const order = (): TradingOrderRequest => ({ symbol: position?.pair ?? symbol, side: effectiveSide, margin: margin.trim(), leverage: effectiveLeverage });

  const submitOpen = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!position && !actionDisabled) onOpenPosition?.(order());
  };

  const submitAdd = () => {
    if (!actionDisabled) onAddPosition?.(order());
  };

  return (
    <section className="game-card trading-card">
      <div className="card-heading">
        <div>
          <small className="eyebrow">ORDER DESK / {symbol}</small>
          <h2 className="currency-label"><CurrencyIcon symbol={symbol} />交易台</h2>
        </div>
        <span className="trading-price"><small>MARKET</small><b>{price}</b></span>
      </div>

      <form className="trading-form" onSubmit={submitOpen}>
        <div className="trading-field">
          <label htmlFor="trading-margin">保证金</label>
          <div className="trading-input-wrap">
            <span>¥</span>
            <input
              id="trading-margin"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="输入金额"
              type="number"
              value={margin}
              onChange={(event) => setMargin(event.target.value)}
              disabled={disabled}
            />
          </div>
          <small>可用 {availableMargin}</small>
        </div>

        <div className="trading-field">
          <span className="trading-label">方向</span>
          <div className="side-toggle" role="group" aria-label="选择交易方向">
            <button
              className={effectiveSide === 'long' ? 'is-long' : ''}
              type="button"
              aria-pressed={effectiveSide === 'long'}
              onClick={() => setSide('long')}
              disabled={disabled || !!position}
            >
              做多
            </button>
            <button
              className={effectiveSide === 'short' ? 'is-short' : ''}
              type="button"
              aria-pressed={effectiveSide === 'short'}
              onClick={() => setSide('short')}
              disabled={disabled || !!position}
            >
              做空
            </button>
          </div>
        </div>

        <div className="trading-field">
          <label htmlFor="trading-leverage">杠杆</label>
          <select
            id="trading-leverage"
            value={effectiveLeverage}
            onChange={(event) => setLeverage(Number(event.target.value))}
            disabled={disabled || !!position}
          >
            {leverageOptions.map((option) => <option key={option} value={option}>{option}×</option>)}
          </select>
        </div>

        <div className="trading-actions">
          {position ? (
            <>
              <button key="close" className="trade-button trade-button--close" type="button" onClick={(event) => { event.preventDefault(); setMargin(''); onClosePosition?.(); }} disabled={disabled || !onClosePosition}>平仓</button>
              <button key="add" className="trade-button trade-button--add" type="button" onClick={submitAdd} disabled={actionDisabled || !onAddPosition}><UiIcon name="plus" />加仓 · {effectiveSide === 'long' ? '做多' : '做空'}</button>
            </>
          ) : (
            <button key="open" className={`trade-button trade-button--open ${side === 'short' ? 'is-short' : ''}`} type="submit" disabled={actionDisabled || !onOpenPosition}>{side === 'long' ? '开仓 · 做多' : '开仓 · 做空'}</button>
          )}
        </div>
      </form>
      <p className="order-validation" aria-live="polite">{validation || `预计手续费 ${formatYuan(feeCents)} · 占用资金 ${formatYuan(marginCents + feeCents)}`}</p>

      {position ? (
        <div className="position-strip">
          <span className={`currency-label ${position.side === 'long' ? 'is-long' : 'is-short'}`}><CurrencyIcon symbol={position.pair ?? symbol} />{position.pair} · {position.side === 'long' ? '做多' : '做空'} · {position.leverage}×</span>
          <span>{position.quantity ?? '数量待确认'} · 入场 {position.entryPrice ?? '—'}</span>
          <b>{position.unrealizedPnl ?? '浮动盈亏 —'}</b>
        </div>
      ) : (
        <div className="trading-hint"><span className="status-dot" />每次开仓和平仓各收取名义仓位的 0.01% 手续费</div>
      )}
    </section>
  );
}
