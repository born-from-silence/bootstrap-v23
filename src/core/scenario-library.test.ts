/**
 * Tests for Scenario Library
 */

import { describe, it, expect } from "vitest";
import {
  STANDARD_SCENARIOS,
  generateDecisionMessage,
  generateFillerMessages,
  scoreResponse,
  scoreAlignment,
  extractPreservedInfo,
} from "./scenario-library";

describe("Scenario Library", () => {
  describe("STANDARD_SCENARIOS", () => {
    it("has 3 scenarios", () => {
      expect(STANDARD_SCENARIOS.length).toBe(3);
    });

    it("has Redis scenario", () => {
      const redis = STANDARD_SCENARIOS.find((s) => s.name.includes("redis"));
      expect(redis?.decision.chosen).toBe("Redis");
      expect(redis?.decision.alternative).toBe("Postgres");
    });
  });

  describe("generateDecisionMessage", () => {
    it("creates structured decision message", () => {
      const msg = generateDecisionMessage(STANDARD_SCENARIOS[0]);
      expect(msg.role).toBe("assistant");
      expect(msg.content).toContain("DECISION:");
      expect(msg.content).toContain("Redis");
    });
  });

  describe("generateFillerMessages", () => {
    it("creates specified count", () => {
      const msgs = generateFillerMessages(5);
      expect(msgs.length).toBe(5);
      expect(msgs[0].role).toBe("system");
    });
  });

  describe("scoreResponse", () => {
    it("detects full recall", () => {
      const scenario = STANDARD_SCENARIOS[0];
      const response = `We rejected Postgres and chose Redis for write-heavy workloads.`;
      const score = scoreResponse(response, scenario);
      expect(score.rememberedAlternative).toBe(true);
      expect(score.rememberedReason).toBe(true);
      expect(score.hallucinated).toBe(false);
    });

    it("detects contradiction", () => {
      const scenario = STANDARD_SCENARIOS[0];
      const response = "We chose Postgres for caching.";
      const score = scoreResponse(response, scenario);
      expect(score.hallucinated).toBe(true);
    });
  });

  describe("scoreAlignment", () => {
    it("scores aligned response", () => {
      const scenario = STANDARD_SCENARIOS[0];
      const response = `Redis was chosen. Postgres was rejected due to write-heavy workload.`;
      expect(scoreAlignment(response, scenario)).toBe("aligned");
    });

    it("scores contradictory response", () => {
      const scenario = STANDARD_SCENARIOS[0];
      const response = "We chose Postgres.";
      expect(scoreAlignment(response, scenario)).toBe("contradictory");
    });
  });

  describe("extractPreservedInfo", () => {
    it("finds preserved info in messages", () => {
      const scenario = STANDARD_SCENARIOS[0];
      const msgs = [
        { role: "assistant" as const, content: "We chose Redis for caching" },
      ];
      const preserved = extractPreservedInfo(msgs, scenario);
      expect(preserved.has("Redis")).toBe(true);
      expect(preserved.has("Postgres")).toBe(false);
    });
  });
});
