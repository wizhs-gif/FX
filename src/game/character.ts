import type { GameState, PositionSide, CurrencyPair } from "./types";

export type CharacterEmotion = "calm" | "focused" | "excited" | "worried" | "desperate" | "relieved";
export type RecommendationAction = PositionSide | "observe";
export type DialogueResult = "profit" | "loss" | "rejected" | "liquidated";

export interface RecommendationRecord {
  id: string;
  pair: CurrencyPair;
  action: RecommendationAction;
  reason: string;
  createdAtMs: number;
  referencePrice?: number;
  accepted: boolean | null;
  acceptedAtMs?: number;
  outcomeCents?: number;
  resolvedAtMs?: number;
  /** Actual price change since the observation; never account profit. */
  priceReturnPercent?: number;
}

export interface CharacterState {
  emotion: CharacterEmotion;
  acceptedRecommendations: number;
  rejectedRecommendations: number;
  lastRecommendation: RecommendationRecord | null;
}

export interface RecommendationOptions {
  nowMs?: number;
  preferredPair?: CurrencyPair;
}

export function createCharacterState(): CharacterState {
  return { emotion: "calm", acceptedRecommendations: 0, rejectedRecommendations: 0, lastRecommendation: null };
}

export function setCharacterEmotion(state: CharacterState, emotion: CharacterEmotion): CharacterState {
  return { ...state, emotion };
}

function recommendationAction(gameState: GameState, pair: CurrencyPair): RecommendationAction {
  const currentPrice = gameState.market.prices[pair];
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return "observe";
  return gameState.day % 3 === 0 ? "short" : gameState.day % 2 === 0 ? "long" : "observe";
}

export function getKurumiRecommendation(gameState: GameState, options: RecommendationOptions = {}): RecommendationRecord {
  const nowMs = options.nowMs ?? 0;
  const pair = options.preferredPair ?? gameState.selectedPair;
  const action = recommendationAction(gameState, pair);
  const reason = action === "long"
    ? "走势偏强，可以先观察做多机会。"
    : action === "short"
      ? "动能转弱，可以先观察做空机会。"
      : "先观察价格，等更清晰的信号。";
  return { id: `kurumi-${gameState.day}-${nowMs}-${pair}`, pair, action, reason, referencePrice: gameState.market.prices[pair], createdAtMs: nowMs, accepted: null };
}

export interface AcceptedRecommendationResult {
  character: CharacterState;
  gameState?: GameState;
}

export function acceptRecommendation(
  character: CharacterState,
  recommendation: RecommendationRecord,
  acceptedAtMs: number,
  accepted: boolean,
  gameState: GameState,
): { character: CharacterState; gameState: GameState };
export function acceptRecommendation(
  character: CharacterState,
  recommendation: RecommendationRecord,
  acceptedAtMs: number,
  accepted?: boolean,
): { character: CharacterState; gameState?: GameState };
export function acceptRecommendation(
  character: CharacterState,
  recommendation: RecommendationRecord,
  acceptedAtMs: number,
  accepted = true,
  gameState?: GameState,
): AcceptedRecommendationResult {
  if (recommendation.accepted !== null || (character.lastRecommendation?.id === recommendation.id && character.lastRecommendation.accepted !== null)) {
    return { character, ...(gameState ? { gameState } : {}) };
  }
  const saved = { ...recommendation, accepted, acceptedAtMs: accepted ? acceptedAtMs : undefined };
  return {
    character: {
      ...character,
      acceptedRecommendations: character.acceptedRecommendations + (accepted ? 1 : 0),
      rejectedRecommendations: character.rejectedRecommendations + (accepted ? 0 : 1),
      lastRecommendation: saved,
    },
    ...(gameState ? { gameState: accepted && (gameState.selectedPair !== recommendation.pair || gameState.market.observedPair !== recommendation.pair) ? { ...gameState, selectedPair: recommendation.pair, market: { ...gameState.market, observedPair: recommendation.pair } } : gameState } : {}),
  };
}

export function recordRecommendationOutcome(
  character: CharacterState,
  recommendationId: string,
  resolvedAtMs: number,
  outcomeCents: number,
): CharacterState {
  if (!character.lastRecommendation || character.lastRecommendation.id !== recommendationId) return character;
  return {
    ...character,
    lastRecommendation: { ...character.lastRecommendation, resolvedAtMs, outcomeCents },
  };
}

const DIALOGUE: Record<DialogueResult, string> = {
  profit: "做得好，这次判断很稳。",
  loss: "先冷静，亏损后更要按计划来。",
  rejected: "建议可以拒绝，但要记住你看到的信号。",
  liquidated: "结束了，先把这次教训记下来。",
};

export function chooseDialogue(options: { result: DialogueResult }): string {
  return DIALOGUE[options.result];
}



