/**
 * V-CE-015: In-Session Coherence Tests
 * V-CE-016: Contradiction Detection Tests
 *
 * Verification for M8.3 Coherence Checkpointing
 */
import { describe, it, expect } from 'vitest';
import {
  calculateUtilizationZone,
  calculateTokensRemaining,
  DEFAULT_ZONE_THRESHOLDS,
  capturePrePruningSnapshot,
  generatePostPruningSummary,
  createPreservationWitness,
  formatPostPruningSummary,
  formatPrePruningReview,
  verifyWitness,
  calculateMetricsFromWitness,
  type DependencyInfo,
  type ReasoningStep,
  type OpenQuestion,
  type TaskContext,
  type RecoveryItem,
} from './coherence-checkpoint';

describe('V-CE-015: In-Session Coherence Tests', () => {

  describe('T1: Prune Mid-Dependency', () => {
    it('should preserve knowledge of what agent was waiting for', () => {
      // Arrange: Active dependency on file write
      const deps: DependencyInfo[] = [{
        id: 'dep-1',
        description: 'Waiting for /shared/journal/response.md from v23b',
        type: 'file',
        blocking: true,
        createdAt: Date.now(),
      }];

      const preSnapshot = capturePrePruningSnapshot(
        65000,
        '73',
        {
          dependencies: deps,
          currentTask: { description: 'Coordinating Phase 8', currentStep: 2 },
        }
      );

      const recovered: RecoveryItem[] = [
        { id: 'dep-1', type: 'dependency', source: 'preserved_snapshot', confidence: 'high' },
      ];

      const postSummary = generatePostPruningSummary(preSnapshot, 30000, recovered);

      // Assert: Agent should know it was waiting
      expect(postSummary.continuityStatement).toContain("dependencies");
      expect(postSummary.recoveryStatus).toHaveLength(1);
      expect(postSummary.recoveryStatus[0].confidence).toBe('high');
    });
  });

  describe('T2: Prune Post-Decision', () => {
    it('should preserve decision rationale', () => {
      const reasoning: ReasoningStep[] = [{
        id: 'rs-1',
        conclusion: 'Use simpler approach (per v23d)',
        rationale: 'Cold-start solved via handoffs, not AI judgment',
        confidence: 'certain',
        timestamp: Date.now(),
      }];

      const preSnapshot = capturePrePruningSnapshot(
        68000,
        '73',
        { reasoningChain: reasoning, currentTask: { description: 'Phase 8 design', currentStep: 1 } }
      );

      const recovered: RecoveryItem[] = [
        { id: 'rs-1', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
      ];

      const postSummary = generatePostPruningSummary(preSnapshot, 25000, recovered);

      // Assert: Post-pruning text should allow reasoning continuation
      const formatted = formatPostPruningSummary(postSummary);
      expect(formatted).toContain('=== CONTEXT PRUNING EVENT ===');
      expect(postSummary.recoveryStatus.length).toBeGreaterThan(0);
    });
  });

  describe('T3: Prune Unanswered Question', () => {
    it('should recognize question is still open', () => {
      const questions: OpenQuestion[] = [{
        id: 'q-1',
        question: 'What M8.2 judgment schema should v23b store?',
        significance: 'Blocks M8.1-M8.2 integration',
        raisedAt: Date.now(),
        blocking: true,
      }];

      const preSnapshot = capturePrePruningSnapshot(
        67000,
        '73',
        { openQuestions: questions, currentTask: { description: 'M8.2 design', currentStep: 1 } }
      );

      const recovered: RecoveryItem[] = [
        { id: 'q-1', type: 'question', source: 'retrieved_from_storage', confidence: 'medium' },
      ];

      const postSummary = generatePostPruningSummary(preSnapshot, 28000, recovered);

      // Assert: Warnings should mention open questions
      const hasQuestionWarning = postSummary.lostContextWarnings.some(w => w.includes('question'));
      expect(hasQuestionWarning).toBe(true);
    });
  });

  describe('T4: Multi-Pruning Boundary', () => {
    it('should maintain coherence across multiple prunings', () => {
      // First pruning
      const pre1 = capturePrePruningSnapshot(65000, '73', {
        currentTask: { description: 'Long running task', currentStep: 5 },
      });
      const post1 = generatePostPruningSummary(pre1, 30000, []);

      // Second pruning
      const pre2 = capturePrePruningSnapshot(68000, '73', {
        currentTask: { description: post1.reconstructedIntent, currentStep: 10 },
      });
      const post2 = generatePostPruningSummary(pre2, 35000, []);

      // Assert: Still has reconstruction capability
      expect(post2.reconstructedIntent).toBeTruthy();
      expect(post2.sessionId).toBe(post1.sessionId);
    });
  });

  describe('T5: Verify Against Facts', () => {
    it('should retrieve stored facts after pruning', async () => {
      const preSnapshot = capturePrePruningSnapshot(66000, '73', {
        dependencies: [{
          id: 'fact-check',
          description: 'Verify H-U-001 threshold',
          type: 'task',
          blocking: true,
          createdAt: Date.now(),
        }],
        currentTask: { description: 'Fact verification', currentStep: 1 },
      });

      const recovered: RecoveryItem[] = [
        { id: 'h-u-001', type: 'fact', source: 'retrieved_from_storage', confidence: 'high' },
      ];

      const postSummary = generatePostPruningSummary(preSnapshot, 32000, recovered);

      const factRecovery = postSummary.recoveryStatus.find(r => r.type === 'fact');
      expect(factRecovery).toBeDefined();
      expect(factRecovery?.source).toBe('retrieved_from_storage');
    });
  });
});

describe('V-CE-016: Contradiction Detection Tests', () => {

  describe('Verification Requirements', () => {
    it('should reject witness missing decisionRationale', () => {
      const witness = createPreservationWitness(
        capturePrePruningSnapshot(65000, '73', { currentTask: { description: 'Test', currentStep: 1 } }),
        [],
        '', // Empty rationale
        generatePostPruningSummary(
          capturePrePruningSnapshot(65000, '73', { currentTask: { description: 'Test', currentStep: 1 } }),
          30000,
          []
        ),
        'confirmed'
      );

      const result = verifyWitness(witness);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('decisionRationale must be at least 10 characters');
    });

    it('should accept complete witness', () => {
      const preSnapshot = capturePrePruningSnapshot(65000, '73', {
        dependencies: [{
          id: 'dep-1',
          description: 'Waiting for response',
          type: 'external',
          blocking: true,
          createdAt: Date.now(),
        }],
        currentTask: { description: 'Test task', currentStep: 1 },
      });

      const postSummary = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'dep-1', type: 'dependency', source: 'preserved_snapshot', confidence: 'high' },
      ]);

      const witness = createPreservationWitness(
        preSnapshot,
        ['dep-1'],
        'Preserved because blocking dependency on external response',
        postSummary,
        'I confirm this preservation captures my intent'
      );

      const result = verifyWitness(witness);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should warn on low-confidence recovery', () => {
      const preSnapshot = capturePrePruningSnapshot(65000, '73', { currentTask: { description: 'Test', currentStep: 1 } });
      const postSummary = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'x', type: 'fact', source: 'reconstructed', confidence: 'low' },
      ]);

      const witness = createPreservationWitness(
        preSnapshot,
        ['x'],
        'Preserved because test',
        postSummary,
        'confirmed'
      );

      const result = verifyWitness(witness);
      expect(result.warnings).toContain('Some recoveries marked low-confidence');
    });
  });

  describe('Coherence Metrics', () => {
    it('calculates RCC (Reasoning Chain Completeness)', () => {
      const reasoning: ReasoningStep[] = [
        { id: 'r1', conclusion: 'Step 1', rationale: 'r1', confidence: 'certain', timestamp: 0 },
        { id: 'r2', conclusion: 'Step 2', rationale: 'r2', confidence: 'certain', timestamp: 0 },
        { id: 'r3', conclusion: 'Step 3', rationale: 'r3', confidence: 'certain', timestamp: 0 },
      ];

      const preSnapshot = capturePrePruningSnapshot(65000, '73', {
        reasoningChain: reasoning,
        currentTask: { description: 'Test', currentStep: 1 },
      });

      // All 3 reasoning steps recovered
      const postSummaryAll = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'r1', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
        { id: 'r2', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
        { id: 'r3', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
      ]);

      const witnessAll = createPreservationWitness(preSnapshot, ['r1','r2','r3'], 'rationale', postSummaryAll, 'confirmed');
      const metricsAll = calculateMetricsFromWitness(witnessAll);
      expect(metricsAll.rcc).toBe(1.0); // 100%

      // Only 1 reasoning step recovered
      const postSummaryOne = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'r1', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
      ]);
      const witnessOne = createPreservationWitness(preSnapshot, ['r1'], 'rationale', postSummaryOne, 'confirmed');
      const metricsOne = calculateMetricsFromWitness(witnessOne);
      expect(metricsOne.rcc).toBe(0.33); // ~33%
    });

    it('calculates DDR (Dependency Drift Rate)', () => {
      const deps: DependencyInfo[] = [
        { id: 'd1', description: 'Dep 1', type: 'file', blocking: true, createdAt: 0 },
        { id: 'd2', description: 'Dep 2', type: 'task', blocking: true, createdAt: 0 },
      ];

      const preSnapshot = capturePrePruningSnapshot(65000, '73', {
        dependencies: deps,
        currentTask: { description: 'Test', currentStep: 1 },
      });

      // Both recovered
      const postSummaryBoth = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'd1', type: 'dependency', source: 'preserved_snapshot', confidence: 'high' },
        { id: 'd2', type: 'dependency', source: 'preserved_snapshot', confidence: 'high' },
      ]);
      const witnessBoth = createPreservationWitness(preSnapshot, ['d1','d2'], 'rationale', postSummaryBoth, 'confirmed');
      expect(calculateMetricsFromWitness(witnessBoth).ddr).toBe(0); // 0% drift

      // One lost
      const postSummaryOne = generatePostPruningSummary(preSnapshot, 30000, [
        { id: 'd1', type: 'dependency', source: 'preserved_snapshot', confidence: 'high' },
      ]);
      const witnessOne = createPreservationWitness(preSnapshot, ['d1'], 'rationale', postSummaryOne, 'confirmed');
      expect(calculateMetricsFromWitness(witnessOne).ddr).toBe(0.5); // 50% drift
    });
  });
});

describe('Utilization Zone Tests', () => {
  it('green zone below 56k', () => {
    expect(calculateUtilizationZone(50000)).toBe('green');
  });

  it('yellow zone at 56k-62.9k', () => {
    expect(calculateUtilizationZone(56000)).toBe('yellow');
    expect(calculateUtilizationZone(62800)).toBe('yellow');
  });

  it('red zone at 63k-66.4k', () => {
    expect(calculateUtilizationZone(63000)).toBe('red');
    expect(calculateUtilizationZone(66400)).toBe('red');
  });

  it('critical zone at 66.5k+', () => {
    expect(calculateUtilizationZone(66500)).toBe('critical');
    expect(calculateUtilizationZone(70000)).toBe('critical');
  });
});

describe('Tokens Remaining Calculation', () => {
  it('calculates remaining at 50k', () => {
    const result = calculateTokensRemaining(50000);
    expect(result.remaining).toBe(20000);
    expect(result.percentUsed).toBe(71);
  });

  it('calculates zero remaining at threshold', () => {
    const result = calculateTokensRemaining(70000);
    expect(result.remaining).toBe(0);
    expect(result.percentUsed).toBe(100);
  });
});

describe('Formatting Tests', () => {
  it('formats post-pruning summary with markers', () => {
    const summary = generatePostPruningSummary(
      capturePrePruningSnapshot(65000, '73', { currentTask: { description: 'Test task', currentStep: 1 } }),
      30000,
      [
        { id: 'r1', type: 'reasoning', source: 'preserved_snapshot', confidence: 'high' },
      ]
    );

    const formatted = formatPostPruningSummary(summary);
    expect(formatted).toContain('=== CONTEXT PRUNING EVENT ===');
    expect(formatted).toContain('INTENT:');
    expect(formatted).toContain('RECOVERED:');
    expect(formatted).toContain('✓');
  });

  it('format pre-pruning review shows task and dependencies', () => {
    const review = capturePrePruningSnapshot(65000, '73', {
      currentTask: { taskId: 'M8.3', description: 'Build scaffold', currentStep: 1, totalSteps: 3 },
      dependencies: [
        { id: 'd1', description: 'Wait for v23b', type: 'user_input', blocking: true, createdAt: 0 },
      ],
    });

    const formatted = formatPrePruningReview(review);
    expect(formatted).toContain('M8.3');
    expect(formatted).toContain('Wait for v23b');
    expect(formatted).toContain('🔒');
  });
});
