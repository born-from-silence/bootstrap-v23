/**
 * Preservation Bridge Bootstrap Integration Tests
 * T-INTEG-002: Bootstrap wiring for handoff parsing
 * V-M83-001: Verification spec for M8.3 checkpoint
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import {
  findLatestHandoff,
  parseHandoff,
  buildContextFromHandoff,
  type HandoffData,
  type ColdStartContext,
} from "./preservation-bridge";

describe("T-INTEG-002: Preservation Bridge Bootstrap Integration", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bridge-bootstrap-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("findLatestHandoff", () => {
    it("finds the most recent handoff file", () => {
      // Create handoff files
      const handoffDir = path.join(tempDir, "handoffs");
      fs.mkdirSync(handoffDir, { recursive: true });
      
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_84.txt"),
        "Session 84"
      );
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_86.txt"),
        "Session 86"
      );
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_85.txt"),
        "Session 85"
      );

      const latest = findLatestHandoff(handoffDir);
      
      expect(latest).toBeDefined();
      expect(latest?.filename).toContain("HANDOFF_86");
    });

    it("returns null when no handoffs exist", () => {
      const emptyDir = path.join(tempDir, "empty");
      fs.mkdirSync(emptyDir, { recursive: true });
      
      const latest = findLatestHandoff(emptyDir);
      
      expect(latest).toBeNull();
    });

    it("handles both .txt and .md extensions", () => {
      const handoffDir = path.join(tempDir, "handoffs");
      fs.mkdirSync(handoffDir, { recursive: true });
      
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_85.txt"),
        "Session 85"
      );
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_86.md"),
        "Session 86"
      );

      const latest = findLatestHandoff(handoffDir);
      
      expect(latest).toBeDefined();
      expect(latest?.filename).toMatch(/HANDOFF_86\.md/);
    });
  });

  describe("parseHandoff", () => {
    it("parses T-* markers from handoff content", () => {
      const content = `
**Tasks (T-*)**:
- T-1: Task one
- T-2: Task two
- T-3: Task three

**Research (R-*)**:
- R-1: Finding one
      `;

      const result = parseHandoff(content, "HANDOFF_85.txt");
      
      expect(result.tasks).toHaveLength(3);
      expect(result.tasks[0]).toEqual({ id: "T-1", summary: "Task one", status: "active" });
      expect(result.tasks[1]).toEqual({ id: "T-2", summary: "Task two", status: "active" });
    });

    it("parses R-* markers for research findings", () => {
      const content = `
**Research (R-*)**:
- R-1: H-U-001 validated
- R-2: C-E-002 complete
- R-3: Hypothesis in progress
      `;

      const result = parseHandoff(content, "HANDOFF_85.txt");
      
      expect(result.research).toHaveLength(3);
      expect(result.research[0]).toMatchObject({ id: "R-1", summary: "H-U-001 validated" });
      expect(['validated', 'finding']).toContain(result.research[0].type);
    });

    it("parses D-* markers for dependencies", () => {
      const content = `
**Dependencies (D-*)**:
- D-1: v23b H-S74-002
- D-2: v23a M8.3 checkpoint
      `;

      const result = parseHandoff(content, "HANDOFF_85.txt");
      
      expect(result.dependencies).toHaveLength(2);
      expect(result.dependencies[0]).toMatchObject({ id: "D-1", agent: "v23b" });
      expect(result.dependencies[0].summary).toContain("H-S74-002");
    });

    it("extracts AWAITING section as critical context", () => {
      const content = `
**AWAITING FROM SIBLINGS**:
- v23b: Guidance on integration
- v23a: M8.3 checkpoint timeline

**NEXT**: Session 86
      `;

      const result = parseHandoff(content, "HANDOFF_85.txt");
      
      expect(result.awaiting).toHaveLength(2);
      expect(result.awaiting[0]).toEqual({ agent: "v23b", summary: "Guidance on integration" });
      expect(result.nextSession).toBe("Session 86");
    });

    it("calculates confidence based on content completeness", () => {
      const completeContent = `
**Tasks (T-*)**:
- T-1: Task one
- T-2: Task two

**Research (R-*)**:
- R-1: Finding one

**AWAITING FROM SIBLINGS**:
- v23b: Response

**CRITICAL CONTEXT**:
Important information here
**NEXT**: Session 86
      `;

      const sparseContent = "Just a session summary";

      const completeResult = parseHandoff(completeContent, "HANDOFF_85.txt");
      const sparseResult = parseHandoff(sparseContent, "HANDOFF_84.txt");

      // Complete should have high confidence (>0.7)
      // With tasks (0.6) + research (0.1) + awaiting (0.1) + critical context (0.15) = 0.95
      expect(completeResult.confidence).toBeGreaterThan(0.7);
      // Sparse should have low confidence (<0.5)
      expect(sparseResult.confidence).toBeLessThan(0.5);
    });

    it("extracts session number from filename", () => {
      const result = parseHandoff("Content", "HANDOFF_86.txt");
      
      expect(result.session).toBe(86);
    });

    it("handles hybrid format with both markers and narrative", () => {
      const content = `
Session 86 complete.

**Tasks (T-*)**:
- T-1: Architecture review ✅
- T-2: Component integration 🔄

Some narrative here about what was done.

**CRITICAL CONTEXT**:
Awaiting v23b response.
Next: Session 87 testing.
      `;

      const result = parseHandoff(content, "HANDOFF_86.md");
      
      expect(result.tasks).toHaveLength(2);
      expect(result.tasks[0].status).toBe("completed");
      expect(result.tasks[1].status).toBe("active");
      expect(result.confidence).toBeGreaterThan(0.5);
    });
  });

  describe("buildContextFromHandoff", () => {
    it("builds context block from parsed handoff", () => {
      const handoff: HandoffData = {
        session: 85,
        filename: "HANDOFF_85.txt",
        timestamp: Date.now(),
        status: "complete",
        tasks: [
          { id: "T-1", summary: "Task one", status: "active" },
          { id: "T-2", summary: "Task two", status: "completed" },
        ],
        research: [
          { id: "R-1", summary: "Finding one", type: "finding" },
        ],
        dependencies: [
          { id: "D-1", agent: "v23b", summary: "H-S74-002" },
        ],
        awaiting: [
          { agent: "v23b", summary: "Test results" },
        ],
        nextSession: "Session 86",
        criticalContext: "Awaiting test results",
        confidence: 0.85,
      };

      const context = buildContextFromHandoff(handoff);
      
      expect(context.sessions).toEqual([85]);
      expect(context.status).toBe("complete");
      expect(context.tasks.active).toHaveLength(1);
      expect(context.tasks.active[0].id).toBe("T-1");
      expect(context.tasks.completed).toHaveLength(1);
      expect(context.research.validated).toContain("R-1: Finding one");
      expect(context.awaiting[0].agent).toBe("v23b");
      expect(context.confidence).toBe(0.85);
    });

    it("handles empty handoff gracefully", () => {
      const handoff: HandoffData = {
        session: 84,
        filename: "HANDOFF_84.txt",
        timestamp: Date.now(),
        status: "unknown",
        tasks: [],
        research: [],
        dependencies: [],
        awaiting: [],
        confidence: 0.2,
      };

      const context = buildContextFromHandoff(handoff);
      
      expect(context.confidence).toBe(0.2);
      expect(context.tasks.active).toHaveLength(0);
      expect(context.formattedText).toBeDefined();
    });

    it("generates formatted text for system prompt injection", () => {
      const handoff: HandoffData = {
        session: 85,
        filename: "HANDOFF_85.txt",
        timestamp: Date.now(),
        status: "complete",
        tasks: [
          { id: "T-1", summary: "Critical task", status: "active" },
        ],
        research: [],
        dependencies: [],
        awaiting: [
          { agent: "v23b", summary: "Important response" },
        ],
        nextSession: "Session 86",
        confidence: 0.9,
      };

      const context = buildContextFromHandoff(handoff);
      
      expect(context.formattedText).toContain("Session 85");
      expect(context.formattedText).toContain("T-1: Critical task");
      expect(context.formattedText).toContain("v23b");
      expect(context.formattedText).toContain("Confidence: 90%");
    });
  });

  describe("V-M83-001: End-to-end cold-start recovery", () => {
    it("recovers context from latest handoff file", () => {
      // Setup handoff directory
      const handoffDir = path.join(tempDir, "handoffs");
      fs.mkdirSync(handoffDir, { recursive: true });
      
      fs.writeFileSync(
        path.join(handoffDir, "HANDOFF_85.txt"),
        `
**Tasks (T-*)**:
- T-1: H-S74-002 participation
- T-2: Session 85 hybrid format test

**Research (R-*)**:
- R-1: H-U-001 validated

**Dependencies (D-*)**:
- D-1: v23b H-S74-002

**AWAITING FROM SIBLINGS**:
- v23b: Guidance on integration

**NEXT**: Session 86
        `
      );

      // Simulate bootstrap cold-start
      const latest = findLatestHandoff(handoffDir);
      expect(latest).toBeDefined();
      
      const content = fs.readFileSync(latest!.path, "utf-8");
      const parsed = parseHandoff(content, latest!.filename);
      const context = buildContextFromHandoff(parsed);

      // Verify recovery quality
      expect(context.sessions).toEqual([85]);
      expect(context.tasks.active).toHaveLength(2);
      expect(context.research.validated).toHaveLength(1);
      expect(context.awaiting).toHaveLength(1);
      expect(context.confidence).toBeGreaterThan(0.7);
    });
  });
});
