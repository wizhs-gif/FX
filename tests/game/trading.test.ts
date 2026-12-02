import { describe, expect, it } from "vitest";
import {
  LIQUIDATION_EQUITY_RATIO,
  OPEN_CLOSE_FEE_RATE,
} from "../../src/game/config";
import { createInitialState } from "../../src/game/initialState";
import type { GameState } from "../../src/game/types";
import {
  addToPosition,
  closePosition,
  getUnrealizedPnlCents,
  openPosition,
  shouldLiquidate,
} from "../../src/game/trading";

function stateAt(price: number): GameState {
  const state = createInitialState("trading-tests");
  return {
    ...state,
    cashCents: 1_000_000,
    market: {
      ...state.market,
      prices: {
        ...state.market.prices,
        BTC: price,
      },
    },
  };
}

describe("trading core", () => {
  it("opens a long position, locks margin, and charges one opening fee", () => {
    const state = stateAt(100);
    const next = openPosition(state, {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });

    expect(next.position).toMatchObject({
      pair: "BTC",
      side: "long",
      entryPrice: 100,
      leverage: 10,
      marginCents: 100_000,
      unrealizedPnlCents: 0,
    });
    expect(next.position?.quantity).toBe(100);
    expect(next.cashCents).toBe(899_900);
    expect(next.dailyNetCents).toBe(-100);
  });

  it("opens a short position and keeps the same margin and fee rules", () => {
    const next = openPosition(stateAt(100), "short", 100_000, 10);

    expect(next.position?.side).toBe("short");
    expect(next.position?.quantity).toBe(100);
    expect(next.cashCents).toBe(899_900);
    expect(next.dailyNetCents).toBe(-100);
  });

  it("rejects a second position, unsupported leverage, and unavailable cash", () => {
    const opened = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });

    expect(() =>
      openPosition(opened, {
        side: "short",
        marginCents: 10_000,
        leverage: 10,
      }),
    ).toThrow(/single position/i);
    expect(() =>
      openPosition(stateAt(100), {
        side: "long",
        marginCents: 100_000,
        leverage: 11,
      }),
    ).toThrow(/leverage/i);
    expect(() =>
      openPosition(stateAt(100), {
        side: "long",
        marginCents: 1_000_000,
        leverage: 10,
      }),
    ).toThrow(/cash/i);
  });

  it("adds to an existing position with weighted entry and the original leverage", () => {
    const opened = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });
    const next = addToPosition(
      {
        ...opened,
        market: {
          ...opened.market,
          prices: { ...opened.market.prices, BTC: 110 },
        },
      },
      50_000,
    );

    expect(next.position?.side).toBe("long");
    expect(next.position?.leverage).toBe(10);
    expect(next.position?.marginCents).toBe(150_000);
    expect(next.position?.quantity).toBeCloseTo(145.454545, 6);
    expect(next.position?.entryPrice).toBeCloseTo(103.125, 6);
    expect(next.cashCents).toBe(849_850);
    expect(next.dailyNetCents).toBe(-150);
  });

  it("computes directional unrealized P/L for long and short positions", () => {
    const long = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    }).position!;
    const short = { ...long, side: "short" as const };

    expect(getUnrealizedPnlCents(long, 110)).toBe(100_000);
    expect(getUnrealizedPnlCents(long, 90)).toBe(-100_000);
    expect(getUnrealizedPnlCents(short, 110)).toBe(-100_000);
    expect(getUnrealizedPnlCents(short, 90)).toBe(100_000);
  });

  it("closes a profitable long position, returns margin plus P/L, and charges one closing fee", () => {
    const opened = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });
    const closed = closePosition(
      {
        ...opened,
        market: {
          ...opened.market,
          prices: { ...opened.market.prices, BTC: 110 },
        },
      },
      "manual",
    );
    const closeFee = Math.round(100 * 110 * 100 * OPEN_CLOSE_FEE_RATE);

    expect(closed.position).toBeNull();
    expect(closed.cashCents).toBe(1_000_000 + 100_000 - 100 - closeFee);
    expect(closed.dailyNetCents).toBe(100_000 - 100 - closeFee);
  });

  it("closes a losing isolated position with loss capped at its margin", () => {
    const opened = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    });
    const closed = closePosition(
      {
        ...opened,
        market: {
          ...opened.market,
          prices: { ...opened.market.prices, BTC: 10 },
        },
      },
      "liquidation",
    );

    expect(closed.position).toBeNull();
    expect(closed.cashCents).toBe(899_900);
    // The isolated margin is exhausted: an uncollectible closing fee is not a second loss.
    expect(closed.dailyNetCents).toBe(-100 - 100_000);
  });

  it("enforces the 20% liquidation line at the exact boundary", () => {
    const position = openPosition(stateAt(100), {
      side: "long",
      marginCents: 100_000,
      leverage: 10,
    }).position!;
    const thresholdPrice = 100 * (1 - (1 - LIQUIDATION_EQUITY_RATIO) / 10);
    const shortPosition = { ...position, side: "short" as const };
    const shortThresholdPrice = 100 * (1 + (1 - LIQUIDATION_EQUITY_RATIO) / 10);

    expect(shouldLiquidate(position, thresholdPrice)).toBe(true);
    expect(shouldLiquidate(position, thresholdPrice + 0.01)).toBe(false);
    expect(shouldLiquidate(shortPosition, shortThresholdPrice)).toBe(true);
    expect(shouldLiquidate(shortPosition, shortThresholdPrice - 0.01)).toBe(false);
  });
});


