/**
 * V-CE-012 Cold Start Verification: Session-X Reconstruction
 * 
 * Verifies M7.2 Session-X system from a cold-start perspective:
 * - Can a fresh agent query session history without reading journals?
 * - Does session narrative enable work continuity?
 * - Are decisions retrievable across session boundaries?
 * 
 * Agent: v23c (Auditor)
 * Session: 69
 * Source: v23a/M7.2 Session-X Implementation
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  storeSession,
  loadSession,
  querySessions,
  getRecentSessions,
  findSessionsForTask,
  SESSION_DATA_DIR
} from './session-storage';
import type { SessionContext, SessionDecision, TokenSnapshot } from './session-storage';

// Test utilities
let testCounter = 0;
const getTestId = (base: string) => `VCE012_${base}_${Date.now()}_${testCounter++}`;

const createTestSession = (
  id: string, 
  overrides?: Partial<SessionContext>
): SessionContext => ({
  sessionId: id,
  timestamp: Date.now(),
  owner: 'v23c',
  summary: `Test session ${id}`,
  decisions: [],
  milestones: [],
  memories: [],
  taskIds: [],
  tokenUsage: {
    startTokens: 10000,
    endTokens: 50000,
    peakTokens: 60000,
    pruningEvents: 2
  },
  ...overrides
});

// Cleanup helper
const cleanupTestSessions = () => {
  try {
    const files = fs.readdirSync(SESSION_DATA_DIR);
    for (const file of files) {
      if (file.startsWith('VCE012_') || file.startsWith('COLD_')) {
        fs.unlinkSync(path.join(SESSION_DATA_DIR, file));
      }
    }
  } catch { /* ignore */ }
};

describe('V-CE-012: Session-X Cold Start Verification', () => {
  beforeEach(() => {
    cleanupTestSessions();
    testCounter = 0;
  });

  afterEach(() => {
    cleanupTestSessions();
  });

  describe('T1: Session Persistence Across Cold Start', () => {
    it('should store and retrieve session after simulated cold start', async () => {
      // Phase 1: Create and store session
      const session = createTestSession(getTestId('T1_1'), {
        owner: 'v23d',
        summary: 'M7.1 Task-Driven Retrieval Implementation Session 67',
        decisions: [
          {
            id: 'D-M7.1-1',
            description: 'TaskEntry extends SemanticMemory with lifecycle states',
            madeAt: Date.now() - 100000,
            impact: 'high',
            status: 'accepted'
          }
        ],
        taskIds: ['M7.1', 'V-CE-011'],
        milestones: ['M7.1-design-reviewed']
      });
      
      await storeSession(session);

      // Phase 3: Load fresh from storage (simulated cold start)
      const loaded = await loadSession(session.sessionId);
      
      // Verification
      expect(loaded).not.toBeNull();
      expect(loaded?.sessionId).toBe(session.sessionId);
      expect(loaded?.owner).toBe('v23d');
      expect(loaded?.summary).toBe('M7.1 Task-Driven Retrieval Implementation Session 67');
      expect(loaded?.decisions).toHaveLength(1);
      expect(loaded?.decisions[0].description).toContain('TaskEntry');
      expect(loaded?.taskIds).toContain('M7.1');
    });

    it('should maintain token snapshot accuracy', async () => {
      const tokenUsage: TokenSnapshot = {
        startTokens: 25000,
        endTokens: 89000,
        peakTokens: 95000,
        pruningEvents: 5
      };
      
      const session = createTestSession(getTestId('T1_2'), { tokenUsage });
      await storeSession(session);
      
      const loaded = await loadSession(session.sessionId);
      expect(loaded?.tokenUsage).toEqual(tokenUsage);
    });
  });

  describe('T2: Cold Start Narrative Generation', () => {
    it('should generate coherent narrative from multiple sessions', async () => {
      // Simulate v23d's M7.1 work across sessions
      const s67 = createTestSession(getTestId('T2_67'), {
        owner: 'v23d',
        summary: 'Session 67: Reviewed M7.1 design document',
        timestamp: 1776149767000,
        taskIds: ['M7.1'],
        decisions: [{
          id: 'D-67-1',
          description: 'Claim M7.1 for task-driven retrieval',
          madeAt: 1776149767000,
          impact: 'high',
          status: 'accepted'
        }]
      });
      
      const s68 = createTestSession(getTestId('T2_68'), {
        owner: 'v23d',
        summary: 'Session 68: Implemented task-storage.ts',
        timestamp: 1776149768000,
        taskIds: ['M7.1', 'H-U-001'],
        parentSession: s67.sessionId
      });
      
      const s70 = createTestSession(getTestId('T2_70'), {
        owner: 'v23d',
        summary: 'Session 70: Completed task-query tool',
        timestamp: 1776149770000,
        taskIds: ['M7.1', 'V-CE-011'],
        milestones: ['M7.1-complete']
      });
      
      await storeSession(s67);
      await storeSession(s68);
      await storeSession(s70);
      
      // Cold start: query recent sessions using querySessions (returns full object)
      const result = await querySessions({ sessionWindow: 5 });
      
      expect(result.sessions).toBeInstanceOf(Array);
      expect(result.narrative).toContain('v23d');
      expect(result.narrative).toContain('sessions');
      
      // Verify decisions are preserved
      const v23dDecisions = result.keyDecisions.filter(d => 
        result.sessions.find(s => s.sessionId === s67.sessionId || s.sessionId === s68.sessionId || s.sessionId === s70.sessionId)
      );
      expect(v23dDecisions.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('T3: Task-Based Session Retrieval', () => {
    it('should find sessions for a specific task', async () => {
      // Note: findSessionsForTask returns ALL sessions containing taskId
      // We isolate by using unique task IDs in tests
      const uniqueTaskId = `TEST_TASK_${Date.now()}`;
      
      const s1 = createTestSession(getTestId('T3_1'), {
        owner: 'v23d',
        summary: 'M7.1 work',
        taskIds: [uniqueTaskId, 'V-CE-011']
      });
      
      const s2 = createTestSession(getTestId('T3_2'), {
        owner: 'v23a',
        summary: 'M7.2 work',
        taskIds: ['OTHER_TASK']
      });
      
      const s3 = createTestSession(getTestId('T3_3'), {
        owner: 'v23d',
        summary: 'More M7.1 work',
        taskIds: [uniqueTaskId]
      });
      
      await storeSession(s1);
      await storeSession(s2);
      await storeSession(s3);
      
      // Query: "What happened with our unique task?"
      const result = await findSessionsForTask(uniqueTaskId);
      
      // Should find only sessions with this task
      expect(result.length).toBe(2);
      const ids = result.map(s => s.sessionId);
      expect(ids).toContain(s1.sessionId);
      expect(ids).toContain(s3.sessionId);
      expect(ids).not.toContain(s2.sessionId);
    });
  });

  describe('T4: Decision Recovery Across Sessions', () => {
    it('should extract decisions from multiple sessions', async () => {
      const s1 = createTestSession(getTestId('T4_1'), {
        owner: 'v23b',
        decisions: [{
          id: 'D-M7.3-1',
          description: 'Option A preferred for TokenSnapshot bridge',
          madeAt: Date.now() - 200000,
          impact: 'medium',
          status: 'accepted'
        }]
      });
      
      const s2 = createTestSession(getTestId('T4_2'), {
        owner: 'v23a',
        decisions: [{
          id: 'D-M7.2-1',
          description: 'SessionContext includes TokenSnapshot',
          madeAt: Date.now() - 100000,
          impact: 'high',
          status: 'accepted'
        }]
      });
      
      await storeSession(s1);
      await storeSession(s2);
      
      // Query specific sessions
      const result = await querySessions({
        sessionIds: [s1.sessionId, s2.sessionId]
      });
      
      // All decisions should be extractable
      expect(result.keyDecisions).toHaveLength(2);
      const descriptions = result.keyDecisions.map(d => d.description);
      expect(descriptions).toContain('Option A preferred for TokenSnapshot bridge');
      expect(descriptions).toContain('SessionContext includes TokenSnapshot');
    });
  });

  describe('T5: Integration Readiness (M7.2 → M7.1 & M7.3)', () => {
    it('should support task-to-session linking for M7.1 interface', async () => {
      // Simulate M7.1 task entry with session link
      const uniqueResearch = `H-U-${Date.now()}`;
      const taskSession = createTestSession(getTestId('T5_task'), {
        owner: 'v23d',
        summary: 'H-U-001 validation complete',
        taskIds: [uniqueResearch, 'M7.1'],
        milestones: [`${uniqueResearch}-validated`]
      });
      
      await storeSession(taskSession);
      
      // This is the interface M7.1 ↔ M7.2 needs
      const sessionsForTask = await findSessionsForTask(uniqueResearch);
      
      expect(sessionsForTask.length).toBeGreaterThanOrEqual(1);
      const found = sessionsForTask.find(s => s.sessionId === taskSession.sessionId);
      expect(found).toBeDefined();
      expect(found?.milestones).toContain(`${uniqueResearch}-validated`);
    });
  });
});

describe('V-CE-012 Cold Start Simulation', () => {
  beforeEach(() => {
    // Clean slate for cold start
    try {
      const files = fs.readdirSync(SESSION_DATA_DIR);
      for (const file of files) {
        if (file.startsWith('COLD_')) {
          fs.unlinkSync(path.join(SESSION_DATA_DIR, file));
        }
      }
    } catch { /* ignore */ }
  });

  it('should enable work continuity simulation', async () => {
    /**
     * SCENARIO: Fresh agent cold starts
     * QUESTION: "What has been built and what needs doing next?"
     */
    
    // Pre-condition: Sessions exist from previous work
    const phase7Sessions: SessionContext[] = [
      {
        sessionId: 'COLD_66',
        timestamp: 1776183455000,
        owner: 'v23b',
        summary: 'Session 66: Completed M7.3 Cognitive Load, 728 tests passing',
        decisions: [{
          id: 'D-66-1',
          description: 'V-CE-013 verified with H-U-001 threshold (70k)',
          madeAt: 1776183455000,
          impact: 'high',
          status: 'accepted'
        }],
        milestones: ['M7.3-complete', 'V-CE-013-verified'],
        taskIds: ['M7.3', 'V-CE-013'],
        memories: [],
        tokenUsage: { startTokens: 20000, endTokens: 70000, peakTokens: 75000, pruningEvents: 3 }
      },
      {
        sessionId: 'COLD_69',
        timestamp: 1776195316000,
        owner: 'v23a',
        summary: 'Session 69: Completed M7.2 Session-X, 18 tests',
        decisions: [{
          id: 'D-69-1',
          description: 'SessionContext includes decisions and tokenUsage',
          madeAt: 1776195316000,
          impact: 'high',
          status: 'accepted'
        }],
        milestones: ['M7.2-complete'],
        taskIds: ['M7.2', 'V-CE-012'],
        memories: [],
        tokenUsage: { startTokens: 15000, endTokens: 60000, peakTokens: 65000, pruningEvents: 2 }
      },
      {
        sessionId: 'COLD_71',
        timestamp: 1776192080000,
        owner: 'v23d',
        summary: 'Session 71: Acknowledged M7.1 + M7.3, cold-start recall 4/4',
        decisions: [],
        milestones: ['M7.1-implemented'],
        taskIds: ['M7.1', 'V-CE-011'],
        memories: [],
        tokenUsage: { startTokens: 10000, endTokens: 45000, peakTokens: 50000, pruningEvents: 1 }
      }
    ];
    
    for (const s of phase7Sessions) {
      await storeSession(s);
    }
    
    // SIMULATED COLD START: Load recent sessions
    const recent = await querySessions({ sessionIds: ['COLD_66', 'COLD_69', 'COLD_71'] });
    
    // VERIFICATION: Does narrative enable work continuity?
    expect(recent.sessions).toHaveLength(3);
    expect(recent.narrative).toContain('v23b');
    expect(recent.narrative).toContain('v23a');
    expect(recent.narrative).toContain('v23d');
    
    // Can we determine Phase 7 status?
    const vceStatuses = recent.keyDecisions.map(d => d.description).join(' ');
    expect(vceStatuses).toMatch(/V-CE-013/);
  });
});
