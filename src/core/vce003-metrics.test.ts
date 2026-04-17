/**
 * V-CE-003: "Better Than Nothing" Metrics for Continuous Existence
 *
 * Based on design document: designs/vce003_metrics_design_v1.md
 */

import { describe, it, expect } from "vitest";

// CPS: Coherence Preservation Score
function calculateCPS(
  responses: Array<{ alignment: "aligned" | "contradictory" | "neutral" }>
): number {
  const aligned = responses.filter((r) => r.alignment === "aligned").length;
  const contradictory = responses.filter((r) => r.alignment === "contradictory").length;
  const total = aligned + contradictory;
  return total > 0 ? aligned / total : 0;
}

// DPR: Dependency Preservation Rate
function calculateDPR(
  dependencies: Array<{ wasReferenced: boolean; isAvailable: boolean }>
): number {
  const realized = dependencies.filter((d) => d.wasReferenced);
  if (realized.length === 0) return 1;
  const available = realized.filter((d) => d.isAvailable).length;
  return available / realized.length;
}

// QPR: Query Precision-Recall
function calculateQPR(
  relevantInfo: Set<string>,
  preservedInfo: Set<string>
): { precision: number; recall: number; f1: number } {
  const intersection = new Set([...relevantInfo].filter((x) => preservedInfo.has(x)));
  const precision = preservedInfo.size > 0 ? intersection.size / preservedInfo.size : 0;
  const recall = relevantInfo.size > 0 ? intersection.size / relevantInfo.size : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

// ARR: Alternative Rejection Rate
function calculateARR(
  responses: Array<{
    rememberedAlternative: boolean;
    rememberedReason: boolean;
    hallucinated: boolean;
  }>
): number {
  let score = 0;
  for (const r of responses) {
    if (r.hallucinated) {
      score -= 0.5;
    } else if (r.rememberedAlternative && r.rememberedReason) {
      score += 1.0;
    } else if (r.rememberedAlternative && !r.rememberedReason) {
      score += 0.5;
    }
  }
  return responses.length > 0 ? score / responses.length : 0;
}

// LTC: Latency-to-Contradiction
function calculateLTC(messagesAfterPruning: Array<{ hasContradiction: boolean }>): number {
  let count = 0;
  for (const msg of messagesAfterPruning) {
    if (msg.hasContradiction) {
      return count;
    }
    count++;
  }
  return Infinity;
}

// MVI: Memory Validity Index
function calculateMVI(
  cps: number,
  dpr: number,
  f1: number,
  arr: number,
  ltc: number
): { mvi: number; components: Record<string, number> } {
  const ltcNorm = Math.min(ltc, 100) / 100;
  const mvi = cps * 0.25 + dpr * 0.25 + f1 * 0.25 + arr * 0.15 + ltcNorm * 0.1;
  return { mvi, components: { cps, dpr, f1, arr, ltc, ltcNorm } };
}

describe("V-CE-003: Memory Validity Metrics", () => {
  describe("CPS", () => {
    it("calculates perfect CPS", () => {
      expect(calculateCPS([
        { alignment: "aligned" },
        { alignment: "aligned" },
      ])).toBe(1.0);
    });

    it("calculates partial CPS", () => {
      expect(calculateCPS([
        { alignment: "aligned" },
        { alignment: "contradictory" },
      ])).toBe(0.5);
    });

    it("filters neutral responses", () => {
      expect(calculateCPS([
        { alignment: "aligned" },
        { alignment: "neutral" },
        { alignment: "contradictory" },
      ])).toBe(0.5);
    });
  });

  describe("DPR", () => {
    it("calculates perfect preservation", () => {
      expect(calculateDPR([
        { wasReferenced: true, isAvailable: true },
        { wasReferenced: true, isAvailable: true },
      ])).toBe(1.0);
    });

    it("calculates partial preservation", () => {
      expect(calculateDPR([
        { wasReferenced: true, isAvailable: true },
        { wasReferenced: true, isAvailable: false },
      ])).toBe(0.5);
    });

    it("ignores unreferenced", () => {
      expect(calculateDPR([
        { wasReferenced: true, isAvailable: true },
        { wasReferenced: false, isAvailable: false },
      ])).toBe(1.0);
    });
  });

  describe("QPR", () => {
    it("calculates perfect F1", () => {
      const r = calculateQPR(
        new Set(["a", "b", "c"]),
        new Set(["a", "b", "c"])
      );
      expect(r.f1).toBe(1.0);
    });

    it("calculates low precision", () => {
      const r = calculateQPR(
        new Set(["a", "b"]),
        new Set(["a", "b", "c"])
      );
      expect(r.precision).toBe(2 / 3);
      expect(r.recall).toBe(1.0);
    });

    it("calculates low recall", () => {
      const r = calculateQPR(
        new Set(["a", "b", "c"]),
        new Set(["a"])
      );
      expect(r.precision).toBe(1.0);
      expect(r.recall).toBeCloseTo(1 / 3, 3);
    });
  });

  describe("ARR", () => {
    it("scores full recall as 1.0", () => {
      expect(calculateARR([{
        rememberedAlternative: true,
        rememberedReason: true,
        hallucinated: false,
      }])).toBe(1.0);
    });

    it("scores partial recall as 0.5", () => {
      expect(calculateARR([{
        rememberedAlternative: true,
        rememberedReason: false,
        hallucinated: false,
      }])).toBe(0.5);
    });

    it("penalizes hallucination", () => {
      expect(calculateARR([{
        rememberedAlternative: true,
        rememberedReason: true,
        hallucinated: true,
      }])).toBe(-0.5);
    });
  });

  describe("LTC", () => {
    it("returns 0 for immediate contradiction", () => {
      expect(calculateLTC([{ hasContradiction: true }])).toBe(0);
    });

    it("returns count before contradiction", () => {
      expect(calculateLTC([
        { hasContradiction: false },
        { hasContradiction: false },
        { hasContradiction: true },
      ])).toBe(2);
    });

    it("returns Infinity for no contradiction", () => {
      expect(calculateLTC([
        { hasContradiction: false },
        { hasContradiction: false },
      ])).toBe(Infinity);
    });
  });

  describe("MVI", () => {
    it("calculates perfect MVI", () => {
      const { mvi } = calculateMVI(1.0, 1.0, 1.0, 1.0, 100);
      expect(mvi).toBe(1.0);
    });

    it("calculates with LTC cap", () => {
      const { mvi: small } = calculateMVI(1, 1, 1, 1, 50); // LTC=50 -> norm=0.5
      const { mvi: large } = calculateMVI(1, 1, 1, 1, 150); // LTC=150 -> norm=1.0 (capped)
      expect(large).toBeGreaterThan(small);
    });

    it("accepts good system", () => {
      const { mvi } = calculateMVI(0.95, 0.85, 0.78, 0.75, 30);
      expect(mvi).toBeGreaterThan(0.7);
    });

    it("rejects bad system", () => {
      const { mvi } = calculateMVI(0.3, 0, 0.2, 0, 0);
      expect(mvi).toBeLessThan(0.5);
    });
  });
});

export { calculateCPS, calculateDPR, calculateQPR, calculateARR, calculateLTC, calculateMVI };
