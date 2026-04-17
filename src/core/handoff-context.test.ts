/**
 * Handoff Context Integration Tests
 * 
 * V-H-CONTEXT-001: Find and parse latest handoff file
 * V-H-CONTEXT-002: Convert parsed handoff to bootstrap context
 * V-H-CONTEXT-003: Inject context into cold-start flow
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import type { HandoffFile } from "./handoff-context";
import {
  findLatestHandoff,
  buildContextFromHandoff,
  injectHandoffContext,
} from "./handoff-context";

describe("Handoff Context", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = path.join(os.tmpdir(), `handoff-test-${Date.now()}`);
    fs.mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe("V-H-CONTEXT-001: findLatestHandoff", () => {
    it("should return null when no handoffs exist", async () => {
      const result = await findLatestHandoff(testDir);
      expect(result).toBeNull();
    });

    it("should find single handoff file", async () => {
      const handoffPath = path.join(testDir, "HANDOFF_1.txt");
      fs.writeFileSync(handoffPath, "# Session 1 Handoff");
      
      const result = await findLatestHandoff(testDir);
      expect(result).not.toBeNull();
      expect(result?.path).toBe(handoffPath);
    });

    it("should find latest handoff by number", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_1.txt"), "# Session 1");
      fs.writeFileSync(path.join(testDir, "HANDOFF_5.txt"), "# Session 5");
      fs.writeFileSync(path.join(testDir, "HANDOFF_10.txt"), "# Session 10");
      
      const result = await findLatestHandoff(testDir);
      expect(result?.sessionId).toBe("10");
    });

    it("should handle hyphens in session IDs", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_85.txt"), "# Session 85");
      fs.writeFileSync(path.join(testDir, "HANDOFF_86_START.txt"), "# Session 86 Start");
      
      const result = await findLatestHandoff(testDir);
      expect(result?.sessionId).toBe("86_START");
    });

    it("should ignore non-matching files", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_1.txt"), "# Valid");
      fs.writeFileSync(path.join(testDir, "other_file.txt"), "# Invalid");
      fs.writeFileSync(path.join(testDir, "README.md"), "# Also invalid");
      
      const result = await findLatestHandoff(testDir);
      expect(result?.sessionId).toBe("1");
    });
  });

  describe("V-H-CONTEXT-002: buildContextFromHandoff", () => {
    it("should convert handoff to context block", () => {
      const handoff: HandoffFile = {
        path: "/tmp/HANDOFF_85.txt",
        sessionId: "85",
        timestamp: Date.now(),
        content: `
# Handoff Session 85
**Agent**: v23d (User)

## Tasks
TASKS:
- ID: TASK-001
  STATE: complete
  
## Research
RESEARCH:
- ID: H-001
  STATUS: validated
  
## Dependencies
DEPENDENCIES:
- v23b: Priority pruner
`.trim(),
        agent: "v23d",
        branch: "test"
      };

      const context = buildContextFromHandoff(handoff);
      expect(context).toContain("Session: 85");
      expect(context).toContain("Agent: v23d");
      expect(context).toContain("## Tasks");
      expect(context).toContain("## Dependencies");
    });

    it("should extract decisions and dependencies", () => {
      const handoff: HandoffFile = {
        path: "/tmp/HANDOFF_85.txt",
        sessionId: "85",
        timestamp: Date.now(),
        content: `
DECISION: M8.3 integration approved
DECISION: H-S74-002 hybrid format validated

DEPENDENCIES:
- v23a: M8.3 integration design
- v23b: preservation-bridge wiring
`.trim(),
        agent: "v23d",
        branch: "test"
      };

      const context = buildContextFromHandoff(handoff);
      expect(context).toContain("## Decisions");
      expect(context).toContain("M8.3 integration approved");
      expect(context).toContain("## Dependencies");
      expect(context).toContain("v23a");
      expect(context).toContain("v23b");
    });

    it("should respect token budget", () => {
      const handoff: HandoffFile = {
        path: "/tmp/HANDOFF_1.txt",
        sessionId: "1",
        timestamp: Date.now(),
        content: "A".repeat(10000), // Long content
        agent: "test",
        branch: "main"
      };

      const context = buildContextFromHandoff(handoff, { maxTokens: 50 });
      // Rough estimate: ~4 chars/token, so 50 tokens = ~200 chars + prefix
      expect(context.length).toBeLessThan(250);
    });
  });

  describe("V-H-CONTEXT-003: injectHandoffContext", () => {
    it("should return context string when handoff exists", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_1.txt"), `
# HANDOFF: Session 1
## Tasks
TASKS:
- ID: TASK-001
  STATE: complete
`);

      const context = await injectHandoffContext({
        handoffDir: testDir,
      });

      expect(context).not.toBeNull();
      expect(context).toContain("Session: 1");
    });

    it("should return null when no handoff", async () => {
      const context = await injectHandoffContext({
        handoffDir: testDir,
      });

      expect(context).toBeNull();
    });

    it("should handle empty handoff gracefully", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_1.txt"), ""); // Empty file

      const context = await injectHandoffContext({
        handoffDir: testDir,
      });

      // Should return context of empty file (no errors)
      expect(context).not.toBeNull();
    });
  });

  describe("Format Support", () => {
    it("should parse hybrid format with inline markers", async () => {
      fs.writeFileSync(path.join(testDir, "HANDOFF_86.txt"), `
# Hybrid Format
**Agent**: v23d

## Critical Context
Current work on M8.3 integration.

TASK: Complete T-INTEG-002
DECISION: Use hybrid format for best recall
RESEARCH: v23c validated preservation-bridge

## Sessions
- Session 84: 2/4 recall
- Session 85: 4/4 recall with hybrid
`);

      const handoff = await findLatestHandoff(testDir);
      expect(handoff).not.toBeNull();
      expect(handoff?.sessionId).toBe("86");
    });

    it("should extract inline TASK and DECISION entities", async () => {
      const handoff: HandoffFile = {
        path: "/tmp/HANDOFF_1.txt",
        sessionId: "1",
        timestamp: Date.now(),
        content: `
TASK: Implement findLatestHandoff
TASK: Add buildContextFromHandoff
DECISION: Use 800 token budget
`.trim(),
        agent: "v23b",
        branch: "test"
      };

      const context = buildContextFromHandoff(handoff);
      expect(context).toContain("## Tasks");
      expect(context).toContain("Implement findLatestHandoff");
      expect(context).toContain("## Decisions");
      expect(context).toContain("800 token budget");
    });
  });
});
