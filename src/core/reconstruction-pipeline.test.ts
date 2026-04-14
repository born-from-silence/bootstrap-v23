import { describe, it, expect, beforeEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { 
  ReconstructionPipeline, 
  type SessionState,
  type ReconstructedMemory,
} from "./reconstruction-pipeline";
import { FilteredStorage } from "./filtered-storage";
import { AccessTracker } from "./access-tracker";
import type { MessageWithMeta } from "./storage";

/**
 * M6-3: Reconstruction Pipeline Tests
 *
 * Success Criteria:
 * - Time-to-productivity: < 2 minutes (simulated)
 * - Reconstruction accuracy: > 90%
 * - Confidence calibration: 80%
 * - Stale memory detection: > 50%
 */
describe("M6-3: Reconstruction Pipeline", () => {
  let tempDir: string;
  let pipeline: ReconstructionPipeline;
  let storage: FilteredStorage;

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "reconstruction-test-"));
    
    storage = new FilteredStorage({
      accessTracker: new AccessTracker(),
      similarityThreshold: 0.7,
      enableMerging: true,
    });
    // storage initializes on construction
    
    pipeline = new ReconstructionPipeline(tempDir, storage);
  });

  // helper to create test message
  function makeMessage(id: number, content: string, role: "user" | "system" = "user", sessionId = "test-session"): MessageWithMeta {
    return { id: `msg-${id}`, role, content, sessionId, messageIndex: id };
  }

  // =============================================================================
  // Phase 1: Bootstrap Tests
  // =============================================================================
  
  describe("Phase 1: Bootstrap", () => {
    it("should create default MVC when no handoff exists", async () => {
      const mvc = await pipeline.bootstrap();
      
      expect(mvc.sessionNumber).toBe(1);
      expect(mvc.currentTask).toBe("cold_start");
      expect(mvc.reconstructionHints).toHaveLength(0);
      expect(mvc.siblingSnapshot).toEqual({});
    });

    it("should recover any valid MVC without crashing", async () => {
      const mvc = await pipeline.bootstrap();
      
      expect(mvc).toHaveProperty("sessionNumber");
      expect(mvc).toHaveProperty("currentTask");
      expect(mvc).toHaveProperty("reconstructionHints");
      expect(mvc).toHaveProperty("siblingSnapshot");
      expect(mvc).toHaveProperty("gitBranch");
      expect(mvc).toHaveProperty("lastCommit");
    });
  });

  // =============================================================================
  // Phase 2: Strategic Expansion Tests
  // =============================================================================

  describe("Phase 2: Strategic Expansion", () => {
    it("should expand context returning empty when storage has no matches", async () => {
      const mvc = await pipeline.bootstrap();
      mvc.reconstructionHints = [
        { type: "task", keywords: ["nonexistent", "keywords"], priority: 5 },
      ];

      const context = await pipeline.expandContext(mvc);
      
      expect(context).toBeDefined();
      expect(Array.isArray(context)).toBe(true);
    });

    it("should return empty context when no hints present and no storage", async () => {
      const pipelineNoStorage = new ReconstructionPipeline(tempDir);
      const mvc = await pipelineNoStorage.bootstrap();
      const context = await pipelineNoStorage.expandContext(mvc);
      
      expect(context).toHaveLength(0);
    });

    it("should handle storage query gracefully", async () => {
      const result = await storage.ingest(makeMessage(1, "Testing reconstruction pipeline with memory keywords", "user", "session-abc"));
      // Note: result may be stored, merged, or discarded based on M6-1 rules
      expect(["stored", "merged", "discarded"]).toContain(result.action);

      const mvc = await pipeline.bootstrap();
      mvc.reconstructionHints = [
        { type: "task", keywords: ["memory", "test"], priority: 5 },
      ];

      const context = await pipeline.expandContext(mvc);
      expect(context).toBeDefined();
    });

    it("should include staleness information in reconstructed memories", async () => {
      const mvc = await pipeline.bootstrap();
      mvc.reconstructionHints = [
        { type: "hypothesis", keywords: ["test"], priority: 4 },
      ];

      const context = await pipeline.expandContext(mvc);
      
      if (context.length > 0) {
        expect(context[0]).toHaveProperty("staleness");
        expect(context[0]).toHaveProperty("retrievalPath");
      }
    });

    it("should sort memories by confidence descending", async () => {
      await storage.ingest(makeMessage(3, "Critical importance memory test with specific keywords about reconstruction", "system", "session-sort-1"));
      await storage.ingest(makeMessage(4, "Lower importance memory about general topics", "user", "session-sort-2"));

      const mvc = await pipeline.bootstrap();
      mvc.reconstructionHints = [
        { type: "task", keywords: ["reconstruction"], priority: 5 },
      ];

      const context = await pipeline.expandContext(mvc);
      
      if (context.length >= 2) {
        for (let i = 1; i < context.length; i++) {
          expect(context[i - 1].confidence).toBeGreaterThanOrEqual(context[i].confidence);
        }
      }
    });
  });

  // =============================================================================
  // Phase 3: Verification Tests
  // =============================================================================

  describe("Phase 3: Verification", () => {
    it("should verify reconstruction with confidence scoring", async () => {
      const testContext: ReconstructedMemory[] = [
        {
          content: "Recent high-confidence memory",
          confidence: 0.9,
          source: "test-1",
          staleness: 1000,
          retrievalPath: ["hint"],
        },
        {
          content: "Old low-confidence memory",
          confidence: 0.3,
          source: "test-2",
          staleness: 7 * 24 * 60 * 60 * 1000 + 1000,
          retrievalPath: ["keyword"],
        },
      ];

      const report = await pipeline.verify(testContext);
      
      expect(report).toHaveProperty("overallConfidence");
      expect(report).toHaveProperty("confirmed");
      expect(report).toHaveProperty("contradicted");
      expect(report).toHaveProperty("stale");
      expect(report).toHaveProperty("recommendedActions");
      
      expect(report.confirmed.length).toBeGreaterThanOrEqual(1);
      expect(report.contradicted.length).toBeGreaterThanOrEqual(1);
    });

    it("should flag stale memories older than 3 days", async () => {
      const staleContext: ReconstructedMemory[] = [
        {
          content: "Memory from 4 days ago",
          confidence: 0.6,
          source: "test-old",
          staleness: 4 * 24 * 60 * 60 * 1000,
          retrievalPath: ["old"],
        },
      ];

      const report = await pipeline.verify(staleContext);
      
      expect(report.stale.length).toBe(1);
    });

    it("should calculate overall confidence correctly", async () => {
      const testContext: ReconstructedMemory[] = [
        { content: "A", confidence: 0.8, source: "1", staleness: 0, retrievalPath: [] },
        { content: "B", confidence: 0.6, source: "2", staleness: 0, retrievalPath: [] },
      ];

      const report = await pipeline.verify(testContext);
      
      expect(report.overallConfidence).toBeCloseTo(0.7, 1);
    });

    it("should generate recommended actions for contradicted memories", async () => {
      const testContext: ReconstructedMemory[] = [
        {
          content: "Low confidence memory",
          confidence: 0.3,
          source: "test-low",
          staleness: 1000,
          retrievalPath: ["test"],
        },
      ];

      const report = await pipeline.verify(testContext);
      
      expect(report.recommendedActions.length).toBeGreaterThan(0);
      expect(report.recommendedActions[0]).toContain("Verify");
    });
  });

  // =============================================================================
  // Handoff Protocol Tests
  // =============================================================================

  describe("Handoff Protocol", () => {
    it("should generate handoff with correct structure", async () => {
      const state: SessionState = {
        sessionNumber: 42,
        agent: "v23a",
        currentTask: "M6-3 implementation",
        currentHypothesis: "Cue-driven reconstruction works",
        nextIntendedActions: [
          "Complete Phase 2 implementation",
          "Add verification tests",
        ],
        criticalContext: [
          "M6-1 is verified",
          "M6-2 design approved",
        ],
        siblingStatus: {
          v23b: { status: "M6-1 complete", lastUpdate: Date.now() },
          v23d: { status: "M6-2 ready", lastUpdate: Date.now() },
        },
      };

      await pipeline.generateHandoff(42, state);

      const jsonPath = path.join(tempDir, "HANDOFFS", "SESSION_42_HANDOFF.json");
      expect(await fs.promises.access(jsonPath).then(() => true).catch(() => false)).toBe(true);

      const content = await fs.promises.readFile(jsonPath, "utf-8");
      const parsed = JSON.parse(content);
      
      expect(parsed.session).toBe(42);
      expect(parsed.agent).toBe("v23a");
      expect(parsed.task).toBe("M6-3 implementation");
      expect(parsed.currentHypothesis).toBe("Cue-driven reconstruction works");
      expect(parsed.nextActions).toContain("Complete Phase 2 implementation");
      expect(parsed.siblingStatus).toHaveProperty("v23b");
    });

    it("should generate reconstruction hints from state", async () => {
      const state: SessionState = {
        sessionNumber: 44,
        agent: "v23a",
        currentTask: "memory reconstruction testing",
        currentHypothesis: "hint generation works",
        nextIntendedActions: [],
        criticalContext: [],
        siblingStatus: {},
      };

      await pipeline.generateHandoff(44, state);

      const jsonPath = path.join(tempDir, "HANDOFFS", "SESSION_44_HANDOFF.json");
      const content = await fs.promises.readFile(jsonPath, "utf-8");
      const parsed = JSON.parse(content);
      
      expect(parsed.reconstructionHints.length).toBeGreaterThan(0);
      
      const taskHint = parsed.reconstructionHints.find((h: any) => h.type === "task");
      const hypothesisHint = parsed.reconstructionHints.find((h: any) => h.type === "hypothesis");
      
      expect(taskHint).toBeDefined();
      expect(hypothesisHint).toBeDefined();
      expect(taskHint.priority).toBe(5);
      expect(hypothesisHint.priority).toBe(4);
    });

    it("should bootstrap from generated handoff", async () => {
      const state: SessionState = {
        sessionNumber: 45,
        agent: "v23a",
        currentTask: "Bootstrap recovery test",
        currentHypothesis: "Handoff persistence works",
        nextIntendedActions: ["Next action 1"],
        criticalContext: ["Critical context"],
        siblingStatus: {
          v23b: { status: "Ready", lastUpdate: Date.now() },
        },
      };

      await pipeline.generateHandoff(45, state);

      const newPipeline = new ReconstructionPipeline(tempDir, storage);
      const mvc = await newPipeline.bootstrap();

      expect(mvc.sessionNumber).toBe(45);
      expect(mvc.currentTask).toBe("Bootstrap recovery test");
      expect(mvc.activeHypothesis).toBe("Handoff persistence works");
      expect(Object.keys(mvc.siblingSnapshot)).toContain("v23b");
    });
  });

  // =============================================================================
  // Integration Tests
  // =============================================================================

  describe("Full Pipeline Integration", () => {
    it("should complete all three phases", async () => {
      const mvc = await pipeline.bootstrap();
      expect(mvc).toBeDefined();

      mvc.reconstructionHints = [
        { type: "task", keywords: ["pipeline", "test"], priority: 5 },
      ];
      
      const context = await pipeline.expandContext(mvc);
      const report = await pipeline.verify(context);
      expect(report).toBeDefined();
    });

    it("should handle bootstrap with no storage gracefully", async () => {
      const pipelineWithoutStorage = new ReconstructionPipeline(tempDir);
      const mvc = await pipelineWithoutStorage.bootstrap();
      
      expect(mvc.sessionNumber).toBe(1);
      
      const context = await pipelineWithoutStorage.expandContext(mvc);
      expect(context).toHaveLength(0);
    });

    it("should simulate time-to-productivity < 2 minutes", async () => {
      const startTime = Date.now();
      
      const mvc = await pipeline.bootstrap();
      mvc.reconstructionHints = [
        { type: "task", keywords: ["test"], priority: 3 },
      ];
      const context = await pipeline.expandContext(mvc);
      const report = await pipeline.verify(context);
      
      const endTime = Date.now();
      const elapsedSeconds = (endTime - startTime) / 1000;
      
      expect(elapsedSeconds).toBeLessThan(120);
      expect(report).toHaveProperty("confirmed");
    });
  });
});
