import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import type { GameState } from "../../src/game/types";
import { addToPosition } from "../../src/game/trading";
import {
  CHALLENGE_DURATION_MS,
  CHALLENGE_LEVERAGE,
  CHALLENGE_MIN_CASH_CENTS,
  CHALLENGE_WARNING_MS,
  canStartChallenge,
  closeChallenge,
  getChallengeMarginCents,
  getChallengeRiskSpace,
  getChallengeMarketProfile,
  startChallenge,
  tickChallenge,
} from "../../src/game/challenge";

function stateAt(price = 100): GameState {
  const state = createInitialState("challenge-tests");
  return {
    ...state,
    market: {
      ...state.market,
      prices: { ...state.market.prices, BTC: price },
    },
  };
}

describe("1000x last gamble challenge", () => {
  it("admits only an empty account with at least ¥1,000 available cash", () => {
    expect(canStartChallenge(stateAt())).toBe(true);
    expect(
      canStartChallenge({ ...stateAt(), cashCents: CHALLENGE_MIN_CASH_CENTS - 1 }),
    ).toBe(false);
    expect(
      canStartChallenge({
        ...stateAt(),
        position: {
          pair: "BTC",
          side: "long",
          entryPrice: 100,
          quantity: 1,
          leverage: 10,
          marginCents: 100,
          unrealizedPnlCents: 0,
        },
      }),
    ).toBe(false);
  });

  it("uses min(¥100, available cash 1%) as margin and fixed 1000x", () => {
    const state = { ...stateAt(), cashCents: 250_000 };
    expect(getChallengeMarginCents(state.cashCents)).toBe(2_500);
    const started = startChallenge(state, "long", 1_000);
    expect(started.position?.leverage).toBe(CHALLENGE_LEVERAGE);
    expect(started.position?.marginCents).toBe(2_500);
    expect(started.challenge?.status).toBe("active");
    expect(started.challenge?.endsAtMs).toBe(1_000 + CHALLENGE_DURATION_MS);
  });

  it("rejects adding a second challenge position and prevents a second attempt that day", () => {
    const started = startChallenge(stateAt(), "short", 1_000);
    expect(() => addToPosition(started, 100)).toThrow(/challenge|add/i);
    expect(() => startChallenge(started, "long", 1_001)).toThrow(/position|challenge/i);
    const closed = closeChallenge(started, 2_000);
    expect(closed.position).toBeNull();
    expect(() => startChallenge(closed, "long", 3_000)).toThrow(/once|day/i);
    expect(canStartChallenge({ ...closed, day: 2 })).toBe(true);
  });

  it("closes early and automatically at the 12 second deadline", () => {
    const started = startChallenge(stateAt(100), "long", 1_000);
    const beforeDeadline = tickChallenge(
      { ...started, market: { ...started.market, prices: { ...started.market.prices, BTC: 100.01 } } },
      1_000 + CHALLENGE_DURATION_MS - 1,
    );
    expect(beforeDeadline.challenge?.status).toBe("active");
    const expired = tickChallenge(
      { ...beforeDeadline, market: { ...beforeDeadline.market, prices: { ...beforeDeadline.market.prices, BTC: 100.01 } } },
      1_000 + CHALLENGE_DURATION_MS,
    );
    expect(expired.challenge?.status).toBe("completed");
    expect(expired.position).toBeNull();
  });

  it("exposes the challenge market profile and risk space before the warning window", () => {
    const profile = getChallengeMarketProfile();
    expect(profile.updateIntervalMs).toBe(500);
    expect(profile.maxRelativeMovePerStep).toBeLessThanOrEqual(0.0001);
    expect(profile.maxShockRelativeMove).toBeLessThanOrEqual(0.0002);
    expect(profile.warningMs).toBe(CHALLENGE_WARNING_MS);

    const started = startChallenge(stateAt(100), "long", 1_000);
    const risk = getChallengeRiskSpace(started, 1_000 + CHALLENGE_DURATION_MS - 1_000);
    expect(risk.remainingMs).toBe(1_000);
    expect(risk.warning).toBe(true);
    expect(risk.liquidationPrice).toBeLessThan(100);
    expect(risk.distanceToLiquidation).toBeGreaterThan(0);
  });

  it("caps challenge losses at the challenge margin", () => {
    const started = startChallenge(stateAt(100), "long", 1_000);
    const closed = closeChallenge(
      { ...started, market: { ...started.market, prices: { ...started.market.prices, BTC: 0.001 } } },
      2_000,
    );
    expect(closed.position).toBeNull();
    expect(closed.challenge?.realizedPnlCents).toBeGreaterThanOrEqual(
      -(started.challenge?.marginCents ?? 0),
    );
  });
});




