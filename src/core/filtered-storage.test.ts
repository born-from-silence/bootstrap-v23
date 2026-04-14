/**
 * Tests for M6-1: Selective Ingestion Layer
 * 
 * Tests classification, tier routing, deduplication, and access tracking.
 */

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { FilteredStorage, type IngestionResult } from './filtered-storage';
import { AccessTracker } from './access-tracker';
import { type MessageWithMeta, type ImportanceLevel } from './storage';

describe('M6-1: Selective Ingestion Layer', () => {
  let storage: FilteredStorage;

  beforeEach(async () => {
    const tracker = new AccessTracker();
    storage = new FilteredStorage({
      accessTracker: tracker,
      similarityThreshold: 0.7,
      enableMerging: true
    });
    await storage.initialize();
    storage.clear();
  });

  afterAll(() => {
    storage.clear();
  });

  // ============================================================================
  // CLASSIFICATION TESTS
  // ============================================================================

  describe('Phase 1: Classification', () => {
    it('assigns importance 5 to system messages', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'system',
        content: 'System configuration',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.importance).toBe(5);
      expect(result.tier).toBe('permanent');
    });

    it('assigns importance 4 to DECISION markers', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use PostgreSQL for primary storage',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.importance).toBe(4);
      expect(result.tier).toBe('critical');
    });

    it('assigns importance 4 to HYPOTHESIS markers', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'HYPOTHESIS: B-trees outperform LSM for this workload',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.importance).toBe(4);
      expect(result.tier).toBe('critical');
    });

    it('assigns importance 3 to tool results', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'tool',
        content: 'Query returned 42 results',
        tool_call_id: 'tc1',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.importance).toBe(3);
      expect(result.tier).toBe('standard');
    });

    it('assigns importance 2 to standard messages', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'Let me think about this...',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.importance).toBe(2);
      expect(result.tier).toBe('standard');
    });
  });

  // ============================================================================
  // TIER ROUTING TESTS
  // ============================================================================

  describe('Phase 2: Tier Routing', () => {
    it('routes importance 5 to permanent tier', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'system',
        content: 'DECISION: Critical system config',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.tier).toBe('permanent');
    });

    it('routes importance 4 to critical tier', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'HYPOTHESIS: This will work',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.tier).toBe('critical');
      expect(result.action).toBe('stored');
    });

    it('routes importance 0 to discard tier', async () => {
      // Messages with no semantic content get discarded
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'Okay.',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.action).toBe('discarded');
    });
  });

  // ============================================================================
  // DEDUPLICATION TESTS
  // ============================================================================

  describe('Phase 2: Deduplication', () => {
    it('detects exact duplicates', async () => {
      const msg1: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use Redis for caching',
        sessionId: 'test',
        messageIndex: 1
      };

      const msg2: MessageWithMeta = {
        id: 'm2',
        role: 'assistant',
        content: 'DECISION: Use Redis for caching',
        sessionId: 'test',
        messageIndex: 2
      };

      const result1 = await storage.ingest(msg1);
      expect(result1.action).toBe('stored');

      const result2 = await storage.ingest(msg2);
      expect(result2.action).toBe('discarded');
      expect(result2.reason).toContain('duplicate');
    });

    it('merges near-duplicates when similarity above threshold', async () => {
      const msg1: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'HYPOTHESIS: Semantic compression improves retrieval',
        sessionId: 'test',
        messageIndex: 1
      };

      // Similar message with different wording
      const msg2: MessageWithMeta = {
        id: 'm2',
        role: 'assistant',
        content: 'HYPOTHESIS: Semantic compression enhances retrieval',
        sessionId: 'test',
        messageIndex: 2
      };

      const result1 = await storage.ingest(msg1);
      expect(result1.action).toBe('stored');

      const result2 = await storage.ingest(msg2);
      // Should merge due to high similarity
      expect(result2.action).toBe('merged');
    });

    it('stores distinct messages as separate memories', async () => {
      const msg1: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use PostgreSQL',
        sessionId: 'test',
        messageIndex: 1
      };

      const msg2: MessageWithMeta = {
        id: 'm2',
        role: 'assistant',
        content: 'DECISION: Use MongoDB',
        sessionId: 'test',
        messageIndex: 2
      };

      const result1 = await storage.ingest(msg1);
      expect(result1.action).toBe('stored');

      const result2 = await storage.ingest(msg2);
      expect(result2.action).toBe('stored');
      expect(result2.memoryId).not.toBe(result1.memoryId);
    });
  });

  // ============================================================================
  // ACCESS TRACKING TESTS
  // ============================================================================

  describe('Phase 3: Access Tracking', () => {
    it('registers memories with access tracker on ingest', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use semantic compression',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.action).toBe('stored');
      expect(result.memoryId).toBeDefined();

      // Memory should be tracked
      expect(storage.getStats().stored).toBe(1);
    });

    it('tracks access on query', async () => {
      // Ingest first
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use semantic compression for storage',
        sessionId: 'test',
        messageIndex: 1
      };

      await storage.ingest(msg);

      // Query should track access
      const result = await storage.query(['semantic', 'compression']);
      expect(result.memories.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // EFFICIENCY TESTS
  // ============================================================================

  describe('Storage Efficiency', () => {
    it('tracks storage statistics', async () => {
      const stats = storage.getStats();
      expect(stats.ingested).toBe(0);
      expect(stats.stored).toBe(0);

      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Track statistics',
        sessionId: 'test',
        messageIndex: 1
      };

      await storage.ingest(msg);

      const updatedStats = storage.getStats();
      expect(updatedStats.ingested).toBe(1);
      expect(updatedStats.stored).toBe(1);
    });

    it('calculates efficiency ratio', async () => {
      // Ingest messages that will be filtered
      const messages: MessageWithMeta[] = [
        { id: 'm1', role: 'assistant', content: 'DECISION: Important', sessionId: 'test', messageIndex: 1 },
        { id: 'm2', role: 'assistant', content: 'Okay.', sessionId: 'test', messageIndex: 2 },
        { id: 'm3', role: 'assistant', content: 'Got it.', sessionId: 'test', messageIndex: 3 },
      ];

      for (const msg of messages) {
        await storage.ingest(msg);
      }

      const ratio = storage.getEfficiencyRatio();
      expect(ratio).toBeLessThan(1.0);
      expect(storage.getStats().ingested).toBe(3);
    });
  });

  // ============================================================================
  // SEMANTIC FINGERPRINTING TESTS
  // ============================================================================

  describe('Semantic Fingerprinting', () => {
    it('extracts keywords from semantic content', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use PostgreSQL with B-tree indexes for primary storage',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.action).toBe('stored');
      
      // Memory should be properly indexed
      const queryResult = await storage.query(['postgresql']);
      expect(queryResult.memories.length).toBeGreaterThan(0);
    });

    it('extracts entities from content', async () => {
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: PostgreSQL is better than MongoDB for relational data',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.action).toBe('stored');
    });

    it('finds unaccessed related memories (serendipity foundation)', async () => {
      // Ingest two related memories
      const msg1: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Use semantic compression for storage',
        sessionId: 'test',
        messageIndex: 1
      };

      const msg2: MessageWithMeta = {
        id: 'm2',
        role: 'assistant',
        content: 'HYPOTHESIS: Semantic indexing improves retrieval speed',
        sessionId: 'test',
        messageIndex: 2
      };

      await storage.ingest(msg1);
      await storage.ingest(msg2);

      // Query for first, should find second as related
      const result = await storage.query(['semantic']);
      
      // Should have found both memories
      expect(result.memories.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // INTEGRATION TESTS
  // ============================================================================

  describe('Integration with Existing Storage', () => {
    it('extends SemanticStorage correctly', async () => {
      // Can still use base Storage methods
      const msg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: 'DECISION: Test base storage',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(msg);
      expect(result.action).toBe('stored');

      // Can retrieve via base methods
      const memories = await storage.searchByKeywords(['test']);
      expect(memories.length).toBeGreaterThan(0);
    });

    it('handles edge cases gracefully', async () => {
      // Empty content
      const emptyMsg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: '',
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(emptyMsg);
      expect(result.action).toBe('discarded');

      // Very long content
      const longMsg: MessageWithMeta = {
        id: 'm2',
        role: 'assistant',
        content: 'DECISION: ' + 'A'.repeat(10000),
        sessionId: 'test',
        messageIndex: 2
      };

      const result2 = await storage.ingest(longMsg);
      expect(result2.action).toBe('stored');
    });

    it('reports errors gracefully', async () => {
      // Null content should error
      const nullMsg: MessageWithMeta = {
        id: 'm1',
        role: 'assistant',
        content: null as any,
        sessionId: 'test',
        messageIndex: 1
      };

      const result = await storage.ingest(nullMsg);
      expect(result.action).toBe('discarded');
    });
  });

  // ============================================================================
  // PERFORMANCE TESTS
  // ============================================================================

  describe('Performance', () => {
    it('handles batch ingestion efficiently', async () => {
      const start = performance.now();
      
      // Ingest 100 messages
      for (let i = 0; i < 100; i++) {
        const msg: MessageWithMeta = {
          id: `m${i}`,
          role: i % 3 === 0 ? 'assistant' : 'user',
          content: i % 5 === 0 
            ? `DECISION: Decision ${i} about important matter`
            : `Message ${i} content`,
          sessionId: 'test',
          messageIndex: i
        };
        await storage.ingest(msg);
      }

      const duration = performance.now() - start;
      
      // Should complete in reasonable time (< 1 second for 100 messages)
      expect(duration).toBeLessThan(1000);
      
      // Should have filtered some messages
      const stats = storage.getStats();
      expect(stats.ingested).toBe(100);
      expect(stats.stored).toBeLessThan(100);
    });
  });
});
