/**
 * Reliability Engine Tests - V-P4a-001c, V-P4a-001d, V-P4a-001e
 * 
 * Tests: Decay calculation, source-specific λ, min reliability filter
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  calculateReliability,
  calculateDecay,
  createReliability,
  addVerification,
  isReliable,
  filterByReliability,
  sortByReliability,
  DEFAULT_MIN_RELIABILITY,
  type ReliabilityScore,
} from "./reliability-engine";
import { createSource, type SourceType } from "./source-attribution";

describe("Reliability Engine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now());
  });

  describe("V-P4a-001c: Decay Calculation", () => {
    it("should have 100% reliability at creation time", () => {
      const source = createSource("tool_result");
      const reliability = createReliability(source);
      
      expect(reliability.currentReliability).toBe(source.sourceConfidence);
      expect(reliability.baseConfidence).toBe(source.sourceConfidence);
    });

    it("should decay exponentially over time", () => {
      const source = createSource("tool_result", { confidence: 1.0 });
      const reliability = createReliability(source);
      
      // Advance 1 session (1 hour) with λ=0.05
      vi.advanceTimersByTime(1000 * 60 * 60);
      
      const current = calculateReliability(reliability);
      // e^(-0.05 * 1) ≈ 0.951
      expect(current).toBeCloseTo(0.951, 2);
    });

    it("should decay to ~77% after 5 sessions with λ=0.05", () => {
      const source = createSource("tool_result", { confidence: 1.0 });
      const reliability = createReliability(source);
      
      // Advance 5 sessions (5 hours)
      vi.advanceTimersByTime(1000 * 60 * 60 * 5);
      
      const current = calculateReliability(reliability);
      // e^(-0.05 * 5) = e^(-0.25) ≈ 0.778
      expect(current).toBeCloseTo(0.778, 2);
    });

    it("should decay to ~60% after 5 sessions with λ=0.10", () => {
      const source = createSource("inferred", { confidence: 1.0 });
      const reliability = createReliability(source);
      
      // Advance 5 sessions
      vi.advanceTimersByTime(1000 * 60 * 60 * 5);
      
      const current = calculateReliability(reliability);
      // e^(-0.10 * 5) = e^(-0.5) ≈ 0.607
      expect(current).toBeCloseTo(0.607, 2);
    });

    it("should approach 0 after many sessions", () => {
      const source = createSource("external", { confidence: 0.1 });
      const reliability = createReliability(source);
      
      // Advance many sessions
      vi.advanceTimersByTime(1000 * 60 * 60 * 100);
      
      const current = calculateReliability(reliability);
      expect(current).toBeLessThan(0.01);
    });

    it("should cap reliability at 1", () => {
      const source = createSource("tool_result", { confidence: 0.9 });
      const reliability = createReliability(source, 0.9);
      
      // Add many verifications
      let updated = reliability;
      for (let i = 0; i < 20; i++) {
        updated = addVerification(updated, "confirmed");
      }
      
      expect(updated.currentReliability).toBe(1);
    });
  });

  describe("V-P4a-001d: Source-Specific Lambda", () => {
    it("direct_observation should decay slowest (λ=0.03)", () => {
      const decay = calculateDecay("direct_observation", 5);
      // e^(-0.03 * 5) ≈ 0.861
      expect(decay).toBeCloseTo(0.861, 2);
    });

    it("tool_result should decay at λ=0.05", () => {
      const decay = calculateDecay("tool_result", 5);
      // e^(-0.05 * 5) ≈ 0.779
      expect(decay).toBeCloseTo(0.779, 2);
    });

    it("derived should decay at λ=0.08", () => {
      const decay = calculateDecay("derived", 5);
      // e^(-0.08 * 5) ≈ 0.670
      expect(decay).toBeCloseTo(0.670, 2);
    });

    it("inferred should decay faster (λ=0.10)", () => {
      const decay = calculateDecay("inferred", 5);
      // e^(-0.10 * 5) ≈ 0.607
      expect(decay).toBeCloseTo(0.607, 2);
    });

    it("external should decay fastest (λ=0.15)", () => {
      const decay = calculateDecay("external", 5);
      // e^(-0.15 * 5) ≈ 0.472
      expect(decay).toBeCloseTo(0.472, 2);
    });

    it("should correctly rank decay rates", () => {
      const sources: SourceType[] = ["direct_observation", "tool_result", "derived", "inferred", "external"];
      const decays = sources.map(s => ({ source: s, decay: calculateDecay(s, 5) }));
      
      // Sort by decay (most preserved first)
      const sorted = [...decays].sort((a, b) => b.decay - a.decay);
      
      expect(sorted[0].source).toBe("direct_observation");
      expect(sorted[4].source).toBe("external");
    });
  });

  describe("V-P4a-001e: Min Reliability Filter", () => {
    it("should be reliable at threshold", () => {
      const source = createSource("tool_result");
      const reliability = createReliability(source);
      
      expect(isReliable(reliability, DEFAULT_MIN_RELIABILITY)).toBe(true);
    });

    it("should filter out unreliable memories", () => {
      const sources: SourceType[] = ["direct_observation", "tool_result", "external"];
      
      const entries = sources.map(s => {
        const source = createSource(s, { confidence: s === "external" ? 0.3 : 0.9 });
        return {
          id: `test_${s}`,
          source,
          reliability: createReliability(source),
        };
      });
      
      // Fast forward to make external unreliable
      vi.advanceTimersByTime(1000 * 60 * 60 * 5);
      
      const filtered = filterByReliability(entries, 0.5);
      
      // Only direct_observation and tool_result should remain
      expect(filtered.length).toBeGreaterThanOrEqual(1);
      expect(filtered.every(e => e.reliability.currentReliability >= 0.5)).toBe(true);
    });

    it("should respect custom threshold", () => {
      const source = createSource("tool_result", { confidence: 0.9 });
      const reliability = createReliability(source);
      
      expect(isReliable(reliability, 0.95)).toBe(false);
      expect(isReliable(reliability, 0.80)).toBe(true);
    });
  });

  describe("addVerification", () => {
    it("should boost reliability on confirmation", () => {
      const source = createSource("tool_result", { confidence: 0.8 });
      const reliability = createReliability(source);
      
      const updated = addVerification(reliability, "confirmed");
      
      expect(updated.verificationCount).toBe(1);
      expect(updated.currentReliability).toBeGreaterThan(reliability.currentReliability);
    });

    it("should penalize reliability on contradiction", () => {
      const source = createSource("tool_result", { confidence: 0.8 });
      const reliability = createReliability(source);
      
      const updated = addVerification(reliability, "contradicted");
      
      expect(updated.contradictionCount).toBe(1);
      expect(updated.currentReliability).toBeLessThan(reliability.currentReliability);
    });

    it("should log deprecation with evidence", () => {
      const source = createSource("tool_result", { confidence: 0.5 });
      const reliability = createReliability(source);
      
      // Deprecate with evidence
      const updated = addVerification(reliability, "deprecated", "evidence_123");
      
      expect(updated.verificationLog?.length).toBe(1);
      expect(updated.verificationLog?.[0].evidenceMemoryId).toBe("evidence_123");
    });
  });

  describe("sortByReliability", () => {
    it("should sort by reliability descending", () => {
      const now = Date.now();
      const entries = [
        { 
          id: "low", 
          reliability: { 
            sourceType: "external" as SourceType,
            baseConfidence: 0.5, 
            currentReliability: 0.3, 
            lastCalculated: now, 
            verificationCount: 0, 
            contradictionCount: 0 
          } 
        },
        { 
          id: "high", 
          reliability: { 
            sourceType: "direct_observation" as SourceType,
            baseConfidence: 0.9, 
            currentReliability: 0.9, 
            lastCalculated: now, 
            verificationCount: 0, 
            contradictionCount: 0 
          } 
        },
        { 
          id: "medium", 
          reliability: { 
            sourceType: "tool_result" as SourceType,
            baseConfidence: 0.7, 
            currentReliability: 0.6, 
            lastCalculated: now, 
            verificationCount: 0, 
            contradictionCount: 0 
          } 
        },
      ];
      
      const sorted = sortByReliability(entries);
      
      expect(sorted[0].id).toBe("high");
      expect(sorted[1].id).toBe("medium");
      expect(sorted[2].id).toBe("low");
    });
  });
});
