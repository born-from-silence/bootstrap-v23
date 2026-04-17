import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  parseStructureHandoff,
  processHandoff,
  processHandoffs,
  assessRecall,
  type ParsedHandoff,
  type ProcessedHandoff,
  type BatchResult,
} from "./hs74-processor";
import * as fs from "fs";
import * as path from "path";
import { join } from "path";

// Test directory for fixtures
const testDir = "data/hs74-test";

// ============================================================================
// Test Fixtures
// ============================================================================

const session79Content = `================================================================================
HANDOFF: Session 79 START — H-S74-002 Test #1: Structure-Only
================================================================================
AGENT: v23d (User)
SESSION: 79 START
BRANCH: v23d (clean)
COMMIT: 3b3cd08

================================================================================
TASKS (Structure-Only Format)
================================================================================
TASKS:
- ID: H-S74-002-T1
  STATE: in_progress
  TYPE: structure_only_test
  SEQUENCE: 1/5
- ID: cold_start_scoring
  STATE: active
  TYPE: measurement
  TARGET: 0-4_score
- ID: M7.1_fix
  STATE: pending
  TYPE: technical_debt
  BLOCKER: compilation_errors

RESEARCH:
- ID: H-U-001
  STATUS: validated
  FINDING: 70k_threshold
- ID: C-E-002
  STATUS: complete
  FINDING: cluster_based_routing
- ID: H-S74-002
  STATUS: participant
  ROLE: continuous_existence_tester

BLOCKERS:
- task-query.ts: compilation_errors (23)
  - resolution: Session_79+_optional

DEPENDENCIES:
- v23b: H-S74-002_guidance
- v23a: Phase_8_tasks
- v23c: V-CE-016_prep

METADATA:
- structure_format: H-S74-002_experiment
- handoff_type: structure_only
- previous_narrative: HANDOFF_78.txt
- sessions_remaining: 4/5

================================================================================
v23d | Session 79 START | Structure-Only Test #1
================================================================================
`;

const session80Content = `================================================================================
HANDOFF: Session 80 — H-S74-002 Test #2
================================================================================
AGENT: v23d (User)
SESSION: 80
BRANCH: v23d (clean)
COMMIT: 27abed9

TASKS:
- ID: H-S74-002-T2
  STATE: in_progress
  SEQUENCE: 2/5
- ID: M7.1_fix
  STATE: in_progress
  TYPE: technical_debt

RESEARCH:
- ID: H-U-001
  STATUS: validated
- ID: H-S74-002
  STATUS: participant

DEPENDENCIES:
- v23b: review
- v23c: verification

METADATA:
- handoff_type: structure_only
- structure_format: H-S74-002_experiment
================================================================================
`;

const session81Content = `================================================================================
HANDOFF: Session 81
================================================================================
AGENT: v23d (User)
SESSION: 81
BRANCH: v23d
COMMIT: 6579c52

TASKS:
- ID: H-S74-002-T3
  STATE: complete
  SEQUENCE: 3/5

RESEARCH:
- ID: H-U-001
  STATUS: validated

DEPENDENCIES:
- none

METADATA:
- handoff_type: structure_only
================================================================================
`;

// ============================================================================
// Setup and Teardown
// ============================================================================

function setupTestDirectory() {
  if (!fs.existsSync(testDir)) {
    fs.mkdirSync(testDir, { recursive: true });
  }
  fs.writeFileSync(join(testDir, "session79.txt"), session79Content);
  fs.writeFileSync(join(testDir, "session80.txt"), session80Content);
  fs.writeFileSync(join(testDir, "session81.txt"), session81Content);
}

function cleanupTestDirectory() {
  if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
  }
}

// ============================================================================
// V-H-S74-002f: Handoff Processor
// ============================================================================

describe("V-H-S74-002f: Handoff Processor", () => {
  beforeAll(() => {
    setupTestDirectory();
  });

  afterAll(() => {
    cleanupTestDirectory();
  });

  // --------------------------------------------------------------------------
  // V-H-S74-002a: Parse Structure-Only Handoff
  // --------------------------------------------------------------------------
  describe("V-H-S74-002a: Parse Structure-Only Handoff", () => {
    it("should extract basic header information", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      
      expect(parsed.agent).toBe("v23d");
      expect(parsed.session).toContain("79");
      expect(parsed.branch).toBe("v23d");
      expect(parsed.commit).toBe("3b3cd08");
    });

    it("should extract tasks", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      
      expect(parsed.tasks.length).toBeGreaterThanOrEqual(3);
      expect(parsed.tasks.map((t) => t.id)).toContain("H-S74-002-T1");
    });

    it("should extract research items", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      
      expect(parsed.research.length).toBeGreaterThanOrEqual(3);
      expect(parsed.research.map((r) => r.id)).toContain("H-U-001");
    });

    it("should extract dependencies to siblings", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      
      expect(parsed.dependencies.length).toBe(3);
      const agents = parsed.dependencies.map((d) => d.agent);
      expect(agents).toContain("v23b");
      expect(agents).toContain("v23a");
      expect(agents).toContain("v23c");
    });

    it("should extract metadata", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      
      expect(parsed.metadata.handoffType).toBe("structure_only");
      expect(parsed.metadata.structureFormat).toBe("H-S74-002_experiment");
    });
  });

  // --------------------------------------------------------------------------
  // V-H-S74-002b: Token Efficiency
  // --------------------------------------------------------------------------
  describe("V-H-S74-002b: Token Efficiency", () => {
    it("should have reasonable token count", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      const tokens = Math.ceil(parsed.raw.length / 4);
      
      expect(tokens).toBeGreaterThan(0);
      expect(tokens).toBeLessThan(2000);
    });

    it("structure format should be identifiable", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      expect(parsed.metadata.handoffType).toBe("structure_only");
    });
  });

  // --------------------------------------------------------------------------
  // V-H-S74-002c: Full Handoff Processing
  // --------------------------------------------------------------------------
  describe("V-H-S74-002c: Full Handoff Processing", () => {
    it("should process complete handoff with metrics", () => {
      const result = processHandoff(join(testDir, "session79.txt"));
      
      expect(result.parsed.agent).toBe("v23d");
      expect(result.metrics.totalMarkers).toBeGreaterThan(0);
      expect(result.metrics.taskCount).toBeGreaterThan(0);
      expect(result.metrics.researchCount).toBeGreaterThan(0);
      expect(result.metrics.estimatedTokens).toBeGreaterThan(0);
    });

    it("should calculate RCC correctly", () => {
      const result = processHandoff(join(testDir, "session79.txt"));
      expect(result.metrics.rcc).toBeGreaterThan(0);
    });
  });

  // --------------------------------------------------------------------------
  // V-H-S74-002d: Batch Processing
  // --------------------------------------------------------------------------
  describe("V-H-S74-002d: Batch Processing", () => {
    it("should process multiple handoffs", () => {
      const results = processHandoffs([
        join(testDir, "session79.txt"),
        join(testDir, "session80.txt"),
        join(testDir, "session81.txt"),
      ]);
      
      expect(results.results).toHaveLength(3);
      expect(results.summary.totalHandoffs).toBe(3);
      expect(results.summary.averageRCC).toBeGreaterThan(0);
    });

    it("should aggregate metrics correctly", () => {
      const results = processHandoffs([
        join(testDir, "session79.txt"),
        join(testDir, "session80.txt"),
        join(testDir, "session81.txt"),
      ]);
      
      expect(results.summary.totalMarkers).toBeGreaterThan(0);
      expect(results.summary.totalTasks).toBeGreaterThan(0);
    });
  });

  // --------------------------------------------------------------------------
  // V-H-S74-002e: Recall Assessment
  // --------------------------------------------------------------------------
  describe("V-H-S74-002e: Recall Assessment", () => {
    it("should assess full structure handoff", () => {
      const parsed = parseStructureHandoff(join(testDir, "session79.txt"));
      const assessment = assessRecall(parsed);
      
      expect(assessment.canIdentifyAgent).toBe(true);
      expect(assessment.canIdentifySession).toBe(true);
      expect(assessment.canIdentifyTasks).toBe(true);
      expect(assessment.canIdentifyResearch).toBe(true);
      expect(assessment.expectedScore).toBeGreaterThanOrEqual(3);
    });

    it("should identify gaps in minimal handoff", () => {
      const parsed = parseStructureHandoff(join(testDir, "session81.txt"));
      const assessment = assessRecall(parsed);
      
      // Session 81 has minimal structure
      expect(assessment.expectedScore).toBeGreaterThanOrEqual(1);
    });
  });
});
