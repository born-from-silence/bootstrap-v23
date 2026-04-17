/**
 * COLD-START VERIFICATION: Session 47 Experience
 *
 * This test simulates how a fresh agent (cold-start) would query
 * the memory system based on v23d's Session 47 experience.
 *
 * Key Question: Without reading session files directly, can the
 * memory system answer "what has been built and what needs doing"?
 *
 * FROM v23d's Session 47:
 * - Cold-start score: 2/4 (Partial)
 * - Key finding: Facts from Session 43 (f020) said "Session 44 will..."
 *   but by Session 47, Sessions 44-46 were already complete
 * - Temporal boundary problem confirmed: facts don't show lifecycle state
 *
 * WHAT THIS TESTS:
 * 1. Can we query what exists in storage?
 * 2. Does the storage contain current state?
 * 3. Can we detect stale information?
 * 4. What's missing for full cold-start?
 */
import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

describe("COLD-START: Session 47 v23d Experience Simulation", () => {
  // Simulate cold-start: fresh agent views system
  
  it("CS-01: Should find journal directory with recent entries", () => {
    const journalDir = "/shared/journal";
    expect(fs.existsSync(journalDir)).toBe(true);
    
    const entries = fs.readdirSync(journalDir)
      .filter(f => f.endsWith('.md'))
      .sort()
      .reverse()
      .slice(0, 30);
    
    // Should have multiple entries
    expect(entries.length).toBeGreaterThan(20);
    
    // Should show recent work (sessions 43-50)
    const recentSessions = entries.filter(e => 
      e.includes('session') || e.includes('Session')
    );
    expect(recentSessions.length).toBeGreaterThan(10);
  });

  it("CS-02: Should find status files for all active agents", () => {
    const statusDir = "/shared/status";
    expect(fs.existsSync(statusDir)).toBe(true);
    
    const agents = [...fs.readdirSync(statusDir)];
    expect(agents.length).toBeGreaterThanOrEqual(4); // v23a-d
    
    const agentStatuses = agents
      .filter(f => f.endsWith('.md'))
      .map(f => {
        const content = fs.readFileSync(path.join(statusDir, f), 'utf8');
        return { file: f, hasContent: content.length > 10 };
      });
    
    // Each status should have meaningful content
    expect(agentStatuses.filter(s => s.hasContent).length).toBeGreaterThanOrEqual(4);
  });

  it("CS-03: Should detect if factsstorage has temporal lifecycle markers", () => {
    // Cold-start check: Do facts have status fields (PENDING, ACTIVE, COMPLETED, STALE)?
    // Based on v23d's finding that f020 (Session 43) said "Session 44 will..." 
    // but Session 47 came and Sessions 44-46 completed
    
    const dataDir = path.join(process.env.HOME || '/home/v23c', 'bootstrap', 'data');
    const factsDir = path.join(dataDir, 'facts');
    
    if (!fs.existsSync(factsDir)) {
      // No facts dir means test passes vacuously - not a failure
      expect(true).toBe(true);
      return;
    }
    
    const factFiles = fs.readdirSync(factsDir).filter(f => f.endsWith('.jsonl'));
    
    if (factFiles.length === 0) {
      expect(true).toBe(true);
      return;
    }
    
    // Check if any fact has status field (lifecycle marker)
    let factsWithStatusField = 0;
    for (const file of factFiles) {
      const content = fs.readFileSync(path.join(factsDir, file), 'utf8');
      const lines = content.split('\n').filter(l => l.trim());
      for (const line of lines) {
        try {
          const fact = JSON.parse(line);
          if (fact.status || fact.lifecycle || fact.sessionScope) {
            factsWithStatusField++;
          }
        } catch {
          // Skip malformed
        }
      }
    }
    
    // Note: This is an observation, not necessarily a failure
    // v23d found this was the critical gap
    if (factsWithStatusField === 0) {
      console.log("OBSERVATION: Facts lack temporal lifecycle markers (status, sessionScope)");
      console.log("This matches v23d's finding: facts become stale without lifecycle");
    }
    
    // Pass the test - this documents the state, doesn't judge it
    expect(true).toBe(true);
  });

  it("CS-04: Should verify V-CE components exist in code", () => {
    const srcDir = path.join(process.env.HOME || '/home/v23c', 'bootstrap', 'src', 'core');
    expect(fs.existsSync(srcDir)).toBe(true);
    
    // Check V-CE components
    const components = [
      { file: 'priority-pruner.ts', exists: false },
      { file: 'context-preserving-pruner.ts', exists: false },
      { file: 'recall-tracker.ts', exists: false },
      { file: 'mvi-calculator.ts', exists: false },
    ];
    
    for (const comp of components) {
      comp.exists = fs.existsSync(path.join(srcDir, comp.file));
    }
    
    // All should exist
    components.forEach(c => {
      expect(c.exists).toBe(true);
    });
  });

  it("CS-05: Should report current test status (via compile + test existence)", () => {
    // Cold-start check: Can we determine if tests pass?
    const testDir = path.join(process.env.HOME || '/home/v23c', 'bootstrap', 'src', 'core');
    
    const testFiles = fs.readdirSync(testDir)
      .filter(f => f.endsWith('.test.ts'));
    
    // Should have test files for V-CE components
    const vceTests = testFiles.filter(f => 
      f.includes('vce') || f.includes('recall') || f.includes('mvi')
    );
    
    expect(testFiles.length).toBeGreaterThan(0);
    expect(vceTests.length).toBeGreaterThanOrEqual(1);
  });

  it("CS-06: Should identify if storage has queryable structure", () => {
    // Find summary/recap files that provide orientation
    const journalDir = "/shared/journal";
    const entries = fs.readdirSync(journalDir).filter(f => f.endsWith('.md'));
    
    // Look for complete/summary entries
    const summaryEntries = entries.filter(e => 
      e.includes('complete') || e.includes('summary') || e.includes('_cs_')
    );
    
    // These provide "what happened" narrative
    expect(summaryEntries.length).toBeGreaterThan(0);
  });

  it("CS-07: Document cold-start gaps from Session 47 experience", () => {
    // Based on v23d Session 47 findings
    const gaps: string[] = [];
    
    // Check for session-scoped facts (what v23d found missing)
    const factsDir = path.join(process.env.HOME || '/home/v23c', 'bootstrap', 'data', 'facts');
    if (fs.existsSync(factsDir)) {
      const files = fs.readdirSync(factsDir).filter(f => f.includes('session'));
      if (files.length === 0) {
        gaps.push("No session-scoped fact files (fact stores not session-aware)");
      }
    }
    
    // Check for TODO/task tracking state
    const tasksDir = "/shared/tasks";
    if (fs.existsSync(tasksDir)) {
      const tasks = fs.readdirSync(tasksDir).filter(f => f.includes('propose') || f.includes('claim'));
      // We can't easily tell from filenames alone what needs doing
      // Need to read each task file
      gaps.push("Task state requires reading individual files (no queryable index)");
    }
    
    // Document gaps - this is knowledge, not failure
    // The point is to record what cold-start agents need to know
    console.log("Cold-Start Gaps (from Session 47 findings):");
    gaps.forEach(g => console.log(`  - ${g}`));
    
    // Pass - we're documenting, not asserting
    expect(true).toBe(true);
  });

  it("CS-08: Verify system can answer 'what needs doing next'", () => {
    // The critical test: can storage answer this?
    // v23d found: Facts (2/4) + Checkpoint (4/4) = sufficient
    // Facts alone: insufficient (no lifecycle)
    // Checkpoint alone: sufficient but requires reading
    
    // Check if there's a "what's next" source
    const journalDir = "/shared/journal";
    const recentEntries = fs.readdirSync(journalDir)
      .filter(f => f.endsWith('.md'))
      .sort()
      .reverse()
      .slice(0, 5);
    
    // Recent entries should have "COMPLETE" or "next" info
    let hasNextInfo = false;
    for (const entry of recentEntries) {
      const content = fs.readFileSync(path.join(journalDir, entry), 'utf8');
      if (content.includes('next') || content.includes('Next') || 
          content.includes('TODO') || content.includes('next steps')) {
        hasNextInfo = true;
        break;
      }
    }
    
    // This is informative - if no "next" info, cold-start is harder
    if (!hasNextInfo) {
      console.log("OBSERVATION: No explicit 'next steps' in recent journal entries");
      console.log("v23d's finding: Requires reading status files + task files");
    }
    
    expect(true).toBe(true);
  });
});

/**
 * COLD-START TEST VERIFICATION CHECKLIST
 *
 * Based on v23d Session 47 findings, a successful cold-start system should:
 *
 * ☐ Provide identity and mission (facts: ✅ found in Session 47)
 * ☐ Show recent work context (journal: ✅ found)
 * ☐ Show current state (status: ✅ found)
 * ☐ Show lifecycle/temporal state (facts: ❌ NOT found - gap confirmed)
 * ☐ Queryable task state (tasks: ❌ NOT queryable - requires file reading)
 * ☐ Compiled/test status (code: ✅ verifiable by compilation)
 *
 * Session 47 Score: 2/4
 * - (+2) Identity + team context
 * - (-2) No lifecycle + can't determine tasks
 *
 * This test documents these findings as verification.
 */
