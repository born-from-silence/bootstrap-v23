/**
 * V-CE-005: Temporal Contradiction Detection Tests
 * Verifies H-CE-010: ContradictionDetector
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContradictionDetector, Fact, Checkpoint } from './contradiction-detector';

describe('V-CE-005: Temporal Contradiction Detection', () => {
  let detector: ContradictionDetector;

  beforeEach(() => {
    detector = new ContradictionDetector();
  });

  describe('TC-001: Stale TODO Detection', () => {
    it('detects TODO fact from previous session as contradiction', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 44',
          predicate: 'will',
          object: 'test H-CE-010',
          sessionCreated: 43
        }
      ];

      const checkpoint: Checkpoint = {
        session: 44,
        summary: 'Testing H-CE-010 implementation',
        inProgressTasks: ['test H-CE-010']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 44);

      expect(contradictions).toHaveLength(1);
      expect(contradictions[0].reason).toBe('completed-in-checkpoint');
      expect(contradictions[0].suggestion).toBe('delete');
      expect(contradictions[0].fact.sessionCreated).toBe(43);
    });
  });

  describe('TC-002: Current Fact Accepted', () => {
    it('accepts fact from current session as not contradictory', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 44',
          predicate: 'is',
          object: 'testing H-CE-010',
          sessionCreated: 44
        }
      ];

      const checkpoint: Checkpoint = {
        session: 44,
        summary: 'Testing H-CE-010 implementation'
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 44);

      expect(contradictions).toHaveLength(0);
    });

    it('accepts TODO from same session as checkpoint', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 44',
          predicate: 'will',
          object: 'do X',
          sessionCreated: 44
        }
      ];

      const checkpoint: Checkpoint = {
          session: 44,
          summary: 'Session 44 starting',
          inProgressTasks: ['do X']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 44);

      // Same session = not stale
      expect(contradictions).toHaveLength(0);
    });
  });

  describe('TC-003: Historical Fact Preserved', () => {
    it('does not flag completed tasks as contradictory', () => {
      const facts: Fact[] = [
        {
          subject: 'H-CE-001',
          predicate: 'completed',
          object: 'Session 43',
          sessionCreated: 43
        },
        {
          subject: 'V-CE-004',
          predicate: 'signed-off',
          object: 'Session 43',
          sessionCreated: 43
        }
      ];

      const checkpoint: Checkpoint = {
        session: 44,
        summary: 'Working on H-CE-010',
        completedTasks: ['H-CE-001', 'V-CE-004']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 44);

      // Completed facts from Session 43 are NOT vulnerable
      expect(contradictions).toHaveLength(0);
    });

    it('recognizes completion predicates', () => {
      const completionFacts: Fact[] = [
        { subject: 'X', predicate: 'completed', object: 'Session 43', sessionCreated: 43 },
        { subject: 'Y', predicate: 'done', object: 'Session 43', sessionCreated: 43 },
        { subject: 'Z', predicate: 'finished', object: 'Session 43', sessionCreated: 43 },
        { subject: 'W', predicate: 'verified', object: 'Session 43', sessionCreated: 43 }
      ];

      const checkpoint: Checkpoint = {
        session: 44,
        summary: 'Session 44'
      };

      for (const fact of completionFacts) {
        expect(detector.isVulnerableToStaleness(fact)).toBe(false);
      }
    });
  });

  describe('TC-004: Multiple Stale Facts', () => {
    it('detects multiple stale TODOs from previous sessions', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 45',
          predicate: 'will',
          object: 'do X',
          sessionCreated: 44
        },
        {
          subject: 'Session 45',
          predicate: 'planned',
          object: 'do Y',
          sessionCreated: 44
        },
        {
          subject: 'Session 46',
          predicate: 'will',
          object: 'do Z',
          sessionCreated: 45
        }
      ];

      const checkpoint: Checkpoint = {
        session: 46,
        summary: 'Testing H-CE-010',
        inProgressTasks: ['do X', 'do Y', 'do Z']  // All three tasks referenced
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 46);

      // Session 44 and Session 45 facts are both older than checkpoint Session 46
      // All three are in checkpoint tasks
      expect(contradictions.length).toBeGreaterThanOrEqual(2);
      
      const staleSessions = contradictions.map(c => c.fact.sessionCreated);
      expect(staleSessions).toContain(44);
      expect(staleSessions).toContain(45);
    });

    it('only flags facts older than checkpoint', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 50',
          predicate: 'will',
          object: 'do X',
          sessionCreated: 44  // Much earlier
        },
        {
          subject: 'Session 50',
          predicate: 'will',
          object: 'do Y',
          sessionCreated: 49  // Just before checkpoint
        }
      ];

      const checkpoint: Checkpoint = {
        session: 50,
        summary: 'Session 50 work',
        inProgressTasks: ['do X', 'do Y']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 50);

      // Both facts older than checkpoint Session 50
      expect(contradictions.length).toBe(2);
    });
  });

  describe('TC-005: Vulnerability Detection', () => {
    it('identifies vulnerable predicates', () => {
      const vulnerableFacts = [
        { subject: 'X', predicate: 'will', object: 'test', sessionCreated: 43 },
        { subject: 'X', predicate: 'planned', object: 'build', sessionCreated: 43 },
        { subject: 'X', predicate: 'todo', object: 'verify', sessionCreated: 43 },
        { subject: 'X', predicate: 'is', object: 'blocked on Y', sessionCreated: 43 },
        { subject: 'X', predicate: 'has', object: 'expected delivery', sessionCreated: 43 },
        { subject: 'X', predicate: 'scheduled', object: 'review', sessionCreated: 43 },
        { subject: 'X', predicate: 'is', object: 'next task', sessionCreated: 43 },
        { subject: 'X', predicate: 'is', object: 'upcoming', sessionCreated: 43 },
        { subject: 'X', predicate: 'is', object: 'pending', sessionCreated: 43 }
      ];

      for (const fact of vulnerableFacts) {
        expect(detector.isVulnerableToStaleness(fact)).toBe(true);
      }
    });

    it('rejects non-vulnerable predicates', () => {
      const nonVulnerableFacts = [
        { subject: 'X', predicate: 'completed', object: 'test', sessionCreated: 43 },
        { subject: 'X', predicate: 'is', object: 'verified', sessionCreated: 43 },
        { subject: 'X', predicate: 'was', object: 'difficult', sessionCreated: 43 },
        { subject: 'X', predicate: 'has', object: 'error rate', sessionCreated: 43 }
      ];

      for (const fact of nonVulnerableFacts) {
        expect(detector.isVulnerableToStaleness(fact)).toBe(false);
      }
    });
  });

  describe('TC-006: Formatting', () => {
    it('formats contradictions with clear warning', () => {
      const facts: Fact[] = [
        {
          subject: 'Session 44',
          predicate: 'will',
          object: 'test component',
          sessionCreated: 43
        }
      ];

      const checkpoint: Checkpoint = {
        session: 44,
        summary: 'Testing component',
        inProgressTasks: ['test component']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 44);
      const formatted = detector.formatContradictions(contradictions);

      expect(formatted).toContain('⚠️');
      expect(formatted).toContain('CONTRADICTION');
      expect(formatted).toContain('Session 43');
      expect(formatted).toContain('Session 44');
    });

    it('returns empty string for no contradictions', () => {
      const formatted = detector.formatContradictions([]);
      expect(formatted).toBe('');
    });
  });

  describe('H-CE-010 Summary', () => {
    it('validates temporal contradiction hypothesis', () => {
      // Simulate H-F1 temporal boundary problem scenario
      const facts: Fact[] = [
        {
          subject: 'Session 45',
          predicate: 'will',
          object: 'test H-CE-010',
          sessionCreated: 44  // Session 44's prediction about Session 45
        }
      ];

      const checkpoint: Checkpoint = {
        session: 45,
        summary: 'Session 45 starting, testing H-CE-010 now',
        inProgressTasks: ['test H-CE-010']
      };

      const contradictions = detector.detectTemporalContradictions(facts, checkpoint, 45);

      // This validates H-F1: TODO from Session N becomes stale in Session N+1
      expect(contradictions).toHaveLength(1);
      expect(contradictions[0].reason).toBe('completed-in-checkpoint');
    });
  });
});
