// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../../src/game/initialState';
import { EVENT_DEFINITIONS } from '../../src/game/eventData';
import type { GameState } from '../../src/game/types';
import { useEventAnnouncements } from '../../src/hooks/useEventAnnouncements';
import { MarketEventPopup } from '../../src/components/MarketEventPopup';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let container: HTMLDivElement;
const initial = createInitialState();
const definition = EVENT_DEFINITIONS[0];
const event = { id: 'event-1', eventId: definition.id, title: definition.title, message: definition.message, atMs: 250, kind: 'start' as const };
const started: GameState = { ...initial, simulationTimeMs: 250, world: { ...initial.world!, feed: [event] } };

function Harness({ state = initial, suspended = false }: { state?: GameState; suspended?: boolean }) {
  const popup = useEventAnnouncements(state, suspended);
  return <><button onClick={() => popup.review(event)}>回看</button>{popup.announcement && !suspended ? <MarketEventPopup key={`${popup.announcement.id}:${popup.announcement.mode}`} announcement={popup.announcement} queuedCount={popup.queuedCount} nowMs={state.simulationTimeMs ?? 0} onClose={popup.dismiss} reducedMotion /> : null}</>;
}

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.useRealTimers(); });

describe('market event popup', () => {
  it('shows name, description and its own artwork without stealing focus or creating a modal', () => {
    const focus = document.createElement('button'); document.body.appendChild(focus); focus.focus();
    act(() => root.render(<Harness />));
    act(() => root.render(<Harness state={started} />));
    expect(container.querySelector('h2')?.textContent).toBe(definition.title);
    expect(container.textContent).toContain(definition.message);
    expect(container.querySelector('.market-event-popup__art img')?.getAttribute('src')).toBe('/assets/events/e01.svg');
    expect(container.querySelector('[aria-modal="true"]')).toBeNull();
    expect(document.activeElement).toBe(focus);
    expect(container.textContent).toContain('行情继续运行');
    focus.remove();
  });

  it('auto closes after eight seconds without being revived by another tick', () => {
    act(() => root.render(<Harness />));
    act(() => root.render(<Harness state={started} />));
    act(() => vi.advanceTimersByTime(8000));
    expect(container.querySelector('[data-testid="market-event-popup"]')).toBeNull();
    act(() => root.render(<Harness state={{ ...started, simulationTimeMs: 8500 }} />));
    expect(container.querySelector('[data-testid="market-event-popup"]')).toBeNull();
  });

  it('freezes display lifetime while covered by settings or fullscreen and resumes remaining time', () => {
    act(() => root.render(<Harness />));
    act(() => root.render(<Harness state={started} />));
    act(() => vi.advanceTimersByTime(2000));
    act(() => root.render(<Harness state={started} suspended />));
    act(() => vi.advanceTimersByTime(20_000));
    act(() => root.render(<Harness state={started} />));
    expect(container.querySelector('[data-testid="market-event-popup"]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(5999));
    expect(container.querySelector('[data-testid="market-event-popup"]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.querySelector('[data-testid="market-event-popup"]')).toBeNull();
  });

  it('does not replay on restore and permits an explicit read-only historical review', () => {
    act(() => root.render(<Harness state={started} />));
    expect(container.querySelector('[data-testid="market-event-popup"]')).toBeNull();
    act(() => container.querySelector('button')!.click());
    expect(container.querySelector('[data-mode="history"]')).not.toBeNull();
    expect(container.textContent).toContain('历史回看');
    act(() => vi.advanceTimersByTime(20_000));
    expect(container.querySelector('[data-mode="history"]')).not.toBeNull();
    expect(started.cashCents).toBe(initial.cashCents);
  });

  it('keeps a readable fallback when artwork fails and supports closing by keyboard', () => {
    act(() => root.render(<Harness />));
    act(() => root.render(<Harness state={started} />));
    act(() => container.querySelector('.market-event-popup__art img')!.dispatchEvent(new Event('error')));
    expect(container.querySelector('.market-event-popup__art-fallback')).not.toBeNull();
    const close = container.querySelector<HTMLButtonElement>('[aria-label="关闭市场事件弹窗"]')!;
    close.focus();
    act(() => close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(container.querySelector('[data-testid="market-event-popup"]')).toBeNull();
  });
});
