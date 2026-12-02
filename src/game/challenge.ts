import {
  CHALLENGE_DURATION_MS,
  CHALLENGE_LEVERAGE,
  CHALLENGE_MAX_MARGIN_CENTS,
  CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP,
  CHALLENGE_MAX_SHOCK_RELATIVE_MOVE,
  CHALLENGE_MIN_CASH_CENTS,
  CHALLENGE_UPDATE_INTERVAL_MS,
  CHALLENGE_WARNING_MS,
  LIQUIDATION_EQUITY_RATIO,
} from "./config";
import { getUnrealizedPnlCents, shouldLiquidate } from "./trading";
import type { Cents, ChallengeState, GameState, PositionSide } from "./types";
export type { ChallengeState } from "./types";
export { CHALLENGE_DURATION_MS, CHALLENGE_LEVERAGE, CHALLENGE_MAX_MARGIN_CENTS, CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP, CHALLENGE_MAX_SHOCK_RELATIVE_MOVE, CHALLENGE_MIN_CASH_CENTS, CHALLENGE_UPDATE_INTERVAL_MS, CHALLENGE_WARNING_MS } from "./config";

export interface ChallengeMarketProfile {
  updateIntervalMs: number;
  maxRelativeMovePerStep: number;
  maxShockRelativeMove: number;
  warningMs: number;
}

export interface ChallengeRiskSpace {
  remainingMs: number;
  warning: boolean;
  currentPrice: number;
  liquidationPrice: number;
  distanceToLiquidation: number;
  relativeDistanceToLiquidation: number;
}

export type ChallengeStatus = "active" | "completed";
export type ChallengeCloseReason = NonNullable<ChallengeState["closeReason"]>;

/** Challenges waive opening and closing fees so the maximum loss is the posted margin. */
export const CHALLENGE_FEE_EXEMPT = true;
const SHOCK_DELAY_MS = 6_000;

export interface StartChallengeInput {
  side: PositionSide;
  startedAtMs?: number;
}

function getChallengeState(state: GameState): ChallengeState | null {
  return state.challenge ?? null;
}

function getCurrentPrice(state: GameState, pair: GameState["selectedPair"]): number {
  const price = state.market.prices[pair];
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`invalid market price for ${pair}`);
  }
  return price;
}

function normalizeStartInput(
  input: PositionSide | StartChallengeInput,
  startedAtMs: number,
): StartChallengeInput {
  return typeof input === "string"
    ? { side: input, startedAtMs }
    : { ...input, startedAtMs: input.startedAtMs ?? startedAtMs };
}

function challengeRandom(state: GameState, step: number): number {
  const challenge = state.challenge;
  const seed = `${state.seed}:${state.day}:${challenge?.pair ?? state.selectedPair}:${challenge?.startedAtMs ?? 0}:${step}`;
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

export function getChallengeMarginCents(availableCashCents: Cents): Cents {
  if (!Number.isFinite(availableCashCents) || availableCashCents < 0) {
    throw new Error("available cash must be non-negative");
  }
  return Math.min(CHALLENGE_MAX_MARGIN_CENTS, Math.floor(availableCashCents * 0.01));
}

export function canStartChallenge(state: GameState): boolean {
  const previous = getChallengeState(state);
  return (
    state.phase === "trading" &&
    state.position === null &&
    state.cashCents >= CHALLENGE_MIN_CASH_CENTS &&
    getChallengeMarginCents(state.cashCents) > 0 &&
    previous?.status !== "active" &&
    previous?.day !== state.day
  );
}

export function startChallenge(
  state: GameState,
  input: PositionSide | StartChallengeInput,
  startedAtMs = 0,
): GameState {
  const normalized = normalizeStartInput(input, startedAtMs);
  if (!canStartChallenge(state)) {
    throw new Error("challenge requires an empty position, at least ¥1,000 available cash, and one attempt per day");
  }

  const pair = state.selectedPair;
  const entryPrice = getCurrentPrice(state, pair);
  const marginCents = getChallengeMarginCents(state.cashCents);
  const quantity = (marginCents * CHALLENGE_LEVERAGE) / (entryPrice * 100);
  const challenge: ChallengeState = {
    status: "active",
    day: state.day,
    pair,
    side: normalized.side,
    marginCents,
    entryPrice,
    startedAtMs: normalized.startedAtMs ?? startedAtMs,
    endsAtMs: (normalized.startedAtMs ?? startedAtMs) + CHALLENGE_DURATION_MS,
    elapsedMs: 0,
    lastMarketAtMs: normalized.startedAtMs ?? startedAtMs,
    nextShockAtMs: (normalized.startedAtMs ?? startedAtMs) + SHOCK_DELAY_MS,
    warningStartedAtMs: (normalized.startedAtMs ?? startedAtMs) + SHOCK_DELAY_MS - CHALLENGE_WARNING_MS,
  };
  challenge.shockDirection = challengeRandom({ ...state, challenge }, 0) < 0.5 ? "long" : "short";

  return {
    ...state,
    cashCents: state.cashCents - marginCents,
    position: {
      pair,
      side: normalized.side,
      entryPrice,
      quantity,
      leverage: CHALLENGE_LEVERAGE,
      marginCents,
      unrealizedPnlCents: 0,
    },
    challenge,
  };
}

export function closeChallenge(
  state: GameState,
  closedAtMs = (state.challenge?.startedAtMs ?? 0) + (state.challenge?.elapsedMs ?? 0),
  reason: ChallengeCloseReason = "manual",
): GameState {
  const challenge = getChallengeState(state);
  const position = state.position;
  if (challenge?.status !== "active" || position === null) {
    throw new Error("cannot close an inactive challenge");
  }

  const currentPrice = getCurrentPrice(state, challenge.pair);
  const rawPnlCents = getUnrealizedPnlCents(position, currentPrice);
  const realizedPnlCents = Math.max(-challenge.marginCents, rawPnlCents);
  const updatedChallenge: ChallengeState = {
    ...challenge,
    status: "completed",
    realizedPnlCents,
    closedAtMs,
    closeReason: reason,
    elapsedMs: Math.max(challenge.elapsedMs ?? 0, Math.min(CHALLENGE_DURATION_MS, closedAtMs - challenge.startedAtMs)),
    nextShockAtMs: undefined,
    warningStartedAtMs: undefined,
  };

  return {
    ...state,
    cashCents: state.cashCents + challenge.marginCents + realizedPnlCents,
    position: null,
    dailyNetCents: state.dailyNetCents + realizedPnlCents,
    challenge: updatedChallenge,
  };
}

export function tickChallenge(state: GameState, nowMs: number): GameState {
  const challenge = getChallengeState(state);
  if (challenge?.status !== "active") {
    return state;
  }

  const position = state.position;
  if (position === null) {
    throw new Error("active challenge is missing its position");
  }

  const currentPrice = getCurrentPrice(state, challenge.pair);
  const updatedPosition = {
    ...position,
    unrealizedPnlCents: getUnrealizedPnlCents(position, currentPrice),
  };
  const marked = {
    ...state,
    position: updatedPosition,
    challenge: {
      ...challenge,
      elapsedMs: Math.max(challenge.elapsedMs ?? 0, Math.min(CHALLENGE_DURATION_MS, nowMs - challenge.startedAtMs)),
    },
  };
  if (shouldLiquidate(updatedPosition, currentPrice)) {
    return closeChallenge(marked, nowMs, "liquidation");
  }
  return nowMs >= challenge.endsAtMs
    ? closeChallenge(marked, challenge.endsAtMs, "timeout")
    : marked;
}

/** Advance only the challenge pair; elapsed time survives small render-frame deltas. */
export function advanceChallenge(state: GameState, dtMs: number): GameState {
  const challenge = getChallengeState(state);
  if (challenge?.status !== "active" || !Number.isFinite(dtMs) || dtMs <= 0) return state;

  const elapsedMs = challenge.elapsedMs ?? 0;
  const targetMs = Math.min(challenge.endsAtMs, challenge.startedAtMs + elapsedMs + dtMs);
  let next = tickChallenge(state, challenge.startedAtMs + elapsedMs);
  let marketAtMs = challenge.lastMarketAtMs ?? challenge.startedAtMs;
  while (next.challenge?.status === "active" && marketAtMs + CHALLENGE_UPDATE_INTERVAL_MS <= targetMs) {
    marketAtMs += CHALLENGE_UPDATE_INTERVAL_MS;
    const current = next.challenge;
    const step = Math.round((marketAtMs - current.startedAtMs) / CHALLENGE_UPDATE_INTERVAL_MS);
    const shock = current.nextShockAtMs !== undefined && marketAtMs >= current.nextShockAtMs;
    const random = challengeRandom(next, step);
    const relativeMove = shock
      ? (current.shockDirection === "long" ? 1 : -1) * CHALLENGE_MAX_SHOCK_RELATIVE_MOVE * (0.75 + random * 0.25)
      : (random * 2 - 1) * CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP;
    next = tickChallenge({
      ...next,
      challenge: {
        ...current,
        lastMarketAtMs: marketAtMs,
        ...(shock ? { nextShockAtMs: undefined, warningStartedAtMs: undefined } : {}),
      },
      market: {
        ...next.market,
        prices: { ...next.market.prices, [current.pair]: stepChallengePrice(getCurrentPrice(next, current.pair), relativeMove, shock) },
      },
    }, marketAtMs);
  }
  return next.challenge?.status === "active" ? tickChallenge(next, targetMs) : next;
}

export function getChallengeMarketProfile(): ChallengeMarketProfile {
  return {
    updateIntervalMs: CHALLENGE_UPDATE_INTERVAL_MS,
    maxRelativeMovePerStep: CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP,
    maxShockRelativeMove: CHALLENGE_MAX_SHOCK_RELATIVE_MOVE,
    warningMs: CHALLENGE_WARNING_MS,
  };
}

export function stepChallengePrice(
  price: number,
  normalizedMove: number,
  shock = false,
): number {
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error("challenge price must be positive");
  }
  if (!Number.isFinite(normalizedMove)) {
    throw new Error("challenge market move must be finite");
  }
  const limit = shock
    ? CHALLENGE_MAX_SHOCK_RELATIVE_MOVE
    : CHALLENGE_MAX_RELATIVE_MOVE_PER_STEP;
  const boundedMove = Math.max(-limit, Math.min(limit, normalizedMove));
  return Math.max(Number.MIN_VALUE, price * (1 + boundedMove));
}

export function stepChallengeMarket(
  state: GameState,
  normalizedMove: number,
  shock = false,
): GameState {
  const challenge = getChallengeState(state);
  if (challenge?.status !== "active") {
    return state;
  }
  const pair = challenge.pair;
  const price = getCurrentPrice(state, pair);
  const nextPrice = stepChallengePrice(price, normalizedMove, shock);
  return tickChallenge(
    {
      ...state,
      market: {
        ...state.market,
        prices: { ...state.market.prices, [pair]: nextPrice },
      },
    },
    challenge.startedAtMs + (challenge.elapsedMs ?? 0),
  );
}

export function getChallengeRiskSpace(
  state: GameState,
  nowMs: number,
): ChallengeRiskSpace {
  const challenge = getChallengeState(state);
  const position = state.position;
  if (challenge?.status !== "active" || position === null) {
    throw new Error("risk space requires an active challenge");
  }

  const currentPrice = getCurrentPrice(state, challenge.pair);
  const priceMove = (1 - LIQUIDATION_EQUITY_RATIO) / CHALLENGE_LEVERAGE;
  const liquidationPrice = position.side === "long"
    ? position.entryPrice * (1 - priceMove)
    : position.entryPrice * (1 + priceMove);
  const distanceToLiquidation = Math.abs(currentPrice - liquidationPrice);
  return {
    remainingMs: Math.max(0, challenge.endsAtMs - nowMs),
    warning: challenge.endsAtMs - nowMs <= CHALLENGE_WARNING_MS || (
      challenge.warningStartedAtMs !== undefined && challenge.nextShockAtMs !== undefined &&
      nowMs >= challenge.warningStartedAtMs && nowMs < challenge.nextShockAtMs
    ),
    currentPrice,
    liquidationPrice,
    distanceToLiquidation,
    relativeDistanceToLiquidation: distanceToLiquidation / currentPrice,
  };
}

export const getChallengeRisk = getChallengeRiskSpace;
export const challengeMarketProfile = getChallengeMarketProfile;



