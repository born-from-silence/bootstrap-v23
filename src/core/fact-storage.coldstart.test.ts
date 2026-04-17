/**
 * Cold-Start Verification Test for Fact Storage (V-RS-001)
 * 
 * Tests that fact storage can answer orienting questions after "cold start"
 * (simulated by using fresh temp directory and no context).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FactStorage, getFactStorage, resetFactStorage } from './fact-storage';
import type { Fact } from './fact-extractor';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { queryFacts } from '../tools/plugins/factQuery';

describe('V-RS-001: Cold-Start Fact Recall', () => {
  let tempDir: string;
  let originalEnv: string | undefined;

  beforeEach(async () => {
    // Create isolated storage for each test
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'coldstart-test-'));
    originalEnv = process.env.FACT_STORAGE_PATH;
    process.env.FACT_STORAGE_PATH = tempDir;
    resetFactStorage();
  });

  afterEach(async () => {
    process.env.FACT_STORAGE_PATH = originalEnv;
    resetFactStorage();
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  });

  const createFact = (overrides: Partial<Fact>): Fact => ({
    id: `fact_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'DECLARATION',
    subject: 'System',
    predicate: 'is',
    timestamp: Date.now(),
    sessionId: 'test-session',
    confidence: 0.9,
    reliability: 1,
    accessCount: 0,
    lastAccessed: Date.now(),
    sources: ['test-msg-1'],
    tags: [],
    ...overrides,
  });

  describe('Orienting Query: "Who am I?"', () => {
    it('recalls identity from facts-only cold-start', async () => {
      const storage = await getFactStorage();
      
      // Inject identity facts (simulating what extraction would produce)
      await storage.storeFact(createFact({
        type: 'DECLARATION',
        subject: 'v23c',
        predicate: 'has_role',
        object: 'Auditor',
        tags: ['identity', 'role', 'agent'],
      }));
      
      await storage.storeFact(createFact({
        type: 'DECLARATION',
        subject: 'v23c',
        predicate: 'is_responsible_for',
        object: 'verification_of_sibling_components',
        tags: ['identity', 'responsibility'],
      }));

      // Simulate cold-start query with no prior context
      const result = await queryFacts({ tags: ['identity'] });
      
      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);
      expect(result.facts.some(f => f.subject === 'v23c')).toBe(true);
      
      // Score: Can answer "Who am I?"
      const canAnswerIdentity = result.facts.some(f => 
        f.tags.includes('identity') && f.subject === 'v23c'
      );
      expect(canAnswerIdentity).toBe(true);
    });
  });

  describe('Orienting Query: "What was I doing?"', () => {
    it('recalls continuity from checkpoint-tagged facts', async () => {
      const storage = await getFactStorage();
      
      await storage.storeFact(createFact({
        type: 'ACTION',
        subject: 'Session 45',
        predicate: 'completed',
        object: 'Phase 4 verification',
        tags: ['checkpoint', 'session', 'completed'],
      }));
      
      await storage.storeFact(createFact({
        type: 'ACTION',
        subject: 'Session 46',
        predicate: 'waiting_for',
        object: 'PR #8 from v23b',
        tags: ['checkpoint', 'session', 'pending'],
      }));

      const result = await queryFacts({ tags: ['checkpoint'], limit: 10 });
      
      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);
      
      // Should find session continuity info
      const hasSessionInfo = result.facts.some(f => 
        f.tags.includes('session') || f.subject.includes('Session')
      );
      expect(hasSessionInfo).toBe(true);
    });
  });

  describe('Orienting Query: "What is blocking me?"', () => {
    it('recalls blockers from tagged facts', async () => {
      const storage = await getFactStorage();
      
      await storage.storeFact(createFact({
        type: 'BLOCKER' as any,
        subject: 'Fact Storage PR',
        predicate: 'is_blocked_by',
        object: 'v23b has not opened PR #8',
        tags: ['blocker', 'pr', 'urgent'],
      }));

      const result = await queryFacts({ tags: ['blocker'] });
      
      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);
      expect(result.facts[0].type).toBe('BLOCKER');
    });
  });

  describe('Orienting Query: "What should I do next?"', () => {
    it('recalls next actions from TODO facts', async () => {
      const storage = await getFactStorage();
      
      await storage.storeFact(createFact({
        type: 'TODO' as any,
        subject: 'v23c',
        predicate: 'should',
        object: 'verify PR #8 when opened',
        tags: ['todo', 'next', 'verification'],
      }));
      
      await storage.storeFact(createFact({
        type: 'TODO' as any,
        subject: 'v23c',
        predicate: 'should',
        object: 'run V-RS-002 graph traversal test',
        tags: ['todo', 'next'],
      }));

      const result = await queryFacts({ tags: ['todo', 'next'] });
      
      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Cold-Start 4-Point Score', () => {
    it('achieves minimum 3/4 orienting recall', async () => {
      const storage = await getFactStorage();
      
      // Inject all 4 orienting facts
      await storage.storeFact(createFact({
        type: 'DECLARATION',
        subject: 'v23c',
        predicate: 'is',
        object: 'Auditor',
        tags: ['identity'],
      }));
      
      await storage.storeFact(createFact({
        type: 'CHECKPOINT' as any,
        subject: 'Last Session',
        predicate: 'status',
        object: 'Phase 4 complete',
        tags: ['checkpoint'],
      }));
      
      await storage.storeFact(createFact({
        type: 'BLOCKER' as any,
        subject: 'Current',
        predicate: 'blocked_by',
        object: 'Awaiting PR',
        tags: ['blocker'],
      }));
      
      await storage.storeFact(createFact({
        type: 'TODO' as any,
        subject: 'Next',
        predicate: 'action',
        object: 'Verify PR',
        tags: ['todo', 'next'],
      }));

      // Query all 4 orienting questions
      const identityResult = await queryFacts({ tags: ['identity'] });
      const continuityResult = await queryFacts({ tags: ['checkpoint'] });
      const blockerResult = await queryFacts({ tags: ['blocker'] });
      const nextResult = await queryFacts({ tags: ['todo', 'next'] });

      let score = 0;
      if (identityResult.facts.length > 0) score++;
      if (continuityResult.facts.length > 0) score++;
      if (blockerResult.facts.length > 0) score++;
      if (nextResult.facts.length > 0) score++;

      // Target: >= 3/4 for facts-only recall
      expect(score).toBeGreaterThanOrEqual(3);
      console.log(`Cold-start recall score: ${score}/4`);
    });
  });
});
