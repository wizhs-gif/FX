// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TradeFeedback } from '../../src/components/TradeFeedback';
import { useTradeFeedback } from '../../src/hooks/useTradeFeedback';
import { advanceTradeFeedback, createTradeFeedbackTracker } from '../../src/game/tradeFeedback';
import { createInitialState } from '../../src/game/initialState';
import { closePosition, openPosition } from '../../src/game/trading';
import type { GameState } from '../../src/game/types';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let container: HTMLDivElement;
const initial = { ...createInitialState(), cashCents: 1_000_000 };
const opened = openPosition(initial, { side: 'long', marginCents: 100_000, leverage: 10 });
const closed = closePosition(opened);
const feedback = advanceTradeFeedback(createTradeFeedbackTracker(opened), closed).feedback!;

function Harness({ state, reducedMotion = false }: { state: GameState; reducedMotion?: boolean }) {
  const result = useTradeFeedback(state);
  return <TradeFeedback feedback={result} paused={!!state.pauseReasons?.length} reducedMotion={reducedMotion} />;
}

describe('TradeFeedback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('renders exact signed yuan, accounting scope, status and a character reaction', () => {
    act(() => root.render(<TradeFeedback feedback={feedback} paused={false} reducedMotion={false} />));
    expect(container.querySelector('[role="status"]')?.textContent).toContain('平仓');
    expect(container.querySelector('[data-feedback-amount]')?.textContent).toMatch(/^−¥\s[\d,.]+$/);
    expect(container.textContent).toContain('本次平仓净额（已扣平仓费）');
    expect(container.querySelector('[data-character-reaction]')).not.toBeNull();
    expect(container.querySelector('button, input, a')).toBeNull();
  });

  it('retains a large static result and removes moving decoration in reduced motion', () => {
    act(() => root.render(<TradeFeedback feedback={feedback} paused={false} reducedMotion />));
    expect(container.querySelector('[data-motion="reduced"]')).not.toBeNull();
    expect(container.querySelector('[data-feedback-particles]')).toBeNull();
    expect(container.querySelector('[data-feedback-amount]')?.textContent).toContain('¥');
  });

  it('exposes paused animation state and a signed zero for a flat result', () => {
    act(() => root.render(<TradeFeedback feedback={{ ...feedback, amountCents: 0, kind: 'close-flat', tone: 'flat' }} paused reducedMotion={false} />));
    expect(container.querySelector('[data-motion="paused"]')).not.toBeNull();
    expect(container.querySelector('[data-feedback-amount]')?.textContent).toBe('+¥ 0.00');
  });

  it('suppresses history on mount, triggers a fresh close and expires while settlement time is stopped', () => {
    act(() => root.render(<Harness state={closed} />));
    expect(container.querySelector('[role="status"]')).toBeNull();
    const reopened = openPosition(closed, { side: 'long', marginCents: 100_000, leverage: 10 });
    act(() => root.render(<Harness state={reopened} />));
    act(() => root.render(<Harness state={{ ...closePosition(reopened), phase: 'settling' }} />));
    expect(container.querySelector('[data-placement="settlement"]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(2500));
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('freezes lifetime on explicit pause and resumes the remaining time', () => {
    act(() => root.render(<Harness state={opened} />));
    act(() => root.render(<Harness state={closed} />));
    act(() => vi.advanceTimersByTime(1000));
    act(() => root.render(<Harness state={{ ...closed, pauseReasons: ['settings'] }} />));
    act(() => vi.advanceTimersByTime(10_000));
    expect(container.querySelector('[data-motion="paused"]')).not.toBeNull();
    act(() => root.render(<Harness state={closed} />));
    act(() => vi.advanceTimersByTime(1500));
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('does not revive an expired receipt on another market update and accepts a new close immediately', () => {
    act(() => root.render(<Harness state={opened} />));
    act(() => root.render(<Harness state={closed} />));
    act(() => vi.advanceTimersByTime(2500));
    act(() => root.render(<Harness state={{ ...closed, simulationTimeMs: 250 }} />));
    expect(container.querySelector('[role="status"]')).toBeNull();
    const reopened = openPosition({ ...closed, simulationTimeMs: 250 }, { side: 'long', marginCents: 100_000, leverage: 10 });
    act(() => root.render(<Harness state={reopened} />));
    act(() => root.render(<Harness state={closePosition(reopened)} />));
    expect(container.querySelector('[data-transaction-id="4"]')).not.toBeNull();
  });
});
