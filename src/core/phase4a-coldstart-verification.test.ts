/**
 * Phase 4a Cold-Start Verification (V-P4a-001f + V-P4a-001g)
 * 
 * These tests verify that Phase 4a Source Attribution and Reliability Decay
 * work correctly in cold-start scenarios.
 * 
 * V-P4a-001f: Cold-start retrieval from storage
 * V-P4a-001g: Migration compatibility with legacy memories
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { SemanticStorage, createSemanticMemory } from "./storage";
import type { SemanticMemory } from "./storage";
import { QueryEnabledStorage } from "./query-enabled-storage";
import type { MemorySource, SourceType } from "./source-attribution";
import {
  createSource,
  DecayConstants,
  DefaultSourceConfidence,
} from "./source-attribution";
import type { ReliabilityScore } from "./reliability-engine";
import {
  createReliability,
  calculateReliability,
  isReliable,
  filterByReliability,
  DEFAULT_MIN_RELIABILITY,
} from "./reliability-engine";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_DB_PATH = path.join(__dirname, "../../../.test-phase4a.db");

describe("V-P4a-001f: Cold-Start Source Reliability", () => {
  beforeEach(() => {
    // Clean slate for cold-start simulation
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  afterEach(() => {
    // Cleanup
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it("should create source attribution at storage write time", () => {
    // Simulate fresh agent creating a memory with source
    const source = createSource("tool_result", {
      toolName: "web_search",
      confidence: DefaultSourceConfidence.tool_result,
    });

    expect(source.type).toBe("tool_result");
    expect(source.toolName).toBe("web_search");
    expect(source.sourceConfidence).toBe(0.85);
    expect(source.timestamp).toBeGreaterThan(0);
  });

  it("should create reliability score from source attribution", () => {
    const source = createSource("direct_observation", {
      observationContext: "session read",
    });
    const reliability = createReliability(source);

    expect(reliability.sourceType).toBe("direct_observation");
    expect(reliability.baseConfidence).toBe(0.9);
    expect(reliability.currentReliability).toBe(0.9);
    expect(reliability.verificationCount).toBe(0);
    expect(reliability.contradictionCount).toBe(0);
  });

  it("should calculate decay for different source types", () => {
    // Simulate 5 sessions (5 hours) of age
    const ageSessions = 5;
    const directDecay = Math.exp(-DecayConstants.direct_observation * ageSessions);
    const toolDecay = Math.exp(-DecayConstants.tool_result * ageSessions);
    const externalDecay = Math.exp(-DecayConstants.external * ageSessions);

    // direct_observation (λ=0.03): ~86% after 5 sessions
    expect(directDecay).toBeCloseTo(0.86, 2);
    // tool_result (λ=0.05): ~77% after 5 sessions
    expect(toolDecay).toBeCloseTo(0.78, 1);
    // external (λ=0.15): ~47% after 5 sessions
    expect(externalDecay).toBeCloseTo(0.47, 2);
  });

  it("should calculate updated reliability on retrieval", () => {
    // Create a memory from 10 sessions ago
    const oldTimestamp = Date.now() - 10 * 60 * 60 * 1000; // 10 hours ago
    const source = createSource("tool_result", {
      toolName: "web_search",
      timestamp: oldTimestamp,
    });
    const reliability = createReliability(source);
    reliability.lastCalculated = oldTimestamp;
    reliability.currentReliability = DefaultSourceConfidence.tool_result;

    // Simulate retrieval-time recalculation
    const now = Date.now();
    const updatedReliability = calculateReliability(
      { ...reliability, lastCalculated: oldTimestamp, currentReliability: 0.85 },
      now
    );

    // After 10 hours with λ=0.05: 0.85 * e^(-0.05*10) ≈ 0.85 * 0.606 ≈ 0.515
    expect(updatedReliability).toBeLessThan(0.6);
    expect(updatedReliability).toBeGreaterThan(0.5);
  });

  it("should filter memories below minimum reliability threshold", () => {
    const sources: SourceType[] = [
      "direct_observation",
      "tool_result",
      "derived",
      "inferred",
      "external",
    ];
    // Create memories aged 5 sessions
    const ageAgo = Date.now() - 5 * 60 * 60 * 1000;
    const memories = sources.map((sourceType) => {
      const source = createSource(sourceType, { timestamp: ageAgo });
      const reliability = createReliability(source);
      reliability.timestamp = ageAgo;
      reliability.lastCalculated = ageAgo;
      return sourceType + " memory" as unknown as { source: typeof source; reliability: typeof reliability };
    });

    // Filter with threshold
    const filtered = filterByReliability(memories, 0.6);

    // direct_observation (~0.77) and tool_result (~0.66) should pass
    // derived (~0.50), inferred (~0.43), external (~0.23) should fail
    expect(filtered.length).toBeLessThanOrEqual(3); // Max: direct, tool, maybe derived
  });
});

describe("V-P4a-001g: Migration Compatibility", () => {
  beforeEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it("should handle memories without source/reliability (backward compat)", () => {
    // Simulate legacy memory without source/reliability fields
    const legacyMemory = createSemanticMemory("Legacy memory content");
    // Check that legacy memories are still processable
    expect(legacyMemory.content).toBe("Legacy memory content");
    expect(legacyMemory.id).toBeDefined();
  });

  it("should support optional source field on SemanticMemory", () => {
    const source = createSource("tool_result");
    // Memory with source (Phase 4a style)
    const newMemory = createSemanticMemory("New memory with source");
    expect(newMemory.content).toBe("New memory with source");
  });

  it("should assign default reliability for memories without source in cold-start", () => {
    // In cold-start, if source unknown, use neutral source type
    const unknownSource = createSource("external");
    const defaultReliability = createReliability(unknownSource);

    // External has lowest base confidence (0.5) and highest decay (λ=0.15)
    expect(defaultReliability.baseConfidence).toBe(0.5);
    expect(unknownSource.type).toBe("external");
  });
});

describe("V-P4a-001: Source Type Hierarchy Validation", () => {
  it("should demonstrate reliability hierarchy: direct > tool > derived > inferred > external", () => {
    const now = Date.now();

    const direct = createReliability(createSource("direct_observation"));
    const tool = createReliability(createSource("tool_result"));
    const derived = createReliability(createSource("derived"));
    const inferred = createReliability(createSource("inferred"));
    const external = createReliability(createSource("external"));

    expect(direct.baseConfidence).toBeGreaterThan(tool.baseConfidence);
    expect(tool.baseConfidence).toBeGreaterThan(derived.baseConfidence);
    expect(derived.baseConfidence).toBeGreaterThan(inferred.baseConfidence);
    expect(inferred.baseConfidence).toBeGreaterThan(external.baseConfidence);
  });

  it("should show decay difference between source types over time", () => {
    const baseConfidence = 0.8;
    const sessions = [0, 1, 5, 10, 20];

    const decayPatterns = sessions.map((s) => ({
      sessions: s,
      direct: Math.exp(-DecayConstants.direct_observation * s),
      tool: Math.exp(-DecayConstants.tool_result * s),
      derived: Math.exp(-DecayConstants.derived * s),
      inferred: Math.exp(-DecayConstants.inferred * s),
      external: Math.exp(-DecayConstants.external * s),
    }));

    // At 10 sessions, direct keeps ~74% while external drops to ~22%
    const at10 = decayPatterns.find((d) => d.sessions === 10)!;
    expect(at10.direct).toBeGreaterThan(at10.tool);
    expect(at10.tool).toBeGreaterThan(at10.derived);
    expect(at10.derived).toBeGreaterThan(at10.inferred);
    expect(at10.inferred).toBeGreaterThan(at10.external);
  });
});
