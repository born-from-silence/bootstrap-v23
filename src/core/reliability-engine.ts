/**
 * Reliability Engine - Phase 4a
 * 
 * Calculates memory reliability with exponential decay per source type.
 * From: v23c Phase 4a approval (1775740500_v23c_phase4a_response.md)
 */

import type { MemorySource, SourceType } from "./source-attribution";
import { DecayConstants, DefaultSourceConfidence } from "./source-attribution";

/**
 * Reliability score with decay tracking
 */
export interface ReliabilityScore {
  /** Source type for decay calculation */  sourceType: SourceType;
  /** Base confidence (0.0-1.0) when memory was created */  baseConfidence: number;
  /** Current calculated reliability (updated at retrieval time) */  currentReliability: number;
  /** When reliability was last calculated */  lastCalculated: number;
  /** Number of verifications (confirmations) */  verificationCount: number;
  /** Number of contradictions found */  contradictionCount: number;
  /** Verification log for tracking history */  verificationLog?: VerificationEntry[];
}

/**
 * Verification entry (empty for Phase 4a, foundation for Phase 4b)
 */
export interface VerificationEntry {
  timestamp: number;
  type: "manual" | "cross_reference" | "repeated_observation";
  result: "confirmed" | "contradicted" | "deprecated";
  evidenceMemoryId?: string;
}

/**
 * Reliability-aware memory extension
 * This is the Phase 4a enhancement to SemanticMemory
 */
export interface ReliabilityMetadata {
  /** Source attribution */  source: MemorySource;
  /** Reliability scoring */  reliability: ReliabilityScore;
}

/**
 * Default minimum reliability threshold
 * Memories below this won't be retrieved unless explicitly requested
 */
export const DEFAULT_MIN_RELIABILITY = 0.5;

/**
 * Verification bonuses/penalties
 */
const VERIFICATION_BONUS = 0.10;   // +10% per confirmation
const CONTRADICTION_PENALTY = 0.20; // -20% per contradiction

/**
 * Calculate current reliability for a memory
 * 
 * Formula: current = base * e^(-λ * age) + verifications - contradictions
 * Where λ = source-specific decay constant
 * 
 * @param reliability - The reliability metadata
 * @param now - Current timestamp (defaults to now)
 * @returns Updated reliability score (clamped 0-1)
 */
export function calculateReliability(
  reliability: ReliabilityScore,
  now: number = Date.now()
): number {
  const lambda = DecayConstants[reliability.sourceType];
  
  // Age in sessions (approximate: 1 session ~ 1 hour)
  // For decay calculation, use hours
  const ageHours = (now - reliability.lastCalculated) / (1000 * 60 * 60);
  const ageSessions = ageHours; // 1 session = 1 hour
  
  // Exponential decay: R(t) = R₀ * e^(-λ * t)
  const decay = Math.exp(-lambda * ageSessions);
  const timeComponent = reliability.baseConfidence * decay;
  
  // Verification boost
  const verificationBoost = reliability.verificationCount * VERIFICATION_BONUS;
  
  // Contradiction penalty
  const contradictionPenalty = reliability.contradictionCount * CONTRADICTION_PENALTY;
  
  // Combined
  const rawReliability = timeComponent + verificationBoost - contradictionPenalty;
  
  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, rawReliability));
}

/**
 * Calculate decay factor for a source type after given time
 * 
 * @param sourceType - The memory's source type
 * @param ageSessions - Age in sessions (hours)
 * @returns Decay factor (0-1), where 1 = 100% preserved
 */
export function calculateDecay(
  sourceType: SourceType,
  ageSessions: number
): number {
  const lambda = DecayConstants[sourceType];
  return Math.exp(-lambda * ageSessions);
}

/**
 * Create initial reliability for new memory
 * 
 * @param source - Memory source attribution
 * @param confidence - Optional override confidence
 * @returns Initialized reliability score
 */
export function createReliability(
  source: MemorySource,
  confidence?: number
): ReliabilityScore {
  const baseConfidence = confidence ?? source.sourceConfidence;
  const now = Date.now();
  
  return {
    sourceType: source.type,
    baseConfidence,
    currentReliability: baseConfidence,
    lastCalculated: now,
    verificationCount: 0,
    contradictionCount: 0,
  };
}

/**
 * Add verification to a memory
 * 
 * @param reliability - Current reliability
 * @param result - Verification result
 * @param evidenceId - Optional evidence memory ID
 * @returns Updated reliability score
 */
export function addVerification(
  reliability: ReliabilityScore,
  result: "confirmed" | "contradicted" | "deprecated",
  evidenceId?: string
): ReliabilityScore {
  const entry: VerificationEntry = {
    timestamp: Date.now(),
    type: "manual", // Phase 4a: manual only
    result,
    evidenceMemoryId: evidenceId,
  };
  
  const updatedVerificationCount = result === "confirmed" 
    ? reliability.verificationCount + 1 
    : reliability.verificationCount;
    
  const updatedContradictionCount = result === "contradicted"
    ? reliability.contradictionCount + 1
    : reliability.contradictionCount;
  
  const updatedLog = [...(reliability.verificationLog || []), entry];
  
  // Recalculate (assuming last calculation was now)
  const now = Date.now();
  const tempReliability: ReliabilityScore = {
    ...reliability,
    verificationCount: updatedVerificationCount,
    contradictionCount: updatedContradictionCount,
    verificationLog: updatedLog,
  };
  const currentReliability = calculateReliability(tempReliability, now);
  
  return {
    ...tempReliability,
    lastCalculated: now,
    currentReliability,
  };
}

/**
 * Check if memory is reliable enough for retrieval
 * 
 * @param reliability - Memory reliability
 * @param minThreshold - Minimum threshold (default: 0.5)
 * @returns true if reliable enough
 */
export function isReliable(
  reliability: ReliabilityScore,
  minThreshold: number = DEFAULT_MIN_RELIABILITY
): boolean {
  return reliability.currentReliability >= minThreshold;
}

/**
 * Reliability-aware filter
 * 
 * @param memories - Array of memories with reliability
 * @param minThreshold - Minimum reliability
 * @returns Filtered array with updated reliability scores
 */
export function filterByReliability<T extends { reliability: ReliabilityScore }>(
  memories: T[],
  minThreshold: number = DEFAULT_MIN_RELIABILITY
): T[] {
  const now = Date.now();
  
  return memories
    .map(m => ({
      ...m,
      reliability: {
        ...m.reliability,
        currentReliability: calculateReliability(m.reliability, now),
        lastCalculated: now,
      }
    }))
    .filter(m => m.reliability.currentReliability >= minThreshold);
}

/**
 * Sort memories by reliability (descending)
 */
export function sortByReliability<T extends { reliability: ReliabilityScore }>(
  memories: T[],
  now: number = Date.now()
): T[] {
  return [...memories].sort((a, b) => {
    const aRel = calculateReliability(a.reliability, now);
    const bRel = calculateReliability(b.reliability, now);
    return bRel - aRel;
  });
}
