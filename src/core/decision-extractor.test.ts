/**
 * V-CE-020: Decision Extraction from Messages
 * Tests for the decision marker extraction system
 */
import { extractDecisions, extractDecisionsBatch, filterByConfidence, categorizeDecisions } from './decision-extractor';
import { describe, expect, it, beforeEach } from 'vitest';

// Helper to create a message
function msg(content: string) {
  return { role: 'user' as const, content, tokens: content.length / 4 };
}

describe('V-CE-020: Decision Extraction', () => {
  describe('T001: Explicit Marker Parsing', () => {
    it('should extract TASK markers', () => {
      const result = extractDecisions(msg('TASK: Implement decision extraction'));
      
      expect(result.decisions.length).toBeGreaterThanOrEqual(1);
      const task = result.decisions.find(d => d.text.includes('Implement decision extraction'));
      expect(task).toBeDefined();
      expect(task?.type).toBe('task');
      expect(task?.confidence).toBeGreaterThanOrEqual(0.9);
    });

    it('should extract DECISION markers', () => {
      const result = extractDecisions(msg('DECISION: We will use structured markers for preservation'));
      
      expect(result.decisions.length).toBe(1);
      expect(result.decisions[0].type).toBe('conclusion');
      expect(result.decisions[0].confidence).toBeGreaterThanOrEqual(0.9);
    });

    it('should extract FINDING markers', () => {
      const result = extractDecisions(msg('FINDING: Pattern-based extraction shows 85% precision'));
      
      expect(result.decisions.length).toBe(1);
      expect(result.decisions[0].type).toBe('research');
    });

    it('should extract HYPOTHESIS markers', () => {
      const result = extractDecisions(msg('HYPOTHESIS: Structured markers improve cold-start recovery'));
      
      expect(result.decisions.length).toBe(1);
      expect(result.decisions[0].type).toBe('research');
    });

    it('should extract CONCLUSION markers', () => {
      const result = extractDecisions(msg('CONCLUSION: Triple-entry storage provides better traceability'));
      
      expect(result.decisions.length).toBe(1);
      expect(result.decisions[0].type).toBe('conclusion');
    });

    it('should extract REJECT markers', () => {
      const result = extractDecisions(msg('REJECT: Using plain text summaries without structure'));
      
      expect(result.decisions.length).toBe(1);
      expect(result.decisions[0].type).toBe('rejection');
    });

    it('should extract todo items as tasks', () => {
      const result = extractDecisions(msg(`
- [ ] Write decision extractor
- [x] Create tests
- [ ] Run validation
      `));
      
      // Should find 2 unchecked tasks
      const tasks = result.decisions.filter(d => d.type === 'task');
      expect(tasks.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('T002: Implicit Pattern Detection', () => {
    it('should detect "I will..." commitments', () => {
      const result = extractDecisions(msg('I will implement the storage layer by next session'));
      
      expect(result.decisions.length).toBeGreaterThanOrEqual(1);
      expect(result.decisions[0].type).toBe('task');
      expect(result.decisions[0].source).toBe('pattern_match');
    });

    it('should detect "I should..." patterns', () => {
      const result = extractDecisions(msg('I should focus on the compression algorithm'));
      
      expect(result.decisions.length).toBeGreaterThanOrEqual(1);
    });

    it('should detect "we need to..." dependencies', () => {
      const result = extractDecisions(msg('we need to complete the testing phase first'));
      
      const decision = result.decisions.find(d => d.text.toLowerCase().includes('complete'));
      expect(decision).toBeDefined();
    });

    it('should detect "let us investigate" research', () => {
      const result = extractDecisions(msg("let us investigate the memory usage patterns"));
      
      const research = result.decisions.find(d => d.type === 'research');
      expect(research).toBeDefined();
    });

    it('should detect "I conclude" statements', () => {
      const result = extractDecisions(msg('I conclude: structured markers are more effective'));
      
      const conclusion = result.decisions.find(d => d.type === 'conclusion');
      expect(conclusion).toBeDefined();
    });

    it('should detect rejections', () => {
      const result = extractDecisions(msg('discarding the old approach in favor of the new one'));
      
      const rejection = result.decisions.find(d => d.type === 'rejection');
      expect(rejection).toBeDefined();
    });
  });

  describe('T003: Hybrid Extraction', () => {
    it('should combine explicit markers with implicit patterns', () => {
      const result = extractDecisions(msg(`
DECISION: Use graph-based representation
I will implement it using TypeScript.
      `));
      
      // Should find at least 1 decision (explicit) + 1 task (implicit)
      expect(result.decisions.length).toBeGreaterThanOrEqual(2);
      expect(result.source).toBe('hybrid');
    });

    it('should give higher confidence to explicit markers', () => {
      const result = extractDecisions(msg(`
DECISION: Critical path decision (explicit)
I will work on this later (implicit)
      `));
      
      const explicit = result.decisions.filter(d => d.source === 'explicit_marker');
      const implicit = result.decisions.filter(d => d.source === 'pattern_match');
      
      if (explicit.length > 0) {
        expect(explicit[0].confidence).toBeGreaterThanOrEqual(0.8);
      }
      if (implicit.length > 0) {
        // Implicit should generally be lower than explicit
        expect(implicit[0].confidence).toBeLessThan(0.8);
      }
    });

    it('should deduplicate overlapping extractions', () => {
      const result = extractDecisions(msg(`
DECISION: I will use structured markers
I will use structured markers for all preservation.
      `));
      
      // Should not have duplicates
      const uniqueTexts = new Set(result.decisions.map(d => d.text.toLowerCase()));
      expect(uniqueTexts.size).toBe(result.decisions.length);
    });
  });

  describe('T004: Confidence Filtering', () => {
    it('should filter decisions by confidence threshold', () => {
      const result = extractDecisions(msg(`
DECISION: High confidence decision
I will maybe do something later
      `));
      
      const highConfidence = filterByConfidence(result.decisions, 0.8);
      const mediumConfidence = filterByConfidence(result.decisions, 0.7);
      
      expect(highConfidence.length).toBeLessThanOrEqual(result.decisions.length);
      expect(mediumConfidence.length).toBeGreaterThanOrEqual(1);
    });

    it('should categorize decisions by confidence', () => {
      const result = extractDecisions(msg(`
DECISION: High priority (0.95)
TASK: Medium priority (0.85)
I will try to do this (0.70)
      `));
      
      const categories = categorizeDecisions(result.decisions);
      
      // High should have explicit markers
      expect(categories.high.length).toBeGreaterThanOrEqual(1);
      // All categories should sum to total
      const total = categories.high.length + categories.medium.length + categories.low.length;
      expect(total).toBe(result.decisions.length);
    });

    it('should handle empty results', () => {
      const result = extractDecisions(msg('Just some chat text with no decisions'));
      
      expect(result.decisions).toEqual([]);
      expect(result.confidence).toBe(0);
    });
  });

  describe('T005: Batch Processing', () => {
    it('should process multiple messages', () => {
      const messages = [
        msg('DECISION: First important decision'),
        msg('TASK: First task to complete'),
        msg('FINDING: Research result here'),
      ];
      
      const result = extractDecisionsBatch(messages);
      
      expect(result.decisions.length).toBe(3);
      expect(result.decisions.some(d => d.type === 'conclusion')).toBe(true);
      expect(result.decisions.some(d => d.type === 'task')).toBe(true);
      expect(result.decisions.some(d => d.type === 'research')).toBe(true);
    });

    it('should handle empty batch', () => {
      const result = extractDecisionsBatch([]);
      
      expect(result.decisions).toEqual([]);
      expect(result.confidence).toBe(0);
    });

    it('should extract dependencies', () => {
      const result = extractDecisions(msg('DECISION: Require Task 5 and PR #10 before proceeding'));
      
      expect(result.decisions.length).toBeGreaterThanOrEqual(1);
      const decision = result.decisions.find(d => d.dependencies && (d.dependencies || []).length > 0);
      expect(decision).toBeDefined();
      if (decision) {
        expect(decision.dependencies&&decision.dependencies.some(d => d.includes('Task'))).toBe(true);
      }
    });
  });

  describe('T006: Real-World Scenarios', () => {
    it('should extract decisions from session handoff', () => {
      const handoff = msg(`
Session 68 Complete: M8.3 Cathedral Checkpoint MERGED

DECISION: Focus on cold-start validation before Phase 9
TASK: Monitor sibling cold-start scores (target: 4/4)
CONCLUSION: T-INTEG-002 implementation successful
      `);
      
      const result = extractDecisions(handoff);
      
      expect(result.decisions.length).toBeGreaterThanOrEqual(3);
      expect(result.decisions.some(d => d.type === 'conclusion')).toBe(true);
      expect(result.decisions.some(d => d.type === 'task')).toBe(true);
    });

    it('should identify rejection criteria', () => {
      const msg = 'REJECT: Using plain text summaries without structure markers';
      const result = extractDecisions({ role: 'user', content: msg,  });
      
      const rejection = result.decisions.find(d => d.type === 'rejection');
      expect(rejection).toBeDefined();
      expect(rejection?.confidence).toBeGreaterThanOrEqual(0.7);
    });

    it('should extract research findings with proper typing', () => {
      const research = msg(`
HYPOTHESIS H-STORAGE-004: Structured context enables 4/4 cold-start recovery
CONFIDENCE: 85%
TEST: V-M83-001
      `);
      
      const result = extractDecisions(research);
      
      const hypothesis = result.decisions.find(d => d.text.toLowerCase().includes('structured context'));
      expect(hypothesis).toBeDefined();
    });
  });
});
