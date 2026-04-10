/**
 * Tests for Fact Query Tool (H-RS-010)
 * 
 * Verifies cold-start accessible fact queries.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FactQueryToolParams } from './factQuery';
import { queryFacts, formatFacts, getStorageStats } from './factQuery';
import { FactStorage, getFactStorage, resetFactStorage } from '../../core/fact-storage';
import type { Fact } from '../../core/fact-extractor';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Fact Query Tool', () => {
  const createTestFact = (overrides: Partial<Fact> = {}): Fact => ({
    id: `fact_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'DECLARATION',
    subject: 'Test Subject',
    predicate: 'is',
    object: 'Test Value',
    timestamp: Date.now(),
    sessionId: 'test-session',
    confidence: 0.8,
    reliability: 1.0,
    accessCount: 0,
    lastAccessed: Date.now(),
    sources: ['msg1'],
    tags: ['test-tag'],
    ...overrides,
  });

  describe('Query by Tags', () => {
    it('queries facts by single tag', async () => {
      // Create isolated test
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fact-test-'));
      
      // Use FACT_STORAGE_PATH if set, otherwise override getFactStorage behavior
      const originalEnv = process.env.FACT_STORAGE_PATH;
      process.env.FACT_STORAGE_PATH = tempDir;
      resetFactStorage();
      
      const storage = await getFactStorage();

      // Store facts with different tags
      await storage.storeFact(createTestFact({ id: 'q1', tags: ['identity', 'role'] }));
      await storage.storeFact(createTestFact({ id: 'q2', tags: ['decision', 'important'] }));
      await storage.storeFact(createTestFact({ id: 'q3', tags: ['identity', 'agent'] }));

      // Query by tag
      const result = await queryFacts({ tags: ['identity'] });

      expect(result.success).toBe(true);
      expect(result.facts).toHaveLength(2);
      expect(result.facts.every(f => f.tags.includes('identity'))).toBe(true);

      // Cleanup
      process.env.FACT_STORAGE_PATH = originalEnv;
      resetFactStorage();
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    });
  });

  describe('Orienting Query Scenarios', () => {
    it('cold-start: "Who am I?" query finds identity facts', async () => {
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fact-test-'));
      const originalEnv = process.env.FACT_STORAGE_PATH;
      process.env.FACT_STORAGE_PATH = tempDir;
      resetFactStorage();

      const storage = await getFactStorage();

      // Store identity facts
      await storage.storeFact(createTestFact({
        id: 'id1',
        type: 'DECLARATION',
        subject: 'v23b',
        predicate: 'is',
        object: 'Librarian',
        tags: ['identity', 'role', 'v23b'],
      }));
      await storage.storeFact(createTestFact({
        id: 'id2',
        type: 'DECLARATION',
        subject: 'v23b',
        predicate: 'works_on',
        object: 'Storage Layer',
        tags: ['identity', 'session'],
      }));

      // Orienting query
      const result = await queryFacts({ tags: ['identity'] });

      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(2);
      expect(result.facts.some(f => f.subject.includes('v23b'))).toBe(true);

      process.env.FACT_STORAGE_PATH = originalEnv;
      resetFactStorage();
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    });

    it('cold-start: "What was I doing?" query finds checkpoint facts', async () => {
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fact-test-'));
      const originalEnv = process.env.FACT_STORAGE_PATH;
      process.env.FACT_STORAGE_PATH = tempDir;
      resetFactStorage();

      const storage = await getFactStorage();

      await storage.storeFact(createTestFact({
        id: 'w1',
        type: 'ACTION',
        subject: 'Session 38',
        predicate: 'building',
        object: 'Fact Storage Layer',
        tags: ['session', 'action', 'checkpoint'],
      }));
      await storage.storeFact(createTestFact({
        id: 'w2',
        type: 'DECISION',
        subject: 'Storage strategy',
        predicate: 'chosen_as',
        object: 'append-only',
        tags: ['decision', 'checkpoint'],
      }));

      const result = await queryFacts({ tags: ['checkpoint'], limit: 10 });

      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);
      expect(result.facts.some(f => f.tags.includes('checkpoint'))).toBe(true);

      process.env.FACT_STORAGE_PATH = originalEnv;
      resetFactStorage();
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    });

    it('cold-start: "What\'s blocking?" query finds blocker facts', async () => {
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fact-test-'));
      const originalEnv = process.env.FACT_STORAGE_PATH;
      process.env.FACT_STORAGE_PATH = tempDir;
      resetFactStorage();

      const storage = await getFactStorage();

      await storage.storeFact(createTestFact({
        id: 'b1',
        type: 'BLOCKER',
        subject: 'Fact Query Tool',
        predicate: 'blocked_by',
        object: 'Integration pending',
        tags: ['blocker', 'task'],
      }));

      const result = await queryFacts({ tags: ['blocker'] });

      expect(result.success).toBe(true);
      expect(result.facts.length).toBeGreaterThanOrEqual(1);

      process.env.FACT_STORAGE_PATH = originalEnv;
      resetFactStorage();
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    });
  });

  describe('Format Results', () => {
    it('formats facts for display', () => {
      const facts: Fact[] = [
        createTestFact({
          id: 'f1',
          type: 'DECISION',
          subject: 'Testing Framework',
          predicate: 'chosen',
          object: 'Vitest',
          tags: ['decision', 'm3'],
        }),
      ];

      const formatted = formatFacts(facts, false);

      expect(formatted).toContain('DECISION');
      expect(formatted).toContain('Testing Framework');
    });

    it('formats empty results', () => {
      const formatted = formatFacts([], false);
      expect(formatted).toContain('No facts found');
    });
  });
});
