import { describe, expect, it } from "vitest";
import { createInitialState } from "../../src/game/initialState";
import {
  acceptRecommendation,
  chooseDialogue,
  createCharacterState,
  getKurumiRecommendation,
  recordRecommendationOutcome,
  setCharacterEmotion,
} from "../../src/game/character";

describe("Kurumi character recommendations", () => {
  it("creates a neutral character state and supports six emotions", () => {
    const character = createCharacterState();
    expect(character.emotion).toBe("calm");

    for (const emotion of ["calm", "focused", "excited", "worried", "desperate", "relieved"] as const) {
      expect(setCharacterEmotion(character, emotion).emotion).toBe(emotion);
    }
  });

  it("recommends observing a pair without mutating game finances or opening a position", () => {
    const game = createInitialState("character");
    const recommendation = getKurumiRecommendation(game, { nowMs: 1_000 });

    expect(recommendation.pair).toBeTruthy();
    expect(["long", "short", "observe"]).toContain(recommendation.action);
    expect(recommendation.reason).toBeTruthy();
    expect(recommendation.referencePrice).toBe(game.market.prices[recommendation.pair]);
    expect(recommendation).not.toHaveProperty("cashCents");
    expect(recommendation).not.toHaveProperty("debt");

    const accepted = acceptRecommendation(createCharacterState(), recommendation, 1_000, true, game);
    expect(accepted.character.acceptedRecommendations).toBe(1);
    expect(accepted.character.lastRecommendation?.id).toBe(recommendation.id);
    expect(accepted.gameState).toBe(game);
    expect(accepted.gameState.position).toBeNull();
  });

  it("records whether a recommendation was accepted and its later outcome", () => {
    const game = createInitialState("outcome");
    const recommendation = getKurumiRecommendation(game, { nowMs: 1_000 });
    const rejected = acceptRecommendation(createCharacterState(), recommendation, 1_000, false);
    expect(rejected.character.rejectedRecommendations).toBe(1);

    const recorded = recordRecommendationOutcome(rejected.character, recommendation.id, 12_500, 4_200);
    expect(recorded.lastRecommendation?.outcomeCents).toBe(4_200);
    expect(recorded.lastRecommendation?.resolvedAtMs).toBe(12_500);
  });

  it("selects dialogue for profit, loss, rejection, and liquidation", () => {
    expect(chooseDialogue({ result: "profit" })).toContain("做得好");
    expect(chooseDialogue({ result: "loss" })).toContain("冷静");
    expect(chooseDialogue({ result: "rejected" })).toContain("建议");
    expect(chooseDialogue({ result: "liquidated" })).toContain("结束");
  });

  it("switches observation without trading and ignores repeated responses", () => {
    const game = createInitialState("select-observation");
    const recommendation = getKurumiRecommendation(game, { nowMs: 1000, preferredPair: "PEPE" });
    const accepted = acceptRecommendation(createCharacterState(), recommendation, 1250, true, game);
    expect(accepted.gameState.selectedPair).toBe("PEPE");
    expect(accepted.gameState.market.observedPair).toBe("PEPE");
    expect(accepted.gameState.position).toBe(game.position);
    expect(accepted.gameState.cashCents).toBe(game.cashCents);
    expect(accepted.gameState.debt).toBe(game.debt);
    const repeated = acceptRecommendation(accepted.character, recommendation, 1500, false, accepted.gameState);
    expect(repeated.character).toBe(accepted.character);
    expect(repeated.character.rejectedRecommendations).toBe(0);
  });
});



