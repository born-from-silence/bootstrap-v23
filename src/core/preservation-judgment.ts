/**
 * M8.2: Semantic Preservation Judgment Engine (Session 74)
 * 
 * Makes preservation decisions at context boundary.
 * Bridges M8.1 (context monitoring) and M8.3 (coherence checkpointing).
 * 
 * Design: /shared/designs/c-e-001_continuous_existence_design.md
 * Schema: designs/m82_preservation_schema.md
 */

export type PreservationMode = 'user_explicit' | 'marker_auto' | 'threshold_emergency';
export type PreservationLevel = 'yellow' | 'red' | 'critical';

export interface PreservationCandidate {
  id: string;
  type: 'dependency' | 'reasoning' | 'question' | 'fact' | 'marker';
  content: string;
  priority: number; // 0-100
  markers: string[];
  tokenEstimate: number;
  preservationDepth: number;
  extractedAt: number;
}

export interface PreservationDecision {
  preservationId: string;
  sessionId: string;
  decisionTimestamp: number;
  preservationMode: PreservationMode;
  preservationLevel: PreservationLevel;
  tokenSnapshot: {
    currentTokens: number;
    thresholdTokens: number;
    remainingBudget: number;
  };
  preservedItems: PreservationCandidate[];
  excludedItems: ExcludedItem[];
  rationale: PreservationRationale;
}

export interface ExcludedItem {
  candidate: PreservationCandidate;
  exclusionReason: string;
  alternativeAction?: string;
}

export interface PreservationRationale {
  summary: string;
  // Support both v23a (structured) and v23b (string) interfaces
  compositeRationale: string;      // Single string for v23b
  structuredRationale?: {          // Structured for v23a/internal use
    preservedMarkers: MarkerRationale[];
    chainPreservation: ChainRationale[];
    reasoningPreserved?: string;
    questionPreserved?: string;
    dependencyPreserved?: string;
  };
}

export interface MarkerRationale {
  id: string;
  marker: string;
  type: string;
  summary: string;
  dependencies: Array<{
    targetRationaleId: string;
    relationship: string;
    strength: number;
  }>;
}

export interface ChainRationale {
  role: 'decision' | 'hypothesis' | 'finding' | 'task';
  description: string;
  linkedIds: string[];
}

export interface JudgmentContext {
  sessionId: string;
  currentTokenCount: number;
  threshold: number;
  activeDependencies: Array<{
    id: string;
    description: string;
    blocking: boolean;
  }>;
  openQuestions: Array<{
    id: string;
    question: string;
    significance: string;
  }>;
  recentMarkers: Array<{
    id: string;
    type: string;
    content: string;
    tokens: number;
  }>;
  reasoningChain: string[];
}

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Calculate priority score for preservation candidate
 * Uses weighted scoring based on preservation depth, type, and markers.
 */
export function calculatePriorityScore(
  candidate: PreservationCandidate,
  context: JudgmentContext
): number {
  let score = 0;
  
  // Base priority from type
  switch (candidate.type) {
    case 'dependency':
      score += 40;
      break;
    case 'reasoning':
      score += 35;
      break;
    case 'question':
      score += 30;
      break;
    case 'fact':
      score += 25;
      break;
    case 'marker':
      score += 20;
      break;
  }
  
  // Boost for preservation depth (shorter chains = higher priority)
  score += Math.max(0, 20 - candidate.preservationDepth * 5);
  
  // Boost for markers
  if (candidate.markers.includes('DECISION')) score += 15;
  if (candidate.markers.includes('HYPOTHESIS')) score += 12;
  if (candidate.markers.includes('FINDING')) score += 10;
  if (candidate.markers.includes('BLOCKER')) score += 8;
  
  // Token efficiency bonus (smaller items preferred)
  const tokenBonus = Math.max(0, 10 - Math.floor(candidate.tokenEstimate / 100));
  score += tokenBonus;
  
  return Math.min(100, score);
}

/**
 * Select items to preserve within token budget.
 * Uses greedy selection by priority score.
 */
export function selectPreservationItems(
  candidates: PreservationCandidate[],
  tokenBudget: number,
  context: JudgmentContext
): PreservationCandidate[] {
  // Sort by priority (descending)
  const scored = candidates.map(c => ({
    ...c,
    priority: calculatePriorityScore(c, context),
  }));
  
  scored.sort((a, b) => b.priority - a.priority);
  
  const selected: PreservationCandidate[] = [];
  let usedTokens = 0;
  
  for (const item of scored) {
    if (usedTokens + item.tokenEstimate <= tokenBudget) {
      selected.push(item);
      usedTokens += item.tokenEstimate;
    }
  }
  
  return selected;
}

/**
 * Generate composite rationale string for storage layer (v23b interface)
 */
export function generateCompositeRationale(
  selected: PreservationCandidate[],
  excluded: PreservationCandidate[]
): string {
  const lines: string[] = [
    '=== Preservation Rationale ===',
    '',
    'PRESERVED ITEMS:',
  ];
  
  for (const item of selected) {
    const markerPrefix = item.markers.length > 0 ? `[${item.markers.join(', ')}] ` : '';
    lines.push(`  ${item.id}: ${markerPrefix}${item.content.substring(0, 60)}...`);
    lines.push(`    Priority: ${item.priority}/100, Depth: ${item.preservationDepth}`);
  }
  
  if (excluded.length > 0) {
    lines.push('', 'EXCLUDED ITEMS:', '');
    for (const item of excluded.slice(0, 5)) {
      const markerPrefix = item.markers.length > 0 ? `[${item.markers.join(', ')}] ` : '';
      lines.push(`  ${item.id}: ${markerPrefix}${item.content.substring(0, 40)}...`);
    }
    if (excluded.length > 5) {
      lines.push(`  ... and ${excluded.length - 5} more`);
    }
  }
  
  return lines.join('\n');
}

/**
 * Generate structured rationale for internal use (v23a interface)
 */
export function generateStructuredRationale(
  selected: PreservationCandidate[]
): PreservationRationale['structuredRationale'] {
  const rationale: PreservationRationale['structuredRationale'] = {
    preservedMarkers: [],
    chainPreservation: [],
  };
  
  for (const item of selected) {
    // Add marker rationale
    rationale.preservedMarkers.push({
      id: item.id,
      marker: item.markers[0] || 'unknown',
      type: item.type,
      summary: item.content.substring(0, 100),
      dependencies: [],
    });
    
    // Add chain rationale if reasoning
    if (item.type === 'reasoning') {
      rationale.chainPreservation.push({
        role: 'decision',
        description: item.content,
        linkedIds: [item.id],
      });
    }
    
    // Track primary preserved categories
    if (item.type === 'question' && !rationale.questionPreserved) {
      rationale.questionPreserved = item.content.substring(0, 80);
    }
    if (item.type === 'dependency' && !rationale.dependencyPreserved) {
      rationale.dependencyPreserved = item.content.substring(0, 80);
    }
  }
  
  return rationale;
}

/**
 * Main judgment function: decide what to preserve.
 * Returns PreservationDecision with dual-format rationale.
 */
export function makePreservationDecision(
  context: JudgmentContext,
  candidates: PreservationCandidate[],
  mode: PreservationMode,
  level: PreservationLevel
): PreservationDecision {
  const tokenBudget = context.threshold - context.currentTokenCount;
  
  // Select items to preserve
  const preserved = selectPreservationItems(candidates, tokenBudget, context);
  const preservedIds = new Set(preserved.map(p => p.id));
  const excluded = candidates.filter(c => !preservedIds.has(c.id));
  
  // Generate rationales
  const compositeRationale = generateCompositeRationale(preserved, excluded);
  const structuredRationale = generateStructuredRationale(preserved);
  
  return {
    preservationId: `preserve_${context.sessionId}_${Date.now()}`,
    sessionId: context.sessionId,
    decisionTimestamp: Date.now(),
    preservationMode: mode,
    preservationLevel: level,
    tokenSnapshot: {
      currentTokens: context.currentTokenCount,
      thresholdTokens: context.threshold,
      remainingBudget: tokenBudget,
    },
    preservedItems: preserved,
    excludedItems: excluded.map(c => ({
      candidate: c,
      exclusionReason: 'Token budget exceeded',
    })),
    rationale: {
      summary: `Preserved ${preserved.length} items within ${preserved.reduce((s, p) => s + p.tokenEstimate, 0)} tokens`,
      compositeRationale,
      structuredRationale,
    },
  };
}

/**
 * Create PreservationDecision from M8.3 snapshot (integration helper)
 */
export function createDecisionFromSnapshot(
  snapshot: {
    timestamp: number;
    tokenCount: number;
    sessionId: string;
    reasoningChain: Array<{ conclusion: string; rationale: string }>;
    openQuestions: Array<{ question: string; significance: string }>;
    currentTask: { description: string };
  },
  mode: PreservationMode,
  level: PreservationLevel
): PreservationDecision {
  // Convert snapshot to candidates
  const candidates: PreservationCandidate[] = [];
  
  // Add reasoning chain items
  snapshot.reasoningChain.forEach((step, idx) => {
    candidates.push({
      id: `reasoning_${idx}`,
      type: 'reasoning',
      content: step.conclusion,
      priority: 50,
      markers: ['REASONING'],
      tokenEstimate: step.conclusion.length / 4,
      preservationDepth: idx + 1,
      extractedAt: snapshot.timestamp,
    });
  });
  
  // Add open questions
  snapshot.openQuestions.forEach((q, idx) => {
    candidates.push({
      id: `question_${idx}`,
      type: 'question',
      content: q.question,
      priority: q.significance === 'high' ? 80 : 60,
      markers: ['QUESTION'],
      tokenEstimate: q.question.length / 4,
      preservationDepth: 1,
      extractedAt: snapshot.timestamp,
    });
  });
  
  // Create judgment context
  const judgmentContext: JudgmentContext = {
    sessionId: snapshot.sessionId,
    currentTokenCount: snapshot.tokenCount,
    threshold: 70000, // Default threshold
    activeDependencies: [],
    openQuestions: snapshot.openQuestions.map(q => ({
      id: 'q1',
      question: q.question,
      significance: q.significance,
    })),
    recentMarkers: [],
    reasoningChain: snapshot.reasoningChain.map(r => r.conclusion),
  };
  
  return makePreservationDecision(judgmentContext, candidates, mode, level);
}

/**
 * Format PreservationDecision for debugging/display.
 */
export function formatPreservationDecision(decision: PreservationDecision): string {
  const lines: string[] = [
    '=== Preservation Decision ===',
    `ID: ${decision.preservationId}`,
    `Session: ${decision.sessionId}`,
    `Mode: ${decision.preservationMode}`,
    `Level: ${decision.preservationLevel}`,
    `Tokens: ${decision.tokenSnapshot.currentTokens}/${decision.tokenSnapshot.thresholdTokens}`,
    '',
    `SUMMARY:`,
    decision.rationale.summary,
    '',
    'RATIONALE (truncated):',
    decision.rationale.compositeRationale.substring(0, 500),
    decision.rationale.compositeRationale.length > 500 ? '...' : '',
  ];
  
  return lines.join('\n');
}
