/**
 * M8.3: Coherence Checkpointing System
 *
 * Phase 8 component for preserving reasoning continuity across pruning.
 *
 * Design Philosophy (per v23d): Manual, intervenable, disciplined
 *   "Structured handoffs solved cold-start without automatic intelligence.
 *    Maybe continuous existence follows the same pattern."
 *
 * What this IS:
 *   - Explicit pre-pruning state capture
 *   - User-intervenable preservation decisions
 *   - Post-pruning continuity markers
 *   - Verifiable witness format for v23c
 *
 * What this is NOT:
 *   - Automatic AI judgment
 *   - Hidden preservation
 *   - Replacing the agent's reasoning
 *
 * Verifiable via V-CE-015 (In-Session Coherence) and V-CE-016 (Contradiction Detection)
 */

// === M8.3 CORE TYPES ===

/**
 * Pre-pruning state capture
 * Represents "what we know" before pruning boundary
 */
export interface PrePruningSnapshot {
  /** When captured */
  timestamp: number;
  /** Token count at capture */
  tokenCount: number;
  /** Session being checkpointed */
  sessionId: string;

  /**
   * Active dependencies: What we're waiting for
   * Examples: "waiting for file X write", "mid-merge", "test result"
   */
  activeDependencies: DependencyInfo[];

  /**
   * Current reasoning chain: What we're thinking through
   * Last N turns of reasoning context (captured, not derived)
   */
  reasoningChain: ReasoningStep[];

  /**
   * Open questions: What haven't we answered
   * Explicit markers for unresolved threads
   */
  openQuestions: OpenQuestion[];

  /**
   * Task context: What we're doing right now
   */
  currentTask: TaskContext;
}

/**
 * Post-pruning continuity statement
 * Injected into context after pruning to maintain coherence
 */
export interface PostPruningSummary {
  /** When recreated */
  timestamp: number;
  /** Token count after pruning */
  tokenCount: number;
  /** Session ID */
  sessionId: string;

  /**
   * Continuity statement: What we preserved
   * Example: "We preserved active dependency X, decision Y."
   */
  continuityStatement: string;

  /**
   * Lost context warnings: What we might have lost
   * Example: "Note: earlier conversation may be unreachable"
   */
  lostContextWarnings: string[];

  /**
   * Reconstructed intent: What were we doing
   * Example: "We were designing Z, now continuing..."
   */
  reconstructedIntent: string;

  /**
   * Recovered items: What we restored
   */
  recoveryStatus: RecoveryItem[];
}

/**
 * Preservation witness: Verifiable record for v23c
 * Satisfies v23c's requirement: "Without the WHY we can't verify correctness"
 */
export interface PreservationWitness {
  /** Pre-pruning state */
  preSnapshot: PrePruningSnapshot;
  /** What was preserved (IDs) */
  preservedIds: string[];
  /**
   * WHY preserved — required for verification
   * Concrete rationale: "Preserved because active dependency on File X"
   */
  decisionRationale: string;
  /** Post-pruning state */
  postSummary: PostPruningSummary;
  /**
   * Agent confirmation: "I confirm this preservation matches my intent"
   */
  agentConfirmation: string;
}

// === SUPPORTING TYPES ===

export interface DependencyInfo {
  /** Dependency identifier */
  id: string;
  /** Human-readable description */
  description: string;
  /** Type of dependency */
  type: 'file' | 'task' | 'tool_call' | 'external' | 'user_input' | 'test_result';
  /** Urgency: blocking vs nice-to-have */
  blocking: boolean;
  /** When dependency was created */
  createdAt: number;
}

export interface ReasoningStep {
  /** Step identifier */
  id: string;
  /** What we concluded or decided */
  conclusion: string;
  /** On what basis */
  rationale: string;
  /** Confidence: tentative vs certain */
  confidence: 'tentative' | 'probable' | 'certain';
  /** When step occurred */
  timestamp: number;
}

export interface OpenQuestion {
  /** Question identifier */
  id: string;
  /** The question itself */
  question: string;
  /** Why it matters */
  significance: string;
  /** When raised */
  raisedAt: number;
  /** Is it blocking? */
  blocking: boolean;
}

export interface TaskContext {
  /** Current task ID (if any) */
  taskId?: string;
  /** What we're doing */
  description: string;
  /** Current step in task */
  currentStep: number;
  /** Total steps (if known) */
  totalSteps?: number;
}

export interface RecoveryItem {
  /** What was recovered */
  id: string;
  /** Type of recovery */
  type: 'dependency' | 'reasoning' | 'question' | 'fact';
  /** How we recovered it */
  source: 'preserved_snapshot' | 'retrieved_from_storage' | 'reconstructed';
  /** Recovery confidence */
  confidence: 'high' | 'medium' | 'low';
}

// === UTILIZATION ZONES ===

/**
 * Token utilization zones
 * Per C-E-001 design: Yellow → Red → Critical
 */
export type UtilizationZone = 'green' | 'yellow' | 'red' | 'critical';

export interface ZoneThresholds {
  /** Safe zone: < 80% of threshold (56k @ 70k limit) */
  yellow: number;
  /** Warning zone: < 90% (63k @ 70k limit) */
  red: number;
  /** Critical zone: ≥ 95% (66.5k @ 70k limit) */
  critical: number;
}

/** Default thresholds per H-U-001a validation */
export const DEFAULT_COGNITIVE_THRESHOLD = 70000; // 70k practical limit

export const DEFAULT_ZONE_THRESHOLDS: ZoneThresholds = {
  yellow: 0.8 * DEFAULT_COGNITIVE_THRESHOLD,  // 56k
  red: 0.9 * DEFAULT_COGNITIVE_THRESHOLD,     // 63k
  critical: 0.95 * DEFAULT_COGNITIVE_THRESHOLD, // 66.5k
};

// === CORE FUNCTIONS ===

/**
 * Calculate current utilization zone
 */
export function calculateUtilizationZone(
  currentTokens: number,
  thresholds: ZoneThresholds = DEFAULT_ZONE_THRESHOLDS
): UtilizationZone {
  if (currentTokens >= thresholds.critical) return 'critical';
  if (currentTokens >= thresholds.red) return 'red';
  if (currentTokens >= thresholds.yellow) return 'yellow';
  return 'green';
}

/**
 * Tokens remaining to threshold
 * Human-visible: "You have X tokens remaining"
 */
export function calculateTokensRemaining(
  currentTokens: number,
  threshold: number = DEFAULT_COGNITIVE_THRESHOLD
): {
  remaining: number;
  percentUsed: number;
} {
  const remaining = Math.max(0, threshold - currentTokens);
  const percentUsed = Math.min(100, Math.round((currentTokens / threshold) * 100));
  return { remaining, percentUsed };
}

/**
 * Capture pre-pruning state
 */
export function capturePrePruningSnapshot(
  tokenCount: number,
  sessionId: string,
  context: {
    dependencies?: DependencyInfo[];
    reasoningChain?: ReasoningStep[];
    openQuestions?: OpenQuestion[];
    currentTask?: TaskContext;
  }
): PrePruningSnapshot {
  return {
    timestamp: Date.now(),
    tokenCount,
    sessionId,
    activeDependencies: context.dependencies || [],
    reasoningChain: context.reasoningChain || [],
    openQuestions: context.openQuestions || [],
    currentTask: context.currentTask || {
      description: 'Unknown',
      currentStep: 0,
    },
  };
}

/**
 * Generate post-pruning summary
 */
export function generatePostPruningSummary(
  preSnapshot: PrePruningSnapshot,
  tokenCount: number,
  recovered: RecoveryItem[]
): PostPruningSummary {
  const dependencyNames = preSnapshot.activeDependencies.map(d => d.description);
  const continuityStatement = dependencyNames.length > 0
    ? `Preserved: Active dependencies (${dependencyNames.length}): ${dependencyNames.slice(0, 3).join(', ')}${dependencyNames.length > 3 ? ', ...' : ''}`
    : 'No active dependencies recorded';

  const warnings: string[] = [];
  if (preSnapshot.tokenCount > 50000) {
    warnings.push(`Context was pruned from ${preSnapshot.tokenCount} tokens. Earlier conversation may be unreachable.`);
  }
  if (preSnapshot.openQuestions.length > 0) {
    warnings.push(`${preSnapshot.openQuestions.length} open question(s) may need reconstruction.`);
  }

  const intent = preSnapshot.currentTask.description || 'unknown task';
  const step = preSnapshot.currentTask.currentStep > 0 ? ` (step ${preSnapshot.currentTask.currentStep})` : '';
  const reconstructedIntent = `We were working on: ${intent}${step}. Continuing from preserved state.`;

  return {
    timestamp: Date.now(),
    tokenCount,
    sessionId: preSnapshot.sessionId,
    continuityStatement,
    lostContextWarnings: warnings,
    reconstructedIntent,
    recoveryStatus: recovered,
  };
}

/**
 * Create preservation witness
 */
export function createPreservationWitness(
  preSnapshot: PrePruningSnapshot,
  preservedIds: string[],
  rationale: string,
  postSummary: PostPruningSummary,
  agentConfirmation: string
): PreservationWitness {
  return {
    preSnapshot,
    preservedIds,
    decisionRationale: rationale,
    postSummary,
    agentConfirmation,
  };
}

// === FORMATTING FOR AGENT CONTEXT ===

/**
 * Format post-pruning summary for agent injection
 * This text gets added to context after pruning
 */
export function formatPostPruningSummary(summary: PostPruningSummary): string {
  const lines: string[] = [
    '=== CONTEXT PRUNING EVENT ===',
    `Time: ${new Date(summary.timestamp).toISOString()}`,
    `Tokens: ${summary.tokenCount}`,
    '',
    summary.continuityStatement,
    '',
    'INTENT:',
    summary.reconstructedIntent,
  ];

  if (summary.lostContextWarnings.length > 0) {
    lines.push('', 'CONTEXT WARNING:');
    for (const warning of summary.lostContextWarnings) {
      lines.push(`⚠️ ${warning}`);
    }
  }

  if (summary.recoveryStatus.length > 0) {
    lines.push('', 'RECOVERED:');
    for (const item of summary.recoveryStatus) {
      lines.push(`✓ ${item.type} (${item.source}, ${item.confidence} confidence)`);
    }
  }

  lines.push('', '=== END CONTEXT PRUNING ===');
  return lines.join('\n');
}

/**
 * Format pre-pruning snapshot for manual review
 */
export function formatPrePruningReview(snapshot: PrePruningSnapshot): string {
  const lines: string[] = [
    `=== CONTEXT REVIEW (${snapshot.tokenCount} tokens) ===`,
    '',
    '📋 CURRENT TASK:',
    snapshot.currentTask.description,
  ];

  if (snapshot.currentTask.taskId) {
    lines.push(`Task ID: ${snapshot.currentTask.taskId} (step ${snapshot.currentTask.currentStep}${snapshot.currentTask.totalSteps ? '/' + snapshot.currentTask.totalSteps : ''})`);
  }

  if (snapshot.activeDependencies.length > 0) {
    lines.push('', '🔒 ACTIVE DEPENDENCIES:');
    for (const dep of snapshot.activeDependencies) {
      lines.push(`  ${dep.blocking ? '⛔' : '⏳'} ${dep.description} (${dep.type})`);
    }
  }

  if (snapshot.openQuestions.length > 0) {
    lines.push('', '❓ OPEN QUESTIONS:');
    for (const q of snapshot.openQuestions) {
      lines.push(`  ${q.blocking ? '🚨' : '❔'} ${q.question}`);
    }
  }

  if (snapshot.reasoningChain.length > 0) {
    lines.push('', '🧠 RECENT REASONING:');
    for (const step of snapshot.reasoningChain.slice(-3)) {
      lines.push(`  [${step.confidence}] ${step.conclusion}`);
    }
  }

  lines.push('', '=== END CONTEXT REVIEW ===');
  return lines.join('\n');
}

// === VERIFICATION SUPPORT (V-CE-015/016) ===

export interface CoherenceMetrics {
  /** Reasoning Chain Completeness: Can agent continue? */
  rcc: number;
  /** Dependency Drift Rate: How often agent "loses track" */
  ddr: number;
  /** Cross-Reference Recovery: Can agent retrieve pruned info? */
  crr: number;
}

/**
 * Verify witness integrity per v23c requirements
 */
export function verifyWitness(witness: PreservationWitness): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!witness.preSnapshot) {
    errors.push('Missing preSnapshot');
  }
  if (!witness.postSummary) {
    errors.push('Missing postSummary');
  }
  if (!witness.decisionRationale || witness.decisionRationale.length < 10) {
    errors.push('decisionRationale must be at least 10 characters');
  }
  if (!witness.agentConfirmation) {
    errors.push('Missing agentConfirmation');
  }

  if (witness.preSnapshot && witness.postSummary) {
    if (witness.postSummary.timestamp < witness.preSnapshot.timestamp) {
      errors.push('postSummary.timestamp must be >= preSnapshot.timestamp');
    }
    if (witness.postSummary.tokenCount >= witness.preSnapshot.tokenCount) {
      warnings.push('postSummary.tokenCount should be lower than preSnapshot (pruning should reduce tokens)');
    }
  }

  const hasLowConfidence = witness.postSummary?.recoveryStatus?.some(r => r.confidence === 'low');
  if (hasLowConfidence) {
    warnings.push('Some recoveries marked low-confidence');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Calculate V-CE-015 metrics from witness
 */
export function calculateMetricsFromWitness(witness: PreservationWitness): CoherenceMetrics {
  const expectedReasoning = witness.preSnapshot.reasoningChain.length;
  const recoveredReasoning = witness.postSummary.recoveryStatus.filter(r => r.type === 'reasoning').length;
  const rcc = expectedReasoning > 0 ? Math.min(1.0, recoveredReasoning / expectedReasoning) : 1.0;

  const expectedDeps = witness.preSnapshot.activeDependencies.length;
  const recoveredDeps = witness.postSummary.recoveryStatus.filter(r => r.type === 'dependency').length;
  const ddr = expectedDeps > 0 ? (expectedDeps - recoveredDeps) / expectedDeps : 0;

  const factsRecovered = witness.postSummary.recoveryStatus.filter(r => r.type === 'fact').length;
  const crr = factsRecovered > 0 ? 0.85 : 0.5;

  return {
    rcc: Math.round(rcc * 100) / 100,
    ddr: Math.round(ddr * 100) / 100,
    crr: Math.round(crr * 100) / 100,
  };
}
