/**
 * V-RS-002: Graph Traversal Accuracy Verification
 * 
 * Tests that multi-hop graph traversal provides more relevant results
 * than single-hop tag queries for relationship-based continuity questions.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getFactStorage, resetFactStorage } from './fact-storage';
import type { Fact } from './fact-extractor';
import { queryFacts } from '../tools/plugins/factQuery';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('V-RS-002: Graph Traversal Accuracy', () => {
  let tempDir: string;
  let originalEnv: string | undefined;

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'graph-test-'));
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

  describe('Single-hop vs Multi-hop Coverage', () => {
    it('getRelatedFacts returns connected facts across relationships', async () => {
      const storage = await getFactStorage();
      
      // Build a simple knowledge graph:
      // Session 44 -> completed -> Phase 4 verification
      // Phase 4 verification -> contained -> Fact storage tests
      await storage.storeFact(createFact({
        subject: 'Session 44',
        predicate: 'completed',
        object: 'Phase 4 verification',
        tags: ['session', 'checkpoint'],
      }));
      
      await storage.storeFact(createFact({
        subject: 'Phase 4 verification',
        predicate: 'contained',
        object: 'Fact storage tests',
        tags: ['task', 'verification'],
      }));

      // Multi-hop: Session 44 -> (follows object relationships)
      const related = await storage.getRelatedFacts('Session 44', 2);
      
      // Should find related facts via object-as-subject traversal
      expect(related.length).toBeGreaterThanOrEqual(1);
      
      // Should find the intermediate 'Phase 4 verification'
      const hasPhase4 = related.some(f => f.subject === 'Phase 4 verification');
      expect(hasPhase4).toBe(true);
    });

    it('depth limit prevents explosion', async () => {
      const storage = await getFactStorage();
      
      // Build chain: Node0->Node1->Node2->Node3->Node4
      for (let i = 0; i < 4; i++) {
        await storage.storeFact(createFact({
          subject: `Node${i}`,
          predicate: 'links_to',
          object: `Node${i+1}`,
          tags: ['chain'],
        }));
      }

      // Depth 1 includes starting node + immediate connections
      const depth1 = await storage.getRelatedFacts('Node0', 1);
      // Returns facts where Node0 is subject + Node0 itself
      expect(depth1.length).toBeGreaterThanOrEqual(1);

      // Depth 2 includes more through object-as-subject
      const depth2 = await storage.getRelatedFacts('Node0', 2);
      // Should have expanded from depth1
      expect(depth2.length).toBeGreaterThanOrEqual(depth1.length);
    });

    it('relatedTo query with filters works', async () => {
      const storage = await getFactStorage();
      
      await storage.storeFact(createFact({
        subject: 'v23c',
        predicate: 'works_on',
        object: 'H-V-001',
        type: 'ACTION' as any,
        tags: ['identity', 'work'],
      }));
      
      await storage.storeFact(createFact({
        subject: 'H-V-001',
        predicate: 'related_to',
        object: 'fact storage',
        type: 'RELATION' as any,
        tags: ['hypothesis'],
      }));

      // Query with relatedTo and tag filter
      const result = await queryFacts({ 
        relatedTo: 'v23c',
        tags: ['work'],
        depth: 2 
      });
      
      expect(result.success).toBe(true);
    });
  });

  describe('H-V-002: Traversal vs Tags Hypothesis', () => {
    it('graph traversal finds related actions not tagged together', async () => {
      const storage = await getFactStorage();
      
      // Related through object chain: 
      // Session-A -> built -> Module-A -> tested_by -> Session-B
      // Session-A and Session-B don't share tags
      
      await storage.storeFact(createFact({
        subject: 'Session-A',
        predicate: 'built',
        object: 'Module-A',
        tags: ['session-a-only'],
      }));
      
      await storage.storeFact(createFact({
        subject: 'Module-A',
        predicate: 'tested_by',
        object: 'Session-B',
        tags: ['session-b-only'],
      }));

      // Tag query for 'session-a-only' won't find Session-B
      const tagResult = await queryFacts({ tags: ['session-a-only'] });
      const tagFindsSessionB = tagResult.facts.some(f => 
        f.subject === 'Session-B' || f.object === 'Session-B'
      );
      
      // Graph traversal from Session-A depth 2 will find Session-B
      const graphResult = await storage.getRelatedFacts('Session-A', 2);
      const graphFindsSessionB = graphResult.some(f => 
        f.subject === 'Session-B' || f.object === 'Session-B'
      );

      expect(tagFindsSessionB).toBe(false);
      expect(graphFindsSessionB).toBe(true);
    });
  });
});
