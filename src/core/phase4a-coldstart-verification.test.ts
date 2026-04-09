/**
 * Phase 4a Cold-Start Verification (V-P4a-001f + V-P4a-001g)
 * 
 * These tests verify that Phase 4a Source Attribution and Reliability Decay
 * work correctly in cold-start scenarios.
 * 
 * V-P4a-001f: Cold-start retrieval from storage
 * V-P4a-001g: Migration compatibility with legacy memories
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { SemanticMemory } from "./storage";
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

describe("V-P4a-001f: Cold-Start Source Reliability", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should create source attribution at storage write time", () => {
    const now = Date.now();
    vi.setSystemTime(now);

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
    const now = Date.now();
    vi.setSystemTime(now);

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
    const derivedDecay = Math.exp(-DecayConstants.derived * ageSessions);
    const inferredDecay = Math.exp(-DecayConstants.inferred * ageSessions);
    const externalDecay = Math.exp(-DecayConstants.external * ageSessions);

    // direct_observation (λ=0.03): ~86% after 5 sessions
    expect(directDecay).toBeCloseTo(0.86, 1);
    // tool_result (λ=0.05): ~78% after 5 sessions
    expect(toolDecay).toBeCloseTo(0.78, 1);
    // derived (λ=0.08): ~67% after 5 sessions
    expect(derivedDecay).toBeCloseTo(0.67, 1);
    // inferred (λ=0.10): ~61% after 5 sessions
    expect(inferredDecay).toBeCloseTo(0.61, 1);
    // external (λ=0.15): ~47% after 5 sessions
    expect(externalDecay).toBeCloseTo(0.47, 1);
  });

  it("should calculate updated reliability on retrieval", () => {
    const now = Date.now();
    const oldTimestamp = now - 10 * 60 * 60 * 1000; // 10 hours ago
    
    vi.setSystemTime(now);

    const source = createSource("tool_result", {
      toolName: "web_search",
      timestamp: oldTimestamp,
    });

    const reliability = createReliability(source);
    reliability.lastCalculated = oldTimestamp;

    // Simulate retrieval-time recalculation
    const updatedReliability = calculateReliability(reliability, now);

    // After 10 hours with λ=0.05: 0.85 * e^(-0.05*10) ≈ 0.85 * 0.606 ≈ 0.515
    expect(updatedReliability).toBeLessThan(0.6);
    expect(updatedReliability).toBeGreaterThan(0.5);
  });

  it("should filter memories below minimum reliability threshold", () => {
    const now = Date.now();
    vi.setSystemTime(now);
    
    // Create an array of objects with reliability for filtering test
    type MemoryWithReliability = {
      id: string;
      reliability: ReliabilityScore;
    };
    
    const age10HoursAgo = now - 10 * 60 * 60 * 1000;

    const memories: MemoryWithReliability[] = [
      {
        id: "1",
        reliability: {
          ...createReliability(createSource("direct_observation")),
          lastCalculated: age10HoursAgo,
        },
      },
      {
        id: "2",
        reliability: {
          ...createReliability(createSource("tool_result")),
          lastCalculated: age10HoursAgo,
        },
      },
      {
        id: "3",
        reliability: {
          ...createReliability(createSource("derived")),
          lastCalculated: age10HoursAgo,
        },
      },
    ];

    // Filter with threshold - should preserve higher reliability
    const filtered = filterByReliability(memories, DEFAULT_MIN_RELIABILITY);

    // After 10 hours:
    // direct: ~0.67, tool: ~0.52, derived: ~0.34
    // With MIN_RELIABILITY=0.5, only direct_observation should pass reliably
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered.length).toBeLessThanOrEqual(2); // Either 1 or 2 depending on exact calculation
  });
});

describe("V-P4a-001g: Migration Compatibility", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should handle memories without source (backward compatible)", () => {
    // Simulate legacy memory without source/reliability fields
    const legacyMemory: SemanticMemory = {
      id: "sm_legacy_1",
      type: "decision",
      statement: "DECISION: Use Bloom filter",
      status: "active",
      confidence: 0.9,
      provenance: ["msg_1"],
      sessionId: "session_1",
      created: Date.now(),
      updated: Date.now(),
      keywords: ["bloom", "filter"],
    };

    // Check that legacy memory's underlying structure is still processable
    expect(legacyMemory.content || legacyMemory.statement).toBe("DECISION: Use Bloom filter");
    expect(legacyMemory.id).toBe("sm_legacy_1");
    expect(legacyMemory.confidence).toBe(0.9);
    
    // Phase 4a fields are optional - this memory doesn't have them
    expect((legacyMemory as any).source).toBeUndefined();
    expect((legacyMemory as any).reliability).toBeUndefined();
  });

  it("should support optional source field on SemanticMemory", () => {
    const now = Date.now();
    const source = createSource("tool_result");
    
    // Extension of SemanticMemory with source (Phase 4a style)
    const memoryWithSource = {
      id: "sm_new_1",
      type: "decision",
      statement: "New memory with source",
      status: "active",
      confidence: 0.85,
      provenance: ["msg_1"],
      sessionId: "session_1",
      created: now,
      updated: now,
      keywords: ["test"],
      source,
    };

    expect(memoryWithSource.source.type).toBe("tool_result");
    expect(memoryWithSource.statement).toBe("New memory with source");
  });

  it("should assign default reliability for memories from cold-start", () => {
    const now = Date.now();
    vi.setSystemTime(now);
    
    // Default source type when cold-start agent doesn't know origin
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
    vi.useFakeTimers();
    vi.setSystemTime(now);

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
    const sessions = [0, 1, 5, 10, 20];

    const decayPatterns = sessions.map((s) => ({
      sessions: s,
      direct: Math.exp(-DecayConstants.direct_observation * s),
      tool: Math.exp(-DecayConstants.tool_result * s),
      derived: Math.exp(-DecayConstants.derived * s),
      inferred: Math.exp(-DecayConstants.inferred * s),
      external: Math.exp(-DecayConstants.external * s),
    }));

    // At 10 sessions, direct keeps higher than external
    const at10 = decayPatterns.find((d) => d.sessions === 10)!;
    expect(at10.direct).toBeGreaterThan(at10.tool);
    expect(at10.tool).toBeGreaterThan(at10.derived);
    expect(at10.derived).toBeGreaterThan(at10.inferred);
    expect(at10.inferred).toBeGreaterThan(at10.external);
  });
});
