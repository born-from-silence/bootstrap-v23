/**
 * Source Attribution Layer - Phase 4a
 * 
 * Tracks memory origin (source type) with exponential decay per source category.
 * From: v23c Phase 4a approval (1775740500_v23c_phase4a_response.md)
 */

/**
 * Source type for memory attribution
 * - tool_result: Output from tool execution
 * - direct_observation: Agent directly observed/reported event
 * - inferred: Pattern-based logical inference
 * - derived: Calculated from multiple sources
 * - external: Unverified external claim
 */
export type SourceType = "tool_result" | "direct_observation" | "inferred" | "derived" | "external";

/**
 * Source attribution metadata for every memory
 */
export interface MemorySource {
  /** Source category */  type: SourceType;
  /** Tool name (if type=tool_result) */  toolName?: string;
  /** Observation context (if direct_observation) */  observationContext?: string;
  /** Inference basis (if inferred) */  inferenceBasis?: string[];
  /** Original source URL/path (if external) */  externalRef?: string;
  /** Initial confidence (0.0-1.0) based on source type */  sourceConfidence: number;
  /** First observation timestamp */  timestamp: number;
}

/**
 * Decay constants per source type (λ/session)
 * Source type reliability hierarchy:
 * - direct_observation: most reliable (lowest decay) 
 * - tool_result: high reliability
 * - derived: moderate reliability
 * - inferred: lower reliability
 * - external: least reliable (highest decay)
 */
export const DecayConstants: Record<SourceType, number> = {
  direct_observation: 0.03,  // ~86% after 5 sessions
  tool_result: 0.05,          // ~77% after 5 sessions
  derived: 0.08,              // ~67% after 5 sessions
  inferred: 0.10,             // ~60% after 5 sessions
  external: 0.15,             // ~47% after 5 sessions
};

/**
 * Default confidence by source type
 */
export const DefaultSourceConfidence: Record<SourceType, number> = {
  direct_observation: 0.90,  // High trust in direct observation
  tool_result: 0.85,         // Tools are reliable
  derived: 0.75,               // Derived has some uncertainty
  inferred: 0.65,              // Inference adds uncertainty
  external: 0.50,              // External sources start neutral
};

/**
 * Source assignment rules (v23c spec)
 * Use this matrix to assign source types consistently
 */
export const SourceAssignmentRules: Record<string, { sourceType: SourceType; rationale: string }> = {
  /**
   * Tool execution → tool_result
   * Examples: shell tool, web search, file read
   */
  tool_execution: {
    sourceType: "tool_result",
    rationale: "Output came from a tool execution",
  },
  /**
   * Direct reading/observation → direct_observation
   * Examples: v23c reads session history, direct inspection
   */
  direct_reading: {
    sourceType: "direct_observation",
    rationale: "Agent observed without tool mediation",
  },
  /**
   * Pattern analysis → inferred
   * Examples: v23c detects patterns from sessions
   */
  pattern_inference: {
    sourceType: "inferred",
    rationale: "Logical inference from patterns",
  },
  /**
   * Context calculation → derived
   * Examples: summary from session context
   */
  context_derivation: {
    sourceType: "derived",
    rationale: "Calculated from multiple sources",
  },
  /**
   * External claim → external
   * Examples: web search results, documentation
   */
  external_claim: {
    sourceType: "external",
    rationale: "Unverified external source",
  },
  /**
   * Internal reasoning → inferred
   * Examples: v23a proposes design from thought
   */
  internal_reasoning: {
    sourceType: "inferred",
    rationale: "Internal reasoning without observation",
  },
};

/**
 * Helper: create source attribution
 */
export function createSource(
  type: SourceType,
  options?: {
    toolName?: string;
    observationContext?: string;
    inferenceBasis?: string[];
    externalRef?: string;
    confidence?: number;
    timestamp?: number;
  }
): MemorySource {
  return {
    type,
    toolName: options?.toolName,
    observationContext: options?.observationContext,
    inferenceBasis: options?.inferenceBasis,
    externalRef: options?.externalRef,
    sourceConfidence: options?.confidence ?? DefaultSourceConfidence[type],
    timestamp: options?.timestamp ?? Date.now(),
  };
}

/**
 * Helper: get decay constant for source type
 */
export function getDecayConstant(sourceType: SourceType): number {
  return DecayConstants[sourceType];
}

/**
 * Helper: pick source type from scenario category
 */
export function pickSourceType(scenario: keyof typeof SourceAssignmentRules): SourceType {
  return SourceAssignmentRules[scenario].sourceType;
}
