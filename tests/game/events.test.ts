import { describe, expect, it } from "vitest";
import {
  EVENT_DEFINITIONS,
  MAX_CALM_PERIOD_MS,
  drawEvent,
  eventIntervalMsForDay,
  getAvailableEvents,
  isPriceImpactEvent,
  extremeEventProbabilityForDay,
} from "../../src/game/events";
import type { CurrencyPair } from "../../src/game/types";

const allPairs: CurrencyPair[] = ["BTC", "ETH", "SOL", "DOGE", "SHIB", "PEPE"];

describe("event definitions", () => {
  it("contains exactly E01-E18 with complete market-only definitions", () => {
    expect(EVENT_DEFINITIONS).toHaveLength(18);
    expect(EVENT_DEFINITIONS.map((event) => event.id)).toEqual(
      Array.from({ length: 18 }, (_, index) => `E${String(index + 1).padStart(2, "0")}`),
    );

    for (const event of EVENT_DEFINITIONS) {
      expect(event.title).toBeTruthy();
      expect(event.message).toBeTruthy();
      expect(event.soundKey).toBeTruthy();
      expect(event.weight).toBeGreaterThan(0);
      expect(event.durationMs).toBeGreaterThan(0);
      expect(event.cooldownMs).toBeGreaterThanOrEqual(event.durationMs);
      expect(event.minDay).toBeGreaterThanOrEqual(1);
      if (event.targetPair !== "all") expect(allPairs).toContain(event.targetPair);
      expect(event.effect.type).toBeTruthy();
      expect(event).not.toHaveProperty("cashCents");
      expect(event).not.toHaveProperty("debt");
    }

    expect(EVENT_DEFINITIONS.filter((event) => event.extreme).map((event) => event.id)).toEqual([
      "E07",
      "E11",
      "E15",
    ]);
    expect(EVENT_DEFINITIONS.find((event) => event.id === "E18")?.priceImpact).toBe(false);
  });
});

describe("event scheduling", () => {
  it("increases event frequency with day number and guarantees a day-one calm cap", () => {
    expect(eventIntervalMsForDay(1)).toBeLessThanOrEqual(MAX_CALM_PERIOD_MS);
    expect(eventIntervalMsForDay(5)).toBeLessThan(eventIntervalMsForDay(1));
    expect(MAX_CALM_PERIOD_MS).toBeLessThanOrEqual(35_000);
  });

  it("filters by day, cooldown, active events, and challenge-use state", () => {
    const available = getAvailableEvents({
      day: 1,
      nowMs: 20_000,
      cooldowns: { E01: 25_000 },
      activeEventIds: ["E02"],
      challengeUsedToday: true,
    });

    expect(available.some((event) => event.id === "E01")).toBe(false);
    expect(available.some((event) => event.id === "E02")).toBe(false);
    expect(available.some((event) => event.id === "E18")).toBe(false);
  });

  it("forces a price-impact event after the longest calm period", () => {
    const event = drawEvent({
      day: 1,
      nowMs: MAX_CALM_PERIOD_MS,
      lastPriceImpactEventAtMs: 0,
      random: () => 0.9999,
    });

    expect(event).not.toBeNull();
    expect(isPriceImpactEvent(event!)).toBe(true);
  });

  it("does not count recommendations, discounts, or challenge invitations as price-impact events", () => {
    for (const id of ["E16", "E17", "E18"] as const) {
      const event = EVENT_DEFINITIONS.find((candidate) => candidate.id === id)!;
      expect(isPriceImpactEvent(event)).toBe(false);
    }
  });

  it("only draws extremes through the explicit probability gate", () => {
    expect(extremeEventProbabilityForDay(8)).toBeGreaterThan(extremeEventProbabilityForDay(2));
    let calls = 0;
    const ordinary = drawEvent({ day: 10, nowMs: 1000, random: () => ++calls === 1 ? 0.99 : 0.99999 });
    expect(ordinary?.extreme).toBe(false);
    const extreme = drawEvent({ day: 10, nowMs: 1000, random: () => 0 });
    expect(extreme?.extreme).toBe(true);
  });
});

