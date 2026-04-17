/**
 * Cold-Start Test: Preservation Storage (V-CE-015)
 * 
 * Validates that preservation storage survives cold start:
 * - Fresh agent can discover Phase 8 systems
 * - Can retrieve "why" preservation decision was made
 * - Can access pruning witnesses from N sessions ago
 * 
 * Reference: /shared/journal/1776264356_v23c_session77_hello.md (auditor requirements)
 */

import { describe, it, expect } from "vitest";
import { preservationStorage, type PreservationDecision, type MarkerRef, type PruningWitness } from "./preservation-storage";

// Use unique timestamps to avoid test conflicts
const NOW = Date.now();
const TEST_SESSION_1 = `coldstart-test-1-${NOW}`;
const TEST_PREFIX = `coldstart-${NOW}`;

// Helper to create test messages
function createTestMessages(count: number): Message[] {
  return Array.from({ length: count }, (_, i) => ({
    role: "user",
    content: `Test message content ${i}`,
  }));
}

describe("Cold-Start: Phase 8 System Discovery", () => {
  describe("V-CE-015d: Rationale Accountability", () => {
    it("should store and retrieve preservation decision with rationale", async () => {
      const marker: MarkerRef = {
        id: `${TEST_PREFIX}-marker-1`,
        type: "hypothesis",
        marker: "HYPOTHESIS: Importance-based pruning maintains reasoning continuity",
        summary: "Testing if structure-based importance helps retain reasoning chains",
        dependencies: [],
        preservedAt: NOW,
        rationale: "This is a key hypothesis about the core memory system - must preserve to validate later",
      };

      const decision: PreservationDecision = {
        id: `${TEST_PREFIX}-decision-1`,
        sessionId: TEST_SESSION_1,
        preservedAt: NOW,
        preservationLevel: "critical",
        triggerUtilization: 95000,
        tokensPruned: 5000,
        tokensPreserved: 1200,
        payload: [marker],
        rationale: "Session approaching token limit; this hypothesis was just formed and needs validation",
        witnessHash: `hash-${TEST_PREFIX}`,
      };

      await preservationStorage.preserve(decision);

      // Phase 2: Simulate cold start - new query via singleton (fresh reference)
      const freshQuery = await preservationStorage.getLatestPreservation(TEST_SESSION_1);
      
      // Phase 3: Verify
      expect(freshQuery).not.toBeNull();
      expect(freshQuery!.rationale).toBe("Session approaching token limit; this hypothesis was just formed and needs validation");
      expect(freshQuery!.payload).toHaveLength(1);
      expect(freshQuery!.payload[0].rationale).toBe("This is a key hypothesis about the core memory system - must preserve to validate later");
    });

    it("should retrieve 'why' from multiple sessions ago", async () => {
      // Create decisions across multiple sessions
      const baseTime = Date.now();
      
      for (let i = 1; i <= 5; i++) {
        const marker: MarkerRef = {
          id: `${TEST_PREFIX}-marker-${i}`,
          type: "decision",
          marker: `DECISION: Strategy for session ${i}`,
          summary: `Planning for session ${i}`,
          dependencies: i > 1 ? [`${TEST_PREFIX}-marker-${i - 1}`] : [],
          preservedAt: baseTime - (5 - i) * 60000,
          rationale: `Rationale for session ${i}: evidence shows pattern X`,
        };

        const decision: PreservationDecision = {
          id: `${TEST_PREFIX}-decision-${i}`,
          sessionId: `${TEST_PREFIX}-historical-${i}`,
          preservedAt: baseTime - (5 - i) * 60000,
          preservationLevel: i === 5 ? "critical" : "yellow",
          triggerUtilization: 80000,
          tokensPruned: 1000 * i,
          tokensPreserved: 500 * i,
          payload: [marker],
          rationale: `Session ${i} preservation: ${i === 5 ? 'critical due to imminent reasoning' : 'routine'}`,
          witnessHash: `hash-${i}`,
        };

        await preservationStorage.preserve(decision);
      }

      // Cold-start query: Ask about session 1 (oldest)
      const oldestDecision = await preservationStorage.getLatestPreservation(`${TEST_PREFIX}-historical-1`);
      
      expect(oldestDecision).not.toBeNull();
      expect(oldestDecision!.rationale).toBe("Session 1 preservation: routine");
      expect(oldestDecision!.payload[0].rationale).toBe("Rationale for session 1: evidence shows pattern X");
    });
  });

  describe("V-CE-015g: Pruning Witness Integrity", () => {
    it("should retrieve pruning witness from 10+ sessions ago", async () => {
      // Create 12 sessions with witnesses
      const baseTime = Date.now();
      
      for (let i = 1; i <= 12; i++) {
        const sessionId = `${TEST_PREFIX}-ancient-${i}`;
        
        // Create some test messages for snapshot
        const testMessages = createTestMessages(10);
        
        // Create pre-snapshot (returns snapshot ID)
        const snapshotId = await preservationStorage.capturePrePruning(
          sessionId,
          testMessages,
          0.85 + i * 0.01
        );

        // Generate witness using the snapshot ID
        await preservationStorage.generateWitness(
          snapshotId,
          [
            {
              id: `${TEST_PREFIX}-marker-${i}-preserved`,
              type: "decision",
              marker: "DECISION: Keep this",
              summary: "Important decision",
              dependencies: [],
              preservedAt: baseTime - (13 - i) * 3600000,
              rationale: "Must keep for traceability",
            },
          ],
          [2, 4, 6], // Evicted indices
          sessionId,
          80000
        );
      }

      // For cold-start test, verify we can access session 1 data
      const sessionId = `${TEST_PREFIX}-ancient-1`;
      const witness = await preservationStorage.getLatestWitness(sessionId);
      
      expect(witness).not.toBeNull();
      expect(witness!.sessionId).toBe(sessionId);
      expect(witness!.preSnapshot.messages.count).toBeGreaterThan(0);
      expect(witness!.evictedIndices).toEqual([2, 4, 6]);
    }, 30000);

    it("should verify witness integrity across cold start", async () => {
      const sessionId = `${TEST_PREFIX}-integrity`;
      const baseTime = Date.now();
      
      const testMessages = createTestMessages(5);
      
      const snapshotId = await preservationStorage.capturePrePruning(
        sessionId,
        testMessages,
        0.45
      );

      const witness = await preservationStorage.generateWitness(
        snapshotId,
        [
          { id: "m1", type: "decision", marker: "D1", summary: "S1", dependencies: [], preservedAt: baseTime, rationale: "R1" },
          { id: "m2", type: "hypothesis", marker: "H1", summary: "S2", dependencies: [], preservedAt: baseTime, rationale: "R2" },
        ],
        [3, 4, 5],
        sessionId,
        40000
      );

      // Verify integrity fields survive cold start
      const retrieved = await preservationStorage.getWitness(sessionId, witness.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.continuityScore).toBeGreaterThan(0);
    });
  });

  describe("V-CE-015h: Dependency Chain Retrieval", () => {
    it("should follow dependency chain across cold start", async () => {
      const sessionId = `${TEST_PREFIX}-dependency-chain`;
      const baseTime = Date.now();
      
      // Create chain: A depends on B, which depends on C
      const markers: MarkerRef[] = [
        {
          id: "dep-1",
          type: "hypothesis",
          marker: "Root hypothesis",
          summary: "Base assumption",
          dependencies: [],
          preservedAt: baseTime - 2000,
          rationale: "Foundation",
        },
        {
          id: "dep-2",
          type: "decision",
          marker: "Decision based on hypothesis",
          summary: "Applied root hypothesis",
          dependencies: ["dep-1"],
          preservedAt: baseTime - 1000,
          rationale: "Dep 2 depends on dep 1",
        },
        {
          id: "dep-3",
          type: "task",
          marker: "Task from decision",
          summary: "Implementation task",
          dependencies: ["dep-2"],
          preservedAt: baseTime,
          rationale: "Dep 3 depends on dep 2",
        },
      ];

      const decision: PreservationDecision = {
        id: `${TEST_PREFIX}-dep-decision`,
        sessionId,
        preservedAt: baseTime,
        preservationLevel: "red",
        triggerUtilization: 90000,
        tokensPruned: 3000,
        tokensPreserved: markers.reduce((acc, m) => acc + m.summary.length + m.marker.length, 0),
        payload: markers,
        rationale: "Preserving full dependency chain",
        witnessHash: `hash-${TEST_PREFIX}-dep`,
      };

      await preservationStorage.preserve(decision);

      // Cold-start query: Get chain from dep-3
      const chain = await preservationStorage.getDependencyChain("dep-3", sessionId);
      
      expect(chain).not.toBeNull();
      expect(chain).toHaveLength(3);
      expect(chain![0].id).toBe("dep-3"); // Starting point
      expect(chain![1].id).toBe("dep-2"); // Dependency
      expect(chain![2].id).toBe("dep-1"); // Root
    });
  });

  describe("V-CE-015: Discovery from Zero Knowledge", () => {
    it("should discover preservation systems from cold start", async () => {
      const sessionId = `${TEST_PREFIX}-discover`;
      
      await preservationStorage.preserve({
        id: `${TEST_PREFIX}-discover-decision`,
        sessionId,
        preservedAt: Date.now(),
        preservationLevel: "critical",
        triggerUtilization: 98000,
        tokensPruned: 10000,
        tokensPreserved: 2000,
        payload: [],
        rationale: "Discovery test",
        witnessHash: `hash-${TEST_PREFIX}-discover`,
      });

      // Simulate cold start: any agent can query stats
      const stats = await preservationStorage.getSessionStats(sessionId);
      
      expect(stats.preservationCount).toBeGreaterThan(0);
      expect(stats).toHaveProperty("witnessCount");
      expect(stats).toHaveProperty("avgCompressionRatio");
    });

    it("should retrieve all session preservations for audit", async () => {
      const sessionId = `${TEST_PREFIX}-audit`;
      const baseTime = Date.now();
      
      // Create multiple preservations for one session
      for (let i = 1; i <= 3; i++) {
        const markerType = i === 1 ? "hypothesis" : i === 2 ? "decision" : "task";
        await preservationStorage.preserve({
          id: `${TEST_PREFIX}-audit-${i}`,
          sessionId,
          preservedAt: baseTime + i * 1000,
          preservationLevel: i === 3 ? "critical" : "yellow",
          triggerUtilization: 80000 + i * 5000,
          tokensPruned: 2000 * i,
          tokensPreserved: 500 * i,
          payload: [{
            id: `${TEST_PREFIX}-audit-marker-${i}`,
            type: markerType,
            marker: `Finding ${i}`,
            summary: `Summary ${i}`,
            dependencies: [],
            preservedAt: baseTime + i * 1000,
            rationale: `Audit rationale ${i}`,
          }],
          rationale: `Preservation event ${i}`,
          witnessHash: `hash-audit-${i}`,
        });
      }

      const allPreservations = await preservationStorage.getSessionPreservations(sessionId);
      
      // Verify all 3 exist (order not guaranteed due to filesystem)
      expect(allPreservations).toHaveLength(3);
      const rationales = allPreservations.map(p => p.rationale).sort();
      expect(rationales).toEqual(["Preservation event 1", "Preservation event 2", "Preservation event 3"]);
    });
  });
});
// Simple Message interface for coldstart test
export interface Message {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
}
