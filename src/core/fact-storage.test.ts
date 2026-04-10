/**
 * Tests for Fact Storage Layer (H-RS-009)
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FactStorage, resetFactStorage, DEFAULT_STORAGE_CONFIG } from './fact-storage';
import type { QueryOptions } from './fact-storage';
import type { Fact } from './fact-extractor';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const baseTime = 1000000000000;

describe('Fact Storage Layer', () => {
  let storage: FactStorage;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fact-storage-test-'));
    storage = new FactStorage({
      basePath: tempDir,
      maxFactsPerFile: 100,
      autoCompact: false,
    });
    await storage.initialize();
  });

  afterEach(async () => {
    await storage.close();
    await fs.promises.rm(tempDir, { recursive: true, force: true });
    resetFactStorage();
  });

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

  describe('Storage Initialization', () => {
    it('creates storage directory on initialize', async () => {
      expect(await fs.promises.access(tempDir).then(() => true).catch(() => false)).toBe(true);
    });

    it('creates fact file on first use', async () => {
      const stats = storage.getStats();
      expect(stats.currentFile).toContain('facts_');
      expect(stats.currentFile.endsWith('.jsonl')).toBe(true);
    });
  });

  describe('Fact Storage', () => {
    it('stores and retrieves a fact by ID', async () => {
      const fact = createTestFact({ id: 'test-fact-1' });
      await storage.storeFact(fact);

      const retrieved = await storage.getFact('test-fact-1');
      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe('test-fact-1');
      expect(retrieved?.subject).toBe('Test Subject');
    });

    it('stores facts persistently', async () => {
      const fact = createTestFact({ id: 'persistent-fact' });
      await storage.storeFact(fact);
      
      // Simulate new storage instance (cold-start scenario)
      await storage.close();
      const newStorage = new FactStorage({
        basePath: tempDir,
        maxFactsPerFile: 100,
        autoCompact: false,
      });
      await newStorage.initialize();

      const retrieved = await newStorage.getFact('persistent-fact');
      expect(retrieved).not.toBeNull();
      expect(retrieved?.subject).toBe('Test Subject');
      
      await newStorage.close();
    });

    it('handles multiple facts', async () => {
      const facts: Fact[] = [];
      for (let i = 0; i < 10; i++) {
        facts.push(createTestFact({ id: `batch-fact-${i}`, subject: `Subject ${i}` }));
      }
      await storage.storeFacts(facts);

      const stats = storage.getStats();
      expect(stats.totalFacts).toBe(10);
    });
  });

  describe('Query by Type', () => {
    beforeEach(async () => {
      await storage.storeFact(createTestFact({ id: '1', type: 'DECLARATION' }));
      await storage.storeFact(createTestFact({ id: '2', type: 'ACTION' }));
      await storage.storeFact(createTestFact({ id: '3', type: 'DECISION' }));
      await storage.storeFact(createTestFact({ id: '4', type: 'DECLARATION' }));
    });

    it('filters by single type', async () => {
      const results = await storage.query({ types: ['DECLARATION'] });
      expect(results).toHaveLength(2);
      expect(results.every(f => f.type === 'DECLARATION')).toBe(true);
    });

    it('filters by multiple types', async () => {
      const results = await storage.query({ types: ['DECLARATION', 'ACTION'] });
      expect(results).toHaveLength(3);
    });
  });

  describe('Query by Subject', () => {
    beforeEach(async () => {
      await storage.storeFact(createTestFact({ id: 's1', subject: 'Project A' }));
      await storage.storeFact(createTestFact({ id: 's2', subject: 'Project B' }));
      await storage.storeFact(createTestFact({ id: 's3', subject: 'Project A' }));
    });

    it('filters by subject', async () => {
      const results = await storage.query({ subjects: ['Project A'] });
      expect(results).toHaveLength(2);
      expect(results.every(f => f.subject === 'Project A')).toBe(true);
    });

    it('filters by multiple subjects', async () => {
      const results = await storage.query({ subjects: ['Project A', 'Project B'] });
      expect(results).toHaveLength(3);
    });
  });

  describe('Query by Tags', () => {
    beforeEach(async () => {
      await storage.storeFact(createTestFact({ id: 't1', tags: ['tagA', 'tagB'] }));
      await storage.storeFact(createTestFact({ id: 't2', tags: ['tagA'] }));
      await storage.storeFact(createTestFact({ id: 't3', tags: ['tagB', 'tagC'] }));
    });

    it('filters by single tag', async () => {
      const results = await storage.query({ tags: ['tagA'] });
      expect(results).toHaveLength(2);
    });

    it('filters by multiple tags (AND)', async () => {
      const results = await storage.query({ tags: ['tagA', 'tagB'] });
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('t1');
    });
  });

  describe('Query pagination', () => {
    beforeEach(async () => {
      for (let i = 0; i < 20; i++) {
        await storage.storeFact(createTestFact({ 
          id: `limit-${i}`,
          timestamp: baseTime + i * 1000,
          reliability: i / 20,
          accessCount: i,
        }));
      }
    });

    it('respects limit', async () => {
      const results = await storage.query({ limit: 5 });
      expect(results).toHaveLength(5);
    });

    it('sorts by timestamp desc (default)', async () => {
      const results = await storage.query({ limit: 5 });
      expect(results[0].timestamp).toBeGreaterThan(results[4].timestamp);
    });

    it('sorts by timestamp asc', async () => {
      const results = await storage.query({ limit: 5, orderDirection: 'asc' });
      expect(results[0].timestamp).toBeLessThan(results[4].timestamp);
    });

    it('sorts by reliability', async () => {
      const results = await storage.query({ limit: 5, orderBy: 'reliability' });
      expect(results[0].reliability).toBeGreaterThanOrEqual(results[4].reliability);
    });
  });

  describe('Related Facts (Graph Traversal)', () => {
    beforeEach(async () => {
      // A -> B -> C chain
      await storage.storeFact(createTestFact({ 
        id: 'r1', 
        subject: 'A', 
        predicate: 'related_to', 
        object: 'B',
        tags: ['graph-test'],
      }));
      await storage.storeFact(createTestFact({ 
        id: 'r2', 
        subject: 'B', 
        predicate: 'related_to', 
        object: 'C',
        tags: ['graph-test'],
      }));
      await storage.storeFact(createTestFact({ 
        id: 'r3', 
        subject: 'C', 
        predicate: 'related_to', 
        object: 'D',
        tags: ['graph-test'],
      }));
    });

    it('finds directly related facts (depth 1)', async () => {
      const results = await storage.getRelatedFacts('A', 1);
      expect(results).toHaveLength(1);
      expect(results[0].object).toBe('B');
    });

    it('finds transitively related facts (depth 2)', async () => {
      const results = await storage.getRelatedFacts('A', 2);
      expect(results).toHaveLength(2);
    });

    it('finds deeply related facts (depth 3)', async () => {
      const results = await storage.getRelatedFacts('A', 3);
      expect(results).toHaveLength(3);
    });
  });

  describe('Storage Statistics', () => {
    it('reports correct stats', async () => {
      // Create fresh storage to ensure no leaks from other tests
      await storage.close();
      await fs.promises.rm(tempDir, { recursive: true, force: true });
      await fs.promises.mkdir(tempDir, { recursive: true });
      
      const freshStorage = new FactStorage({
        basePath: tempDir,
        maxFactsPerFile: 100,
        autoCompact: false,
      });
      await freshStorage.initialize();
      
      await freshStorage.storeFact(createTestFact({ id: 'stat1', tags: ['a', 'b'], type: 'DECLARATION', subject: 'Subject1' }));
      await freshStorage.storeFact(createTestFact({ id: 'stat2', tags: ['b', 'c'], type: 'ACTION', subject: 'Subject2' }));

      const stats = freshStorage.getStats();
      expect(stats.totalFacts).toBe(2);
      expect(stats.indexedTypes).toBe(2);
      expect(stats.indexedTags).toBe(3); // a, b, c
      expect(stats.indexedSubjects).toBe(2); // Subject1, Subject2
      
      await freshStorage.close();
    });
  });
});
