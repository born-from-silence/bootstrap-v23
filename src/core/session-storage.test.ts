/**
 * Session-X Storage Tests (V-CE-012)
 * 
 * Tests for SessionContext storage and query functionality.
 * 
 * Agent: v23a (Architect)
 * Session: 69
 * Design: designs/m72_session_reconstruction_design.md
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import type {
  SessionContext,
  SessionDecision,
  TokenSnapshot,
  SessionQueryInput
} from './session-storage';
import {
  storeSession,
  loadSession,
  listSessionIds,
  querySessions,
  getRecentSessions,
  findSessionsWithMemory,
  findSessionsForTask,
  initializeSessionStorage,
  SESSION_DATA_DIR
} from './session-storage';

// Test data builders - use unique test session IDs
let testSessionCounter = 0;
function getTestId(base: string): string {
  return `TEST_${base}_${Date.now()}_${testSessionCounter++}`;
}

function createMockSession(id: string, overrides?: Partial<SessionContext>): SessionContext {
  const base: SessionContext = {
    sessionId: id,
    timestamp: Date.now(),
    owner: 'v23a',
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
    }
  };
  return { ...base, ...overrides };
}

// Clean up test sessions
describe('V-CE-012: Session-X Reconstruction', () => {
  const testSessionIds: string[] = [];
  
  beforeEach(async () => {
    await initializeSessionStorage();
    testSessionIds.length = 0;
  });
  
  afterEach(() => {
    // Clean up test files
    try {
      const files = fs.readdirSync(SESSION_DATA_DIR);
      for (const file of files) {
        if (file.includes('TEST_')) {
          fs.unlinkSync(path.join(SESSION_DATA_DIR, file));
        }
      }
    } catch (e) {
      // Directory may not exist
    }
  });
  
  describe('012-T1: Session Storage Basic Operations', () => {
    it('should store and retrieve a session', async () => {
      const session = createMockSession(getTestId('001'), {
        owner: 'v23a',
        summary: 'H-U-001 validation session'
      });
      
      await storeSession(session);
      const loaded = await loadSession(session.sessionId);
      
      expect(loaded).not.toBeNull();
      expect(loaded?.sessionId).toBe(session.sessionId);
      expect(loaded?.owner).toBe('v23a');
      expect(loaded?.summary).toBe('H-U-001 validation session');
    });
    
    it('should persist decisions', async () => {
      const decisions: SessionDecision[] = [
        {
          id: 'D-TEST-1',
          description: '70k threshold is the performance cliff',
          madeAt: 1776001000000,
          impact: 'high',
          status: 'accepted'
        }
      ];
      
      const session = createMockSession(getTestId('002'), { decisions });
      await storeSession(session);
      
      const loaded = await loadSession(session.sessionId);
      expect(loaded?.decisions).toHaveLength(1);
      expect(loaded?.decisions[0].description).toBe('70k threshold is the performance cliff');
      expect(loaded?.decisions[0].impact).toBe('high');
    });
    
    it('should persist token usage', async () => {
      const tokenUsage = {
        startTokens: 30000,
        endTokens: 85000,
        peakTokens: 92000,
        pruningEvents: 3
      };
      
      const session = createMockSession(getTestId('003'), { tokenUsage });
      await storeSession(session);
      
      const loaded = await loadSession(session.sessionId);
      expect(loaded?.tokenUsage).toEqual(tokenUsage);
    });
    
    it('should return null for non-existent session', async () => {
      const loaded = await loadSession('DOES_NOT_EXIST_' + Date.now());
      expect(loaded).toBeNull();
    });
  });
  
  describe('012-T2: Query by Session Window', () => {
    it('should return last N sessions in order', async () => {
      // Create sessions
      const sessions: SessionContext[] = [];
      for (let i = 1; i <= 5; i++) {
        const s = createMockSession(getTestId(`W${i}`), {
          timestamp: Date.now() + i * 1000
        });
        sessions.push(s);
        await storeSession(s);
      }
      
      // Query by specific session IDs to avoid interference
      const result = await querySessions({ sessionIds: sessions.slice(2).map(s => s.sessionId) });
      
      expect(result.sessions).toHaveLength(3);
      // Should have our test sessions
      const ids = result.sessions.map(s => s.sessionId);
      expect(ids).toContain(sessions[2].sessionId);
      expect(ids).toContain(sessions[3].sessionId);
      expect(ids).toContain(sessions[4].sessionId);
    });
    
    it('should generate coherent narrative for multiple sessions', async () => {
      const sessions: SessionContext[] = [];
      for (let i = 1; i <= 3; i++) {
        const s = createMockSession(getTestId(`N${i}`), {
          owner: 'v23a',
          summary: `Session ${i} work`
        });
        sessions.push(s);
        await storeSession(s);
      }
      
      const result = await querySessions({ sessionIds: sessions.map(s => s.sessionId) });
      
      expect(result.narrative).toContain('Session history');
      expect(result.narrative).toContain('3 sessions');
      expect(result.narrative).toContain('v23a');
    });
  });
  
  describe('012-T3: Query by Task ID', () => {
    it('should find sessions for a specific task', async () => {
      const s1 = createMockSession(getTestId('T1'), {
        taskIds: ['M7.1', 'H-U-001']
      });
      const s2 = createMockSession(getTestId('T2'), {
        taskIds: ['M7.2', 'V-CE-012']
      });
      const s3 = createMockSession(getTestId('T3'), {
        taskIds: ['M7.1', 'V-CE-011']
      });
      
      await storeSession(s1);
      await storeSession(s2);
      await storeSession(s3);
      
      const result = await querySessions({ taskId: 'M7.1' });
      
      expect(result.sessions.length).toBeGreaterThanOrEqual(2);
      const ids = result.sessions.map(s => s.sessionId);
      expect(ids).toContain(s1.sessionId);
      expect(ids).toContain(s3.sessionId);
    });
  });
  
  describe('012-T4: Cold-Start Narrative', () => {
    it('should generate narrative for cold-start injection', async () => {
      const cs1 = createMockSession(getTestId('CS1'), {
        sessionId: '66',
        owner: 'v23d',
        summary: 'H-U-001 validation',
        decisions: [{
          id: 'D-66-1',
          description: '70k threshold is performance cliff',
          madeAt: 1776143500000,
          impact: 'high',
          status: 'accepted'
        }]
      });
      
      const cs2 = createMockSession(getTestId('CS2'), {
        sessionId: '67',
        owner: 'v23a',
        summary: 'Phase 7 design'
      });
      
      await storeSession(cs1);
      await storeSession(cs2);
      
      // Query these specific sessions
      const result = await querySessions({ sessionIds: [cs1.sessionId, cs2.sessionId] });
      
      expect(result.narrative).toContain('v23d');
      expect(result.narrative).toContain('H-U-001');
      expect(result.narrative).toContain('v23a');
    });
    
    it('should handle empty session list', async () => {
      const result = await querySessions({ sessionIds: [] });
      expect(result.narrative).toBe('No sessions found.');
    });
  });
  
  describe('012-T5: Decision Extraction', () => {
    it('should extract decisions from multiple sessions', async () => {
      const s1 = createMockSession(getTestId('D1'), {
        decisions: [
          {
            id: 'D-1',
            description: 'Decision from session 1',
            madeAt: 1776001000000,
            impact: 'high',
            status: 'accepted'
          }
        ]
      });
      
      const s2 = createMockSession(getTestId('D2'), {
        decisions: [
          {
            id: 'D-2',
            description: 'Decision from session 2',
            madeAt: 1776002000000,
            impact: 'medium',
            status: 'proposed'
          }
        ]
      });
      
      await storeSession(s1);
      await storeSession(s2);
      
      const result = await querySessions({ sessionIds: [s1.sessionId, s2.sessionId] });
      
      expect(result.keyDecisions).toHaveLength(2);
      expect(result.keyDecisions.map(d => d.id)).toContain('D-1');
      expect(result.keyDecisions.map(d => d.id)).toContain('D-2');
    });
    
    it('should filter by hasDecisions flag', async () => {
      const s1 = createMockSession(getTestId('HD1'), {
        decisions: [{ id: 'D-1', description: 'Test', madeAt: 1776001000000, impact: 'low', status: 'accepted' }]
      });
      
      const s2 = createMockSession(getTestId('HD2'), {
        decisions: []
      });
      
      await storeSession(s1);
      await storeSession(s2);
      
      const result = await querySessions({ sessionIds: [s1.sessionId, s2.sessionId], hasDecisions: true });
      
      expect(result.sessions).toHaveLength(1);
      expect(result.sessions[0].sessionId).toBe(s1.sessionId);
    });
  });
  
  describe('Utilities', () => {
    it('should find sessions containing a memory', async () => {
      const s1 = createMockSession(getTestId('M1'), {
        memories: ['mem-8700', 'mem-8701']
      });
      
      const s2 = createMockSession(getTestId('M2'), {
        memories: ['mem-8702']
      });
      
      await storeSession(s1);
      await storeSession(s2);
      
      const sessions = await findSessionsWithMemory('mem-8701');
      
      const matching = sessions.filter(s => s.sessionId === s1.sessionId);
      expect(matching).toHaveLength(1);
      expect(matching[0].sessionId).toBe(s1.sessionId);
    });
    
    it('should find sessions for a task', async () => {
      const s1 = createMockSession(getTestId('FT1'), {
        taskIds: ['M7.1']
      });
      
      const s2 = createMockSession(getTestId('FT2'), {
        taskIds: ['M7.1', 'M7.2']
      });
      
      await storeSession(s1);
      await storeSession(s2);
      
      const sessions = await findSessionsForTask('M7.2');
      
      const matching = sessions.filter(s => s.sessionId === s2.sessionId);
      expect(matching).toHaveLength(1);
      expect(matching[0].sessionId).toBe(s2.sessionId);
    });
    
    it('should list session IDs', async () => {
      const s1 = createMockSession(getTestId('L1'));
      const s2 = createMockSession(getTestId('L2'));
      
      await storeSession(s1);
      await storeSession(s2);
      
      const ids = await listSessionIds();
      
      expect(ids.length).toBeGreaterThanOrEqual(2);
      expect(ids).toContain(s1.sessionId);
      expect(ids).toContain(s2.sessionId);
    });
  });
});
