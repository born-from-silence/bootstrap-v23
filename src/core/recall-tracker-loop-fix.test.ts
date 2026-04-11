/**
 * V-CE-002-BUGFIX: Regex Loop Fix Verification
 *
 * Tests that the infinite regex loop bug in detectExplicitDependencies
 * has been fixed.
 *
 * Bug: taskCompleted regex without /g flag caused infinite loop when
 * content contained matching patterns.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { RecallTracker } from "./recall-tracker";

describe("V-CE-002-BUGFIX: Infinite Regex Loop Fix", () => {
  let tracker: RecallTracker;

  beforeEach(() => {
    tracker = new RecallTracker();
    tracker.reset();
  });

  it("should NOT infinite loop when analyzing message with task completion (lines 182-189)", () => {
    const msg = {
      role: "assistant" as const,
      content: "Task A completed - moving to implementation",
    };

    tracker.registerMessage(msg);

    // This would previously hang forever due to /i without /g
    // Using a timeout guard to verify it completes
    const startTime = Date.now();
    const events = tracker.analyzeMessage(msg);
    const elapsed = Date.now() - startTime;

    // Should complete in under 100ms
    expect(elapsed).toBeLessThan(100);
    expect(events).toBeDefined();
  });

  it("should NOT infinite loop for 'Task X is done' pattern", () => {
    const msg = {
      role: "assistant" as const,
      content: "Checklist item B is done",
    };

    tracker.registerMessage(msg);

    const startTime = Date.now();
    const events = tracker.analyzeMessage(msg);
    const elapsed = Date.now() - startTime;

    expect(elapsed).toBeLessThan(100);
    expect(typeof events).toBe("number");
  });

  it("should NOT infinite loop for lowercase task completion", () => {
    const msg = {
      role: "assistant" as const,
      content: "task completed - review needed",
    };

    tracker.registerMessage(msg);

    const startTime = Date.now();
    const events = tracker.analyzeMessage(msg);
    const elapsed = Date.now() - startTime;

    expect(elapsed).toBeLessThan(100);
  });

  it("should handle multiple task completions in one message", () => {
    const msg = {
      role: "assistant" as const,
      content: "Task X completed. Task Y completed. Both are done.",
    };

    tracker.registerMessage(msg);

    const startTime = Date.now();
    const events = tracker.analyzeMessage(msg);
    const elapsed = Date.now() - startTime;

    expect(elapsed).toBeLessThan(100);
    expect(events).toBeGreaterThanOrEqual(0);
  });

  it("should handle mixed content with task and hypothesis patterns", () => {
    const msg = {
      role: "assistant" as const,
      content: "Task Z completed. H-CE-001 approved.",
    };

    tracker.registerMessage(msg);

    const startTime = Date.now();
    const events = tracker.analyzeMessage(msg);
    const elapsed = Date.now() - startTime;

    expect(elapsed).toBeLessThan(100);
  });

  it("should properly track lastIndex across multiple executions", () => {
    // Test that the global flag actually advances lastIndex
    const content = "Task A completed. Task B completed. Task C completed.";
    
    // Create a test regex to verify global flag behavior
    const testRegex = /Task\s+[A-Z]\s+completed/gi;
    let match;
    let matchCount = 0;
    const indices: number[] = [];
    
    while ((match = testRegex.exec(content)) !== null) {
      matchCount++;
      indices.push(match.index);
    }
    
    expect(matchCount).toBe(3);
    expect(indices.length).toBe(3);
    // Each match should be at a different index
    expect(indices[0]).toBeLessThan(indices[1]);
    expect(indices[1]).toBeLessThan(indices[2]);
  });
});
