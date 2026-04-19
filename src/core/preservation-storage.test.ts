/**
 * V-CE-015: Preservation Storage Tests
 * Tests for continuous existence preservation infrastructure
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  PreservationStorage,
  type MarkerRef,
  type PreservationDecision,
  type PruningWitness,
  extractMarkers,
} from "./preservation-storage";
import * as fs from "fs";
import * as path from "path";

// Use unique test dirs per session to avoid conflicts
const TEST_SESSION_1 = "test-session-1-" + Date.now();
const TEST_SESSION_2 = "test-session-2-" + Date.now();
const TEST_SESSION_3 = "test-session-3-" + Date.now();

describe("V-CE-015: Preservation Storage", () => {
  let storage: PreservationStorage;

  beforeEach(() => {
    // Fresh storage for each test
    storage = new PreservationStorage();
  });

  afterEach(async () => {
    // Cleanup any test directories
    const dirs = [
      path.join("data", "coherence", TEST_SESSION_1),
      path.join("data", "coherence", TEST_SESSION_2),
      path.join("data", "coherence", TEST_SESSION_3),
      path.join("data", "preservation", TEST_SESSION_1),
      path.join("data", "preservation", TEST_SESSION_2),
      path.join("data", "preservation", TEST_SESSION_3),
    ];
    for (const dir of dirs) {
      try {
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      } catch {}
    }
  });

  describe("V-CE-015d: Preservation Decision Storage", () => {
    it("should store and retrieve a preservation decision", async () => {
      const decision: PreservationDecision = {
        id: "test-001",
        sessionId: TEST_SESSION_1,
        preservedAt: Date.now(),
        preservationLevel: "yellow",
        triggerUtilization: 0.85,
        tokensPruned: 1000,
        tokensPreserved: 500,
        payload: [
          {
            id: "marker-001",
            type: "decision",
            marker: "DECISION-001",
            summary: "Test decision",
            dependencies: [],
            preservedAt: Date.now(),
            rationale: "Critical decision for task continuity",
          },
        ],
        rationale: "Preserved active task context",
        witnessHash: "hash_abc123",
      };

      await storage.preserve(decision);
      const retrieved = await storage.getPreservation("test-001", TEST_SESSION_1);

      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe("test-001");
      expect(retrieved?.preservationLevel).toBe("yellow");
      expect(retrieved?.rationale).toBe("Preserved active task context");
      expect(retrieved?.payload.length).toBe(1);
      expect(retrieved?.payload[0].type).toBe("decision");
    });

    it("should get latest preservation by session", async () => {
      const now = Date.now();

      await storage.preserve({
        id: "old-001",
        sessionId: TEST_SESSION_1,
        preservedAt: now - 1000,
        preservationLevel: "yellow",
        triggerUtilization: 0.8,
        tokensPruned: 500,
        tokensPreserved: 200,
        payload: [],
        rationale: "Old",
        witnessHash: "hash_old",
      });

      await storage.preserve({
        id: "new-001",
        sessionId: TEST_SESSION_1,
        preservedAt: now,
        preservationLevel: "red",
        triggerUtilization: 0.9,
        tokensPruned: 1000,
        tokensPreserved: 400,
        payload: [],
        rationale: "New",
        witnessHash: "hash_new",
      });

      const latest = await storage.getLatestPreservation(TEST_SESSION_1);
      expect(latest?.id).toBe("new-001");
      expect(latest?.rationale).toBe("New");
    });

    it("should retrieve preservations by level", 30000, async () => {
      // Each session gets its own ID to ensure clean isolation
      await storage.preserve({
        id: "yellow-001",
        sessionId: TEST_SESSION_1,
        preservedAt: Date.now(),
        preservationLevel: "yellow",
        triggerUtilization: 0.8,
        tokensPruned: 500,
        tokensPreserved: 200,
        payload: [],
        rationale: "Yellow level",
        witnessHash: "hash1",
      });

      await storage.preserve({
        id: "red-001",
        sessionId: TEST_SESSION_2,
        preservedAt: Date.now(),
        preservationLevel: "red", 
        triggerUtilization: 0.9,
        tokensPruned: 800,
        tokensPreserved: 300,
        payload: [],
        rationale: "Red level",
        witnessHash: "hash2",
      });

      await storage.preserve({
        id: "critical-001",
        sessionId: TEST_SESSION_3,
        preservedAt: Date.now(),
        preservationLevel: "critical",
        triggerUtilization: 0.95,
        tokensPruned: 1500,
        tokensPreserved: 500,
        payload: [],
        rationale: "Critical level",
        witnessHash: "hash3",
      });

      const yellow = await storage.getPreservationsByLevel("yellow");
      const reds = await storage.getPreservationsByLevel("red");
      const criticals = await storage.getPreservationsByLevel("critical");

      // Should find at least our test entries among potentially others
      expect(yellow.some((p) => p.id === "yellow-001")).toBe(true);
      expect(reds.some((p) => p.id === "red-001")).toBe(true);
      expect(criticals.some((p) => p.id === "critical-001")).toBe(true);
    });
  });

  describe("V-CE-015g: Pre/Post Pruning Witness", () => {
    it("should capture pre-pruning snapshot", async () => {
      type Message = { role: "user" | "assistant"; content: string; timestamp: number };
      const messages: Message[] = [
        { role: "user", content: "DECISION: Test decision 123", timestamp: Date.now() },
        { role: "assistant", content: "Response", timestamp: Date.now() },
      ];

      const snapshotId = await storage.capturePrePruning(TEST_SESSION_1, messages, 0.85);
      expect(snapshotId).toMatch(/^pre_test-session-1-/);

      const snapshot = await storage.getPreSnapshot(snapshotId);
      expect(snapshot).not.toBeNull();
      expect(snapshot?.sessionId).toBe(TEST_SESSION_1);
      expect(snapshot?.utilization).toBe(0.85);
      expect(snapshot?.messages.count).toBe(2);
    });

    it("should generate witness after pruning", async () => {
      type Message = { role: "user" | "assistant"; content: string; timestamp: number };
      const messages: Message[] = [
        { role: "user", content: "DECISION: Important decision", timestamp: Date.now() },
        { role: "assistant", content: "HYPOTHESIS: Test hypothesis", timestamp: Date.now() },
        { role: "user", content: "Regular message", timestamp: Date.now() },
      ];

      const snapshotId = await storage.capturePrePruning(TEST_SESSION_2, messages, 0.9);
      const markers: MarkerRef[] = [
        {
          id: "marker-1",
          type: "decision",
          marker: "DECISION: Important decision",
          summary: "Important decision",
          dependencies: [],
          preservedAt: Date.now(),
          rationale: "Critical for task continuity",
        },
      ];

      const witness = await storage.generateWitness(
        snapshotId,
        markers,
        [2], // evicted index 2
        TEST_SESSION_2,
        0.75
      );

      expect(witness).not.toBeNull();
      expect(witness?.id).toMatch(/^witness_test-session-2-/);
      expect(witness?.preserved.length).toBe(1);
      expect(witness?.evictedIndices).toContain(2);
      expect(witness?.postSummary.preserved).toEqual(markers);
      expect(witness?.continuityScore).toBeGreaterThan(0);
    });
  });

  describe("V-CE-015h: Coherence Verification", () => {
    it("should calculate continuity score based on markers preserved", async () => {
      type Message = { role: "user" | "assistant"; content: string; timestamp: number };
      const messages: Message[] = [
        { role: "user", content: "DECISION: D1", timestamp: Date.now() },
        { role: "user", content: "DECISION: D2", timestamp: Date.now() },
        { role: "user", content: "HYPOTHESIS: H1", timestamp: Date.now() },
        { role: "assistant", content: "Text", timestamp: Date.now() },
      ];

      const snapshotId = await storage.capturePrePruning(TEST_SESSION_1, messages, 0.85);

      const markers: MarkerRef[] = [
        {
          id: "m1",
          type: "decision",
          marker: "DECISION: D1",
          summary: "D1",
          dependencies: [],
          preservedAt: Date.now(),
          rationale: "Preserved",
        },
        {
          id: "m2",
          type: "decision",
          marker: "DECISION: D2",
          summary: "D2",
          dependencies: [],
          preservedAt: Date.now(),
          rationale: "Preserved",
        },
      ];

      const witness = await storage.generateWitness(
        snapshotId,
        markers,
        [3],
        TEST_SESSION_1,
        0.8
      );

      expect(witness?.continuityScore).toBeGreaterThan(0.6);
      expect(witness?.continuityScore).toBeLessThanOrEqual(1);
    });

    it("should detect critical gaps when markers are lost", async () => {
      type Message = { role: "user" | "assistant"; content: string; timestamp: number };
      const messages: Message[] = [
        { role: "user", content: "DECISION: Critical decision", timestamp: Date.now() },
      ];

      const snapshotId = await storage.capturePrePruning(TEST_SESSION_2, messages, 0.9);

      const witness = await storage.generateWitness(
        snapshotId,
        [], // empty markers
        [0],
        TEST_SESSION_2,
        0.9
      );

      expect(witness?.continuityScore).toBe(0);
    });
  });

  describe("Marker Extraction", () => {
    it("should extract DECISION markers", () => {
      const content = "DECISION: I will implement the storage layer first. Then test it.";
      const markers = extractMarkers(content);

      expect(markers.length).toBe(1);
      expect(markers[0].type).toBe("decision");
      expect(markers[0].text).toContain("implement the storage layer");
    });

    it("should extract HYPOTHESIS markers", () => {
      const content = "HYPOTHESIS: Structure preservation is more efficient than content preservation.";
      const markers = extractMarkers(content);

      expect(markers.length).toBe(1);
      expect(markers[0].type).toBe("hypothesis");
    });

    it("should extract TASK markers", () => {
      const content = "TASK: Create preservation storage test file.";
      const markers = extractMarkers(content);

      expect(markers.length).toBe(1);
      expect(markers[0].type).toBe("task");
    });

    it("should extract CONCLUSION markers", () => {
      const content = "CONCLUSION: The storage layer is working correctly.";
      const markers = extractMarkers(content);

      expect(markers.length).toBe(1);
      expect(markers[0].type).toBe("conclusion");
    });

    it("should extract multiple markers from same content", () => {
      const content = "DECISION: Use JSONL format for storage. HYPOTHESIS: This will be more efficient. TASK: Implement the storage layer.";
      const markers = extractMarkers(content);

      expect(markers.length).toBe(3);
    });

    it("should handle empty content", () => {
      const markers = extractMarkers("");
      expect(markers).toEqual([]);
    });

    it("should handle content without markers", () => {
      const markers = extractMarkers("This is just regular text without any markers.");
      expect(markers).toEqual([]);
    });
  });

  describe("V-CE-015i: Contradiction Detection Support", () => {
    it("should track dependency relationships between markers", async () => {
      const parent: MarkerRef = {
        id: "marker-parent",
        type: "decision",
        marker: "DECISION: Base decision",
        summary: "Base",
        dependencies: [],
        preservedAt: Date.now(),
        rationale: "Root",
      };

      const child: MarkerRef = {
        id: "marker-child",
        type: "decision",
        marker: "DECISION: Dependent decision",
        summary: "Dependent",
        dependencies: ["marker-parent"],
        preservedAt: Date.now(),
        rationale: "Depends on base",
      };

      await storage.preserve({
        id: "dep-test",
        sessionId: TEST_SESSION_1,
        preservedAt: Date.now(),
        preservationLevel: "yellow",
        triggerUtilization: 0.8,
        tokensPruned: 500,
        tokensPreserved: 200,
        payload: [parent, child],
        rationale: "With dependencies",
        witnessHash: "hash_dep",
      });

      const preserved = await storage.getPreservation("dep-test", TEST_SESSION_1);
      expect(preserved?.payload[0].id).toBe("marker-parent");
      expect(preserved?.payload[1].dependencies).toContain("marker-parent");
    });
  });
});
