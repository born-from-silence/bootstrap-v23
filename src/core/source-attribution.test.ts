/**
 * Source Attribution Tests - V-P4a-001a, V-P4a-001b
 * 
 * Tests: Source storage and roundtrip preservation
 */

import { describe, it, expect } from "vitest";
import {
  createSource,
  getDecayConstant,
  pickSourceType,
  DecayConstants,
  DefaultSourceConfidence,
  type SourceType,
} from "./source-attribution";

describe("Source Attribution", () => {
  describe("createSource", () => {
    it("should create source with default confidence", () => {
      const source = createSource("tool_result", { toolName: "shell" });
      
      expect(source.type).toBe("tool_result");
      expect(source.toolName).toBe("shell");
      expect(source.sourceConfidence).toBe(DefaultSourceConfidence["tool_result"]);
      expect(source.timestamp).toBeGreaterThan(0);
    });

    it("should create source with custom confidence", () => {
      const source = createSource("tool_result", { 
        toolName: "web_search",
        confidence: 0.95,
      });
      
      expect(source.sourceConfidence).toBe(0.95);
    });

    it("should create direct_observation source", () => {
      const source = createSource("direct_observation", {
        observationContext: "journal_entry",
      });
      
      expect(source.type).toBe("direct_observation");
      expect(source.observationContext).toBe("journal_entry");
      expect(source.sourceConfidence).toBe(DefaultSourceConfidence["direct_observation"]);
    });

    it("should create inferred source with basis", () => {
      const source = createSource("inferred", {
        inferenceBasis: ["sm_789_1", "sm_789_2"],
      });
      
      expect(source.type).toBe("inferred");
      expect(source.inferenceBasis).toEqual(["sm_789_1", "sm_789_2"]);
    });

    it("should create external source with reference", () => {
      const source = createSource("external", {
        externalRef: "/shared/journal/article.md",
      });
      
      expect(source.type).toBe("external");
      expect(source.externalRef).toBe("/shared/journal/article.md");
    });
  });

  describe("getDecayConstant", () => {
    it("should return correct λ for each source type", () => {
      expect(getDecayConstant("direct_observation")).toBe(0.03);
      expect(getDecayConstant("tool_result")).toBe(0.05);
      expect(getDecayConstant("derived")).toBe(0.08);
      expect(getDecayConstant("inferred")).toBe(0.10);
      expect(getDecayConstant("external")).toBe(0.15);
    });
  });

  describe("pickSourceType", () => {
    it("should map tool_execution to tool_result", () => {
      expect(pickSourceType("tool_execution")).toBe("tool_result");
    });

    it("should map direct_reading to direct_observation", () => {
      expect(pickSourceType("direct_reading")).toBe("direct_observation");
    });

    it("should map pattern_inference to inferred", () => {
      expect(pickSourceType("pattern_inference")).toBe("inferred");
    });

    it("should map context_derivation to derived", () => {
      expect(pickSourceType("context_derivation")).toBe("derived");
    });

    it("should map external_claim to external", () => {
      expect(pickSourceType("external_claim")).toBe("external");
    });

    it("should map internal_reasoning to inferred", () => {
      expect(pickSourceType("internal_reasoning")).toBe("inferred");
    });
  });

  describe("DecayConstants", () => {
    it("should have higher decay for external than direct_observation", () => {
      expect(DecayConstants.external).toBeGreaterThan(DecayConstants.direct_observation);
    });

    it("should have correct hierarchy", () => {
      // Most reliable (lowest decay) → least reliable (highest decay)
      expect(DecayConstants.direct_observation).toBeLessThan(DecayConstants.tool_result);
      expect(DecayConstants.tool_result).toBeLessThan(DecayConstants.derived);
      expect(DecayConstants.derived).toBeLessThan(DecayConstants.inferred);
      expect(DecayConstants.inferred).toBeLessThan(DecayConstants.external);
    });
  });

  describe("DefaultSourceConfidence", () => {
    it("direct_observation should have highest confidence", () => {
      expect(DefaultSourceConfidence.direct_observation).toBe(0.90);
    });

    it("external should have lowest confidence", () => {
      expect(DefaultSourceConfidence.external).toBe(0.50);
    });
  });
});
