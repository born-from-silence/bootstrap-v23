/**
 * M6-1: Selective Ingestion Layer
 * 
 * Filters messages at write time, not retrieve time.
 * Three-phase pipeline: classify → tier-route → access-register
 * 
 * Design: designs/m6-selective-ingestion.md
 * References: storage.ts, access-tracker.ts, bloom_filter.ts
 */

import { SemanticStorage, type SemanticMemory, type SemanticType, type MemoryStatus, 
         type MessageWithMeta, type ImportanceLevel, assignImportance, extractSemanticContent,
         IMPORTANCE_MARKERS, extractKeywords } from "./storage";
import { AccessTracker } from "./access-tracker";
import { BloomService } from "./bloom-service";

// ============================================================================
// TYPES
// ============================================================================

/** 
 * Semantic fingerprint for similarity matching
 */
export interface SemanticFingerprint {
  /** Memory ID this fingerprint belongs to */
  memoryId: string;
  
  /** Keywords extracted from content */
  keywords: string[];
  
  /** Named entities mentioned */
  entities: string[];
  
  /** Semantic type classification */
  semanticType: SemanticType;
  
  /** Session of origin */
  sessionId: string;
  
  /** Creation timestamp */
  created: number;
  
  /** Hash of content for deduplication */
  contentHash: string;
}

/** 
 * Storage tier based on importance 
 */
export type StorageTier = 'permanent' | 'critical' | 'standard' | 'discarded';

/**
 * Result of ingestion pipeline
 */
export interface IngestionResult {
  /** What action was taken */
  action: 'stored' | 'merged' | 'discarded' | 'error';
  
  /** Memory ID (if stored/merged) */
  memoryId?: string;
  
  /** Importance assigned */
  importance?: ImportanceLevel;
  
  /** Tier routed to */
  tier?: StorageTier;
  
  /** If merged, ID of merged-into memory */
  mergedInto?: string;
  
  /** Reason for action */
  reason: string;
}

/**
 * Configuration for selective ingestion
 */
export interface FilteredStorageConfig {
  /** Similarity threshold for deduplication (0-1) */
  similarityThreshold: number;
  
  /** Whether to enable near-duplicate merging */
  enableMerging: boolean;
  
  /** Access tracker for registration */
  accessTracker: AccessTracker;
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Generate a content hash for deduplication
 */
function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

/**
 * Extract named entities from content (simple version)
 */
function extractEntities(content: string): string[] {
  const entities: string[] = [];
  
  // Look for capitalized phrases (potential entities)
  const capitalizedPattern = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g;
  const matches = content.match(capitalizedPattern) || [];
  
  for (const match of matches) {
    // Filter out common words that are capitalized
    if (!['The', 'This', 'That', 'These', 'Those', 'But', 'And', 'Or'].includes(match)) {
      entities.push(match.toLowerCase());
    }
  }
  
  // Deduplicate
  return [...new Set(entities)];
}

/**
 * Calculate Jaccard similarity between two sets
 */
function jaccardSimilarity<T>(a: Set<T>, b: Set<T>): number {
  if (a.size === 0 && b.size === 0) return 1.0;
  if (a.size === 0 || b.size === 0) return 0.0;
  
  // Convert to arrays for Node.js compatibility
  const aArray = Array.from(a);
  const bArray = Array.from(b);
  
  const intersection = aArray.filter(x => bArray.includes(x));
  const union = [...new Set([...aArray, ...bArray])];
  
  return intersection.length / union.length;
}

/**
 * Determine storage tier from importance level
 */
function importanceToTier(importance: ImportanceLevel): StorageTier {
  switch (importance) {
    case 5: return 'permanent';     // Permanent facts
    case 4: return 'critical';        // Critical decisions, hypotheses
    case 3: return 'standard';        // Important tool results
    case 2: return 'standard';        // Standard content
    case 1: return 'standard';        // Low importance
    case 0: return 'discarded';       // Discard
    default: return 'standard';
  }
}

// ============================================================================
// FILTERED STORAGE
// ============================================================================

/**
 * Selective Storage: filters at ingestion time
 * 
 * Three-phase pipeline:
 * 1. CLASSIFY: assign importance, extract semantic content
 * 2. TIER: route to appropriate storage tier
 * 3. REGISTER: track with access tracker for serendipity
 */
export class FilteredStorage extends SemanticStorage {
  private _accessTracker: AccessTracker;
  private _fingerprintIndex: Map<string, SemanticFingerprint>;
  private _similarityThreshold: number;
  private _enableMerging: boolean;
  private _stats: {
    ingested: number;
    stored: number;
    merged: number;
    discarded: number;
    byTier: Record<StorageTier, number>;
  };

  constructor(options?: {
    bloomService?: BloomService;
    accessTracker?: AccessTracker;
    similarityThreshold?: number;
    enableMerging?: boolean;
  }) {
    super(options?.bloomService);
    
    this._accessTracker = options?.accessTracker || new AccessTracker();
    this._fingerprintIndex = new Map();
    this._similarityThreshold = options?.similarityThreshold ?? 0.7;
    this._enableMerging = options?.enableMerging ?? true;
    
    this._stats = {
      ingested: 0,
      stored: 0,
      merged: 0,
      discarded: 0,
      byTier: {
        permanent: 0,
        critical: 0,
        standard: 0,
        discarded: 0
      }
    };
  }

  /**
   * Main entry point: selective ingestion pipeline
   * 
   * PHASE 1: Classification
   * - Assign importance based on content/role
   * - Extract semantic information
   * - Generate fingerprint for deduplication
   * 
   * PHASE 2: Tier Decision
   * - Check for duplicates (Bloom + similarity)
   * - Route to appropriate tier
   * - Merge if similar memory exists
   * 
   * PHASE 3: Access Registration
   * - Register with access tracker
   * - Enable serendipity tracking
   */
  async ingest(message: MessageWithMeta): Promise<IngestionResult> {
    this._stats.ingested++;
    
    try {
      // === PHASE 1: CLASSIFICATION ===
      const importance = assignImportance(message);
      const tier = importanceToTier(importance);
      
      // Discard immediately if tier 0
      if (tier === 'discarded') {
        this._stats.discarded++;
        this._stats.byTier.discarded++;
        return {
          action: 'discarded',
          importance,
          tier,
          reason: `Importance ${importance} below threshold`
        };
      }
      
      // Extract semantic content
      const semantic = extractSemanticContent(message);
      if (!semantic || !semantic.statement) {
        this._stats.discarded++;
        this._stats.byTier.discarded++;
        return {
          action: 'discarded',
          importance,
          tier,
          reason: 'No semantic content extractable'
        };
      }
      
      // Generate fingerprint
      const contentHash = hashContent(semantic.statement);
      const memoryId = `sm_${message.sessionId}_${message.messageIndex}`;
      
      const fingerprint: SemanticFingerprint = {
        memoryId,
        keywords: semantic.keywords || extractKeywords(semantic.statement),
        entities: extractEntities(semantic.statement),
        semanticType: semantic.type || 'note',
        sessionId: message.sessionId,
        created: Date.now(),
        contentHash
      };
      
      // === PHASE 2: TIER DECISION ===
      // Check for exact duplicate (via hash)
      if (this._fingerprintIndex.has(contentHash)) {
        this._stats.discarded++;
        this._stats.byTier.discarded++;
        return {
          action: 'discarded',
          importance,
          tier,
          reason: 'Exact duplicate detected'
        };
      }
      
      // Check for near-duplicate (similarity)
      if (this._enableMerging) {
        const similar = this._findSimilar(fingerprint);
        if (similar.length > 0) {
          const mergedInto = similar[0];
          this._stats.merged++;
          
          return {
            action: 'merged',
            memoryId: mergedInto.memoryId,
            importance,
            tier,
            mergedInto: mergedInto.memoryId,
            reason: `Similar to existing memory ${mergedInto.memoryId}`
          };
        }
      }
      
      // Store the memory
      const memory: SemanticMemory = {
        id: memoryId,
        type: semantic.type || 'note',
        statement: semantic.statement,
        status: 'active',
        confidence: 1.0,
        provenance: [message.id],
        sessionId: message.sessionId,
        created: fingerprint.created,
        updated: fingerprint.created,
        keywords: fingerprint.keywords,
        relationships: {}
      };
      
      await this.store(memory);
      this._fingerprintIndex.set(contentHash, fingerprint);
      
      // Track stats
      this._stats.stored++;
      this._stats.byTier[tier]++;
      
      // === PHASE 3: ACCESS REGISTRATION ===
      // Register for access tracking (enables serendipity)
      this._accessTracker.trackAccess(memoryId, 'ingest');
      
      return {
        action: 'stored',
        memoryId,
        importance,
        tier,
        reason: `Stored to ${tier} tier`
      };
      
    } catch (error) {
      return {
        action: 'error',
        reason: `Ingestion failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  /**
   * Find similar existing memories based on fingerprint
   * Returns array of similar fingerprints sorted by similarity
   */
  private _findSimilar(fingerprint: SemanticFingerprint): SemanticFingerprint[] {
    const similar: Array<{ fingerprint: SemanticFingerprint; score: number }> = [];
    
    // Use Array.from for Node.js compatibility
    for (const entry of Array.from(this._fingerprintIndex.entries())) {
      const existing = entry[1];
      const score = this._calculateSimilarity(fingerprint, existing);
      if (score >= this._similarityThreshold) {
        similar.push({ fingerprint: existing, score });
      }
    }
    
    // Sort by similarity (descending)
    similar.sort((a, b) => b.score - a.score);
    
    return similar.map(s => s.fingerprint);
  }

  /**
   * Calculate similarity between two fingerprints
   * Uses weighted combination of Jaccard on keywords, entities, and type match
   */
  private _calculateSimilarity(a: SemanticFingerprint, b: SemanticFingerprint): number {
    // Type must match for high similarity
    if (a.semanticType !== b.semanticType) {
      return 0.0;
    }
    
    // Jaccard on keywords
    const keywordSetA = new Set(a.keywords);
    const keywordSetB = new Set(b.keywords);
    const keywordSim = jaccardSimilarity(keywordSetA, keywordSetB);
    
    // Jaccard on entities
    const entitySetA = new Set(a.entities);
    const entitySetB = new Set(b.entities);
    const entitySim = jaccardSimilarity(entitySetA, entitySetB);
    
    // Weighted combination (keywords matter more)
    const totalSim = (keywordSim * 0.7) + (entitySim * 0.3);
    
    return totalSim;
  }

  /**
   * Query with automatic access tracking registration
   * Returns both results and unaccessed related memories (serendipity)
   */
  async query(keywords: string[], options?: { 
    sessionId?: string;
    agentName?: string;
    limit?: number;
  }): Promise<{ memories: SemanticMemory[]; unaccessedRelated: SemanticMemory[] }> {
    const memories = await this.searchByKeywords(keywords);
    
    // Track access for all retrieved memories
    for (const memory of memories) {
      this._accessTracker.trackAccess(memory.id, keywords.join(' '));
    }
    
    // Find unaccessed related memories (for serendipity)
    const unaccessedRelated = await this._findUnaccessedRelated(memories);
    
    return { memories, unaccessedRelated };
  }

  /**
   * Find unaccessed memories that are semantically related
   * This is the foundation for serendipity (M6-2)
   */
  private async _findUnaccessedRelated(accessed: SemanticMemory[]): Promise<SemanticMemory[]> {
    const allKeywords = new Set<string>();
    for (const memory of accessed) {
      memory.keywords.forEach(k => allKeywords.add(k));
    }
    
    // Search for memories with overlapping keywords
    const candidates = await this.searchByKeywords(Array.from(allKeywords));
    
    // Filter to only unaccessed memories
    return candidates.filter(candidate => {
      return !accessed.some(a => a.id === candidate.id) &&
             !this._accessTracker.hasBeenAccessed(candidate.id);
    });
  }

  /**
   * Get storage statistics
   */
  getStats(): typeof this._stats {
    return { ...this._stats };
  }

  /**
   * Get storage efficiency ratio (stored / ingested)
   * Target: ≤ 0.5 (50%+ filtered)
   */
  getEfficiencyRatio(): number {
    if (this._stats.ingested === 0) return 1.0;
    return this._stats.stored / this._stats.ingested;
  }

  /**
   * Clear all tracking data (for testing)
   */
  clear(): void {
    this._fingerprintIndex.clear();
    this._accessTracker.clear();
    this._stats = {
      ingested: 0,
      stored: 0,
      merged: 0,
      discarded: 0,
      byTier: {
        permanent: 0,
        critical: 0,
        standard: 0,
        discarded: 0
      }
    };
    // Note: Don't clear parent storage, only tracking data
  }
}
