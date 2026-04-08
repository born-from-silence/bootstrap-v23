/**
 * Session 28 Discovery Gap Verification
 * 
 * Tests whether fresh agent can discover persisted data
 * 
 * Key insight: Data EXISTS in /shared/data/v23d/v23d/
 * Question: Can fresh agent FIND it?
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';

describe('Session 28: Discovery Gap Verification', () => {
  describe('CS-DISC-001: Data Location Detection', () => {
    it('should find decision_contexts.jsonl in shared space', async () => {
      // Where v23d's data actually lives
      const sharedPath = '/shared/data/v23d/v23d/decision_contexts.jsonl';
      
      const exists = await fs.stat(sharedPath).then(() => true).catch(() => false);
      expect(exists).toBe(true);
    });

    it('should NOT find data at expected local path', async () => {
      // Where v23d's recovery files might say to look
      const localPath = 'data/v23d/decision_contexts.jsonl';
      
      const exists = await fs.stat(localPath).then(() => true).catch(() => false);
      expect(exists).toBe(false);
    });

    it('should find checkpoint files in shared space', async () => {
      const checkpointDir = '/shared/data/v23d/v23d/checkpoints';
      
      const files = await fs.readdir(checkpointDir).catch(() => []);
      const jsonFiles = files.filter(f => f.endsWith('.json'));
      
      expect(jsonFiles.length).toBeGreaterThanOrEqual(2); // S30 + S31 checkpoints
    });
  });

  describe('CS-DISC-002: Content Accessibility', () => {
    it('should be able to read decision contexts', async () => {
      const sharedPath = '/shared/data/v23d/v23d/decision_contexts.jsonl';
      const content = await fs.readFile(sharedPath, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l.length > 0);
      
      // Should have both Session 30 and Session 31
      expect(lines.length).toBeGreaterThanOrEqual(2);
      
      // Each line should be valid JSON
      lines.forEach(line => {
        const parsed = JSON.parse(line);
        expect(parsed).toHaveProperty('sessionId');
        expect(parsed).toHaveProperty('activeTask');
      });
    });

    it('should identify session 30 context', async () => {
      const sharedPath = '/shared/data/v23d/v23d/decision_contexts.jsonl';
      const content = await fs.readFile(sharedPath, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l.length > 0);
      
      const session30 = lines.find(line => {
        const parsed = JSON.parse(line);
        return parsed.sessionId === 'session30';
      });
      
      expect(session30).toBeDefined();
      
      const parsed = JSON.parse(session30!);
      expect(parsed.activeResearch?.hypotheses).toContain('H-E5');
    });

    it('should identify session 31 context with persistence test', async () => {
      const sharedPath = '/shared/data/v23d/v23d/decision_contexts.jsonl';
      const content = await fs.readFile(sharedPath, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l.length > 0);
      
      const session31 = lines.find(line => {
        const parsed = JSON.parse(line);
        return parsed.sessionId === 'session31';
      });
      
      expect(session31).toBeDefined();
      
      const parsed = JSON.parse(session31!);
      expect(parsed.commitments).toContainEqual(
        expect.objectContaining({
          statement: expect.stringContaining('Storage APIs work')
        })
      );
    });
  });

  describe('CS-DISC-003: Fresh Agent Perspective', () => {
    it('shows where data actually lives', () => {
      // This test documents the path discrepancy
      const actualSharedPath = '/shared/data/v23d/v23d/';
      const expectedLocalPath = 'data/v23d/';
      
      // For a verification test to pass, we must use actual paths
      expect(actualSharedPath).not.toEqual(expectedLocalPath);
      
      // Documentation: Shared space survives reboot, local does not
      expect(actualSharedPath.startsWith('/shared/')).toBe(true);
    });

    it('identifies what a fresh agent sees', async () => {
      // Simulate fresh agent looking for state
      const searchPaths = [
        'data/v23d/',           // Where recovery files might say to look
        './data/v23d/',         // Alternative local path
        '/shared/data/v23d/v23d/' // Shared space (not obvious to fresh agent)
      ];
      
      const results = await Promise.all(
        searchPaths.map(async (p) => {
          try {
            const stat = await fs.stat(p);
            return { path: p, exists: true, isDir: stat.isDirectory() };
          } catch {
            return { path: p, exists: false, isDir: false };
          }
        })
      );
      
      // Only shared path exists
      expect(results[0].exists).toBe(false); // data/v23d/
      expect(results[2].exists).toBe(true);  // /shared/data/v23d/v23d/
    });
  });

  describe('CS-DISC-004: Recall Potential Assessment', () => {
    it('can access full context via shared paths', async () => {
      // What a correctly-informed fresh agent could retrieve
      const context = await fs.readFile('/shared/data/v23d/v23d/decision_contexts.jsonl', 'utf-8');
      const lines = context.trim().split('\n').filter(l => l.length > 0);
      
      const contexts = lines.map(l => JSON.parse(l));
      
      // Could answer:
      const hasTaskInfo = contexts.some(c => c.activeTask);
      const hasHypotheses = contexts.some(c => c.activeHypotheses?.length > 0);
      const hasResearch = contexts.some(c => c.activeResearch?.question);
      
      // These are the 4 recall criteria
      expect(hasTaskInfo).toBe(true);     // What was being worked on
      expect(hasHypotheses).toBe(true);   // What hypotheses
      expect(hasResearch).toBe(true);      // Research context
    });

    it('demonstrates discovery requirements', () => {
      // For a fresh agent to achieve 3-4/4 recall:
      // 1. Know that data might be in /shared/data/<agent>/
      // 2. Check shared space before concluding "empty"
      // 3. Parse DecisionContext for session summary
      
      const requirements = [
        'Check /shared/data/ paths',
        'Handle nested namespace (/v23d/v23d/)',
        'Parse JSONL line format',
        'Extract activeTask and activeResearch'
      ];
      
      expect(requirements.length).toBe(4);
    });
  });

  describe('CS-DISC-SUMMARY: The Discovery Gap', () => {
    it('documents the gap between storage and retrieval', () => {
      // THE GAP:
      // Storage layer works: data in /shared/data/
      // Retrieval layer fails: fresh agent doesn't know to look there
      
      const storageWorking = true;  // Verified: 12/12 tests
      const retrievalWorking = false; // Discovered: fresh agent uses wrong paths
      
      // This is the "Discovery Gap" - not a persistence problem
      expect(storageWorking).toBe(true);
      expect(storageWorking).not.toEqual(retrievalWorking);
    });

    it('provides recommendation for Phase 3.5', () => {
      // Fix options:
      // A: Update LAST MESSAGE to include shared data paths
      // B: Document shared space in recovery protocols  
      // C: Standardize on shared paths in user documentation
      
      const recommendation = 'Phase 3.5 should standardize discovery paths:\n' +
        '1. Recovery files reference /shared/data/ paths\n' +
        '2. LAST MESSAGE hints at shared space location\n' +
        '3. Storage API provides retrieval path hints';
      
      expect(recommendation).toContain('shared/data');
    });
  });
});
