// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { AssetEffect } from '../../src/components/AssetEffect';
import { SettlementCard } from '../../src/components/SettlementCard';
import { TradeFeedback } from '../../src/components/TradeFeedback';
import { advanceTradeFeedback, createTradeFeedbackTracker } from '../../src/game/tradeFeedback';
import { createInitialState } from '../../src/game/initialState';
import { openPosition, closePosition } from '../../src/game/trading';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, container: HTMLDivElement;
beforeEach(() => { vi.useFakeTimers(); container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); vi.useRealTimers(); });
const snapshot = { day: 1, target: '¥600.00', dailyNet: '¥0.00', borrowed: '¥600.00', interest: '¥0.00', debt: '¥600.00', available: '¥10000.00', creditRemaining: '¥11400.00', completed: false };
describe('supplied sprite effects', () => {
  it('crops one frame responsively, advances then stops without changing its container size', () => {
    act(() => root.render(<AssetEffect asset="market.effect.pricePulse" />));
    const effect = container.querySelector('[data-asset-effect]')!;
    const frame = effect.querySelector<HTMLElement>('.frame-animation__sprite')!;
    expect(frame.style.backgroundSize).toBe('800% 100%');
    expect(frame.style.width).toBe('100%');
    act(() => vi.advanceTimersByTime(300));
    expect(Number(effect.querySelector('[data-frame-index]')?.getAttribute('data-frame-index'))).toBeGreaterThan(0);
    act(() => vi.advanceTimersByTime(3000));
    expect(effect.querySelector('[data-frame-index]')?.getAttribute('data-frame-index')).toBe('7');
  });
  it('pauses and resumes supplied sheets and keeps a representative static frame for reduced motion', () => {
    act(() => root.render(<AssetEffect asset="market.effect.liquidationFlash" paused />));
    act(() => vi.advanceTimersByTime(500));
    expect(container.querySelector('[data-frame-index]')?.getAttribute('data-frame-index')).toBe('0');
    act(() => root.render(<AssetEffect asset="market.effect.liquidationFlash" />));
    act(() => vi.advanceTimersByTime(200));
    expect(Number(container.querySelector('[data-frame-index]')?.getAttribute('data-frame-index'))).toBeGreaterThan(0);
    act(() => root.render(<AssetEffect asset="market.effect.liquidationFlash" reducedMotion />));
    expect(container.querySelector('[data-frame-index]')?.getAttribute('data-frame-index')).toBe('2');
    act(() => vi.advanceTimersByTime(1000));
    expect(container.querySelector('[data-frame-index]')?.getAttribute('data-frame-index')).toBe('2');
  });
  it('shows a debt notice only for actual new borrowing and selects success or failure by the daily goal', () => {
    const props = { repayment: '', onRepaymentChange: () => {}, onConfirm: () => {}, reducedMotion: true };
    act(() => root.render(<SettlementCard {...props} snapshot={snapshot} borrowedCents={60000} />));
    expect(container.querySelector('[data-asset-effect="settlement.effect.failure"]')).not.toBeNull();
    expect(container.querySelector('[data-borrowed="true"]')?.textContent).toContain('新增借款已记入债务账');
    act(() => root.render(<SettlementCard {...props} snapshot={{ ...snapshot, completed: true }} borrowedCents={0} />));
    expect(container.querySelector('[data-asset-effect="settlement.effect.success"]')).not.toBeNull();
    expect(container.querySelector('[data-borrowed="true"]')).toBeNull();
    expect(container.querySelector('[data-borrowed="false"]')?.textContent).toContain('今天不用向金主借钱');
    expect(container.querySelector('input')?.value).toBe('');
  });
  it('freezes the settlement scene effect while paused, then resumes it', () => {
    const props = { snapshot, repayment: '', onRepaymentChange: () => {}, onConfirm: () => {}, borrowedCents: 60000 };
    act(() => root.render(<SettlementCard {...props} paused />));
    act(() => vi.advanceTimersByTime(400));
    expect([...container.querySelectorAll('[data-frame-index]')].map(element => element.getAttribute('data-frame-index'))).toEqual(['0']);
    act(() => root.render(<SettlementCard {...props} />));
    act(() => vi.advanceTimersByTime(200));
    for (const element of container.querySelectorAll('[data-frame-index]')) expect(Number(element.getAttribute('data-frame-index'))).toBeGreaterThan(0);
  });
  it('adds liquidation art while preserving the exact receipt and keeping decoration out of pointer interactions', () => {
    const opened = openPosition({ ...createInitialState(), cashCents: 1_000_000 }, { side: 'long', marginCents: 100000, leverage: 10 });
    const feedback = advanceTradeFeedback(createTradeFeedbackTracker(opened), closePosition(opened)).feedback!;
    act(() => root.render(<TradeFeedback feedback={{ ...feedback, kind: 'liquidation' }} reducedMotion />));
    const effect = container.querySelector<HTMLElement>('[data-asset-effect="market.effect.liquidationFlash"]');
    expect(effect).not.toBeNull();
    expect(effect?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('[data-testid="feedback-amount"]')?.textContent).toContain('¥');
  });
});
