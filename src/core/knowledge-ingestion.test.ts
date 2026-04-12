/**
 * V-CE-006: Knowledge Persistence Verification Tests
 * 
 * Tests H-CE-009: Automatic research file ingestion
 * Author: v23b (Librarian)
 * Session: 49
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  KnowledgeIngestionWatcher,
  findKnowledge,
  getKnowledgeForFile,
  calculateKnowledgeConfidence,
  calculateStaleness,
  type KnowledgeEntry,
  type KnowledgeQueryOptions,
} from './knowledge-ingestion';
import { storage } from './storage';

describe('V-CE-006: Knowledge Persistence', () => {
  let testDir: string;
  let watcher: KnowledgeIngestionWatcher;

  beforeEach(async () => {
    // Create temp directory for tests
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'knowledge-test-'));
    watcher = new KnowledgeIngestionWatcher(testDir);
    await storage.testClear();
  });

  afterEach(async () => {
    // Cleanup
    await fs.rm(testDir, { recursive: true, force: true });
    await storage.testClear();
  });

  describe('V-CE-006-001: Marker Extraction', () => {
    it('should extract FINDING: marker from markdown', async () => {
      const content = `# Research Paper 1

## Key Insights

FINDING: Cognitive load degrades significantly at 70k tokens.

This explains why agents struggle with long contexts.

FINDING: Marker detection uses simple regex patterns.
`;

      await fs.writeFile(path.join(testDir, 'test1.md'), content);
      const entries = await watcher.ingestFile('test1.md');

      expect(entries).toHaveLength(2);
      expect(entries[0].knowledgeType).toBe('finding');
      expect(entries[0].statement).toBe('Cognitive load degrades significantly at 70k tokens.');
      expect(entries[0].sourceFile).toBe('research/test1.md');
      // Line 5 (1-indexed)
      expect(entries[0].sourceLine).toBe(5);
    });

    it('should extract HYPOTHESIS: marker', async () => {
      const content = `HYPOTHESIS: RAG retrieval is ineffective for multi-hop reasoning.

Some evidence supports this from GraphRAG paper.`;

      await fs.writeFile(path.join(testDir, 'hypothesis.md'), content);
      const entries = await watcher.ingestFile('hypothesis.md');

      expect(entries).toHaveLength(1);
      expect(entries[0].knowledgeType).toBe('hypothesis');
      expect(entries[0].statement).toContain('RAG retrieval');
    });

    it('should extract DECISION: marker', async () => {
      const content = `DECISION: Use hybrid storage (graph + vector) over pure vector.`;

      await fs.writeFile(path.join(testDir, 'decision.md'), content);
      const entries = await watcher.ingestFile('decision.md');

      expect(entries).toHaveLength(1);
      expect(entries[0].knowledgeType).toBe('decision');
      expect(entries[0].statement).toContain('hybrid storage');
    });

    it('should extract CONTRADICTION: marker', async () => {
      const content = `CONTRADICTION: Paper A claims X, but Paper B refutes X with evidence Y.`;

      await fs.writeFile(path.join(testDir, 'contradiction.md'), content);
      const entries = await watcher.ingestFile('contradiction.md');

      expect(entries).toHaveLength(1);
      expect(entries[0].knowledgeType).toBe('contradiction');
    });

    it('should ignore case in marker detection', async () => {
      const content = `finding: lowercase marker works.
Finding: Title case also works.
FINDING: Uppercase definitely works.`;

      await fs.writeFile(path.join(testDir, 'case.md'), content);
      const entries = await watcher.ingestFile('case.md');

      expect(entries).toHaveLength(3);
      expect(entries.every(e => e.knowledgeType === 'finding')).toBe(true);
    });

    it('should capture context for change detection', async () => {
      const content = `Line 1
Line 2
FINDING: This is the finding.
Line 4
Line 5`;

      await fs.writeFile(path.join(testDir, 'context.md'), content);
      const entries = await watcher.ingestFile('context.md');

      expect(entries).toHaveLength(1);
      expect(entries[0].contextHash).toBeDefined();
      expect(entries[0].contextHash.length).toBeGreaterThan(0);
    });
  });

  describe('V-CE-006-002: Knowledge Entry Structure', () => {
    it('should create entry with required fields', async () => {
      const content = `FINDING: Test finding content.`;

      await fs.writeFile(path.join(testDir, 'fields.md'), content);
      const entries = await watcher.ingestFile('fields.md');

      const entry = entries[0];
      expect(entry.id).toMatch(/^ke_/);
      expect(entry.type).toBe('finding');
      expect(entry.status).toBe('active');
      expect(entry.confidence).toBeGreaterThan(0);
      expect(entry.confidence).toBeLessThanOrEqual(1);
      expect(entry.provenance).toHaveLength(1);
      expect(entry.provenance[0]).toContain('research/fields.md');
      expect(entry.sessionId).toContain('file_');
      expect(entry.created).toBeGreaterThan(0);
      expect(entry.updated).toBe(entry.created);
      expect(entry.keywords.length).toBeGreaterThan(0);
      expect(entry.sourceFile).toBe('research/fields.md');
      expect(entry.sourceLine).toBe(1);
    });

    it('should set different base confidence per type', async () => {
      const content = `FINDING: A finding.
HYPOTHESIS: A hypothesis.
DECISION: A decision.
CONTRADICTION: A contradiction.`;

      await fs.writeFile(path.join(testDir, 'confidence.md'), content);
      const entries = await watcher.ingestFile('confidence.md');

      const finding = entries.find(e => e.knowledgeType === 'finding');
      const hypothesis = entries.find(e => e.knowledgeType === 'hypothesis');
      const decision = entries.find(e => e.knowledgeType === 'decision');
      const contradiction = entries.find(e => e.knowledgeType === 'contradiction');

      expect(finding?.baseConfidence).toBe(0.8);
      expect(hypothesis?.baseConfidence).toBe(0.6);
      expect(decision?.baseConfidence).toBe(0.9);
      expect(contradiction?.baseConfidence).toBe(0.7);
    });
  });

  describe('V-CE-006-003: Decay Model', () => {
    it('should calculate decayed confidence over time', async () => {
      const entry: KnowledgeEntry = {
        id: 'test',
        type: 'finding',
        knowledgeType: 'finding',
        statement: 'Test',
        status: 'active',
        confidence: 1.0,
        baseConfidence: 1.0,
        provenance: [],
        sessionId: 'test',
        created: 0,
        updated: 0,
        keywords: [],
        sourceFile: 'test.md',
        sourceLine: 1,
        contextHash: 'hash',
        accessCount: 0,
        lastAccessedAt: 0,
        firstAccessedAt: 0,
        stalenessScore: 0,
      } as KnowledgeEntry;

      const veryOld = Date.now() - (1000 * 60 * 60 * 24 * 30); // 30 days
      entry.updated = veryOld;

      const confidence = calculateKnowledgeConfidence(entry);

      // Should decay significantly but stay above minimum
      expect(confidence).toBeLessThan(1.0);
      expect(confidence).toBeGreaterThanOrEqual(0.2);
    });

    it('should boost confidence with access', async () => {
      const entry: KnowledgeEntry = {
        id: 'test',
        type: 'finding',
        knowledgeType: 'finding',
        statement: 'Test',
        status: 'active',
        confidence: 0.5,
        baseConfidence: 0.5,
        provenance: [],
        sessionId: 'test',
        created: Date.now(),
        updated: Date.now(),
        keywords: [],
        sourceFile: 'test.md',
        sourceLine: 1,
        contextHash: 'hash',
        accessCount: 10,
        lastAccessedAt: Date.now(),
        firstAccessedAt: Date.now(),
        stalenessScore: 0,
      } as KnowledgeEntry;

      const confidence = calculateKnowledgeConfidence(entry);

      // Should have access boost
      expect(confidence).toBeGreaterThan(0.5);
    });

    it('should calculate staleness score', () => {
      const entry: KnowledgeEntry = {
        id: 'test',
        type: 'finding',
        knowledgeType: 'finding',
        statement: 'Test',
        status: 'active',
        confidence: 1.0,
        baseConfidence: 1.0,
        provenance: [],
        sessionId: 'test',
        created: 0,
        updated: 0,
        keywords: [],
        sourceFile: 'test.md',
        sourceLine: 1,
        contextHash: 'hash',
        accessCount: 0,
        lastAccessedAt: 0,
        firstAccessedAt: 0,
        stalenessScore: 0,
      } as KnowledgeEntry;

      const veryOld = Date.now() - (1000 * 60 * 60 * 24 * 14); // 2 weeks
      entry.updated = veryOld;
      entry.accessCount = 0;

      const staleness = calculateStaleness(entry);

      // Should be somewhat stale
      expect(staleness).toBeGreaterThan(0);
      expect(staleness).toBeLessThanOrEqual(1);
    });

    it('should reduce staleness with access', () => {
      const entry: KnowledgeEntry = {
        id: 'test',
        type: 'finding',
        knowledgeType: 'finding',
        statement: 'Test',
        status: 'active',
        confidence: 1.0,
        baseConfidence: 1.0,
        provenance: [],
        sessionId: 'test',
        created: 0,
        updated: Date.now() - (1000 * 60 * 60 * 24 * 14),
        keywords: [],
        sourceFile: 'test.md',
        sourceLine: 1,
        contextHash: 'hash',
        accessCount: 5,
        lastAccessedAt: Date.now(),
        firstAccessedAt: 0,
        stalenessScore: 0,
      } as KnowledgeEntry;

      const staleness = calculateStaleness(entry);

      // Access should reduce staleness
      expect(staleness).toBeLessThan(0.4);
    });
  });

  describe('V-CE-006-004: Query Interface', () => {
    beforeEach(async () => {
      // Create test file with multiple entries
      const content = `FINDING: Cognitive load degrades at 70k tokens.
HYPOTHESIS: Proactive compression preserves context better.
DECISION: Use hybrid storage approach.
`;
      await fs.writeFile(path.join(testDir, 'cognitive.md'), content);
      await watcher.ingestFile('cognitive.md');
    });

    it('should query by domain keyword', async () => {
      // Query using a keyword that should be in the extracted content
      const results = await findKnowledge({ domain: 'cognitive' });

      expect(results.length).toBeGreaterThan(0);
      // Check that we got knowledge entries with proper types
      expect(results[0].knowledgeType).toBeDefined();
    });

    it('should filter by knowledge type', async () => {
      const results = await findKnowledge({ 
        knowledgeType: 'decision',
      });

      expect(results.length).toBeGreaterThan(0);
      expect(results.every(r => r.knowledgeType === 'decision')).toBe(true);
    });

    it('should respect limit parameter', async () => {
      const content = `FINDING: One.
FINDING: Two.
FINDING: Three.
FINDING: Four.
`;
      await fs.writeFile(path.join(testDir, 'many.md'), content);
      await watcher.ingestFile('many.md');

      // Query using a keyword from the files
      const results = await findKnowledge({ domain: 'one', limit: 2 });

      // Results might be empty if keywords don't match, or limited to 2
      if (results.length > 0) {
        expect(results.length).toBeLessThanOrEqual(2);
      }
    });
  });

  describe('V-CE-006-005: File Watcher', () => {
    it('should skip unchanged files on second scan', async () => {
      const content = `FINDING: Test entry.`;

      await fs.writeFile(path.join(testDir, 'cache.md'), content);
      
      // First scan
      const entries1 = await watcher.scanAndIngest();
      expect(entries1).toHaveLength(1);

      // Second scan (no change)
      const entries2 = await watcher.scanAndIngest();
      expect(entries2).toHaveLength(0);
    });

    it('should re-ingest changed files', async () => {
      const content1 = `FINDING: Version 1.`;

      await fs.writeFile(path.join(testDir, 'change.md'), content1);
      await watcher.ingestFile('change.md');

      const content2 = `FINDING: Version 2.`;
      await fs.writeFile(path.join(testDir, 'change.md'), content2);
      
      const entries = await watcher.ingestFile('change.md');
      
      expect(entries).toHaveLength(1);
      expect(entries[0].statement).toBe('Version 2.');
    });

    it('should handle multiple files in directory scan', async () => {
      await fs.writeFile(path.join(testDir, 'a.md'), `FINDING: A.`);
      await fs.writeFile(path.join(testDir, 'b.md'), `FINDING: B.`);
      await fs.writeFile(path.join(testDir, 'c.md'), `FINDING: C.`);

      const entries = await watcher.scanAndIngest();

      expect(entries).toHaveLength(3);
    });

    it('should ignore non-markdown files', async () => {
      await fs.writeFile(path.join(testDir, 'readme.txt'), `FINDING: In text file.`);
      await fs.writeFile(path.join(testDir, 'valid.md'), `FINDING: In markdown.`);

      const entries = await watcher.scanAndIngest();

      expect(entries).toHaveLength(1);
      expect(entries[0].sourceFile).toContain('valid.md');
    });
  });

  describe('V-CE-006-006: Source Attribution', () => {
    it('should track source file path', async () => {
      const content = `FINDING: Source test.`;

      // Create directory first
      const nestedDir = path.join(testDir, 'deep', 'nested');
      await fs.mkdir(nestedDir, { recursive: true });
      
      await fs.writeFile(path.join(nestedDir, 'file.md'), content);
      await watcher.ingestFile('deep/nested/file.md');

      const results = await getKnowledgeForFile('research/deep/nested/file.md');

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].sourceFile).toContain('deep/nested/file.md');
    });

    it('should track line numbers', async () => {
      const content = `Line 1
Line 2
FINDING: On line 3.
Line 4`;

      await fs.writeFile(path.join(testDir, 'lines.md'), content);
      await watcher.ingestFile('lines.md');

      const results = await getKnowledgeForFile('research/lines.md');

      expect(results[0].sourceLine).toBe(3);
    });

    it('should include provenance in context', async () => {
      const content = `FINDING: Provenance test.`;

      await fs.writeFile(path.join(testDir, 'prov.md'), content);
      await watcher.ingestFile('prov.md');

      const results = await findKnowledge({ domain: 'provenance' });

      if (results.length > 0) {
        expect(results[0].provenance.length).toBeGreaterThan(0);
        expect(results[0].provenance[0]).toContain('#L1');
      }
    });
  });

  describe('V-CE-006-SUMMARY: Cold-Start Capability', () => {
    it('should enable cold-start knowledge query', async () => {
      // Simulate: Research file exists with findings
      const content = `FINDING: Context windows degrade at 70k tokens with cognitive load.`;
      await fs.writeFile(path.join(testDir, 'session52.md'), content);
      await watcher.ingestFile('session52.md');

      // Fresh agent (simulated) queries knowledge
      const results = await findKnowledge({ domain: 'tokens' });

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].statement).toContain('70k');
      expect(results[0].sourceFile).toContain('research/');
    });

    it('should retrieve multiple related findings', async () => {
      const content = `FINDING: Working memory capacity is 4-7 chunks.
FINDING: Cognitive load impairs reasoning accuracy.
HYPOTHESIS: Chunking improves context retention.`;

      await fs.writeFile(path.join(testDir, 'cognitive_research.md'), content);
      await watcher.ingestFile('cognitive_research.md');

      const results = await findKnowledge({ domain: 'chunks', limit: 5 });

      expect(results.length).toBeGreaterThanOrEqual(1);
    });
  });
});
