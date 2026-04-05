/**
 * Tests for SemanticStorage
 * 
 * Auditor requirements:
 * - testInject, testClear, testGetAll must work
 * - Importance assignment must be deterministic
 * - Semantic extraction must work on markers
 * - File storage must be inspectable
 */

import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import {
  SemanticStorage,
  assignImportance,
  extractSemanticContent,
  extractKeywords,
  type SemanticMemory,
  type MessageWithMeta,
} from "./storage";

import { config } from "../utils/config";
import fs from "node:fs/promises";
import path from "node:path";

// Track test cache directories for cleanup
const testCacheDirs: string[] = [];

describe("assignImportance", () => {
  it("marks system messages as importance 5", () => {
    const msg: MessageWithMeta = {
      id: "msg1",
      role: "system",
      content: "Some system message",
      sessionId: "session_123",
      messageIndex: 0,
    };
    expect(assignImportance(msg)).toBe(5);
  });

  it("marks DECISION: as importance 4", () => {
    const msg: MessageWithMeta = {
      id: "msg2",
      role: "assistant",
      content: "DECISION: Use hybrid importance scoring",
      sessionId: "session_123",
      messageIndex: 1,
    };
    expect(assignImportance(msg)).toBe(4);
  });

  it("marks HYPOTHESIS: as importance 4", () => {
    const msg: MessageWithMeta = {
      id: "msg3",
      role: "assistant",
      content: "HYPOTHESIS: Semantic compression outperforms FIFO",
      sessionId: "session_123",
      messageIndex: 2,
    };
    expect(assignImportance(msg)).toBe(4);
  });

  it("marks FINDING: as importance 4", () => {
    const msg: MessageWithMeta = {
      id: "msg4",
      role: "assistant",
      content: "FINDING: Rules-based extraction works",
      sessionId: "session_123",
      messageIndex: 3,
    };
    expect(assignImportance(msg)).toBe(4);
  });

  it("marks CONCLUSION: as importance 4", () => {
    const msg: MessageWithMeta = {
      id: "msg5",
      role: "assistant",
      content: "CONCLUSION: This is the final answer",
      sessionId: "session_123",
      messageIndex: 4,
    };
    expect(assignImportance(msg)).toBe(4);
  });

  it("marks [IMPORTANT] as importance 4", () => {
    const msg: MessageWithMeta = {
      id: "msg6",
      role: "assistant",
      content: "[IMPORTANT] This is critical",
      sessionId: "session_123",
      messageIndex: 5,
    };
    expect(assignImportance(msg)).toBe(4);
  });

  it("marks tool results as importance 3", () => {
    const msg: MessageWithMeta = {
      id: "msg7",
      role: "tool",
      content: "Result data",
      tool_call_id: "call_123",
      sessionId: "session_123",
      messageIndex: 6,
    };
    expect(assignImportance(msg)).toBe(3);
  });

  it("marks tool calls as importance 3", () => {
    const msg: MessageWithMeta = {
      id: "msg8",
      role: "assistant",
      content: "Calling tool...",
      tool_calls: [{ id: "call_123", name: "shell", arguments: {} }],
      sessionId: "session_123",
      messageIndex: 7,
    };
    expect(assignImportance(msg)).toBe(3);
  });

  it("defaults to importance 2 for regular messages", () => {
    const msg: MessageWithMeta = {
      id: "msg9",
      role: "assistant",
      content: "Just a regular message",
      sessionId: "session_123",
      messageIndex: 8,
    };
    expect(assignImportance(msg)).toBe(2);
  });

  it("is case insensitive for markers", () => {
    const msg: MessageWithMeta = {
      id: "msg10",
      role: "assistant",
      content: "decision: lowercase decision",
      sessionId: "session_123",
      messageIndex: 9,
    };
    expect(assignImportance(msg)).toBe(4);
  });
});

describe("extractSemanticContent", () => {
  it("extracts DECISION statements", () => {
    const msg: MessageWithMeta = {
      id: "msg1",
      role: "assistant",
      content: "DECISION: Use JSONL for storage",
      sessionId: "session_123",
      messageIndex: 0,
    };
    const result = extractSemanticContent(msg);
    expect(result).toBeTruthy();
    expect(result?.type).toBe("decision");
    expect(result?.statement).toBe("Use JSONL for storage");
    expect(result?.keywords?.length).toBeGreaterThan(0);
  });

  it("extracts HYPOTHESIS statements", () => {
    const msg: MessageWithMeta = {
      id: "msg2",
      role: "assistant",
      content: "HYPOTHESIS: Rule-based beats embedding retrieval",
      sessionId: "session_123",
      messageIndex: 1,
    };
    const result = extractSemanticContent(msg);
    expect(result?.type).toBe("hypothesis");
    expect(result?.statement).toBe("Rule-based beats embedding retrieval");
  });

  it("extracts FINDING statements", () => {
    const msg: MessageWithMeta = {
      id: "msg3",
      role: "assistant",
      content: "FINDING: Semantic extraction works at line-start",
      sessionId: "session_123",
      messageIndex: 2,
    };
    const result = extractSemanticContent(msg);
    expect(result?.type).toBe("finding");
    expect(result?.statement).toBe("Semantic extraction works at line-start");
  });

  it("maps CONCLUSION to finding type", () => {
    const msg: MessageWithMeta = {
      id: "msg4",
      role: "assistant",
      content: "CONCLUSION: Memory is transformation, not storage",
      sessionId: "session_123",
      messageIndex: 3,
    };
    const result = extractSemanticContent(msg);
    expect(result?.type).toBe("finding");
    expect(result?.statement).toBe("Memory is transformation, not storage");
  });

  it("returns null for non-semantic messages", () => {
    const msg: MessageWithMeta = {
      id: "msg5",
      role: "assistant",
      content: "Just a regular chat message",
      sessionId: "session_123",
      messageIndex: 4,
    };
    const result = extractSemanticContent(msg);
    expect(result).toBeNull();
  });

  it("returns null for messages without content", () => {
    const msg: MessageWithMeta = {
      id: "msg6",
      role: "assistant",
      sessionId: "session_123",
      messageIndex: 5,
    };
    const result = extractSemanticContent(msg);
    expect(result).toBeNull();
  });
});

describe("extractKeywords", () => {
  it("extracts meaningful keywords", () => {
    const text = "The quick brown fox jumps over the lazy dog";
    const keywords = extractKeywords(text);
    
    // Should exclude stop words (the, over, etc.)
    expect(keywords).not.toContain("the");
    expect(keywords).not.toContain("over");
    
    // Should include content words
    expect(keywords).toContain("quick");
    expect(keywords).toContain("brown");
    expect(keywords).toContain("fox");
    expect(keywords).toContain("jumps");
    expect(keywords).toContain("lazy");
    expect(keywords).toContain("dog");
  });

  it("removes short words", () => {
    const text = "a be cat dog run";
    const keywords = extractKeywords(text);
    expect(keywords).not.toContain("a");
    expect(keywords).not.toContain("be");
    expect(keywords).toContain("cat");
    expect(keywords).toContain("dog");
    expect(keywords).toContain("run");
  });

  it("deduplicates keywords", () => {
    const text = "the test test test";
    const keywords = extractKeywords(text);
    const testCount = keywords.filter(k => k === "test").length;
    expect(testCount).toBe(1);
  });
});

describe("SemanticStorage", () => {
  let storage: SemanticStorage;

  beforeEach(async () => {
    storage = new SemanticStorage();
    await storage.testClear();
    // Re-initialize after clear
    await storage.initialize();
  });

  describe("test hooks", () => {
    it("testInject stores a memory", async () => {
      const memory: SemanticMemory = {
        id: "test-1",
        type: "decision",
        statement: "Use hybrid importance",
        status: "active",
        confidence: 0.9,
        provenance: ["msg1"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["hybrid", "importance"],
      };

      await storage.testInject(memory);
      const all = await storage.testGetAll();
      
      expect(all.length).toBe(1);
      expect(all[0]!.id).toBe("test-1");
      expect(all[0]!.statement).toBe("Use hybrid importance");
    });

    it("testClear removes all memories", async () => {
      const memory: SemanticMemory = {
        id: "test-1",
        type: "decision",
        statement: "Test decision",
        status: "active",
        confidence: 0.9,
        provenance: ["msg1"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["test"],
      };

      await storage.testInject(memory);
      let all = await storage.testGetAll();
      expect(all.length).toBe(1);

      await storage.testClear();
      await storage.initialize(); // Re-initialize after clear
      all = await storage.testGetAll();
      expect(all.length).toBe(0);
    });

    it("testGetAll returns all stored memories", async () => {
      const m1: SemanticMemory = {
        id: "test-1",
        type: "decision",
        statement: "Decision 1",
        status: "active",
        confidence: 0.9,
        provenance: ["msg1"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["decision"],
      };
      
      const m2: SemanticMemory = {
        id: "test-2",
        type: "hypothesis",
        statement: "Hypothesis 1",
        status: "active",
        confidence: 0.7,
        provenance: ["msg2"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["hypothesis"],
      };

      await storage.testInject(m1);
      await storage.testInject(m2);

      const all = await storage.testGetAll();
      expect(all.length).toBe(2);
      
      const ids = all.map(m => m.id).sort();
      expect(ids).toEqual(["test-1", "test-2"]);
    });
  });

  describe("retrieval", () => {
    beforeEach(async () => {
      // Seed with test data
      const m1: SemanticMemory = {
        id: "dec-1",
        type: "decision",
        statement: "Use hybrid importance scoring",
        status: "active",
        confidence: 0.95,
        provenance: ["msg1"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["hybrid", "importance", "scoring"],
      };
      
      const m2: SemanticMemory = {
        id: "hyp-1",
        type: "hypothesis",
        statement: "Semantic compression outperforms FIFO",
        status: "active",
        confidence: 0.8,
        provenance: ["msg2"],
        sessionId: "session_test",
        created: Date.now() - 1000,
        updated: Date.now() - 1000,
        keywords: ["semantic", "compression", "fifo"],
      };

      await storage.testInject(m1);
      await storage.testInject(m2);
    });

    it("getByType returns only matching type", async () => {
      const decisions = await storage.getByType("decision");
      expect(decisions.length).toBe(1);
      expect(decisions[0]!.type).toBe("decision");
      
      const hypotheses = await storage.getByType("hypothesis");
      expect(hypotheses.length).toBe(1);
      expect(hypotheses[0]!.type).toBe("hypothesis");
    });

    it("searchByKeywords finds memories with keywords", async () => {
      const results = await storage.searchByKeywords(["hybrid"]);
      expect(results.length).toBe(1);
      expect(results[0]!.statement).toContain("hybrid");
    });

    it("searchByKeywords ORs multiple keywords", async () => {
      const results = await storage.searchByKeywords(["hybrid", "fifo"]);
      expect(results.length).toBe(2);
      
      const statements = results.map(r => r.statement);
      expect(statements).toContain("Use hybrid importance scoring");
      expect(statements).toContain("Semantic compression outperforms FIFO");
    });

    it("getRecent returns memories sorted by date", async () => {
      const recent = await storage.getRecent(1);
      expect(recent.length).toBe(1);
      expect(recent[0]!.statement).toBe("Use hybrid importance scoring");
    });

    it("getActive returns only active memories", async () => {
      // Add a superseded memory
      const m3: SemanticMemory = {
        id: "old-1",
        type: "decision",
        statement: "Use SQLite",
        status: "superseded",
        confidence: 0.3,
        provenance: ["msg3"],
        sessionId: "session_old",
        created: Date.now() - 10000,
        updated: Date.now() - 10000,
        keywords: ["sqlite"],
        relationships: {
          supersedes: [],
          contradicts: ["dec-1"],
        },
      };
      await storage.testInject(m3);

      const active = await storage.getActive();
      expect(active.length).toBe(2);
      
      const ids = active.map(m => m.id);
      expect(ids).toContain("dec-1");
      expect(ids).toContain("hyp-1");
      expect(ids).not.toContain("old-1");
    });

    it("buildContext returns formatted context with caveats", async () => {
      // Add a contradicting memory
      const m3: SemanticMemory = {
        id: "conflict-1",
        type: "decision",
        statement: "Use SQLite instead",
        status: "active",
        confidence: 0.6,
        provenance: ["msg4"],
        sessionId: "session_test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["sqlite"],
        relationships: {
          contradicts: ["dec-1"],
        },
      };
      await storage.testInject(m3);

      const result = await storage.buildContext();
      
      expect(result.context).toContain("Active Decisions");
      expect(result.context).toContain("Use hybrid importance scoring");
      expect(result.memories.length).toBe(3); // All active
      expect(result.caveats.length).toBeGreaterThan(0);
      expect(result.caveats.some(c => c.includes("contradicts"))).toBe(true);
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThan(1);
    });
  });

  describe("caveats", () => {
    it("detects conflicting memories", async () => {
      const m1: SemanticMemory = {
        id: "dec-1",
        type: "decision",
        statement: "Use Redis",
        status: "active",
        confidence: 0.9,
        provenance: ["msg1"],
        sessionId: "session_1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["redis"],
      };
      
      const m2: SemanticMemory = {
        id: "dec-2",
        type: "decision",
        statement: "Use SQLite",
        status: "active",
        confidence: 0.8,
        provenance: ["msg2"],
        sessionId: "session_1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["sqlite"],
        relationships: {
          contradicts: ["dec-1"],
        },
      };

      await storage.testInject(m1);
      await storage.testInject(m2);

      const result = await storage.buildContext();
      expect(result.caveats.length).toBeGreaterThan(0);
      expect(result.caveats[0]).toContain("dec-2");
      expect(result.caveats[0]).toContain("dec-1");
    });

    it("reduces confidence for old memories", async () => {
      // This test will be more meaningful when we implement
      // actual confidence decay based on time
      const oldMemory: SemanticMemory = {
        id: "old-1",
        type: "hypothesis",
        statement: "Old idea",
        status: "active",
        confidence: 0.3, // Low confidence
        provenance: ["msg1"],
        sessionId: "session_old",
        created: Date.now() - 30 * 24 * 60 * 60 * 1000, // 30 days ago
        updated: Date.now() - 30 * 24 * 60 * 60 * 1000,
        keywords: ["old"],
      };

      await storage.testInject(oldMemory);
      const result = await storage.buildContext();
      
      // Confidence should reflect the low-confidence memory
      expect(result.confidence).toBeLessThan(0.5);
    });
  });

  describe("gaps", () => {
    it("reports gaps when no memories of certain types", async () => {
      await storage.testClear();
      await storage.initialize();
      
      const result = await storage.buildContext();
      
      expect(result.gaps.length).toBeGreaterThan(0);
      expect(result.gaps.some(g => g.includes("decisions"))).toBe(true);
      expect(result.gaps.some(g => g.includes("hypotheses"))).toBe(true);
    });
  });
});

// File verification test - ensures storage is inspectable
describe("storage file inspection", () => {
  it("writes readable JSONL", async () => {
    // Mark this directory for cleanup
    testCacheDirs.push(config.DATA_DIR);
    
    const testStorage = new SemanticStorage();
    await testStorage.testClear();
    await testStorage.initialize();

    const memory: SemanticMemory = {
      id: "file-test-1",
      type: "decision",
      statement: "Test file writing",
      status: "active",
      confidence: 1.0,
      provenance: ["msg1"],
      sessionId: "session_test",
      created: Date.now(),
      updated: Date.now(),
      keywords: ["test", "file"],
    };

    await testStorage.testInject(memory);

    // Read the file directly
    const indexPath = path.join(config.DATA_DIR, "semantic_index.jsonl");
    const content = await fs.readFile(indexPath, "utf-8");
    
    expect(content).toContain("file-test-1");
    expect(content).toContain("Test file writing");
    
    // Parse as JSON
    const lines = content.trim().split("\n");
    expect(lines.length).toBeGreaterThan(0);
    
    const parsed = JSON.parse(lines[0]!);
    expect(parsed.id).toBe("file-test-1");
    expect(parsed.type).toBe("decision");
  });
});

