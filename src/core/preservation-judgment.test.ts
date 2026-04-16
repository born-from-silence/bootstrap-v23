/**
 * V-CE-015: Preservation Judgment Engine Tests
 * M8.2: Semantic Preservation Tests
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  extractJudgmentItems,
  calculatePriority,
  sortByPriority,
  selectWithinBudget,
  createPreservationDecision,
  judgmentItemsToMarkerRefs,
  buildPrePruningSnapshot,
  buildPostPruningSummary,
  executeJudgment,
  formatJudgmentResult,
  M82_VERSION,
  type JudgmentItem,
  type JudgmentBudget,
} from "./preservation-judgment";

describe("M8.2: Preservation Judgment Engine", () => {
  describe("T1: Marker Extraction", () => {
    it("should extract DECISION markers", () => {
      const content = "DECISION: Use TypeScript for the implementation";
      const items = extractJudgmentItems(content, "msg-1");
      
      expect(items).toHaveLength(1);
      expect(items[0].type).toBe("decision");
      expect(items[0].content).toContain("Use TypeScript");
      expect(items[0].priorityScore).toBeGreaterThan(80);
    });

    it("should extract HYPOTHESIS markers", () => {
      const content = "HYPOTHESIS: Structure preservation maintains coherence better than summarization";
      const items = extractJudgmentItems(content, "msg-2");
      
      expect(items).toHaveLength(1);
      expect(items[0].type).toBe("hypothesis");
      expect(items[0].priorityScore).toBeGreaterThanOrEqual(80);
    });

    it("should extract multi-type markers from mixed content", () => {
      const content = `
        DECISION: Use explicit markers for preservation
        HYPOTHESIS: Manual judgment is more reliable than automatic
        FINDING: Cold-start solved via structured handoffs
      `;
      const items = extractJudgmentItems(content, "msg-3");
      
      expect(items.length).toBeGreaterThanOrEqual(2);
      const types = items.map((i) => i.type);
      expect(types).toContain("decision");
      expect(types).toContain("hypothesis");
    });
  });

  describe("T2: Priority Calculation", () => {
    it("should prioritize decisions highest", () => {
      const decision: JudgmentItem = {
        id: "d1",
        type: "decision",
        content: "Use TypeScript",
        priorityScore: 90,
        sourceMessageId: "m1",
        rationale: "DECISION marker found",
      };
      
      const hypothesis: JudgmentItem = {
        id: "h1",
        type: "hypothesis",
        content: "Structure > content",
        priorityScore: 85,
        sourceMessageId: "m2",
        rationale: "HYPOTHESIS marker found",
      };
      
      const decisionPriority = calculatePriority(decision);
      const hypothesisPriority = calculatePriority(hypothesis);
      
      expect(decisionPriority).toBeGreaterThan(hypothesisPriority);
    });

    it("should sort by priority (highest first)", () => {
      const items: JudgmentItem[] = [
        { id: "1", type: "task", content: "Task", priorityScore: 50, sourceMessageId: "m1", rationale: "" },
        { id: "2", type: "decision", content: "Decision", priorityScore: 100, sourceMessageId: "m2", rationale: "" },
        { id: "3", type: "hypothesis", content: "Hypothesis", priorityScore: 85, sourceMessageId: "m3", rationale: "" },
      ];
      
      const sorted = sortByPriority(items);
      
      expect(sorted[0].type).toBe("decision");
      expect(sorted[1].type).toBe("hypothesis");
      expect(sorted[2].type).toBe("task");
    });
  });

  describe("T3: Budget-Based Selection", () => {
    it("should select highest priority items within budget", () => {
      const items: JudgmentItem[] = Array.from({ length: 20 }, (_, i) => ({
        id: `item-${i}`,
        type: i % 2 === 0 ? ("decision" as const) : ("hypothesis" as const),
        content: `Content for item ${i} with some additional detail text`,
        priorityScore: 100 - i * 5,
        sourceMessageId: `msg-${i}`,
        rationale: `Item ${i} rationale`,
      }));
      
      const budget: JudgmentBudget = {
        maxTokensToPreserve: 500,
        minItemsRequired: 3,
        targetItems: 10,
      };
      
      const result = selectWithinBudget(items, budget);
      
      // Should select highest priority items
      expect(result.selected.length).toBeGreaterThanOrEqual(3);
      expect(result.selected[0].priorityScore).toBeGreaterThanOrEqual(
        result.selected[result.selected.length - 1].priorityScore
      );
    });

    it("should document rationale for selection", () => {
      const items: JudgmentItem[] = [
        { id: "1", type: "decision", content: "Important decision", priorityScore: 100, sourceMessageId: "m1", rationale: "" },
      ];
      
      const budget: JudgmentBudget = {
        maxTokensToPreserve: 1000,
        minItemsRequired: 1,
        targetItems: 5,
      };
      
      const result = selectWithinBudget(items, budget);
      
      expect(result.compositeRationale).toContain("Preserved");
      expect(result.compositeRationale).toContain("decision");
    });
  });

  describe("T4: Preservation Decision Creation", () => {
    it("should create complete preservation decision", () => {
      const decision = createPreservationDecision(
        "session-74",
        "red",
        0.85,
        10000,
        5000,
        [],
        "Test rationale"
      );
      
      expect(decision.id).toContain("preservation_");
      expect(decision.sessionId).toBe("session-74");
      expect(decision.preservationLevel).toBe("red");
      expect(decision.triggerUtilization).toBe(0.85);
      expect(decision.tokensPruned).toBe(10000);
      expect(decision.tokensPreserved).toBe(5000);
      expect(decision.rationale).toBe("Test rationale");
    });

    it("should convert judgment items to marker refs", () => {
      const items: JudgmentItem[] = [
        { id: "1", type: "decision", content: "Use TypeScript", priorityScore: 100, sourceMessageId: "m1", rationale: "Important" },
      ];
      
      const refs = judgmentItemsToMarkerRefs(items);
      
      expect(refs).toHaveLength(1);
      expect(refs[0].type).toBe("decision");
      expect(refs[0].marker).toBe("DECISION");
      expect(refs[0].summary).toBe("Use TypeScript");
      expect(refs[0].rationale).toBe("Important");
      expect(refs[0].dependencies).toContain("m1");
    });
  });

  describe("T5: Snapshot Building", () => {
    it("should build pre-pruning snapshot", () => {
      const snapshot = buildPrePruningSnapshot(
        "session-74",
        65000,
        ["msg-1", "msg-2", "msg-3"],
        12
      );
      
      expect(snapshot.id).toContain("snapshot_");
      expect(snapshot.sessionId).toBe("session-74");
      expect(snapshot.capturedAt).toBeGreaterThan(0);
      expect(snapshot.messages.count).toBe(3);
      expect(snapshot.messages.tokens).toBe(65000);
      expect(snapshot.utilization).toBeGreaterThan(0.9);
    });

    it("should build post-pruning summary", () => {
      const items: JudgmentItem[] = [
        { id: "1", type: "decision", content: "Important decision", priorityScore: 100, sourceMessageId: "m1", rationale: "" },
      ];
      
      const summary = buildPostPruningSummary("snapshot-123", items);
      
      expect(summary.preSnapshotId).toBe("snapshot-123");
      expect(summary.preserved).toHaveLength(1);
      expect(summary.preserved[0].type).toBe("decision");
      expect(summary.summary).toContain("1");
      expect(summary.generatedAt).toBeGreaterThan(0);
    });
  });

  describe("V-CE-015: In-Session Coherence", () => {
    it("should preserve decision context across simulated pruning", () => {
      const input = {
        sessionId: "session-74",
        messages: [
          { id: "m1", content: "DECISION: Use v23b storage layer for persistence" },
          { id: "m2", content: "HYPOTHESIS: Structure preservation maintains reasoning" },
          { id: "m3", content: "Some regular content without markers" },
        ],
        currentTokens: 65000,
        preservationLevel: "red" as const,
      };
      
      const output = executeJudgment(input);
      
      // Should create preservation decision
      expect(output.decision).toBeDefined();
      expect(output.decision.sessionId).toBe("session-74");
      
      // Should preserve markers
      expect(output.decision.payload.length).toBeGreaterThan(0);
      
      // Should create snapshots
      expect(output.preSnapshot).toBeDefined();
      expect(output.postSummary).toBeDefined();
      expect(output.preSnapshot.messages.tokens).toBe(65000);
    });

    it("should create witness with rationale", () => {
      const input = {
        sessionId: "session-74",
        messages: [
          { id: "m1", content: "DECISION: Critical design choice" },
        ],
        currentTokens: 68000,
        preservationLevel: "red" as const,
      };
      
      const output = executeJudgment(input);
      
      // Decision should have rationale
      expect(output.decision.rationale).toBeTruthy();
      expect(output.decision.rationale.length).toBeGreaterThan(10);
      
      // Post summary should document what's preserved
      expect(output.postSummary.summary).toContain("Preserved");
    });
  });

  describe("M8.2 Version", () => {
    it("should export version identifier", () => {
      expect(M82_VERSION).toBe("M8.2-0.1.0");
    });
  });

  describe("Output Formatting", () => {
    it("should format judgment result as readable text", () => {
      const result = {
        selected: [
          { id: "1", type: "decision" as const, content: "Important decision", priorityScore: 100, sourceMessageId: "m1", rationale: "" },
        ],
        excluded: [],
        totalScore: 100,
        coveragePercent: 100,
        compositeRationale: "Full coverage",
      };
      
      const formatted = formatJudgmentResult(result);
      
      expect(formatted).toContain("JUDGMENT RESULT");
      expect(formatted).toContain("Selected: 1 items");
      expect(formatted).toContain("decision");
    });
  });
});
