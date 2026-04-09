/**
 * Phase 4a Storage Integration
 * 
 * Integrates source attribution and reliability into the storage layer.
 * Extends SemanticMemory with optional Phase 4a fields.
 */

import type { SemanticMemory } from "./storage";
import type { MemorySource, SourceType } from "./source-attribution";
import type { ReliabilityScore } from "./reliability-engine";
import { createSource, DefaultSourceConfidence } from "./source-attribution";
import { createReliability } from "./reliability-engine";

// ============================================================================
// EXTENDED TYPES (Backward Compatible)
// ============================================================================

/**
 * Phase 4a extended SemanticMemory
 * All Phase 4a fields are optional to maintain backward compatibility
 */
export interface Phase4aSemanticMemory extends SemanticMemory {
  /** Source attribution (Phase 4a) - optional for backward compatibility */
  source?: MemorySource;
  
  /** Reliability scoring (Phase 4a) - optional for backward compatibility */
  reliability?: ReliabilityScore;
}

/**
 * Storage options for Phase 4a memories
 */
export interface Phase4aStoreOptions {
  /** Source type (required for new memories) */
  sourceType: SourceType;
  
  /** Optional source metadata */
  toolName?: string;
  observationContext?: string;
  inferenceBasis?: string[];
  externalRef?: string;
  
  /** Optional confidence override */
  sourceConfidence?: number;
  
  /** Optional timestamp override */
  timestamp?: number;
}

/**
 * Search options with reliability filtering
 */
export interface ReliabilitySearchOptions {
  /** Minimum reliability threshold (default: 0.5) */
  minReliability?: number;
  
  /** Include unreliable memories below threshold */
  includeUnreliable?: boolean;
  
  /** Sort by reliability descending */
  sortByReliability?: boolean;
}

// ============================================================================
// MIGRATION HELPERS
// ============================================================================

/**
 * Legacy memory default source (for migration)
 * Per Phase 4a spec: Legacy memories get "derived" type
 */
export const LEGACY_DEFAULT_SOURCE: MemorySource = {
  type: "derived",
  sourceConfidence: DefaultSourceConfidence.derived,
  timestamp: Date.now(),
};

/**
 * Migration marker - identifies migrated memories
 */
export const MIGRATION_MARKER = "phase4a_migrated";

/**
 * Check if a memory is a Phase 4a memory
 */
export function isPhase4aMemory(memory: SemanticMemory): memory is Phase4aSemanticMemory {
  const p4a = memory as Phase4aSemanticMemory;
  return p4a.source !== undefined || p4a.reliability !== undefined;
}

/**
 * Migrate a legacy memory to Phase 4a format
 */
export function migrateToPhase4a(memory: SemanticMemory): Phase4aSemanticMemory {
  if (isPhase4aMemory(memory)) {
    return memory;
  }
  
  const timestamp = memory.created || Date.now();
  
  return {
    ...memory,
    source: {
      type: "derived",
      sourceConfidence: DefaultSourceConfidence.derived,
      timestamp,
    },
    reliability: {
      sourceType: "derived",
      baseConfidence: memory.confidence !== undefined ? memory.confidence : DefaultSourceConfidence.derived,
      currentReliability: memory.confidence !== undefined ? memory.confidence : DefaultSourceConfidence.derived,
      lastCalculated: Date.now(),
      verificationCount: 0,
      contradictionCount: 0,
    },
  };
}

// ============================================================================
// CREATION HELPERS
// ============================================================================

/**
 * Create Phase 4a store options from SemanticType context
 * Maps semantic types to appropriate source types
 */
export function inferSourceType(semanticType: string): SourceType {
  switch (semanticType) {
    case "decision":
    case "finding":
      return "derived"; // Results of analysis
    case "hypothesis":
      return "inferred"; // Forward-looking
    case "action":
      return "direct_observation"; // Things we did
    case "note":
      return "derived"; // Documentation
    default:
      return "derived";
  }
}

/**
 * Create source and reliability for a new memory
 */
export function createPhase4aMetadata(
  options: Phase4aStoreOptions
): { source: MemorySource; reliability: ReliabilityScore } {
  const source = createSource(options.sourceType, {
    toolName: options.toolName,
    observationContext: options.observationContext,
    inferenceBasis: options.inferenceBasis,
    externalRef: options.externalRef,
    confidence: options.sourceConfidence,
    timestamp: options.timestamp,
  });
  
  const reliability = createReliability(source, options.sourceConfidence);
  
  return { source, reliability };
}

// ============================================================================
// FILTERING HELPERS
// ============================================================================

import { calculateReliability, DEFAULT_MIN_RELIABILITY } from "./reliability-engine";

/**
 * Filter memories by reliability threshold
 * 
 * @param memories - Array of Phase 4a extended memories
 * @param minThreshold - Minimum reliability (default: 0.5)
 * @param includeUnreliable - Include memories below threshold
 * @returns Filtered and updated memories
 */
export function filterByReliabilityThreshold(
  memories: Phase4aSemanticMemory[],
  minThreshold: number = DEFAULT_MIN_RELIABILITY,
  includeUnreliable: boolean = false
): Phase4aSemanticMemory[] {
  const now = Date.now();
  
  // Calculate current reliability for all memories
  const scored = memories.map(memory => {
    // Non-Phase4a memories get migrated on-the-fly
    const p4a = isPhase4aMemory(memory) ? memory : migrateToPhase4a(memory);
    
    if (p4a.reliability) {
      return {
        ...p4a,
        reliability: {
          ...p4a.reliability,
          currentReliability: calculateReliability(p4a.reliability, now),
          lastCalculated: now,
        },
      };
    }
    
    return p4a;
  });
  
  if (includeUnreliable) {
    return scored;
  }
  
  return scored.filter(m => 
    (m.reliability?.currentReliability ?? 1) >= minThreshold
  );
}

/**
 * Sort memories by reliability (descending)
 */
export function sortByReliability(
  memories: Phase4aSemanticMemory[]
): Phase4aSemanticMemory[] {
  const now = Date.now();
  
  return [...memories].sort((a, b) => {
    const aRel = a.reliability ? calculateReliability(a.reliability, now) : 1;
    const bRel = b.reliability ? calculateReliability(b.reliability, now) : 1;
    return bRel - aRel;
  });
}

/**
 * Composable filter + sort for retrieval pipeline
 */
export function applyReliabilityPipeline(
  memories: SemanticMemory[],
  options: ReliabilitySearchOptions = {}
): Phase4aSemanticMemory[] {
  const minThreshold = options.minReliability ?? DEFAULT_MIN_RELIABILITY;
  const includeUnreliable = options.includeUnreliable ?? false;
  
  // Migrate all to Phase 4a format
  const p4a = memories.map(m => 
    isPhase4aMemory(m) ? m : migrateToPhase4a(m)
  );
  
  // Filter
  let result = filterByReliabilityThreshold(p4a, minThreshold, includeUnreliable);
  
  // Sort
  if (options.sortByReliability !== false) {
    result = sortByReliability(result);
  }
  
  return result;
}
