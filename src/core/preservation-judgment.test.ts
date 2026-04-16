/**
 * V-BCE-001: Bridge Integration Tests for M8.2 Judgment Engine
 * Tests the preservation-judgment module that bridges v23a's M8.x with v23b's storage layer.
 */
import { describe, it, expect } from 'vitest';
import {
  calculatePriorityScore,
  selectPreservationItems,
  generateCompositeRationale,
  generateStructuredRationale,
  makePreservationDecision,
  createDecisionFromSnapshot,
  formatPreservationDecision,
  type PreservationCandidate,
  type JudgmentContext,
} from './preservation-judgment';

// Test fixtures

	describe('T1: Priority Score Calculation', () => {
	it('should score DEPENDENCY higher than FACT', () => {
		const dependency: PreservationCandidate = {
			id: 'dep-1',
			type: 'dependency',
			content: 'Waiting for PR review',
			priority: 0,
			markers: ['BLOCKER'],
			tokenEstimate: 50,
			preservationDepth: 1,
			extractedAt: Date.now(),
		};

		const fact: PreservationCandidate = {
			id: 'fact-1',
			type: 'fact',
			content: 'Test completed',
			priority: 0,
			markers: [],
			tokenEstimate: 30,
			preservationDepth: 1,
			extractedAt: Date.now(),
		};

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 50000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const depScore = calculatePriorityScore(dependency, context);
		const factScore = calculatePriorityScore(fact, context);

		expect(depScore).toBeGreaterThan(factScore);
		expect(depScore).toBeGreaterThan(50); // Should be boosted by BLOCKER marker
	});

	it('should boost DECISION and HYPOTHESIS markers', () => {
		const decision: PreservationCandidate = {
			id: 'dec-1',
			type: 'marker',
			content: 'DECISION: Use structure-first preservation',
			priority: 0,
			markers: ['DECISION'],
			tokenEstimate: 60,
			preservationDepth: 1,
			extractedAt: Date.now(),
		};

		const hypothesis: PreservationCandidate = {
			id: 'hyp-1',
			type: 'marker',
			content: 'HYPOTHESIS: Structure beats content',
			priority: 0,
			markers: ['HYPOTHESIS'],
			tokenEstimate: 50,
			preservationDepth: 1,
			extractedAt: Date.now(),
		};

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 50000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const decScore = calculatePriorityScore(decision, context);
		const hypScore = calculatePriorityScore(hypothesis, context);

		expect(decScore).toBeGreaterThan(hypScore); // DECISION > HYPOTHESIS
		expect(decScore).toBeGreaterThan(30); // Should be boosted
	});

	it('should penalize deep preservation chains', () => {
		const shallow: PreservationCandidate = {
			id: 'shallow',
			type: 'reasoning',
			content: 'Direct reasoning',
			priority: 0,
			markers: [],
			tokenEstimate: 40,
			preservationDepth: 1,
			extractedAt: Date.now(),
		};

		const deep: PreservationCandidate = {
			id: 'deep',
			type: 'reasoning',
			content: 'Derived reasoning',
			priority: 0,
			markers: [],
			tokenEstimate: 40,
			preservationDepth: 4,
			extractedAt: Date.now(),
		};

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 50000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const shallowScore = calculatePriorityScore(shallow, context);
		const deepScore = calculatePriorityScore(deep, context);

		expect(shallowScore).toBeGreaterThan(deepScore);
	});
});

	describe('T2: Token Budget Selection', () => {
	it('should stay within token budget', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'c1', type: 'dependency', content: 'Critical dependency', priority: 90, markers: [], tokenEstimate: 100, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'c2', type: 'reasoning', content: 'Reasoning step 1', priority: 80, markers: [], tokenEstimate: 150, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'c3', type: 'fact', content: 'Some fact', priority: 60, markers: [], tokenEstimate: 80, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'c4', type: 'marker', content: 'Regular marker', priority: 40, markers: [], tokenEstimate: 70, preservationDepth: 1, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 66000, // Near threshold
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const preserved = selectPreservationItems(candidates, 4000, context);
		const totalTokens = preserved.reduce((sum, p) => sum + p.tokenEstimate, 0);

		expect(totalTokens).toBeLessThanOrEqual(4000);
		expect(preserved.length).toBeGreaterThan(0);
		expect(preserved[0].type).toBe('dependency'); // Highest priority selected first
	});

	it('should prioritize higher priority items', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'low', type: 'fact', content: 'Low priority', priority: 30, markers: [], tokenEstimate: 200, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'high', type: 'dependency', content: 'High priority', priority: 90, markers: [], tokenEstimate: 200, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'medium', type: 'reasoning', content: 'Medium priority', priority: 60, markers: [], tokenEstimate: 200, preservationDepth: 1, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 50000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const preserved = selectPreservationItems(candidates, 450, context);
		const ids = preserved.map(p => p.id);

		expect(ids).toContain('high');
		expect(ids).toContain('medium');
		expect(ids).not.toContain('low'); // Should be excluded by budget
	});
});

	describe('T3: Rationale Generation', () => {
	it('should generate usable composite rationale for v23b', () => {
		const preserved: PreservationCandidate[] = [
			{ id: 'p1', type: 'dependency', content: 'Critical dependency', priority: 90, markers: ['BLOCKER'], tokenEstimate: 100, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'p2', type: 'reasoning', content: 'Decision rationale', priority: 80, markers: ['DECISION'], tokenEstimate: 150, preservationDepth: 1, extractedAt: Date.now() },
		];

		const excluded: PreservationCandidate[] = [
			{ id: 'e1', type: 'fact', content: 'Minor fact', priority: 30, markers: [], tokenEstimate: 80, preservationDepth: 1, extractedAt: Date.now() },
		];

		const rationale = generateCompositeRationale(preserved, excluded);

		expect(rationale).toContain('PRESERVED ITEMS');
		expect(rationale).toContain('p1');
		expect(rationale).toContain('p2');
		expect(rationale).toContain('EXCLUDED ITEMS');
		expect(rationale).toContain('e1');
		expect(rationale).toContain('[BLOCKER]');
		expect(rationale).toContain('[DECISION]');
	});

	it('should generate structured rationale for internal use', () => {
		const preserved: PreservationCandidate[] = [
			{ id: 'p1', type: 'reasoning', content: 'Decision reasoning', priority: 90, markers: ['DECISION'], tokenEstimate: 100, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'p2', type: 'question', content: 'Open question', priority: 80, markers: ['QUESTION'], tokenEstimate: 60, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'p3', type: 'dependency', content: 'Active dependency', priority: 70, markers: [], tokenEstimate: 80, preservationDepth: 1, extractedAt: Date.now() },
		];

		const structured = generateStructuredRationale(preserved);

		expect(structured).toBeDefined();
		expect(structured?.preservedMarkers).toHaveLength(3);
		expect(structured?.chainPreservation).toHaveLength(1);
		expect(structured?.questionPreserved).toBeDefined();
		expect(structured?.dependencyPreserved).toBeDefined();
	});
});

	describe('T4: Preservation Decision Creation', () => {
	it('should create decision with dual-format rationale', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'c1', type: 'dependency', content: 'Critical', priority: 90, markers: ['BLOCKER'], tokenEstimate: 100, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'c2', type: 'reasoning', content: 'Reasoning', priority: 80, markers: ['DECISION'], tokenEstimate: 150, preservationDepth: 1, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: '100',
			currentTokenCount: 66000,
			threshold: 70000,
			activeDependencies: [{ id: 'c1', description: 'Critical', blocking: true }],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: ['Reasoning'],
		};

		const decision = makePreservationDecision(context, candidates, 'marker_auto', 'red');

		expect(decision.preservationId).toMatch(/^preserve_/);
		expect(decision.sessionId).toBe('100');
		expect(decision.preservationMode).toBe('marker_auto');
		expect(decision.preservationLevel).toBe('red');
		expect(decision.preservedItems).toHaveLength(2);
		expect(decision.rationale.compositeRationale).toBeDefined();
		expect(decision.rationale.structuredRationale).toBeDefined();
		expect(decision.tokenSnapshot.currentTokens).toBe(66000);
		expect(decision.tokenSnapshot.thresholdTokens).toBe(70000);
	});

	it('should create decision from snapshot', () => {
		const snapshot = {
			timestamp: Date.now(),
			tokenCount: 68000,
			sessionId: '101',
			reasoningChain: [{ conclusion: 'Use M8.2', rationale: 'For structure' }],
			openQuestions: [{ question: 'Integration?', significance: 'medium' }],
			currentTask: { description: 'M8 Implementation' },
		};

		const decision = createDecisionFromSnapshot(snapshot, 'user_explicit', 'critical');

		expect(decision.sessionId).toBe('101');
		expect(decision.preservationMode).toBe('user_explicit');
		expect(decision.preservationLevel).toBe('critical');
		expect(decision.preservedItems.length).toBeGreaterThan(0);
		expect(decision.rationale.compositeRationale).toContain('PRESERVED ITEMS');
	});
});

	describe('T5: Formatting', () => {
	it('should format decision for display', () => {
		const decision = createDecisionFromSnapshot({
			timestamp: Date.now(),
			tokenCount: 50000,
			sessionId: '102',
			reasoningChain: [{ conclusion: 'Decision', rationale: 'Reason' }],
			openQuestions: [],
			currentTask: { description: 'Test' },
		}, 'threshold_emergency', 'critical');

		const formatted = formatPreservationDecision(decision);

		expect(formatted).toContain('=== Preservation Decision ===');
		expect(formatted).toContain(decision.preservationId);
		expect(formatted).toContain('threshold_emergency');
		expect(formatted).toContain('critical');
		expect(formatted).toContain('Tokens:');
		expect(formatted).toContain('SUMMARY:');
	});
});

	describe('V-CE-015: In-Session Coherence Verification', () => {
	it('should preserve decision context across simulated pruning', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'decision-1', type: 'marker', content: 'DECISION: Use pruning approach', priority: 95, markers: ['DECISION'], tokenEstimate: 200, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'reasoning-1', type: 'reasoning', content: 'Rationale for pruning approach', priority: 85, markers: ['REASONING'], tokenEstimate: 300, preservationDepth: 1, extractedAt: Date.now() },
			{ id: 'fact-1', type: 'fact', content: 'Minor fact', priority: 40, markers: [], tokenEstimate: 150, preservationDepth: 2, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: 'test',
			currentTokenCount: 68000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: ['Use pruning approach'],
		};

		// Simulate preservation with limited budget
		const decision = makePreservationDecision(context, candidates, 'marker_auto', 'red');

		// Verify decision context is preserved
		const preservedIds = decision.preservedItems.map(p => p.id);
		expect(preservedIds).toContain('decision-1');
		expect(preservedIds).toContain('reasoning-1');
	});

	it('should maintain continuity with pre-pruning snapshot', () => {
		const beforePruning = {
			timestamp: Date.now(),
			tokenCount: 69000,
			sessionId: 'continuity-test',
			reasoningChain: [{ conclusion: 'Current approach correct', rationale: 'Tests pass' }],
			openQuestions: [{ question: 'Next phase?', significance: 'high' }],
			currentTask: { description: 'Phase 8' },
		};

		const decision = createDecisionFromSnapshot(beforePruning, 'marker_auto', 'critical');

		// V-CE-015 requirement: post-pruning agent knows what was preserved
		expect(decision.rationale.summary).toContain('Preserved');
		expect(decision.rationale.compositeRationale).toContain('PRESERVED ITEMS');
		expect(decision.preservedItems.length).toBeGreaterThan(0);
		expect(decision.tokenSnapshot.currentTokens).toBe(69000);
	});
});

	describe('Integration: v23a/v23b Bridge Interface', () => {
	it('should provide string rationale for v23b storage layer', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'item1', type: 'dependency', content: 'Active dependency', priority: 90, markers: ['BLOCKER'], tokenEstimate: 100, preservationDepth: 1, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: 'bridge-test',
			currentTokenCount: 66000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const decision = makePreservationDecision(context, candidates, 'marker_auto', 'red');

		// v23b interface requirement: single string rationale
		expect(typeof decision.rationale.compositeRationale).toBe('string');
		expect(decision.rationale.compositeRationale.length).toBeGreaterThan(0);
	});

	it('should provide structured rationale for internal v23a use', () => {
		const candidates: PreservationCandidate[] = [
			{ id: 'item1', type: 'reasoning', content: 'Decision made', priority: 85, markers: ['DECISION'], tokenEstimate: 120, preservationDepth: 1, extractedAt: Date.now() },
		];

		const context: JudgmentContext = {
			sessionId: 'struct-test',
			currentTokenCount: 66000,
			threshold: 70000,
			activeDependencies: [],
			openQuestions: [],
			recentMarkers: [],
			reasoningChain: [],
		};

		const decision = makePreservationDecision(context, candidates, 'marker_auto', 'red');

		// v23a interface requirement: structured rationale
		expect(decision.rationale.structuredRationale).toBeDefined();
		expect(decision.rationale.structuredRationale?.preservedMarkers).toBeDefined();
		expect(decision.rationale.structuredRationale?.preservedMarkers.length).toBeGreaterThan(0);
	});
});
