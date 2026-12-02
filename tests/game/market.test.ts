import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import { MARKET_PAIRS } from "../../src/game/config";
import { stepMarket } from "../../src/game/market";
import type { GameState } from "../../src/game/types";
import { startChallenge } from "../../src/game/challenge";

function relativeMove(before: number, after: number): number {
  return Math.abs(after / before - 1);
}

describe("stepMarket", () => {
  it("records real tick OHLC in two second candles without mutating previous history", () => {
    let state = createInitialState("ohlc");
    state = { ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: 100 } } };
    state = startChallenge(state, "long");
    const first = stepMarket(state, 250);
    state = first;
    for (const price of [120, 90, 110, 110, 110, 110, 110]) {
      state = stepMarket({ ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: price } } }, 250);
    }
    expect(state.market.candles?.BTC).toEqual([{ timeMs: 0, open: 100, high: 120, low: 90, close: 110 }]);
    expect(first.market.candles?.BTC).toEqual([{ timeMs: 0, open: 100, high: 100, low: 100, close: 100 }]);
    const next = stepMarket(state, 250);
    expect(next.market.candles?.BTC).toHaveLength(2);
    expect(next.market.candles?.BTC?.[1]).toEqual({ timeMs: 2_000, open: 110, high: 110, low: 110, close: 110 });
  });

  it("retains only the last 120 candles for each pair", () => {
    const stepped = stepMarket(createInitialState("bounded-history"), 242_000);
    for (const { pair } of MARKET_PAIRS) {
      const history = stepped.market.candles?.[pair];
      expect(history).toHaveLength(120);
      expect(history?.[0].timeMs).toBe(2_000);
      expect(history?.at(-1)?.timeMs).toBe(240_000);
    }
  });

  it.each([
    { nextPrice: 125, high: 125, low: 100 },
    { nextPrice: 75, high: 100, low: 75 },
  ])("opens a new challenge candle at the previous recorded close when the tick price jumps to $nextPrice", ({ nextPrice, high, low }) => {
    const initial = createInitialState("challenge-boundary");
    initial.market.prices.BTC = 100;
    const challenge = startChallenge(initial, "long", 250);
    const beforeBoundary = stepMarket(challenge, 2_000);
    // The challenge runtime publishes this tick's price before stepMarket records it.
    const tick = {
      ...beforeBoundary,
      market: { ...beforeBoundary.market, prices: { ...beforeBoundary.market.prices, BTC: nextPrice } },
    };
    const afterBoundary = stepMarket(tick, 250);
    expect(afterBoundary.market.candles?.BTC?.[1]).toEqual({ timeMs: 2_000, open: 100, high, low, close: nextPrice });
    expect(beforeBoundary.market.candles?.BTC).toEqual([{ timeMs: 0, open: 100, high: 100, low: 100, close: 100 }]);
  });

  it("keeps both sides of a challenge jump within an existing candle", () => {
    const initial = createInitialState("challenge-intracandle");
    initial.market.prices.BTC = 100;
    const first = stepMarket(startChallenge(initial, "long"), 250);
    const changed = stepMarket({ ...first, market: { ...first.market, prices: { ...first.market.prices, BTC: 125 } } }, 250);
    expect(changed.market.candles?.BTC).toEqual([{ timeMs: 0, open: 100, high: 125, low: 100, close: 125 }]);
    const reversed = stepMarket({ ...changed, market: { ...changed.market, prices: { ...changed.market.prices, BTC: 75 } } }, 250);
    expect(reversed.market.candles?.BTC).toEqual([{ timeMs: 0, open: 100, high: 125, low: 75, close: 75 }]);
  });

  it("keeps an active challenge pair immune to ordinary movement while recording its actual price", () => {
    const state = startChallenge(createInitialState("challenge-immunity"), "long");
    const stepped = stepMarket(state, 5_000);
    expect(stepped.market.prices[state.selectedPair]).toBe(state.market.prices[state.selectedPair]);
    expect(stepped.market.prices.ETH).not.toBe(state.market.prices.ETH);
    expect(stepped.market.candles?.[state.selectedPair]?.at(-1)?.close).toBe(state.market.prices[state.selectedPair]);
  });

  it("keeps batched history identical to the same fixed steps", () => {
    const initial = createInitialState("history-determinism");
    let separate = initial;
    for (let index = 0; index < 19; index++) separate = stepMarket(separate, 250);
    expect(stepMarket(initial, 4_750).market).toEqual(separate.market);
  });

  it("keeps non-finite and overflowing prices finite and positive", () => {
    const state = createInitialState("finite-floor");
    state.market.prices.BTC = Number.POSITIVE_INFINITY;
    state.market.prices.ETH = Number.NaN;
    state.market.prices.SOL = Number.MAX_VALUE;
    const next = stepMarket(state, 250);
    for (const { pair } of MARKET_PAIRS) {
      expect(Number.isFinite(next.market.prices[pair])).toBe(true);
      expect(next.market.prices[pair]).toBeGreaterThan(0);
    }
  });
  it("waits for a 250ms interval before advancing all six prices", () => {
    const state = createInitialState("six-pairs");

    const before = stepMarket(state, 249);
    const after = stepMarket(state, 250);

    expect(before.market.prices).toEqual(state.market.prices);
    for (const { pair } of MARKET_PAIRS) {
      expect(after.market.prices[pair]).not.toBe(state.market.prices[pair]);
      expect(after.market.prices[pair]).toBeGreaterThan(0);
    }
  });

  it("produces the same result for the same seed and preserves the pure input state", () => {
    const first = createInitialState("repeatable");
    const second = createInitialState("repeatable");

    const firstStep = stepMarket(first, 500);
    const secondStep = stepMarket(second, 500);

    expect(firstStep).toEqual(secondStep);
    expect(first.market.prices).toEqual(second.market.prices);
    expect(first.market.prices).toEqual(createInitialState("repeatable").market.prices);
  });

  it("does not reuse one directional random move on every interval", () => {
    const state = createInitialState("random-sequence");
    const stepped = stepMarket(state, 5_000);
    const initial = state.market.prices.BTC;
    const relativeChange = stepped.market.prices.BTC / initial - 1;
    expect(Math.abs(relativeChange)).toBeLessThan(0.05);
  });

  it("treats each 250ms interval as one step", () => {
    const state = createInitialState("intervals");

    const twoIntervals = stepMarket(state, 500);
    const oneIntervalAtATime = stepMarket(stepMarket(state, 250), 250);

    expect(twoIntervals.market.prices).toEqual(oneIntervalAtATime.market.prices);
  });

  it("scales each pair's movement with the current day volatility", () => {
    const dayOne = createInitialState("day-volatility");
    const dayFive = { ...dayOne, day: 5 } satisfies GameState;

    const dayOneStep = stepMarket(dayOne, 250);
    const dayFiveStep = stepMarket(dayFive, 250);

    for (const { pair } of MARKET_PAIRS) {
      expect(
        relativeMove(dayFive.market.prices[pair], dayFiveStep.market.prices[pair]),
      ).toBeGreaterThan(relativeMove(dayOne.market.prices[pair], dayOneStep.market.prices[pair]));
    }
  });

  it("keeps every price strictly positive even when an input price is invalid", () => {
    const state = createInitialState("positive-floor");
    const invalidState = {
      ...state,
      market: {
        ...state.market,
        prices: Object.fromEntries(
          MARKET_PAIRS.map(({ pair }) => [pair, pair === "EURUSD" ? 0 : -1]),
        ) as GameState["market"]["prices"],
      },
    } satisfies GameState;

    const stepped = stepMarket(invalidState, 250);

    for (const { pair } of MARKET_PAIRS) {
      expect(stepped.market.prices[pair]).toBeGreaterThan(0);
    }
  });
});
