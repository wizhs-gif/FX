import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Candle } from '../game/types';
import { CurrencyIcon } from './CurrencyIcon';
import { AssetEffect } from './AssetEffect';
import { getAssetPath } from '../assets/manifest';
import { candleSkin, drawNineSlice, drawSkinnedCandle, getChartArt, loadChartArt, type ChartArt } from '../assets/chartSkin';

export type ChartInterval = '1m' | '5m' | '15m' | '1h';
type ChartPosition = { entryPrice: number; liquidationPrice: number; side: 'long' | 'short' };
type MarketChartProps = {
  symbol?: string;
  price?: string;
  change?: string;
  interval?: ChartInterval;
  onIntervalChange?: (interval: ChartInterval) => void;
  onFullscreen?: () => void;
  onExpandedChange?: (expanded: boolean) => void;
  reducedMotion?: boolean;
  paused?: boolean;
  eventBurstId?: string;
  candles?: readonly Candle[];
  position?: ChartPosition;
};

const intervals: ChartInterval[] = ['1m', '5m', '15m', '1h'];
const emptyHistory: readonly Candle[] = [];
// One accelerated game minute is two simulation seconds, not a wall-clock minute.
const intervalMs: Record<ChartInterval, number> = { '1m': 2_000, '5m': 10_000, '15m': 30_000, '1h': 120_000 };

/** Aggregate only observed prices, anchored to simulation time zero. */
export function aggregateCandles(candles: readonly Candle[], interval: ChartInterval): Candle[] {
  const result: Candle[] = [];
  for (const candle of candles) {
    if (!Number.isFinite(candle.timeMs) || [candle.open, candle.high, candle.low, candle.close].some(price => !Number.isFinite(price) || price <= 0)) continue;
    const timeMs = Math.floor(candle.timeMs / intervalMs[interval]) * intervalMs[interval];
    const previous = result.at(-1);
    if (previous?.timeMs === timeMs) {
      previous.high = Math.max(previous.high, candle.high);
      previous.low = Math.min(previous.low, candle.low);
      previous.close = candle.close;
    } else result.push({ ...candle, timeMs });
  }
  return result;
}

function formatPrice(price: number): string {
  const decimals = price >= 100 ? 2 : price >= 1 ? 4 : Math.min(10, Math.max(4, 3 - Math.floor(Math.log10(price))));
  return price.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1_000);
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function CandleCanvas({ symbol, candles, position, expanded = false }: { symbol: string; candles: readonly Candle[]; position?: ChartPosition; expanded?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    const draw = () => {
      const width = Math.max(240, canvas.getBoundingClientRect().width || 600);
      const height = canvas.getBoundingClientRect().height || 300;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, width, height);
      const art = getChartArt();
      canvas.dataset.skin = art && candleSkin(art, true) && candleSkin(art, false) ? 'pixel' : 'plain';
      const style = getComputedStyle(canvas);
      const color = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
      const muted = color('--muted', '#bda0bf');
      const up = color('--aqua', '#80efd7');
      const down = color('--coral', '#ff91ac');
      const accent = color('--pink-hot', '#ff4faf');
      const line = color('--line', 'rgba(255,193,228,.18)');
      const plot = { left: 12, right: width - 96, top: 20, bottom: height - 32 };
      const points = candles.flatMap(candle => [candle.low, candle.high]);
      if (position) points.push(...[position.entryPrice, position.liquidationPrice].filter(price => Number.isFinite(price) && price > 0));
      const low = points.length ? Math.min(...points) : 0;
      const high = points.length ? Math.max(...points) : 1;
      const padding = Math.max((high - low) * .15, high * .00015, Number.MIN_VALUE);
      const min = Math.max(0, low - padding);
      const max = high + padding;
      const y = (price: number) => plot.bottom - (price - min) / (max - min) * (plot.bottom - plot.top);
      context.font = '10px "IBM Plex Mono", Consolas, monospace';
      context.textBaseline = 'middle';
      for (let index = 0; index < 5; index++) {
        const price = max - (max - min) * index / 4;
        const axisY = y(price);
        context.strokeStyle = line;
        context.setLineDash([2, 5]);
        context.beginPath(); context.moveTo(plot.left, axisY); context.lineTo(plot.right, axisY); context.stroke();
        context.fillStyle = muted;
        if (candles.length) context.fillText(formatPrice(price), plot.right + 8, axisY);
      }
      context.setLineDash([]);
      const slot = (plot.right - plot.left) / Math.max(24, candles.length);
      const candleWidth = Math.max(1, Math.min(12, slot * .6));
      const startX = plot.right - slot * candles.length;
      candles.forEach((candle, index) => {
        const x = startX + slot * (index + .5);
        const rising = candle.close >= candle.open;
        const skin = candleSkin(art, rising);
        context.strokeStyle = context.fillStyle = rising ? up : down;
        const wickHeight = y(candle.low) - y(candle.high);
        if (skin && wickHeight > 0) context.drawImage(skin.wick, x - .5, y(candle.high), 1, wickHeight);
        else { context.beginPath(); context.moveTo(x, y(candle.high)); context.lineTo(x, y(candle.low)); context.stroke(); }
        drawSkinnedCandle(context, skin, x - candleWidth / 2, Math.min(y(candle.open), y(candle.close)), candleWidth, Math.max(1, Math.abs(y(candle.open) - y(candle.close))));
      });
      const priceLine = (price: number, label: string, stroke: string, skin: keyof ChartArt) => {
        if (!Number.isFinite(price) || price <= 0) return;
        context.strokeStyle = context.fillStyle = stroke;
        context.setLineDash([5, 4]);
        context.beginPath(); context.moveTo(plot.left, y(price)); context.lineTo(plot.right, y(price)); context.stroke();
        context.setLineDash([]);
        const text = `${label} ${formatPrice(price)}`;
        const baseline = Math.max(plot.top + 12, Math.min(plot.bottom - 12, y(price) - 12));
        const labelArt = art?.[skin];
        if (labelArt) {
          const labelWidth = Math.min(plot.right - plot.left, Math.ceil(context.measureText(text).width) + 28);
          drawNineSlice(context, labelArt, [12, 8, skin.startsWith('price') ? 8 : 12, 8], plot.left, baseline - 11, labelWidth, 22);
          context.fillStyle = color('--ink', '#56324c');
          context.fillText(text, plot.left + 14, baseline, Math.max(1, labelWidth - 28));
        } else context.fillText(text, plot.left + 4, baseline);
      };
      if (position) {
        priceLine(position.entryPrice, position.side === 'long' ? '多仓开仓' : '空仓开仓', position.side === 'long' ? up : down, position.side === 'long' ? 'positionLong' : 'positionShort');
        priceLine(position.liquidationPrice, '强平线', down, 'liquidation');
      }
      const latest = candles.at(-1);
      if (latest) {
        priceLine(latest.close, '现价', accent, latest.close > latest.open ? 'priceUp' : latest.close < latest.open ? 'priceDown' : 'priceNeutral');
        context.fillStyle = muted;
        const labelIndexes = [...new Set([0, Math.floor((candles.length - 1) / 2), candles.length - 1])];
        let previousLabelX = Infinity;
        for (const index of labelIndexes.reverse()) {
          const x = startX + slot * (index + .5);
          const labelX = Math.max(plot.left, Math.min(plot.right - 32, x - 15));
          if (previousLabelX - labelX < 48) continue;
          context.fillText(formatTime(candles[index].timeMs), labelX, height - 12);
          previousLabelX = labelX;
        }
      }
    };
    draw();
    if (!getChartArt()) void loadChartArt().then(() => { if (active) draw(); });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
    observer?.observe(canvas);
    window.addEventListener('resize', draw);
    return () => { active = false; observer?.disconnect(); window.removeEventListener('resize', draw); };
  }, [candles, position, expanded]);
  return <canvas ref={canvasRef} role="img" aria-label={`${symbol} K线图`} data-candle-count={candles.length} style={{ display: 'block', width: '100%', height: expanded ? 'min(62vh, 680px)' : 300 }} />;
}

export function MarketChart({ symbol = 'BTC/USDT', price, change, interval: intervalProp, onIntervalChange, onFullscreen, onExpandedChange, reducedMotion = false, paused = false, eventBurstId, candles = emptyHistory, position }: MarketChartProps) {
  const [internalInterval, setInternalInterval] = useState<ChartInterval>(intervalProp ?? '1m');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { onExpandedChange?.(expanded); }, [expanded, onExpandedChange]);
  const interval = intervalProp ?? internalInterval;
  const displayed = useMemo(() => aggregateCandles(candles, interval), [candles, interval]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
      if (event.key !== 'Tab') return;
      const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button');
      const first = buttons?.[0]; const last = buttons?.[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', onKey); previousFocus?.focus(); };
  }, [expanded]);

  const toolbar = <div role="group" aria-label="图表周期">{intervals.map(option => <button className={interval === option ? 'active' : ''} key={option} type="button" aria-pressed={interval === option} onClick={() => { setInternalInterval(option); onIntervalChange?.(option); }}>{option}</button>)}</div>;
  const status = displayed.length ? `${displayed.length} 根 K线 · 游戏内行情` : '等待首笔行情 · 开始交易后记录';
  const note = `加速游戏周期：${interval} = ${intervalMs[interval] / 1_000}秒模拟时间 · 仅显示实际记录行情`;
  return (
    <section className="game-card chart-card chart-surface">
      <div className="card-heading">
        <div><small className="eyebrow">LIVE MARKET / {interval.toUpperCase()}</small><h2 className="currency-label"><CurrencyIcon symbol={symbol} />{symbol}</h2></div>
        <button type="button" onClick={() => onFullscreen ? onFullscreen() : setExpanded(true)}>全屏图表</button>
      </div>
      <div className="chart-toolbar"><strong className="chart-live-price">{price ?? (displayed.length ? formatPrice(displayed.at(-1)!.close) : '—')} <em>{change ?? ''}</em>{displayed.length ? <AssetEffect key={`${symbol}:${interval}:${displayed.at(-1)!.timeMs}`} asset="market.effect.pricePulse" paused={paused || expanded} reducedMotion={reducedMotion} className="chart-price-pulse" /> : null}</strong>{toolbar}<span className="live-label"><i className="status-dot" />LIVE</span></div>
      <div className="chart-wrap" style={{ paddingLeft: 0 }}><CandleCanvas symbol={symbol} candles={displayed} position={position} />{eventBurstId ? <AssetEffect key={eventBurstId} asset="market.effect.volumeBurst" paused={paused || expanded} reducedMotion={reducedMotion} className="chart-event-burst" /> : null}<p role="status" style={{ margin: '0 0 10px', color: 'var(--muted)', fontSize: 10 }}>{status}</p></div>
      <div className="chart-legend" style={{ flexWrap: 'wrap' }}><span><i className="legend-up" />上涨</span><span><i className="legend-down" />下跌</span>{position ? <span className="chart-entry-legend"><img src={getAssetPath('market.effect.orderMarker')} width={24} height={24} alt="" aria-hidden="true" data-side={position.side} />{position.side === 'long' ? '多仓' : '空仓'} · 开仓 {formatPrice(position.entryPrice)} · 强平 {formatPrice(position.liquidationPrice)}</span> : null}</div>
      <p style={{ margin: '0 17px 14px', fontSize: 9, lineHeight: 1.6, color: 'var(--muted)' }}>{note}</p>
      {expanded ? createPortal(<div role="dialog" aria-modal="true" aria-label={`${symbol} 全屏图表`} ref={dialogRef} style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center', padding: 'clamp(10px, 3vw, 40px)', background: 'rgba(232, 174, 205, .84)', backdropFilter: 'blur(6px)' }}>
        <section className="game-card chart-surface" style={{ width: '100%', maxWidth: 1600, maxHeight: '95vh', overflow: 'auto' }}>
          <div className="card-heading"><div><small className="eyebrow">LIVE MARKET / {interval.toUpperCase()}</small><h2 className="currency-label"><CurrencyIcon symbol={symbol} />{symbol}</h2></div><button type="button" ref={closeRef} onClick={() => setExpanded(false)}>关闭全屏</button></div>
          <div className="chart-toolbar">{toolbar}<span>{status}</span></div>
          <CandleCanvas symbol={symbol} candles={displayed} position={position} expanded />
          <p style={{ padding: '0 17px 12px', fontSize: 10, color: 'var(--muted)' }}>{note}</p>
        </section>
      </div>, document.body) : null}
    </section>
  );
}
