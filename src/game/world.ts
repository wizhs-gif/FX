import { acceptRecommendation, createCharacterState, getKurumiRecommendation, type CharacterState } from "./character";
import { MARKET_PAIRS } from "./config";
import { EVENT_DEFINITIONS, MAX_CALM_PERIOD_MS, applyEventToScheduler, createEventSchedulerState, scheduleEvent, type EventDefinition, type EventSchedulerState } from "./events";
import type { GameState, Seed } from "./types";

export const WORLD_WARNING_MS = 2_000;
const RECOMMENDATION_REVIEW_MS = 8_000;
export interface WorldFeedEntry {
  id: string;
  eventId?: EventDefinition['id'];
  title: string;
  message: string;
  atMs: number;
  kind: "warning" | "start" | "end" | "recommendation";
}
export interface ActiveWorldEvent {
  definition: EventDefinition;
  startedAtMs: number;
  endsAtMs: number;
}
export interface WorldState {
  character: CharacterState;
  feed: WorldFeedEntry[];
  scheduler: EventSchedulerState;
  active: ActiveWorldEvent[];
  pending: { definition: EventDefinition; startsAtMs: number } | null;
  lastRecommendationAtMs: number;
  randomIndex: number;
  message: string;
  /** Saves pre-warning prices so quote pauses freeze at their start. */
  frozenPrices: Partial<GameState["market"]["prices"]>;
}

export function createWorldState(): WorldState {
  return { character: createCharacterState(), feed: [], scheduler: createEventSchedulerState(), active: [], pending: null, lastRecommendationAtMs: 0, randomIndex: 0, message: "先稳住节奏，市场会给出答案。", frozenPrices: {} };
}

export function recommendationIntervalMsForDay(day: number): number {
  return Math.max(12_000, 16_000 - (Math.max(1, day) - 1) * 500);
}

function seededRandom(seed: Seed, index: number): number {
  let value = 2166136261;
  for (const character of `${seed}:world:${index}`) value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

function addFeed(world: WorldState, entry: Omit<WorldFeedEntry, "id">): void {
  world.feed = [...world.feed, { ...entry, id: `${entry.kind}-${entry.atMs}-${entry.title}` }].slice(-40);
}

function startEvent(world: WorldState, definition: EventDefinition, nowMs: number, state: GameState): void {
  world.active.push({ definition, startedAtMs: nowMs, endsAtMs: nowMs + definition.durationMs });
  world.scheduler = applyEventToScheduler(world.scheduler, definition, nowMs);
  if (definition.effect.type === "pause") world.frozenPrices = { ...state.market.prices };
  addFeed(world, { kind: "start", eventId: definition.id, title: definition.title, message: definition.message, atMs: nowMs });
  world.message = definition.message;
}

/** Called after the reducer advances its simulation clock, before the market tick. */
export function stepWorld(state: GameState): GameState {
  if (state.phase !== "trading") return state;
  const nowMs = state.simulationTimeMs ?? 0;
  const previous = state.world ?? createWorldState();
  const world: WorldState = { ...previous, active: [...previous.active], scheduler: { ...previous.scheduler }, character: { ...previous.character } };

  for (const event of world.active) if (event.endsAtMs <= nowMs) {
    addFeed(world, { kind: "end", eventId: event.definition.id, title: event.definition.title, message: `${event.definition.title}已结束${event.definition.priceImpact ? "，报价恢复常态" : ""}。`, atMs: nowMs });
  }
  world.active = world.active.filter((event) => event.endsAtMs > nowMs);
  world.scheduler.activeEventIds = world.active.map((event) => event.definition.id);
  if (world.pending && world.pending.startsAtMs <= nowMs) {
    startEvent(world, world.pending.definition, nowMs, state);
    world.pending = null;
  }
  // Pending warning reserves the scheduler slot; the following market tick is unaffected until start.
  if (!world.pending) {
    const schedulerOptions = {
      ...world.scheduler, day: state.day, nowMs,
      challengeUsedToday: state.challenge?.day === state.day,
      random: () => seededRandom(state.seed, world.randomIndex++),
    };
    let event = scheduleEvent(schedulerOptions);
    // Never let the mandatory extreme warning extend a calm window beyond its cap.
    if (event?.extreme && nowMs - (world.scheduler.lastPriceImpactEventAtMs ?? 0) > MAX_CALM_PERIOD_MS - WORLD_WARNING_MS) {
      event = scheduleEvent({ ...schedulerOptions, activeEventIds: [...world.scheduler.activeEventIds, ...EVENT_DEFINITIONS.filter((definition) => definition.extreme).map((definition) => definition.id)] });
    }
    if (event) {
      if (event.extreme) {
        world.pending = { definition: event, startsAtMs: nowMs + WORLD_WARNING_MS };
        world.scheduler = { ...world.scheduler, lastEventAtMs: nowMs };
        addFeed(world, { kind: "warning", eventId: event.id, title: event.title, message: `风险预警：${event.title}将在 2 秒后影响报价。`, atMs: nowMs });
        world.message = `先检查仓位：${event.title}即将发生。`;
      } else startEvent(world, event, nowMs, state);
    }
  }

  const recommendation = world.character.lastRecommendation;
  if (recommendation && recommendation.resolvedAtMs === undefined && nowMs - recommendation.createdAtMs >= RECOMMENDATION_REVIEW_MS) {
    const reference = recommendation.referencePrice;
    const price = state.market.prices[recommendation.pair];
    const priceReturnPercent = reference && Number.isFinite(price) ? (price / reference - 1) * 100 : 0;
    world.character.lastRecommendation = { ...recommendation, resolvedAtMs: nowMs, priceReturnPercent };
    world.message = `${recommendation.pair}观察回看：价格较建议时${priceReturnPercent >= 0 ? "上涨" : "下跌"}${Math.abs(priceReturnPercent).toFixed(2)}%。`;
  }
  if (nowMs - world.lastRecommendationAtMs >= recommendationIntervalMsForDay(state.day)) {
    const pair = MARKET_PAIRS[Math.floor(seededRandom(state.seed, world.randomIndex++) * MARKET_PAIRS.length)].pair;
    const next = getKurumiRecommendation(state, { nowMs, preferredPair: pair });
    world.character.lastRecommendation = next;
    world.lastRecommendationAtMs = nowMs;
    addFeed(world, { kind: "recommendation", title: `久留美关注 ${pair}`, message: next.reason, atMs: nowMs });
    world.message = `${pair}：${next.reason}`;
  }
  const equity = (state.position?.marginCents ?? 0) + (state.position?.unrealizedPnlCents ?? 0);
  world.character.emotion = world.pending ? "worried" : state.position && equity < state.position.marginCents * 0.5 ? "desperate" : state.dailyNetCents < 0 ? "worried" : state.dailyNetCents > 0 ? "relieved" : world.active.some((event) => event.definition.extreme) ? "excited" : "focused";
  return { ...state, world };
}

/** Applies only price effects; account changes belong to mark-to-market and settlement. */
export function applyWorldPrices(state: GameState, prices: GameState["market"]["prices"]): GameState["market"]["prices"] {
  if (!state.world?.active.length) return prices;
  const result = { ...prices };
  for (const { pair } of MARKET_PAIRS) {
    if (state.challenge?.status === "active" && state.challenge.pair === pair) continue;
    for (const event of state.world.active) {
      const { definition } = event;
      if (!definition.priceImpact || (definition.targetPair !== "all" && definition.targetPair !== pair)) continue;
      const { effect } = definition;
      const steps = Math.max(1, definition.durationMs / 250);
      const random = seededRandom(`${state.seed}:${definition.id}:${pair}`, state.market.stepIndex) * 2 - 1;
      let relativeMove = 0;
      switch (effect.type) {
        case "rise": relativeMove = effect.magnitude / steps; break;
        case "fall": relativeMove = -effect.magnitude / steps; break;
        case "reversal": relativeMove = ((state.simulationTimeMs ?? 0) - event.startedAtMs < definition.durationMs / 2 ? -1 : 1) * effect.magnitude / steps; break;
        case "volatility": relativeMove = random * effect.magnitude * 0.0015; break;
        case "signal": relativeMove = (effect.direction === "long" ? 1 : -1) * effect.magnitude * 0.005 / steps; break;
        case "pause": result[pair] = state.world.frozenPrices[pair] ?? state.market.prices[pair]; continue;
        default: continue;
      }
      result[pair] = Math.max(Number.MIN_VALUE, result[pair] * (1 + relativeMove));
    }
    if (state.world.active.some((event) => event.definition.effect.type === "pause" && (event.definition.targetPair === "all" || event.definition.targetPair === pair))) result[pair] = state.world.frozenPrices[pair] ?? state.market.prices[pair];
  }
  return result;
}

/** Responding selects an observation only. It never submits a trade. */
export function respondToRecommendation(state: GameState, accepted: boolean): GameState {
  const world = state.world;
  const recommendation = world?.character.lastRecommendation;
  if (state.phase !== "trading" || !world || !recommendation || recommendation.accepted !== null) return state;
  const response = acceptRecommendation(world.character, recommendation, state.simulationTimeMs ?? 0, accepted, state);
  return { ...response.gameState, world: { ...world, character: response.character, message: accepted ? `一起观察 ${recommendation.pair}，下单仍由你决定。` : "建议可以拒绝，按你的计划来。" } };
}
