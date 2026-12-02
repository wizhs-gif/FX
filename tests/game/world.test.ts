import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import { applyWorldPrices, createWorldState, respondToRecommendation, stepWorld, recommendationIntervalMsForDay } from "../../src/game/world";
import type { GameState } from "../../src/game/types";
import { EVENT_DEFINITIONS } from "../../src/game/events";

function tick(state: GameState): GameState {
  return stepWorld({ ...state, simulationTimeMs: (state.simulationTimeMs ?? 0) + 250 });
}
function run(seed: string, day = 1, seconds = 180) {
  let state = { ...createInitialState(seed), day, world: createWorldState() };
  const starts: number[] = [];
  const warnings = new Map<string, number>();
  const seen = new Set<string>();
  for (let index = 0; index < seconds * 4; index++) {
    state = tick(state) as typeof state;
    for (const item of state.world.feed) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (item.kind === "warning") warnings.set(item.title, item.atMs);
      if (item.kind === "start" && state.world.active.some((event) => event.definition.title === item.title && event.definition.priceImpact)) starts.push(item.atMs);
    }
    state = { ...state, market: { ...state.market, prices: applyWorldPrices(state, state.market.prices) } };
  }
  return { state, starts, warnings };
}

describe("live world progression", () => {
  it("advances deterministic events and recommendations without writing finances", () => {
    const first = run("world-replay");
    expect(first).toEqual(run("world-replay"));
    expect(first.state.world.feed.some((item) => item.kind === "end")).toBe(true);
    expect(first.state.world.character.lastRecommendation).not.toBeNull();
    expect(first.state.market.prices).not.toEqual(createInitialState().market.prices);
    expect(first.state.cashCents).toBe(createInitialState().cashCents);
    expect(first.state.position).toBeNull();
    expect(first.state.debt).toEqual(createInitialState().debt);
    expect(first.state.dailyNetCents).toBe(0);
  });

  it("starts market effects within every 35 second calm window", () => {
    for (const day of [1, 4, 10]) for (const seed of ["calm-a", "calm-b", "calm-c", "calm-d"]) {
      const { starts } = run(seed, day, 240);
      expect(starts.length).toBeGreaterThan(4);
      expect(starts[0]).toBeLessThanOrEqual(35_000);
      for (let index = 1; index < starts.length; index++) expect(starts[index] - starts[index - 1]).toBeLessThanOrEqual(35_000);
      expect(240_000 - starts.at(-1)!).toBeLessThanOrEqual(35_000);
    }
  });

  it("increases event and recommendation frequency as days advance", () => {
    expect(run("frequency", 9).starts.length).toBeGreaterThan(run("frequency", 1).starts.length);
    expect(recommendationIntervalMsForDay(9)).toBeLessThan(recommendationIntervalMsForDay(1));
  });

  it("warns at least two seconds before extreme price effects", () => {
    let state: GameState = { ...createInitialState("extreme-progression"), day: 12, world: createWorldState() };
    const warnedAt = new Map<string, number>();
    let checked = 0;
    for (let index = 0; index < 2400; index++) {
      state = tick(state);
      for (const item of state.world!.feed) if (item.kind === "warning") warnedAt.set(item.title, item.atMs);
      for (const event of state.world!.active) if (event.definition.extreme) {
        expect(event.startedAtMs - warnedAt.get(event.definition.title)!).toBeGreaterThanOrEqual(2000);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("accepts once, selects the recommendation and resolves its reference price outcome without orders", () => {
    let state: GameState = { ...createInitialState("recommendation"), world: createWorldState() };
    for (let index = 0; index < 70; index++) state = tick(state);
    const recommendation = state.world!.character.lastRecommendation!;
    expect(recommendation.referencePrice).toBe(state.market.prices[recommendation.pair]);
    state = respondToRecommendation(state, true);
    expect(state.selectedPair).toBe(recommendation.pair);
    expect(state.market.observedPair).toBe(recommendation.pair);
    const repeated = respondToRecommendation(state, false);
    expect(repeated).toBe(state);
    expect(state.world!.character.acceptedRecommendations).toBe(1);
    state = { ...state, market: { ...state.market, prices: { ...state.market.prices, [recommendation.pair]: recommendation.referencePrice! * 1.01 } } };
    for (let index = 0; index < 32; index++) state = tick(state);
    expect(state.world!.character.lastRecommendation?.priceReturnPercent).toBeCloseTo(1);
    expect(state.cashCents).toBe(createInitialState().cashCents);
    expect(state.position).toBeNull();
  });

  it("leaves the active challenge pair untouched by every world event", () => {
    const state = { ...createInitialState("challenge-isolation"), simulationTimeMs: 250, world: createWorldState() };
    for (const pair of Object.keys(state.market.prices) as Array<GameState["selectedPair"]>) {
      for (const definition of EVENT_DEFINITIONS) {
        const challengeState: GameState = { ...state, world: { ...state.world, frozenPrices: { [pair]: 1 }, active: [{ definition, startedAtMs: 0, endsAtMs: 10_000 }] }, challenge: { status: "active", day: 8, pair, side: "long", marginCents: 1000, entryPrice: state.market.prices[pair], startedAtMs: 0, endsAtMs: 999999 } };
        expect(applyWorldPrices(challengeState, state.market.prices)[pair]).toBe(state.market.prices[pair]);
      }
    }
  });

  it("applies directional market changes, freezes paused quotes, and ends effects on expiry", () => {
    const initial = createInitialState("effects");
    const rise = EVENT_DEFINITIONS.find((definition) => definition.id === "E01")!;
    const pause = EVENT_DEFINITIONS.find((definition) => definition.id === "E13")!;
    let state: GameState = { ...initial, simulationTimeMs: 250, world: { ...createWorldState(), active: [{ definition: rise, startedAtMs: 0, endsAtMs: 1000 }] } };
    expect(applyWorldPrices(state, initial.market.prices).BTC).toBeGreaterThan(initial.market.prices.BTC);
    expect(applyWorldPrices(state, initial.market.prices).ETH).toBe(initial.market.prices.ETH);
    state = { ...state, world: { ...state.world!, frozenPrices: { ...initial.market.prices }, active: [{ definition: pause, startedAtMs: 0, endsAtMs: 1000 }] } };
    expect(applyWorldPrices(state, { ...initial.market.prices, BTC: 90000 }).BTC).toBe(initial.market.prices.BTC);
    state = stepWorld({ ...state, simulationTimeMs: 1000, world: { ...state.world!, scheduler: { ...state.world!.scheduler, lastEventAtMs: 250 } } });
    expect(state.world!.active).toHaveLength(0);
    expect(state.world!.feed.at(-1)?.kind).toBe("end");
    expect(applyWorldPrices(state, { ...initial.market.prices, BTC: 90000 }).BTC).toBe(90000);
  });
});
