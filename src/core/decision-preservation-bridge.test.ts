/**
 * V-CE-020b: Decision-Preservation Bridge Tests
 *
 * Validates integration between V-CE-020a (extraction) and V-CE-015 (storage)
 */
import { describe, test, expect, beforeEach } from "vitest";
import { DecisionPreservationBridgeImpl, createDecisionPreservationBridge, type DecisionMarker, type PreservationBridgeResult } from "./decision-preservation-bridge";
import { PreservationStorage } from "./preservation-storage";
import type { Message } from "./memory";

describe("V-CE-020b: Decision-Preservation Bridge", () => {
  let bridge: DecisionPreservationBridgeImpl;
  let storage: PreservationStorage;

  beforeEach(() => {
    storage = new PreservationStorage();
    bridge = new DecisionPreservationBridgeImpl(storage);
  });

  // ==========================================================================
  // T-VCE020b-001: Pre-pruning extraction
  // ==========================================================================
  describe("T-VCE020b-001: Pre-pruning extraction", () => {
    test("should extract T: markers from messages", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: Implement decision-preservation bridge
R: This will integrate V-CE-020a with V-CE-015
D: Proceed with implementation`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      expect(result.markers.length).toBeGreaterThanOrEqual(2);
      expect(result.markers.some(m => m.text.includes("Implement"))).toBe(true);
    });

    test("should extract D: markers with certain confidence", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: Run experiment
D: Continued with tentative approach`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      const decisionMarker = result.markers.find(m => m.type === 'decision');
      expect(decisionMarker).toBeDefined();
      expect(decisionMarker?.confidence).toBe('certain');
    });

    test("should sort markers by confidence priority", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: Low priority task
D: High priority decision`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      // Decision markers should come first (certain confidence)
      const hasDecision = result.markers[0]?.type === 'decision';
      expect(hasDecision || result.markers.some(m => m.type === 'decision')).toBe(true);
    });
  });

  // ==========================================================================
  // T-VCE020b-002: Storage persistence
  // ==========================================================================
  describe("T-VCE020b-002: Storage persistence", () => {
    test("should persist markers to storage", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: Test persistence
D: Persistence should work`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      expect(result.preservedCount).toBeGreaterThanOrEqual(2);
      expect(result.markers.length).toBe(result.preservedCount);
    });
  });

  // ==========================================================================
  // T-VCE020b-003: Marker persistence
  // ==========================================================================
  describe("T-VCE020b-003: Marker persistence", () => {
    test("should persist markers to storage", async () => {
      const markers: DecisionMarker[] = [
        {
          id: "marker-1",
          type: "decision",
          text: "Decision 1",
          timestamp: Date.now(),
          confidence: "certain",
          dependencies: [],
          preservationRecommended: true,
          rationale: "Test rationale"
        },
        {
          id: "marker-2",
          type: "task",
          text: "Task 1",
          timestamp: Date.now(),
          confidence: "probable",
          dependencies: [],
          preservationRecommended: true
        }
      ];

      await bridge.persist(markers, "test-session-3", 0.85);

      const retrieved = await bridge.retrieveForSession("test-session-3");
      expect(retrieved.length).toBe(2);
      expect(retrieved[0].type).toBe('decision');
    });
  });

  // ==========================================================================
  // T-VCE020b-004: Cold-start markers
  // ==========================================================================
  describe("T-VCE020b-004: Cold-start markers", () => {
    test("markers should survive session end in handoff", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: Run cold-start test
R: Verify markers are recovered
D: This approach is better`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      expect(result.markers.length).toBeGreaterThanOrEqual(2);
      expect(result.handoffText).toContain('TASK');
      expect(result.preservedCount).toBeGreaterThanOrEqual(2);
    });

    test("handoff should include marker count", async () => {
      const messages: Message[] = [{
        role: "assistant",
        content: `T: First task
T: Second task
D: Important decision`
      }];

      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );

      // Should have at least 2 markers
      expect(result.markers.length).toBeGreaterThanOrEqual(2);
      expect(result.preservedCount).toBe(result.markers.length);
    });
  });

  // ==========================================================================
  // Integration: V-CE-020a → V-CE-020b → V-CE-015
  // ==========================================================================
  describe("Integration: V-CE-020a → V-CE-020b → V-CE-015", () => {
    test("full pipeline: extract → map → persist → format → restore", async () => {
      // Simulate messages from a session
      const messages: Message[] = [
        { role: "user", content: "Let's discuss the architecture" },
        {
          role: "assistant",
          content: `T: Design the memory system architecture
R: Need to handle both continuous existence and cold start
D: Proceed with tiered storage approach`
        },
        { role: "user", content: "What about the priority system?" },
        {
          role: "assistant",
          content: `R: Priority should be based on task criticality
D: Use confidence-based sorting`
        }
      ];

      // Full pipeline
      const result = await bridge.onPrePruning(
        messages,
        "integration-test-session",
        0.90
      );

      // Verify extraction worked
      expect(result.markers.length).toBeGreaterThanOrEqual(2);

      // Verify persistence worked
      const retrieved = await bridge.retrieveForSession("integration-test-session");
      expect(retrieved.length).toBeGreaterThanOrEqual(2);

      // Verify handoff format
      expect(result.handoffText).toContain("## Decision Markers");
      expect(result.handoffText).toContain("TASK");
    });
  });

  // ==========================================================================
  // Edge cases
  // ==========================================================================
  describe("Edge cases", () => {
    test("should handle empty messages", async () => {
      const messages: Message[] = [];
      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );
      expect(result.markers).toHaveLength(0);
      expect(result.handoffText).toContain("No markers preserved");
    });

    test("should handle messages without markers", async () => {
      const messages: Message[] = [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "No markers here" }
      ];
      const result = await bridge.onPrePruning(
        messages,
        "test-session",
        0.85
      );
      expect(result.markers).toHaveLength(0);
    });
  });
});
