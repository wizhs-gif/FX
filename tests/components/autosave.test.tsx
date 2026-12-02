// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from '../../src/hooks/useAutosave';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { readSave, SAVE_KEY } from '../../src/game/save';
import type { GameState } from '../../src/game/types';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const preferences = { reducedMotion: false, chartInterval: '1m' as const };
let root: Root;
let container: HTMLDivElement;
let manualSave: (() => boolean) | undefined;
function Harness({ state, enabled = true }: { state: GameState; enabled?: boolean }) {
  const save = useAutosave(state, preferences, enabled);
  manualSave = save.saveNow;
  return <output>{save.status}</output>;
}
function render(state: GameState, enabled = true) { act(() => root.render(<Harness state={state} enabled={enabled} />)); }
function saved() {
  const result = readSave();
  if (result.kind !== 'ready') throw new Error(`Expected usable saved state, got ${result.kind}`);
  return result.state;
}
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('automatic progress persistence', () => {
  it('saves latest tick once the interval elapses rather than every market step', () => {
    let state = { ...createInitialState(), cashCents: 1_000_000 };
    render(state);
    state = gameReducer(state, { type: 'TICK', dtMs: 250 });
    render(state);
    act(() => vi.advanceTimersByTime(750));
    expect(saved().simulationTimeMs).toBe(0);
    state = gameReducer(state, { type: 'TICK', dtMs: 500 });
    render(state);
    act(() => vi.advanceTimersByTime(250));
    expect(saved().simulationTimeMs).toBe(750);
    expect(saved().market.prices).toEqual(state.market.prices);
  });

  it('persists both opening and closing immediately, including closures in one simulation instant', () => {
    let state = { ...createInitialState(), cashCents: 1_000_000 };
    render(state);
    state = gameReducer(state, { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
    render(state);
    expect(saved().position?.marginCents).toBe(100_000);
    state = gameReducer(state, { type: 'CLOSE_POSITION' });
    render(state);
    expect(saved().position).toBeNull();
    expect(saved().tradeLog?.at(-1)?.action).toBe('close');
    expect(saved().cashCents).toBe(999_800);
  });

  it('flushes the latest tick on pagehide before its timer is due', () => {
    let state = createInitialState();
    render(state);
    state = gameReducer(state, { type: 'TICK', dtMs: 250 });
    render(state);
    expect(saved().simulationTimeMs).toBe(0);
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(saved().simulationTimeMs).toBe(250);
  });

  it('preserves the original raw save while a recovery menu or temporary game disables writes', () => {
    localStorage.setItem(SAVE_KEY, 'broken original');
    render(createInitialState(), false);
    act(() => vi.advanceTimersByTime(5000));
    act(() => window.dispatchEvent(new Event('pagehide')));
    let ok: boolean | undefined;
    act(() => { ok = manualSave!(); });
    expect(ok).toBe(false);
    expect(localStorage.getItem(SAVE_KEY)).toBe('broken original');
  });

  it('reports quota failure and permits an explicit retry when storage recovers', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('quota', 'QuotaExceededError'); });
    render(createInitialState());
    expect(container.textContent).toBe('error');
    setItem.mockRestore();
    let ok: boolean | undefined;
    act(() => { ok = manualSave!(); });
    expect(ok).toBe(true);
    expect(container.textContent).toBe('saved');
    expect(saved().day).toBe(1);
  });
});
