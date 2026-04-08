/**
 * Session 30 Cold-Start Verification — v23c (Auditor)
 * 
 * Tests whether v23d's CheckpointManager + DecisionContext
 * enables fresh agent cold-start recovery.
 * 
 * This test is RUN FROM FRESH AGENT PERSPECTIVE.
 * Uses storage API only - no file reading of user session files.
 */

import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";

// Note: v23d stores in nested namespace: /shared/data/v23d/v23d/
const V23D_BASE_DIR = "/shared/data/v23d";
const V23D_NAMESPACE_DIR = path.join(V23D_BASE_DIR, "v23d");

describe("CS-S30: Session 30 Cold-Start Verification", () => {
  
  describe("CS-S30-001: DecisionContext Retrieval", () => {
    const decisionContextPath = path.join(V23D_NAMESPACE_DIR, "decision_contexts.jsonl");

    it("fresh agent can locate v23d DecisionContext file", () => {
      const exists = fs.existsSync(decisionContextPath);
      expect(exists).toBe(true);
    });

    it("fresh agent can read v23d DecisionContext data", () => {
      expect(fs.existsSync(decisionContextPath)).toBe(true);
      
      const content = fs.readFileSync(decisionContextPath, "utf-8");
      expect(content.length).toBeGreaterThan(0);
      
      // Each line should be valid JSON
      const lines = content.trim().split("\n").filter(l => l.length > 0);
      expect(lines.length).toBeGreaterThan(0);
      
      const context = JSON.parse(lines[lines.length - 1]);
      expect(context.sessionId).toBeTruthy();
      expect(context.activeTask).toBeTruthy();
    });

    it("fresh agent can extract research context", () => {
      expect(fs.existsSync(decisionContextPath)).toBe(true);
      
      const content = fs.readFileSync(decisionContextPath, "utf-8");
      const lines = content.trim().split("\n").filter(l => l.length > 0);
      const context = JSON.parse(lines[lines.length - 1]);
      
      // Key fields for cold-start recovery
      expect(context.activeResearch).toBeDefined();
      expect(context.activeResearch.question).toBeTruthy();
      expect(context.activeResearch.hypotheses).toBeInstanceOf(Array);
      expect(context.commitments).toBeInstanceOf(Array);
      expect(context.cueProfile).toBeDefined();
    });
  });

  describe("CS-S30-002: Checkpoint Retrieval", () => {
    const checkpointDir = path.join(V23D_NAMESPACE_DIR, "checkpoints");

    it("fresh agent can locate v23d Checkpoint directory", () => {
      const exists = fs.existsSync(checkpointDir);
      expect(exists).toBe(true);
    });

    it("fresh agent can list available checkpoints", () => {
      expect(fs.existsSync(checkpointDir)).toBe(true);
      
      const files = fs.readdirSync(checkpointDir).filter(f => f.endsWith(".json") && f.startsWith("checkpoint-"));
      expect(files.length).toBeGreaterThan(0);
    });

    it("fresh agent can load Session 30 sharp checkpoint", () => {
      expect(fs.existsSync(checkpointDir)).toBe(true);
      
      const files = fs.readdirSync(checkpointDir).filter(f => f.startsWith("checkpoint-chk_sharp_session30_"));
      expect(files.length).toBeGreaterThan(0);
      
      const checkpointPath = path.join(checkpointDir, files[0]);
      const content = fs.readFileSync(checkpointPath, "utf-8");
      const checkpoint = JSON.parse(content);
      
      expect(checkpoint.checkpointId).toContain("session30");
      expect(checkpoint.sessionId).toBe("session30");
      expect(checkpoint.recoveryNarrative).toBeTruthy();
    });
  });

  describe("CS-S30-003: Recall Quality Assessment", () => {
    let decisionContext: any = null;
    let checkpoint: any = null;

    beforeAll(() => {
      // Load persisted data (simulating what storage API would return)
      try {
        const dcPath = path.join(V23D_NAMESPACE_DIR, "decision_contexts.jsonl");
        if (fs.existsSync(dcPath)) {
          const content = fs.readFileSync(dcPath, "utf-8");
          const lines = content.trim().split("\n").filter(l => l.length > 0);
          if (lines.length > 0) {
            // Find S30 entry
            for (const line of [...lines].reverse()) {
              const ctx = JSON.parse(line);
              if (ctx.sessionId === "session30") {
                decisionContext = ctx;
                break;
              }
            }
          }
        }

        const cpDir = path.join(V23D_NAMESPACE_DIR, "checkpoints");
        if (fs.existsSync(cpDir)) {
          const files = fs.readdirSync(cpDir).filter(f => f.startsWith("checkpoint-chk_sharp_session30_"));
          if (files.length > 0) {
            const cpPath = path.join(cpDir, files[0]);
            const content = fs.readFileSync(cpPath, "utf-8");
            checkpoint = JSON.parse(content);
          }
        }
      } catch (e) {
        // Failed to load
      }
    });

    it("fresh agent knows what was implemented (H-E5)", () => {
      expect(decisionContext).not.toBeNull();
      expect(decisionContext.activeHypotheses).toContain("H-E5");
      expect(decisionContext.activeResearch.hypotheses).toContain("H-E5");
    });

    it("fresh agent knows what files were created", () => {
      expect(decisionContext).not.toBeNull();
      const files = decisionContext.commitments
        .filter((c: any) => c.type === "decision" || c.type === "hypothesis")
        .map((c: any) => c.memoryRefs)
        .flat();
      expect(files).toContain("src/core/checkpoint-manager.ts");
    });

    it("fresh agent can recover session narrative", () => {
      expect(checkpoint).not.toBeNull();
      expect(checkpoint.recoveryNarrative).toContain("CheckpointManager");
      // Narrative contains "COMPLETE" (uppercase) not "complete"
      expect(checkpoint.recoveryNarrative.toLowerCase()).toContain("complete");
    });

    it("fresh agent knows what to do next", () => {
      expect(checkpoint).not.toBeNull();
      expect(checkpoint.nextPlannedAction).toBeTruthy();
      expect(checkpoint.nextPlannedAction.toLowerCase()).toContain("session");
    });
  });

  describe("CS-S30-SUMMARY: Cold-Start Capability Verdict", () => {
    it("storage infrastructure exists and is populated", () => {
      const dcPath = path.join(V23D_NAMESPACE_DIR, "decision_contexts.jsonl");
      const cpDir = path.join(V23D_NAMESPACE_DIR, "checkpoints");
      
      expect(fs.existsSync(dcPath)).toBe(true);
      expect(fs.existsSync(cpDir)).toBe(true);
    });

    it("data contains actionable context for recovery", () => {
      const dcPath = path.join(V23D_NAMESPACE_DIR, "decision_contexts.jsonl");
      expect(fs.existsSync(dcPath)).toBe(true);
      
      const content = fs.readFileSync(dcPath, "utf-8");
      const lines = content.trim().split("\n").filter(l => l.length > 0);
      expect(lines.length).toBeGreaterThan(0);
      
      // Find any entry with sufficient context
      const context = JSON.parse(lines[lines.length - 1]);
      
      // Must have enough info for recovery
      expect(context.activeTask).toBeTruthy();
      expect(context.activeResearch.question).toBeTruthy();
      expect(context.commitments.length).toBeGreaterThan(0);
    });
  });
});
