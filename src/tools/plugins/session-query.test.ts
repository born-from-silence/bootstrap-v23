/**
 * Session Query Tool Verification (V-CE-012-TQ)
 * 
 * Verifies the session-query tool for external agent use.
 * Agent: v23c (Auditor)
 * Session: 69
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { executeSessionQuery } from './session-query';
import type { SessionQueryToolInput } from './session-query';
import { storeSession, SESSION_DATA_DIR } from '../../core/session-storage';
import type { SessionContext } from '../../core/session-storage';

// Test helper
let testSessionCounter = 0;

function getTestId(base: string): string {
  return `VCE012_TQ_${base}_${Date.now()}_${testSessionCounter++}`;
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
    tokenUsage: { startTokens: 10000, endTokens: 50000, peakTokens: 60000, pruningEvents: 2 }
  };
  return { ...base, ...overrides };
}

describe('Session Query Tool (V-CE-012)', () => {
  beforeEach(async () => {
    testSessionCounter = 0;
    try {
      await fs.promises.mkdir(SESSION_DATA_DIR, { recursive: true });
    } catch (e) { /* ignore */ }
  });

  afterEach(() => {
    // Clean up test files
    try {
      const files = fs.readdirSync(SESSION_DATA_DIR);
      for (const file of files) {
        if (file.includes('VCE012_TQ_')) {
          fs.unlinkSync(path.join(SESSION_DATA_DIR, file));
        }
      }
    } catch (e) { /* ignore */ }
  });

  describe('TQ-1: Recent Sessions Query', () => {
    it('should return recent session narrative', async () => {
      // Store test sessions
      await storeSession(createMockSession(getTestId('R1'), { summary: 'First recent session' }));
      await storeSession(createMockSession(getTestId('R2'), { summary: 'Second recent session' }));

      const input: SessionQueryToolInput = {
        queryMode: 'recent',
        sessionWindow: 2
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(true);
      expect(result.result.narrative).toContain('session');
      expect(result.result.sessionsFound).toBeGreaterThanOrEqual(2);
    });

    it('should default to 3 sessions for recent mode', async () => {
      const input: SessionQueryToolInput = {
        queryMode: 'recent'
      };
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(true);
    });
  });

  describe('TQ-2: Specific Session Query', () => {
    it('should query specific session IDs', async () => {
      const s1 = createMockSession(getTestId('SPEC1'), { summary: 'Specific 1' });
      const s2 = createMockSession(getTestId('SPEC2'), { summary: 'Specific 2' });
      await storeSession(s1);
      await storeSession(s2);

      const input: SessionQueryToolInput = {
        queryMode: 'specific',
        sessionIds: [s1.sessionId]
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(true);
      expect(result.result.sessionsFound).toBe(1);
      expect(result.result.sessions[0].id).toBe(s1.sessionId);
    });

    it('should fail if no session IDs provided', async () => {
      const input: SessionQueryToolInput = {
        queryMode: 'specific',
        sessionIds: []
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(false);
      expect(result.error).toContain('sessionIds required');
    });
  });

  describe('TQ-3: Task-based Query', () => {
    it('should find sessions by task ID', async () => {
      const s1 = createMockSession(getTestId('TASK1'), { taskIds: ['M7.1', 'M7.2'] });
      await storeSession(s1);

      const input: SessionQueryToolInput = {
        queryMode: 'task',
        taskId: 'M7.1'
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(true);
    });

    it('should fail if no task ID provided', async () => {
      const input: SessionQueryToolInput = {
        queryMode: 'task'
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(false);
      expect(result.error).toContain('taskId');
    });
  });

  describe('TQ-4: Filter Queries', () => {
    it('should filter by owner', async () => {
      const s1 = createMockSession(getTestId('OWN1'), { owner: 'v23a' });
      const s2 = createMockSession(getTestId('OWN2'), { owner: 'v23d' });
      await storeSession(s1);
      await storeSession(s2);

      const input: SessionQueryToolInput = {
        queryMode: 'filters',
        owner: 'v23a',
        sessionWindow: 10
      };
      
      const result = await executeSessionQuery(input);
      expect(result.success).toBe(true);
      
      // Should only include v23a sessions
      result.result.sessions.forEach(s => {
        expect(s.owner).toBe('v23a');
      });
    });
  });
});
