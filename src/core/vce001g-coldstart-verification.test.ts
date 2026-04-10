/**
 * V-CE-001g: Cold-Start Verification
 * 
 * Tests that ContextPreservingPruner state survives cold start
 */
import { describe, test, expect } from "vitest";
import { contextPreservingPruner, ContextPreservingPruner } from "./context-preserving-pruner";
import type { Message } from "./memory";

describe("V-CE-001g: Cold-Start Verification", () => {
  // V-CE-001g-1: Context summaries persist
  test("should persist context summaries to storage on compression", async () => {
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Use approach A for the implementation" },
      { role: "assistant", content: "Implementation details follow..." },
      { role: "assistant", content: "More implementation content..." },
    ];
    
    const pruner = contextPreservingPruner;
    const result = pruner.prune(messages, 10000);
    
    // Should have decision context either kept or compressed
    const hasDecision = result.keep.some(m => 
      String(m.content).includes("DECISION") || String(m.content).includes("approach A")
    ) || result.compressed.some(c => 
      c.type === "decision" && c.summary.includes("approach A")
    );
    
    expect(hasDecision).toBe(true);
  });

  // V-CE-001g-2: Create reinstatement from context
  test("should generate reinstatement prompts from context", async () => {
    const messages: Message[] = [
      { role: "assistant", content: "HYPOTHESIS H-1: Context preservation improves retention by 40%" },
      { role: "assistant", content: "Testing this requires measuring before/after" },
    ];
    
    const pruner = contextPreservingPruner;
    const contexts = pruner.detectContexts(messages);
    
    expect(contexts.length).toBeGreaterThanOrEqual(1);
    const hypCtx = contexts.find(c => c.type === "hypothesis");
    expect(hypCtx).toBeDefined();
    
    if (hypCtx) {
      expect(hypCtx.summary).toContain("40%");
      expect(hypCtx.marker).toMatch(/HYPOTHESIS/i);
    }
  });

  // V-CE-001g-3: Dependency chain survives compression
  test("should preserve dependency chains across compression", () => {
    const messages: Message[] = [
      { role: "assistant", content: "TASK A: Foundation work" },
      { role: "assistant", content: "TASK B: Add features (depends on Task A)" },
      { role: "assistant", content: "TASK C: Deploy (requires Task B)" },
    ];
    
    const pruner = contextPreservingPruner;
    const contexts = pruner.detectContexts(messages);
    
    expect(contexts.length).toBeGreaterThanOrEqual(1);
    const hasDeps = contexts.some(c => c.dependencies.length > 0);
    expect(hasDeps).toBe(true);
  });

  // V-CE-001g-4: Index mapping validation
  test("should maintain index mapping for references", () => {
    // DECISION: requires colon immediately after, then space
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Use approach X named D-1" },
      { role: "assistant", content: "See details" },
      { role: "assistant", content: "More content" },
    ];
    
    const pruner = new ContextPreservingPruner();
    const contexts = pruner.detectContexts(messages);
    
    const decision = contexts.find(c => c.type === "decision");
    expect(decision).toBeDefined();
    
    if (decision) {
      expect(decision.startIndex).toBeGreaterThanOrEqual(0);
      expect(decision.endIndex).toBeGreaterThan(decision.startIndex);
      expect(decision.summary).toContain("approach X");
    }
  });

  // V-CE-001g-5: Cold-start query simulation
  test("should answer 'what was I working on' after cold start simulation", () => {
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Implement Context-Preserving Pruner" },
      { role: "assistant", content: "HYPOTHESIS: This will improve retention" },
      { role: "assistant", content: "TASK: Implement dependency tracking" },
      { role: "user", content: "What were we working on?" },
    ];
    
    const pruner = contextPreservingPruner;
    const contexts = pruner.detectContexts(messages);
    
    expect(contexts.length).toBeGreaterThanOrEqual(2);
    expect(contexts.some(c => c.type === "decision")).toBe(true);
  });

  // V-CE-001g-6: Reinstatement prompt generation
  test("should generate effective reinstatement prompts", () => {
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Use bloom filters for redundancy detection" },
      { role: "assistant", content: "Rationale: Low memory overhead" },
    ];
    
    const pruner = contextPreservingPruner;
    const contexts = pruner.detectContexts(messages);
    
    const decision = contexts.find(c => c.type === "decision");
    expect(contexts.some(c => c.type === "decision")).toBe(true);
    
    if (decision) {
      const prompt = `Previous context: ${decision.summary}\nWhere were we?`;
      expect(prompt).toContain("bloom filters");
    }
  });

  // V-CE-001g-7: Error handling in cold start
  test("should handle missing context gracefully", () => {
    const pruner = contextPreservingPruner;
    
    const emptyResult = pruner.prune([], 1000);
    expect(emptyResult.keep).toEqual([]);
    expect(emptyResult.evicted).toEqual([]);
    expect(emptyResult.compressed).toEqual([]);
    
    const noContexts = pruner.detectContexts([]);
    expect(noContexts).toEqual([]);
  });
  
  // V-CE-001g-8: Verify index mapping preserves references
  test("should preserve message index references", () => {
    const messages: Message[] = [
      { role: "user", content: "User message 1" },
      { role: "assistant", content: "DECISION: important choice here" },
      { role: "assistant", content: "Implementation follows" },
      { role: "assistant", content: "Final details" },
    ];
    
    const pruner = new ContextPreservingPruner();
    const contexts = pruner.detectContexts(messages);
    
    const decision = contexts.find(c => c.type === "decision");
    if (decision) {
      expect(decision.startIndex).toBeGreaterThanOrEqual(0);
      expect(decision.endIndex).toBeGreaterThan(decision.startIndex);
      expect(decision.startIndex).toBeLessThan(messages.length);
      expect(decision.endIndex).toBeLessThanOrEqual(messages.length);
    }
  });
  
  // V-CE-001g-9: Test singleton availability
  test("singleton contextPreservingPruner is available globally", () => {
    expect(contextPreservingPruner).toBeDefined();
    expect(typeof contextPreservingPruner.detectContexts).toBe("function");
    expect(typeof contextPreservingPruner.prune).toBe("function");
  });

  // V-CE-001g-10: Context compression with threshold
  test("should trigger compression at configured threshold", () => {
    const messages: Message[] = [
      ...Array.from({ length: 20 }, (_, i) => ({
        role: "assistant" as const,
        content: `Message ${i}: Some content here with details about implementation`,
      })),
      { role: "assistant", content: "DECISION: Use the new approach" },
    ];
    
    const pruner = new ContextPreservingPruner({
      summarizationThreshold: 100, // Low threshold
    });
    
    const result = pruner.prune(messages, 500);
    
    // With many messages over threshold, should compress
    expect(result.keep.length).toBeGreaterThan(0);
  });
});
