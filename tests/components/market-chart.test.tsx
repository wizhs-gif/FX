// @vitest-environment jsdom
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aggregateCandles, MarketChart } from '../../src/components/MarketChart';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const history = [
  { timeMs: 0, open: 100, high: 105, low: 99, close: 104 },
  { timeMs: 2_000, open: 104, high: 107, low: 101, close: 102 },
  { timeMs: 8_000, open: 102, high: 108, low: 100, close: 106 },
  { timeMs: 10_000, open: 106, high: 109, low: 105, close: 108 },
];
let roots: Root[] = [];
function mount(element: ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return { container, root };
}
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => {
  roots.forEach(root => act(() => root.unmount()));
  roots = [];
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('accelerated game candles', () => {
  it('aggregates OHLC using simulation-origin buckets, keeping the current bucket partial', () => {
    expect(aggregateCandles(history, '5m')).toEqual([
      { timeMs: 0, open: 100, high: 108, low: 99, close: 106 },
      { timeMs: 10_000, open: 106, high: 109, low: 105, close: 108 },
    ]);
    expect(aggregateCandles(history.slice(2), '5m')).toEqual([
      { timeMs: 0, open: 102, high: 108, low: 100, close: 106 },
      { timeMs: 10_000, open: 106, high: 109, low: 105, close: 108 },
    ]);
    expect(aggregateCandles(history, '1m')).toEqual(history);
    expect(history[0].close).toBe(104);
  });

  it('leaves missing history empty rather than inventing past bars', () => {
    expect(aggregateCandles([], '1h')).toEqual([]);
    const { container } = mount(<MarketChart symbol="BTC/USDT" />);
    expect(container.querySelector('canvas[aria-label="BTC/USDT K线图"]')).not.toBeNull();
    expect(container.querySelector('canvas')?.getAttribute('data-candle-count')).toBe('0');
    expect(container.textContent).toContain('等待首笔行情');
  });
});

describe('MarketChart', () => {
  it('draws changing OHLC bodies and actual price axes at the screen pixel density', () => {
    const bodies: number[][] = [];
    const labels: string[] = [];
    const context = {
      setTransform() {}, clearRect() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
      fillRect(...rectangle: number[]) { bodies.push(rectangle); },
      fillText(label: string) { labels.push(label); },
    };
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 400, height: 300 } as DOMRect);
    vi.stubGlobal('devicePixelRatio', 2);
    const { container, root } = mount(<MarketChart candles={history.slice(0, 2)} />);
    const canvas = container.querySelector('canvas')!;
    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(bodies).toHaveLength(2);
    expect(bodies.every(rectangle => rectangle.every(Number.isFinite) && rectangle[2] > 0 && rectangle[3] > 0)).toBe(true);
    expect(labels).toContain('现价 102.00');
    bodies.length = 0;
    labels.length = 0;
    act(() => root.render(<MarketChart candles={[{ timeMs: 0, open: 100, high: 102, low: 98, close: 99 }]} />));
    expect(bodies).toHaveLength(1);
    expect(labels).toContain('现价 99.0000');
    expect(labels).not.toContain('现价 102.00');
  });

  it('changes actual displayed bar counts with intervals and accepts fresh market history', () => {
    const { container, root } = mount(<MarketChart candles={history} />);
    expect(container.querySelector('canvas')?.getAttribute('data-candle-count')).toBe('4');
    const fiveMinutes = [...container.querySelectorAll('button')].find(button => button.textContent === '5m')!;
    act(() => fiveMinutes.click());
    expect(container.querySelector('canvas')?.getAttribute('data-candle-count')).toBe('2');
    expect(container.textContent).toContain('10秒');
    act(() => root.render(<MarketChart candles={[...history, { timeMs: 20_000, open: 108, high: 110, low: 107, close: 109 }]} />));
    expect(container.querySelector('canvas')?.getAttribute('data-candle-count')).toBe('3');
  });

  it('opens and dismisses an expanded chart when no fullscreen callback is provided', () => {
    const { container } = mount(<MarketChart candles={history} />);
    act(() => ([...container.querySelectorAll('button')].find(button => button.textContent === '全屏图表')!).click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.querySelector('canvas')?.getAttribute('data-candle-count')).toBe('4');
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
