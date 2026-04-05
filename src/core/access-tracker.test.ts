/**
 * Tests for AccessTracker (M5a)
 */
import { describe, test, expect, beforeEach } from "vitest";
import { AccessTracker, type AccessStats } from "./access-tracker";
import type { SemanticMemory } from "./storage";

describe("M5a: AccessTracker", () => {
  let tracker: AccessTracker;

  beforeEach(() => {
    // Create fresh tracker with disabled flush timer for tests
    tracker = new AccessTracker({ flushInterval: 10000, maxQueueSize: 50 });
    tracker.clear();
  });

  describe("trackAccess", () => {
    test("should track first access", () => {
      tracker.trackAccess("mem-123", "search query");
      
      const stats = tracker.getStats("mem-123");
      expect(stats).toBeDefined();
      expect(stats!.accessCount).toBe(1);
      expect(stats!.firstAccessedAt).toBeDefined();
      expect(stats!.lastAccessedAt).toBeDefined();
    });

    test("should track multiple accesses", () => {
      tracker.trackAccess("mem-123");
      tracker.trackAccess("mem-123");
      tracker.trackAccess("mem-123");
      
      const stats = tracker.getStats("mem-123");
      expect(stats!.accessCount).toBe(3);
    });

    test("should track different memories independently", () => {
      tracker.trackAccess("mem-1");
      tracker.trackAccess("mem-2");
      tracker.trackAccess("mem-1");
      
      expect(tracker.getStats("mem-1")!.accessCount).toBe(2);
      expect(tracker.getStats("mem-2")!.accessCount).toBe(1);
    });
  });

  describe("hasBeenAccessed", () => {
    test("should return true for accessed memory", () => {
      tracker.trackAccess("mem-123");
      expect(tracker.hasBeenAccessed("mem-123")).toBe(true);
    });

    test("should return false for unaccessed memory", () => {
      expect(tracker.hasBeenAccessed("mem-999")).toBe(false);
    });
  });

  describe("getTrackedMemoryIds", () => {
    test("should return all tracked IDs", () => {
      tracker.trackAccess("mem-1");
      tracker.trackAccess("mem-2");
      tracker.trackAccess("mem-3");
      
      const ids = tracker.getTrackedMemoryIds();
      expect(ids).toContain("mem-1");
      expect(ids).toContain("mem-2");
      expect(ids).toContain("mem-3");
      expect(ids.length).toBe(3);
    });
  });

  describe("flush", () => {
    test("should return pending events", async () => {
      tracker.trackAccess("mem-1", "query-1");
      tracker.trackAccess("mem-2", "query-2");
      
      const events = await tracker.flush();
      
      expect(events.length).toBe(2);
      expect(events[0]!.memoryId).toBe("mem-1");
      expect(events[1]!.memoryId).toBe("mem-2");
    });

    test("should clear pending queue after flush", async () => {
      tracker.trackAccess("mem-1");
      await tracker.flush();
      
      expect(tracker.getPendingCount()).toBe(0);
    });

    test("should return empty if nothing pending", async () => {
      const events = await tracker.flush();
      expect(events).toEqual([]);
    });
  });

  describe("calculatePriority", () => {
    test("should calculate higher priority for important recent memory", () => {
      const recentImportant: SemanticMemory = {
        id: "mem-1",
        type: "decision",
        statement: "Important decision",
        status: "active",
        confidence: 0.9,
        provenance: ["msg-1"],
        sessionId: "session-1",
        created: Date.now(), // Just created
        updated: Date.now(),
        keywords: ["important"],
        // Importance 5 (implicit via type)
      };
      
      // Add importance field for test
      (recentImportant as any).importance = 5;
      
      const priority = tracker.calculatePriority(recentImportant);
      expect(priority).toBeGreaterThan(0.5);
    });

    test("should give higher priority to frequently accessed memory", () => {
      const memory: SemanticMemory = {
        id: "mem-1",
        type: "note",
        statement: "Some note",
        status: "active",
        confidence: 0.5,
        provenance: ["msg-1"],
        sessionId: "session-1",
        created: Date.now(),
        updated: Date.now(),
        keywords: [],
      };
      (memory as any).importance = 2;
      
      // Track access 10 times
      for (let i = 0; i < 10; i++) {
        tracker.trackAccess("mem-1");
      }
      
      const priority = tracker.calculatePriority(memory);
      
      // Access_norm should be maxed at 1.0 for 10 accesses
      expect(priority).toBeGreaterThan(0.2); // 0.2 is min access contribution
    });

    test("should give lower priority to old unaccessed memory", () => {
      const oldMemory: SemanticMemory = {
        id: "mem-old",
        type: "note",
        statement: "Old note",
        status: "active",
        confidence: 0.5,
        provenance: ["msg-old"],
        sessionId: "session-old",
        created: Date.now() - (1000 * 60 * 60 * 24 * 30), // 30 days old
        updated: Date.now() - (1000 * 60 * 60 * 24 * 30),
        keywords: [],
      };
      (oldMemory as any).importance = 1;
      
      const priority = tracker.calculatePriority(oldMemory);
      
      // Low importance + old + no accesses = low priority
      expect(priority).toBeLessThan(0.5);
    });
  });

  describe("sortByPriority", () => {
    test("should sort memories by priority (highest first)", () => {
      const memories: SemanticMemory[] = [
        {
          id: "mem-low",
          type: "note",
          statement: "Low priority",
          status: "active",
          confidence: 0.5,
          provenance: ["msg-1"],
          sessionId: "session-1",
          created: Date.now() - (1000 * 60 * 60 * 24 * 30), // Old
          updated: Date.now() - (1000 * 60 * 60 * 24 * 30),
          keywords: [],
        },
        {
          id: "mem-high",
          type: "decision",
          statement: "High priority",
          status: "active",
          confidence: 0.9,
          provenance: ["msg-2"],
          sessionId: "session-1",
          created: Date.now(), // Recent
          updated: Date.now(),
          keywords: ["important"],
        },
      ];
      (memories[0] as any).importance = 1;
      (memories[1] as any).importance = 5;
      
      // Access the high priority one
      tracker.trackAccess("mem-high");
      
      const sorted = tracker.sortByPriority(memories);
      
      expect(sorted[0]!.id).toBe("mem-high");
      expect(sorted[1]!.id).toBe("mem-low");
    });
  });

  describe("clear", () => {
    test("should clear all tracking data", () => {
      tracker.trackAccess("mem-1");
      tracker.trackAccess("mem-2");
      
      tracker.clear();
      
      expect(tracker.getStats("mem-1")).toBeUndefined();
      expect(tracker.getStats("mem-2")).toBeUndefined();
      expect(tracker.getPendingCount()).toBe(0);
    });
  });
});
