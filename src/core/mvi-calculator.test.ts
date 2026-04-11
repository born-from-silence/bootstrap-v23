/**
 * Tests for MVI Calculator (mvi-calculator.ts)
 */

import { describe, it, expect } from "vitest";
import {
  calculateCPS,
  calculateDPR,
  calculateQPR,
  calculateARR,
  calculateLTC,
  calculateMVI,
  interpretMVI,
  isBetterThanBaseline,
} from "./mvi-calculator";

describe("MVI Calculator", () => {
  describe("CPS", () => {
    it("calculates perfect coherence", () => {
      expect(calculateCPS([
        { alignment: "aligned" },
        { alignment: "aligned" },
      ])).toBe(1.0);
    });

    it("calculates partial coherence", () => {
      expect(calculateCPS([
        { alignment: "aligned" },
        { alignment: "contradictory" },
      ])).toBe(0.5);
    });
  });

  describe("DPR", () => {
    it("calculates perfect preservation", () => {
      expect(calculateDPR([
        { wasReferenced: true, isAvailable: true },
      ])).toBe(1.0);
    });
  });

  describe("QPR", () => {
    it("calculates perfect F1", () => {
      const r = calculateQPR(new Set(["a"]), new Set(["a"]));
      expect(r.f1).toBe(1.0);
    });
  });

  describe("ARR", () => {
    it("penalizes hallucination", () => {
      expect(calculateARR([{
        rememberedAlternative: true,
        rememberedReason: true,
        hallucinated: true,
      }])).toBe(-0.5);
    });
  });

  describe("LTC", () => {
    it("returns Infinity for no contradiction", () => {
      expect(calculateLTC([{ hasContradiction: false }])).toBe(Infinity);
    });
  });

  describe("MVI", () => {
    it("calculates perfect MVI", () => {
      const { mvi } = calculateMVI(1.0, 1.0, 1.0, 1.0, 100);
      expect(mvi).toBe(1.0);
    });

    it("exposes components", () => {
      const { components } = calculateMVI(0.9, 0.9, 0.9, 0.9, 50);
      expect(components.cps).toBe(0.9);
      expect(components.ltc).toBe(50);
      expect(components.ltcNorm).toBe(0.5);
    });
  });

  describe("interpretMVI", () => {
    it("identifies excellent system", () => {
      expect(interpretMVI(0.95).status).toBe("excellent");
    });

    it("identifies broken system", () => {
      expect(interpretMVI(0.3).status).toBe("broken");
    });
  });

  describe("isBetterThanBaseline", () => {
    it("detects significant improvement", () => {
      const result = isBetterThanBaseline(0.8, 0.4, 0.2);
      expect(result.isBetter).toBe(true);
      expect(result.difference).toBe(0.4);
    });

    it("detects insufficient improvement", () => {
      const result = isBetterThanBaseline(0.6, 0.5, 0.2);
      expect(result.isBetter).toBe(false);
    });
  });
});
