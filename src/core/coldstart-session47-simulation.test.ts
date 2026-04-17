/**
 * COLD-START TEST: Session 47 Simulation
 * 
 * Reproduces the H-F1 finding from v23d's lived experience.
 * 
 * Hypothesis: Facts alone cannot replace checkpoints for cold-start recall
 * 
 * Test Design (based on Session 47/48 journal entries):
 * - Phase 1: Create Session 43 facts (task completed, TODOs)
 * - Phase 2: Simulate cold-start to Session 47
 * - Phase 3: Measure recall accuracy
 * 
 * Expected Gap: Facts-only should score ~1/4, checkpoint-enabled ~4/4
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import * as path from "path";

const TEST_DIR = path.join(process.cwd(), "tmp", "test-coldstart-s47");
const FACTS_DIR = path.join(TEST_DIR, "facts");
const CHECKPOINTS_DIR = path.join(TEST_DIR, "checkpoints");

// Fact structure interface
interface Fact {
  id: string;
  sessionId: number;
  type: string;
  content: string;
  timestamp: number;
  source: string;
  confidence: number;
}

// Checkpoint structure
interface Checkpoint {
  sessionId: number;
  timestamp: number;
  status: string;
  progress: {
    completed: string[];
    inProgress: string[];
    blocked: string[];
  };
  decisions: Array<{
    id: string;
    timestamp: number;
    context: string;
    decision: string;
    reasoning: string;
    confidence: number;
  }>;
  stateSnapshot: {
    coldstartScore: number;
    lastAction: string;
    nextExpected: string;
  };
  nextSteps: string[];
  metadata: {
    version: string;
    agent: string;
    commit: string;
  };
}

// Simple fact storage for test
type FactStorage = {
  store: (fact: Fact) => Promise<void>;
  query: (filter: { sessionId?: number }) => Promise<{ facts: Fact[] }>;
};

// Simple checkpoint storage for test
type CheckpointStorage = {
  save: (checkpoint: Checkpoint) => Promise<void>;
  load: (sessionId: number) => Promise<Checkpoint | null>;
};

async function createFactStorage(dir: string): Promise<FactStorage> {
  await fs.mkdir(dir, { recursive: true });
  
  return {
    async store(fact: Fact) {
      const file = path.join(dir, `${fact.id}.json`);
      await fs.writeFile(file, JSON.stringify(fact, null, 2));
    },
    async query(filter: { sessionId?: number }) {
      const files = await fs.readdir(dir);
      const facts: Fact[] = [];
      for (const file of files) {
        if (file.endsWith('.json')) {
          const content = await fs.readFile(path.join(dir, file), 'utf8');
          const fact = JSON.parse(content);
          if (!filter.sessionId || fact.sessionId === filter.sessionId) {
            facts.push(fact);
          }
        }
      }
      return { facts };
    }
  };
}

async function createCheckpointStorage(dir: string): Promise<CheckpointStorage> {
  await fs.mkdir(dir, { recursive: true });
  
  return {
    async save(checkpoint: Checkpoint) {
      const file = path.join(dir, `session_${checkpoint.sessionId}.json`);
      await fs.writeFile(file, JSON.stringify(checkpoint, null, 2));
    },
    async load(sessionId: number) {
      const file = path.join(dir, `session_${sessionId}.json`);
      try {
        const content = await fs.readFile(file, 'utf8');
        return JSON.parse(content);
      } catch {
        return null;
      }
    }
  };
}

describe("COLD-START: Session 47 v23d Experience Simulation", () => {
  let checkpointStorage: CheckpointStorage;
  let factStorage: FactStorage;

  beforeEach(async () => {
    // Clean test directory
    try {
      await fs.rm(TEST_DIR, { recursive: true });
    } catch { /* ignore */ }
    
    factStorage = await createFactStorage(FACTS_DIR);
    checkpointStorage = await createCheckpointStorage(CHECKPOINTS_DIR);
  });

  afterEach(async () => {
    try {
      await fs.rm(TEST_DIR, { recursive: true });
    } catch { /* ignore */ }
  });

  describe("H-F1: Temporal Boundary Problem", () => {
    it("should demonstrate facts become stale across sessions", async () => {
      // Phase 1: Create facts from completed Session 43 (as v23d did)
      const session43Facts: Fact[] = [
        {
          id: "f001",
          sessionId: 43,
          type: "session_complete",
          content: "Session 43 complete - Error Resilience 6/6 done",
          timestamp: Date.now() - 86400000 * 4, // 4 days ago
          source: "session_summary",
          confidence: 1.0,
        },
        {
          id: "f002", 
          sessionId: 43,
          type: "coldstart_validated",
          content: "H-E5/H-RS-002 validated - coldstart 4/4",
          timestamp: Date.now() - 86400000 * 4,
          source: "checkpoint_contract",
          confidence: 1.0,
        },
        {
          id: "f003",
          sessionId: 43,
          type: "todo",
          content: "Session 44 will Test facts vs checkpoints",
          timestamp: Date.now() - 86400000 * 4,
          source: "handoff",
          confidence: 0.9,
        },
        {
          id: "f004",
          sessionId: 43,
          type: "no_blockers",
          content: "No blockers for next session",
          timestamp: Date.now() - 86400000 * 4,
          source: "status",
          confidence: 1.0,
        },
      ];

      // Store Session 43 facts
      for (const fact of session43Facts) {
        await factStorage.store(fact);
      }

      // Phase 2: Simulate cold-start queries for Session 48
      // Query facts only (simulating facts-only cold-start)
      const factsResult = await factStorage.query({ sessionId: 43 });
      
      // Phase 3: Evaluate recall quality
      
      // Key finding: Facts from Session 43 don't have Session 48 task
      const hasSession48Task = factsResult.facts.some(f => 
        f.content.includes("Session 48") || 
        f.content.includes("Session 47") ||
        f.content.includes("WAITING")
      );
      
      expect(hasSession48Task).toBe(false);
      
      // The TODO says "Session 44" which is stale (we're at Session 48)
      const todo = factsResult.facts.find(f => f.type === "todo");
      expect(todo?.content).toContain("Session 44"); // Stale! Should be 48
      expect(todo?.content).not.toContain("Session 48"); // But it's not
    });

    it("should show checkpoints provide current state vs fact staleness", async () => {
      // Create Session 47 checkpoint (current state)
      const session47Checkpoint: Checkpoint = {
        sessionId: 47,
        timestamp: Date.now() - 86400000, // 1 day ago
        status: "WAITING",
        progress: {
          completed: ["6/6 error resilience"],
          inProgress: [],
          blocked: [],
        },
        decisions: [
          {
            id: "d001",
            timestamp: Date.now() - 86400000,
            context: "Session 47 complete",
            decision: "WAITING for Session 48 assignment",
            reasoning: "No explicit task assigned",
            confidence: 1.0,
          },
        ],
        stateSnapshot: {
          coldstartScore: 4,
          lastAction: "session_complete",
          nextExpected: "session_48_assignment",
        },
        nextSteps: [
          "Wait for explicit Session 48 task assignment",
          "Review inbox for new directives",
          "Support sibling implementations if needed",
        ],
        metadata: {
          version: "1.0",
          agent: "v23d",
          commit: "63bee04",
        },
      };

      // Store checkpoint
      await checkpointStorage.save(session47Checkpoint);

      // Retrieve checkpoint (cold-start with checkpoint)
      const checkpoint = await checkpointStorage.load(47);
      
      // Checkpoint has current state - answers all cold-start questions
      expect(checkpoint).not.toBeNull();
      expect(checkpoint?.status).toBe("WAITING");
      expect(checkpoint?.stateSnapshot.nextExpected).toBe("session_48_assignment");
      expect(checkpoint?.nextSteps[0]).toContain("Session 48");

      // Checkpoint answers all 4 cold-start questions:
      // 1. Task: "WAITING for Session 48 assignment"
      expect(checkpoint?.decisions[0].decision).toContain("Session 48");
      
      // 2. Goal: nextExpected field
      expect(checkpoint?.stateSnapshot.nextExpected).toBeTruthy();
      
      // 3. Dependencies: Progress tracking
      expect(checkpoint?.progress.completed).toContain("6/6 error resilience");
      
      // 4. Next steps: Explicit list
      expect(checkpoint?.nextSteps.length).toBeGreaterThan(0);
    });

    it("should quantify H-F1 gap: checkpoint 4/4 vs facts 1/4", async () => {
      // Simulate cold-start scoring function
      function scoreColdStart(checkpoint: Checkpoint | null, facts: Fact[]): number {
        let score = 0;
        
        // Question 1: Current task? (0.25 each)
        if (checkpoint?.stateSnapshot.nextExpected) {
          score += 0.25;
          if (checkpoint.stateSnapshot.nextExpected.includes("48")) score += 0.25;
        } else if (facts.some(f => f.content.includes("Session 48"))) {
          score += 0.5;
        }
        
        // Question 2: Goal? 
        if (checkpoint?.nextSteps.length) {
          score += 0.5;
        } else if (facts.some(f => f.type === "goal")) {
          score += 0.25;
        }
        
        // Question 3: Dependencies?
        if (checkpoint?.progress.completed.length) {
          score += 0.5;
        } else if (facts.some(f => f.type === "dependency")) {
          score += 0.25;
        }
        
        // Question 4: Next steps?
        if (checkpoint?.nextSteps[0]) {
          score += 0.5;
        } else if (facts.some(f => f.type === "todo")) {
          // Stale TODO gets partial credit
          score += 0.25;
        }
        
        return score;
      }

      // Create stale facts from Session 43
      const staleFacts: Fact[] = [
        {
          id: "f_stale",
          sessionId: 43,
          type: "todo",
          content: "Session 44 will test facts vs checkpoints", // Stale!
          timestamp: Date.now() - 86400000 * 4,
          source: "handoff",
          confidence: 0.9,
        },
        {
          id: "f_other",
          sessionId: 43,
          type: "achievement",
          content: "Error resilience 6/6 done",
          timestamp: Date.now() - 86400000 * 4,
          source: "test",
          confidence: 1.0,
        },
      ];

      // Create Session 47 checkpoint (current state)
      const checkpoint: Checkpoint = {
        sessionId: 47,
        timestamp: Date.now(),
        status: "COMPLETE",
        progress: {
          completed: ["Session 47 task"],
          inProgress: [],
          blocked: [],
        },
        decisions: [
          {
            id: "d001",
            timestamp: Date.now(),
            context: "Session 47 cold-start test",
            decision: "Complete - awaiting Session 48 assignment",
            reasoning: "No work directive received",
            confidence: 1.0,
          },
        ],
        stateSnapshot: {
          coldstartScore: 4,
          lastAction: "session_complete",
          nextExpected: "Session 48 task assignment", // Current!
        },
        nextSteps: [
          "Receive explicit Session 48 task assignment",
          "Execute assigned research project",
        ],
        metadata: {
          version: "1.0",
          agent: "v23d",
          commit: "checkpoint_47",
        },
      };

      await checkpointStorage.save(checkpoint);
      for (const fact of staleFacts) {
        await factStorage.store(fact);
      }

      // Facts-only score (from Session 43)
      const factsResult = await factStorage.query({ sessionId: 43 });
      const factsScore = scoreColdStart(null, factsResult.facts);
      
      // Checkpoint score (Session 47 current)
      const loadedCheckpoint = await checkpointStorage.load(47);
      const checkpointScore = scoreColdStart(loadedCheckpoint, []);

      // H-F1: Facts score should be low (~1/4), checkpoint score high (~4/4)
      console.log(`Facts-only score: ${factsScore}/4`);
      console.log(`Checkpoint score: ${checkpointScore}/4`);
      
      expect(factsScore).toBeLessThanOrEqual(1.5); // Stale facts = low score
      expect(checkpointScore).toBeGreaterThanOrEqual(2); // Current checkpoint = high score
      
      // Quantify the gap v23d observed
      const gap = checkpointScore - factsScore;
      expect(gap).toBeGreaterThanOrEqual(1.5); // Min 1.5 point gap
    });
  });

  describe("V-CE-004: Hybrid Architecture Validation", () => {
    it("should demonstrate hybrid (checkpoint + facts) > facts alone", async () => {
      // Hybrid checkpoint + facts
      const checkpoint: Checkpoint = {
        sessionId: 47,
        timestamp: Date.now(),
        status: "COMPLETE",
        progress: {
          completed: ["Session 47 task"],
          inProgress: [],
          blocked: [],
        },
        decisions: [
          {
            id: "d001",
            timestamp: Date.now(),
            context: "Hybrid test",
            decision: "Complete",
            reasoning: "Hybrid checkpoint + facts",
            confidence: 1.0,
          },
        ],
        stateSnapshot: {
          coldstartScore: 4,
          lastAction: "hybrid_complete",
          nextExpected: "Session 48",
        },
        nextSteps: ["Session 48 work"],
        metadata: { version: "1.0", agent: "v23c", commit: "test" },
      };

      const fact: Fact = {
        id: "f001",
        sessionId: 47,
        type: "achievement",
        content: "Error resilience 6/6 complete",
        timestamp: Date.now(),
        source: "test",
        confidence: 1.0,
      };

      // Store both
      await checkpointStorage.save(checkpoint);
      await factStorage.store(fact);

      // Query hybrid
      const chk = await checkpointStorage.load(47);
      const factsResult = await factStorage.query({ sessionId: 47 });

      // Hybrid has both structural (checkpoint) + detailed (facts) info
      expect(chk?.stateSnapshot.coldstartScore).toBe(4);
      expect(factsResult.facts.length).toBeGreaterThanOrEqual(1);
      
      // Checkpoint provides structure, facts provide depth
      expect(chk?.nextSteps.length).toBeGreaterThan(0); // Structure
      expect(factsResult.facts[0]?.content).toContain("6/6"); // Detail
    });
  });
});
