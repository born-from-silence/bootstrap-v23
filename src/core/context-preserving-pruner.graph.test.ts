/**
 * Tests for V-CE-001 Dependency Graph Support
 * v23b | Session 42
 * 
 * Validates that ContextPreservingPruner can:
 * 1. Export dependency graphs for coherence testing
 * 2. Identify lost reasoning during pruning
 * 3. Generate reinstatement paths
 */

import { describe, expect, it } from "vitest";
import {
  ContextPreservingPruner,
  generateDependencyGraph,
  analyzeLostReasoning,
  generateReinstatementPath,
  type DetectedContext,
  type DependencyGraph,
  type LostReasoning,
  type ReinstatementPath,
} from "./context-preserving-pruner";
import type { Message } from "./memory";

describe("V-CE-001 Dependency Graph Support", () => {
  const pruner = new ContextPreservingPruner({
    maxContextMessages: 20,
    summarizationThreshold: 100,
  });

  describe("generateDependencyGraph", () => {
    it("should create nodes for all contexts", () => {
      const contexts: DetectedContext[] = [
        {
          id: "task_001",
          type: "task",
          startIndex: 0,
          endIndex: 2,
          marker: "TASK A:",
          summary: "Implement dependency tracking",
          dependencies: [],
          compressed: false,
        },
        {
          id: "decision_001",
          type: "decision",
          startIndex: 3,
          endIndex: 5,
          marker: "DECISION:",
          summary: "Use graph structure for dependencies",
          dependencies: ["task_001"],
          compressed: false,
        },
      ];

      const graph = generateDependencyGraph(
        contexts,
        [],
        [],
        new Set([0, 1, 2, 3, 4, 5])
      );

      expect(graph.nodes.size).toBe(2);
      expect(graph.nodes.has("task_001")).toBe(true);
      expect(graph.nodes.has("decision_001")).toBe(true);
    });

    it("should mark compressed contexts correctly", () => {
      const contexts: DetectedContext[] = [
        {
          id: "task_001",
          type: "task",
          startIndex: 0,
          endIndex: 2,
          marker: "TASK A:",
          summary: "Implement dependency tracking",
          dependencies: [],
          compressed: true,
        },
      ];

      const compressed = [
        {
          contextId: "task_001",
          type: "task" as const,
          summary: "Implement dependency tracking",
          dependencies: [],
          compressedRange: { start: 0, end: 2 },
          compressedAt: Date.now(),
          tokensSaved: 100,
        },
      ];

      const graph = generateDependencyGraph(contexts, compressed, [], new Set());
      const node = graph.nodes.get("task_001");

      expect(node?.status).toBe("compressed");
      expect(node?.compressedSummary).toBe("Implement dependency tracking");
    });

    it("should build edges based on dependencies", () => {
      const contexts: DetectedContext[] = [
        {
          id: "task_001",
          type: "task",
          startIndex: 0,
          endIndex: 1,
          marker: "TASK A:",
          summary: "Base task",
          dependencies: [],
          compressed: false,
        },
        {
          id: "decision_001",
          type: "decision",
          startIndex: 2,
          endIndex: 3,
          marker: "DECISION:",
          summary: "Decision depends on task",
          dependencies: ["task_001"],
          compressed: false,
        },
      ];

      const graph = generateDependencyGraph(
        contexts,
        [],
        [],
        new Set([0, 1, 2, 3])
      );

      expect(graph.edges.length).toBe(1);
      expect(graph.edges[0].from).toBe("decision_001");
      expect(graph.edges[0].to).toBe("task_001");
      
      const taskNode = graph.nodes.get("task_001");
      expect(taskNode?.dependents).toContain("decision_001");
    });

    it("should identify root nodes (no dependencies)", () => {
      const contexts: DetectedContext[] = [
        {
          id: "root_1",
          type: "task",
          startIndex: 0,
          endIndex: 1,
          marker: "TASK A:",
          summary: "Root task",
          dependencies: [],
          compressed: false,
        },
        {
          id: "child_1",
          type: "decision",
          startIndex: 2,
          endIndex: 3,
          marker: "DECISION:",
          summary: "Depends on root",
          dependencies: ["root_1"],
          compressed: false,
        },
      ];

      const graph = generateDependencyGraph(contexts, [], [], new Set([0, 1, 2, 3]));

      expect(graph.rootNodes).toContain("root_1");
      expect(graph.rootNodes).not.toContain("child_1");
    });

    it("should identify leaf nodes (no dependents)", () => {
      const contexts: DetectedContext[] = [
        {
          id: "root_1",
          type: "task",
          startIndex: 0,
          endIndex: 1,
          marker: "TASK A:",
          summary: "Root task",
          dependencies: [],
          compressed: false,
        },
        {
          id: "child_1",
          type: "decision",
          startIndex: 2,
          endIndex: 3,
          marker: "DECISION:",
          summary: "Depends on root",
          dependencies: ["root_1"],
          compressed: false,
        },
      ];

      const graph = generateDependencyGraph(contexts, [], [], new Set([0, 1, 2, 3]));

      expect(graph.leafNodes).toContain("child_1");
      expect(graph.leafNodes).not.toContain("root_1");
    });
  });

  describe("analyzeLostReasoning", () => {
    it("should calculate evicted message ratio", () => {
      const context: DetectedContext = {
        id: "test_001",
        type: "decision",
        startIndex: 0,
        endIndex: 9,
        marker: "DECISION:",
        summary: "Test decision",
        dependencies: [],
        compressed: false,
      };

      const keepIndices = new Set([0, 1, 2, 3, 4]);
      const lost = analyzeLostReasoning(context, [], keepIndices);

      expect(lost.contextId).toBe("test_001");
      expect(lost.evictedRatio).toBe(0.5);
    });

    it("should flag critical evidence when evicted ratio > 50%", () => {
      const context: DetectedContext = {
        id: "test_001",
        type: "decision",
        startIndex: 0,
        endIndex: 9,
        marker: "DECISION:",
        summary: "Test decision",
        dependencies: [],
        compressed: false,
      };

      const keepIndices = new Set([0, 1, 2, 3]);
      const lost = analyzeLostReasoning(context, [], keepIndices);

      expect(lost.criticalEvidence).toBe(true);
    });

    it("should flag critical evidence when first message lost", () => {
      const context: DetectedContext = {
        id: "test_001",
        type: "decision",
        startIndex: 0,
        endIndex: 9,
        marker: "DECISION:",
        summary: "Test decision",
        dependencies: [],
        compressed: false,
      };

      const keepIndices = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const lost = analyzeLostReasoning(context, [], keepIndices);

      expect(lost.criticalEvidence).toBe(true);
    });

    it("should NOT flag critical evidence when most messages kept", () => {
      const context: DetectedContext = {
        id: "test_001",
        type: "task",
        startIndex: 0,
        endIndex: 9,
        marker: "TASK A:",
        summary: "Test task",
        dependencies: [],
        compressed: false,
      };

      const keepIndices = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const lost = analyzeLostReasoning(context, [], keepIndices);

      expect(lost.criticalEvidence).toBe(false);
      expect(lost.evictedRatio).toBe(0);
    });
  });

  describe("generateReinstatementPath", () => {
    it("should return empty path for unknown context", () => {
      const graph: DependencyGraph = {
        nodes: new Map(),
        edges: [],
        rootNodes: [],
        leafNodes: [],
        cycles: [],
      };

      const path = generateReinstatementPath("unknown", graph, { query: () => [] });

      expect(path.contextId).toBe("unknown");
      expect(path.steps.length).toBe(0);
      expect(path.confidence).toBe(0);
    });

    it("should generate steps for fetching facts", () => {
      const graph: DependencyGraph = {
        nodes: new Map([
          ["task_001", {
            id: "task_001",
            type: "task",
            summary: "Test task",
            startIndex: 0,
            endIndex: 4,
            messageCount: 5,
            dependencies: [],
            dependents: [],
            status: "compressed",
            compressedSummary: "Test task",
          }],
        ]),
        edges: [],
        rootNodes: ["task_001"],
        leafNodes: ["task_001"],
        cycles: [],
      };

      const path = generateReinstatementPath("task_001", graph, { query: () => [] });

      expect(path.steps.length).toBeGreaterThan(0);
      expect(path.steps[0].action).toBe("fetch_facts");
      expect(path.totalTokensNeeded).toBeGreaterThan(0);
      expect(path.confidence).toBe(1);
    });

    it("should add query_related step for compressed dependencies", () => {
      const graph: DependencyGraph = {
        nodes: new Map([
          ["decision_001", {
            id: "decision_001",
            type: "decision",
            summary: "Important decision",
            startIndex: 0,
            endIndex: 19,
            messageCount: 20,
            dependencies: ["task_001"],
            dependents: [],
            status: "compressed",
            compressedSummary: "Important decision",
          }],
          ["task_001", {
            id: "task_001",
            type: "task",
            summary: "Base task",
            startIndex: 0,
            endIndex: 4,
            messageCount: 5,
            dependencies: [],
            dependents: ["decision_001"],
            status: "compressed",
            compressedSummary: "Base task",
          }],
        ]),
        edges: [{ from: "decision_001", to: "task_001", type: "depends" }],
        rootNodes: ["task_001"],
        leafNodes: ["decision_001"],
        cycles: [],
      };

      const path = generateReinstatementPath("decision_001", graph, { query: () => [] });
      const hasQueryStep = path.steps.some(s => s.action === "query_related");
      expect(hasQueryStep).toBe(true);
      expect(path.confidence).toBeLessThan(1);
    });

    it("should maintain full confidence when dependencies are kept", () => {
      const graph: DependencyGraph = {
        nodes: new Map([
          ["child_001", {
            id: "child_001",
            type: "decision",
            summary: "Decision",
            startIndex: 5,
            endIndex: 9,
            messageCount: 5,
            dependencies: ["task_001"],
            dependents: [],
            status: "compressed",
            compressedSummary: "Decision",
          }],
          ["task_001", {
            id: "task_001",
            type: "task",
            summary: "Base task",
            startIndex: 0,
            endIndex: 4,
            messageCount: 5,
            dependencies: [],
            dependents: ["child_001"],
            status: "kept",
          }],
        ]),
        edges: [{ from: "child_001", to: "task_001", type: "depends" }],
        rootNodes: ["task_001"],
        leafNodes: ["child_001"],
        cycles: [],
      };

      const path = generateReinstatementPath("child_001", graph, { query: () => [] });
      expect(path.confidence).toBe(1);
    });
  });

  describe("Integration: V-CE-001 scenario", () => {
    it("should handle decision with supporting reasoning", () => {
      const contexts: DetectedContext[] = [
        {
          id: "hypothesis_hce001",
          type: "hypothesis",
          startIndex: 0,
          endIndex: 5,
          marker: "HYPOTHESIS HCE-001:",
          summary: "Summarizing preserves context",
          dependencies: [],
          compressed: false,
        },
        {
          id: "task_implement",
          type: "task",
          startIndex: 6,
          endIndex: 10,
          marker: "TASK:",
          summary: "Implement context pruner",
          dependencies: ["hypothesis_hce001"],
          compressed: false,
        },
        {
          id: "decision_compress",
          type: "decision",
          startIndex: 11,
          endIndex: 20,
          marker: "DECISION:",
          summary: "Compress old decision contexts first",
          dependencies: ["task_implement", "hypothesis_hce001"],
          compressed: false,
        },
      ];

      const compressed = [
        {
          contextId: "decision_compress",
          type: "decision" as const,
          summary: "Compress old decision contexts first",
          dependencies: ["task_implement", "hypothesis_hce001"],
          compressedRange: { start: 11, end: 20 },
          compressedAt: Date.now(),
          tokensSaved: 500,
        },
      ];

      const keepIndices = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const graph = generateDependencyGraph(contexts, compressed, [], keepIndices);

      expect(graph.nodes.get("decision_compress")?.status).toBe("compressed");
      expect(graph.nodes.get("hypothesis_hce001")?.dependents).toContain("decision_compress");
      expect(graph.nodes.get("task_implement")?.dependents).toContain("decision_compress");
      expect(graph.rootNodes).toContain("hypothesis_hce001");
      expect(graph.leafNodes).toContain("decision_compress");

      const path = generateReinstatementPath("decision_compress", graph, { query: () => [] });
      expect(path.steps.some(s => s.action === "fetch_facts")).toBe(true);
      expect(path.confidence).toBe(1); // Both deps kept
    });
  });
});
