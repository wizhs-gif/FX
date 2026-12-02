import { MARKET_PAIRS } from "./config";
import type { Candle, GameState, Seed } from "./types";
import { applyWorldPrices } from "./world";

const MARKET_STEP_MS = 250;
const BASE_DAY_VOLATILITY = 0.1;
const POSITIVE_PRICE_FLOOR = Number.MIN_VALUE;
const CANDLE_MS = 2_000;
const MAX_CANDLES = 120;

function safePrice(price: number): number {
  return Number.isFinite(price) ? Math.max(POSITIVE_PRICE_FLOOR, price) : POSITIVE_PRICE_FLOOR;
}

function seedToNumber(seed: Seed): number {
  const text = String(seed);
  let hash = 2166136261;

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function randomForPair(seed: Seed, pairIndex: number, stepIndex: number): number {
  let value = seedToNumber(seed) ^ Math.imul(pairIndex + 1, 0x9e3779b9) ^ Math.imul(stepIndex + 1, 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  value ^= value >>> 16;
  return (value >>> 0) / 0x100000000;
}

function dayVolatilityMultiplier(day: number): number {
  return 1 + Math.max(0, Math.floor(day) - 1) * BASE_DAY_VOLATILITY;
}

function advancePrices(state: GameState): GameState["market"]["prices"] {
  const volatility = dayVolatilityMultiplier(state.day);
  const prices = { ...state.market.prices };

  MARKET_PAIRS.forEach(({ pair, maxRelativeMovePerStep }, pairIndex) => {
    if (state.challenge?.status === "active" && state.challenge.pair === pair) return;
    const randomMove = randomForPair(state.seed, pairIndex, state.market.stepIndex) * 2 - 1;
    const relativeMove = randomMove * maxRelativeMovePerStep * volatility;
    const currentPrice = safePrice(prices[pair]);
    prices[pair] = Math.max(POSITIVE_PRICE_FLOOR, Math.min(Number.MAX_VALUE, currentPrice * (1 + relativeMove)));
  });

  return prices;
}

function captureCandles(state: GameState, prices: GameState["market"]["prices"]): NonNullable<GameState["market"]["candles"]> {
  const timeMs = Math.floor(state.market.stepIndex * MARKET_STEP_MS / CANDLE_MS) * CANDLE_MS;
  const candles = { ...state.market.candles };
  for (const { pair } of MARKET_PAIRS) {
    const history = candles[pair] ?? [];
    const previous = history.at(-1);
    const price = prices[pair];
    // Challenge ticks publish prices before capture; the last recorded close is
    // the only reliable pre-tick price when a fresh bucket begins.
    const open = safePrice(previous?.close ?? state.market.prices[pair]);
    const candle: Candle = previous?.timeMs === timeMs
      ? { ...previous, high: Math.max(previous.high, price), low: Math.min(previous.low, price), close: price }
      : { timeMs, open, high: Math.max(open, price), low: Math.min(open, price), close: price };
    candles[pair] = previous?.timeMs === timeMs
      ? [...history.slice(0, -1), candle]
      : [...history, candle].slice(-MAX_CANDLES);
  }
  return candles;
}

/** Advance all configured currency pairs in fixed 250ms market intervals. */
export function stepMarket(state: GameState, dtMs: number): GameState {
  const intervalCount = Number.isFinite(dtMs) ? Math.max(0, Math.floor(dtMs / MARKET_STEP_MS)) : 0;
  let next = state;

  for (let interval = 0; interval < intervalCount; interval += 1) {
    const prices = { ...applyWorldPrices(next, advancePrices(next)) };
    for (const { pair } of MARKET_PAIRS) {
      prices[pair] = safePrice(next.challenge?.status === "active" && next.challenge.pair === pair
        ? next.market.prices[pair]
        : prices[pair]);
    }
    next = {
      ...next,
      market: {
        ...next.market,
        prices,
        candles: captureCandles(next, prices),
        stepIndex: next.market.stepIndex + 1,
      },
    };
  }

  return {
    ...next,
    market: {
      ...next.market,
      prices: { ...next.market.prices },
    },
  };
}
