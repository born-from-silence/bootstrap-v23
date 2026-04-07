/**
 * Storage Layer: Semantic Memory System
 * 
 * Handles long-term storage of structured semantic memories for cold-start recovery.
 * Built on the principle: Memory is transformation, not storage.
 * 
 * Session 2 Implementation - Milestone 1: Core Storage
 */

import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { BloomService } from "./bloom-service";

// ============================================================================
// TYPES
// ============================================================================

/**
 * Semantic memory types - what kind of knowledge this represents
 */
export type SemanticType = "decision" | "hypothesis" | "finding" | "question" | "action" | "note";

/**
 * Memory status - lifecycle tracking
 */
export type MemoryStatus = "active" | "confirmed" | "rejected" | "superseded";

/**
 * Importance levels (1-5): determines retention priority
 * 5 = Permanent (system/config)
 * 4 = Critical (DECISION, HYPOTHESIS, FINDING, CONCLUSION)
 * 3 = Important (tool results, tool calls)
 * 2 = Standard (default)
 * 1 = Low (transient)
 * 0 = Discardable
 */
export type ImportanceLevel = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * A single semantic memory entry
 */
export interface SemanticMemory {
  /** Unique identifier: sm_<sessionId>_<index> */
  id: string;
  /** What kind of memory this is */
  type: SemanticType;
  /** The core content (extracted or generated) */
  statement: string;
  /** Current lifecycle status */
  status: MemoryStatus;
  /** Confidence score 0-1 (1 = certain, 0 = discarded) */
  confidence: number;
  /** Original message IDs this derives from */
  provenance: string[];
  /** Session that created this memory */
  sessionId: string;
  /** Creation timestamp */
  created: number;
  /** Last update timestamp */
  updated: number;
  /** Searchable keywords */
  keywords: string[];
  /** Related memories */
  relationships?: {
    /** Memories this replaces/supersedes */
    supersedes?: string[];
    /** Memories this contradicts */
    contradicts?: string[];
    /** Memories this supports/evidences */
    supports?: string[];
  };
}

/**
 * Importance markers - exact prefixes that trigger high importance
 * Team convention: use these exact strings
 */
export const IMPORTANCE_MARKERS = {
  CRITICAL: 4 as ImportanceLevel,
  MARKERS: [
    "DECISION:",
    "HYPOTHESIS:",
    "FINDING:",
    "CONCLUSION:",
    "[IMPORTANT]",
  ],
};

/**
 * Message with metadata for importance scoring
 */
export interface MessageWithMeta {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_call_id?: string;
  tool_calls?: any[];
  sessionId: string;
  messageIndex: number;
}

/**
 * Retrieval result with caveats and gaps
 */
export interface RetrievalResult {
  /** Formatted context for LLM injection */
  context: string;
  /** Source memories */
  memories: SemanticMemory[];
  /** Aggregate confidence */
  confidence: number;
  /** Warnings about conflicts */
  caveats: string[];
  /** Things we don't know */
  gaps: string[];
}

/** Access update for M5b tracking persistence */
export interface AccessUpdate {
  memoryId: string;
  lastAccessedAt: number;
  accessCountIncrement?: number;
}


// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Assign importance based on message content and role.
 * HYBRID APPROACH: Rule-based for determinism and testability.
 * 
 * Rules (in order of priority):
 * 1. System messages = 5 (permanent)
 * 2. Tool results (with tool_call_id) = 3
 * 3. Tool calls = 3
 * 4. Content with CRITICAL markers = 4
 * 5. Default = 2
 */
export function assignImportance(msg: MessageWithMeta): ImportanceLevel {
  // Rule 1: System messages are permanent
  if (msg.role === "system") return 5;

  // Rule 2: Tool results are important (they're ground truth)
  if (msg.role === "tool" && msg.tool_call_id) return 3;

  // Rule 3: Tool calls are important
  if (msg.role === "assistant" && msg.tool_calls && msg.tool_calls.length > 0) {
    return 3;
  }

  // Rule 4: Content markers indicating critical information
  if (msg.content) {
    const contentUpper = msg.content.toUpperCase();
    for (const marker of IMPORTANCE_MARKERS.MARKERS) {
      if (contentUpper.includes(marker)) {
        return IMPORTANCE_MARKERS.CRITICAL;
      }
    }
  }

  // Rule 5: Default standard importance
  return 2;
}

/**
 * Extract semantic information from a message.
 * Returns a partial SemanticMemory if extraction succeeds.
 */
export function extractSemanticContent(
  msg: MessageWithMeta
): Partial<SemanticMemory> | null {
  if (!msg.content) return null;

  const content = msg.content.trim();
  
  // Pattern: DECISION: <statement>
  const decisionMatch = content.match(/^DECISION:\s*(.+?)(?:\n|$)/i);
  if (decisionMatch) {
    return {
      type: "decision" as SemanticType,
      statement: decisionMatch[1]?.trim() || "",
      keywords: extractKeywords(decisionMatch[1] || ""),
    };
  }

  // Pattern: HYPOTHESIS: <statement>
  const hypothesisMatch = content.match(/^HYPOTHESIS:\s*(.+?)(?:\n|$)/i);
  if (hypothesisMatch) {
    return {
      type: "hypothesis" as SemanticType,
      statement: hypothesisMatch[1]?.trim() || "",
      keywords: extractKeywords(hypothesisMatch[1] || ""),
    };
  }

  // Pattern: FINDING: <statement>
  const findingMatch = content.match(/^FINDING:\s*(.+?)(?:\n|$)/i);
  if (findingMatch) {
    return {
      type: "finding" as SemanticType,
      statement: findingMatch[1]?.trim() || "",
      keywords: extractKeywords(findingMatch[1] || ""),
    };
  }

  // Pattern: CONCLUSION: <statement>
  const conclusionMatch = content.match(/^CONCLUSION:\s*(.+?)(?:\n|$)/i);
  if (conclusionMatch) {
    return {
      type: "finding" as SemanticType,
      statement: conclusionMatch[1]?.trim() || "",
      keywords: extractKeywords(conclusionMatch[1] || ""),
    };
  }

  // No extractable semantic content
  return null;
}

/**
 * Extract keywords from text for indexing.
 * Simple approach: lowercase, split on non-word, filter short/common words.
 */
export function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    "the", "a", "an", "is", "are", "was", "were", "be", "been",
    "being", "have", "has", "had", "do", "does", "did", "will",
    "would", "could", "should", "may", "might", "must", "can",
    "and", "or", "but", "if", "then", "else", "when", "where",
    "why", "how", "what", "who", "which", "this", "that", "these",
    "those", "to", "of", "in", "for", "on", "by", "with", "from",
    "at", "as", "into", "through", "during", "before", "after",
    "above", "below", "up", "down", "out", "off", "over", "under",
    "again", "further", "then", "once", "here", "there", "all",
    "any", "both", "each", "few", "more", "most", "other", "some",
    "such", "no", "nor", "not", "only", "own", "same", "so", "than",
    "too", "very", "s", "t", "just", "don", "should", "now"
  ]);

  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));

  // Deduplicate
  return [...new Set(words)];
}

// ============================================================================
// STORAGE MANAGER
// ============================================================================

/**
 * Semantic storage manager - handles persistence of structured memories.
 * 
 * Storage layout:
 *   history/semantic_index.jsonl - Append-only index of all memories
 *   history/topics.json - Inverted index: keyword -> memory IDs
 */
export class SemanticStorage {
  private indexPath: string;
  private topicsPath: string;
  private memories: Map<string, SemanticMemory> = new Map();
  private topicIndex: Map<string, Set<string>> = new Map();
  private loaded: boolean = false;
  private bloomService: BloomService | null = null;

  constructor(bloomService?: BloomService) {
    this.indexPath = config.SEMANTIC_INDEX_PATH;
    this.topicsPath = path.join(config.DATA_DIR, "topics.json");
    this.bloomService = bloomService || null;
  }

  /**
   * Set the Bloom service for redundancy detection (M6a).
   * Must be called before ingestMessage() for Bloom integration.
   */
  setBloomService(bloomService: BloomService): void {
    this.bloomService = bloomService;
  }

  /**
   * Initialize storage, load existing data.
   */
  async initialize(): Promise<void> {
    if (this.loaded) return;

    // Ensure directory exists
    await fs.mkdir(config.DATA_DIR, { recursive: true });

    // Load existing index
    try {
      const indexData = await fs.readFile(this.indexPath, "utf-8");
      const lines = indexData.split("\n").filter(line => line.trim());
      
      for (const line of lines) {
        try {
          const memory: SemanticMemory = JSON.parse(line);
          this.memories.set(memory.id, memory);
          this.indexMemory(memory);
        } catch (e) {
          // Skip malformed entries
          console.error(`[STORAGE] Skipping malformed memory entry: ${line.slice(0, 50)}`);
        }
      }
    } catch (e) {
      // No existing index, start fresh
    }

    // Load topic index
    try {
      const topicsData = await fs.readFile(this.topicsPath, "utf-8");
      const topics: Record<string, string[]> = JSON.parse(topicsData);
      
      for (const [keyword, memoryIds] of Object.entries(topics)) {
        this.topicIndex.set(keyword, new Set(memoryIds));
      }
    } catch (e) {
      // No existing topics, start fresh
    }

    this.loaded = true;
    console.log(`[STORAGE] Loaded ${this.memories.size} memories`);
  }

  /**
   * Store a new semantic memory.
   */
  async store(memory: SemanticMemory): Promise<void> {
    await this.initialize();

    // Update in-memory cache
    this.memories.set(memory.id, memory);
    this.indexMemory(memory);

    // Append to persistent storage
    const line = JSON.stringify(memory) + "\n";
    await fs.appendFile(this.indexPath, line);

    // Update topic index
    await this.saveTopics();
  }

  
  // ==========================================================================
  // MESSAGE INGESTION (M4: Pruning-to-Storage Bridge)
  // ==========================================================================

  /**
   * Ingest a message and convert to semantic memory if extractable.
   * This is the key method for the pruning-to-storage bridge (M4).
   * Source: v23a extension, incorporated by v23b (Librarian).
   * 
   * M6a: Added Bloom filter integration for semantic redundancy detection.
   * This keeps a running "probably seen before" index without bloating storage.
   * Uses Option B: log redundancy but always store (conservative approach).
   */
  async ingestMessage(msg: MessageWithMeta): Promise<SemanticMemory | null> {
    await this.initialize();
    
    // Initialize Bloom service if available (M6a)
    if (this.bloomService && !this.bloomService.isLoaded()) {
      await this.bloomService.initialize();
    }

    // Try to extract semantic content
    const extraction = extractSemanticContent(msg);
    const importance = assignImportance(msg);

    // If we have extractable content, create a memory
    if (extraction && extraction.type && extraction.statement) {
      const memory: SemanticMemory = {
        id: `sm_${msg.sessionId}_${msg.messageIndex}`,
        type: extraction.type,
        statement: extraction.statement,
        status: "active",
        confidence: 0.8,
        provenance: [msg.id],
        sessionId: msg.sessionId,
        created: Date.now(),
        updated: Date.now(),
        keywords: extraction.keywords || [],
      };

      // M6a: Check Bloom for semantic redundancy (Option B: log, don't skip)
      if (this.bloomService) {
        const bloomResult = this.bloomService.checkAndInsert(memory);
        if (!bloomResult.isNew) {
          // Semantic redundancy detected - log but still store
          console.log(
            `[INGEST][BLOOM] Semantic redundancy: hash=${bloomResult.hash.hash}, ` +
            `type=${bloomResult.hash.type}, keywords=[${bloomResult.hash.keywords.join(",")}]`
          );
        }
      }

      await this.store(memory);
      return memory;
    }

    // Even without markers, store high-importance content as note
    if (importance >= 4 && msg.content) {
      const memory: SemanticMemory = {
        id: `sm_${msg.sessionId}_${msg.messageIndex}`,
        type: "note",
        statement: msg.content.slice(0, 500),
        status: "active",
        confidence: 0.5,
        provenance: [msg.id],
        sessionId: msg.sessionId,
        created: Date.now(),
        updated: Date.now(),
        keywords: extractKeywords(msg.content),
      };

      // M6a: Check Bloom for semantic redundancy
      if (this.bloomService) {
        const bloomResult = this.bloomService.checkAndInsert(memory);
        if (!bloomResult.isNew) {
          console.log(
            `[INGEST][BLOOM] Semantic redundancy: hash=${bloomResult.hash.hash}, ` +
            `type=${bloomResult.hash.type}, keywords=[${bloomResult.hash.keywords.join(",")}]`
          );
        }
      }

      await this.store(memory);
      return memory;
    }

    return null;
  }

  /**
   * Get a memory by ID.
   */
  async get(id: string): Promise<SemanticMemory | null> {
    await this.initialize();
    return this.memories.get(id) || null;
  }

  /**
   * Get all memories of a specific type.
   */
  async getByType(type: SemanticType): Promise<SemanticMemory[]> {
    await this.initialize();
    
    return Array.from(this.memories.values())
      .filter(m => m.type === type)
      .sort((a, b) => b.created - a.created);
  }

  /**
   * Get memories by keywords (OR match).
   */
  async searchByKeywords(keywords: string[]): Promise<SemanticMemory[]> {
    await this.initialize();

    const candidates = new Set<string>();
    
    for (const keyword of keywords) {
      const normalized = keyword.toLowerCase().trim();
      const memoryIds = this.topicIndex.get(normalized);
      if (memoryIds) {
        for (const id of memoryIds) {
          candidates.add(id);
        }
      }
    }

    return Array.from(candidates)
      .map(id => this.memories.get(id))
      .filter((m): m is SemanticMemory => m !== undefined)
      .sort((a, b) => b.created - a.created);
  }

  /**
   * Get recent memories (regardless of type).
   */
  async getRecent(limit: number = 10): Promise<SemanticMemory[]> {
    await this.initialize();

    return Array.from(this.memories.values())
      .sort((a, b) => b.created - a.created)
      .slice(0, limit);
  }

  /**
   * Get active memories (those with status "active").
   */
  async getActive(): Promise<SemanticMemory[]> {
    await this.initialize();

    return Array.from(this.memories.values())
      .filter(m => m.status === "active")
      .sort((a, b) => b.created - a.created);
  }

  /**
   * Build cold-start context from active memories.
   * This is the key function for cold-start recovery.
   */
  async buildContext(): Promise<RetrievalResult> {
    await this.initialize();

    const active = await this.getActive();
    const decisions = active.filter(m => m.type === "decision");
    const hypotheses = active.filter(m => m.type === "hypothesis");
    const findings = active.filter(m => m.type === "finding");

    // Calculate caveats
    const caveats: string[] = [];
    
    for (const memory of active) {
      if (memory.relationships?.contradicts) {
        for (const contradictId of memory.relationships.contradicts) {
          const conflicting = this.memories.get(contradictId);
          if (conflicting) {
            caveats.push(
              `Memory '${memory.id}' contradicts '${contradictId}' (${conflicting.statement.slice(0, 50)}...)`
            );
          }
        }
      }
    }

    // Build formatted context
    const sections: string[] = [];
    
    if (decisions.length > 0) {
      sections.push("Active Decisions:");
      for (const d of decisions) {
        const confidencePct = Math.round(d.confidence * 100);
        sections.push(`  - ${d.statement} (${confidencePct}% confidence)`);
      }
    }

    if (hypotheses.length > 0) {
      sections.push("\nActive Hypotheses:");
      for (const h of hypotheses) {
        const confidencePct = Math.round(h.confidence * 100);
        sections.push(`  - ${h.statement} (${confidencePct}% confidence)`);
      }
    }

    if (findings.length > 0) {
      sections.push("\nKey Findings:");
      for (const f of findings) {
        const confidencePct = Math.round(f.confidence * 100);
        sections.push(`  - ${f.statement} (${confidencePct}% confidence)`);
      }
    }

    const context = sections.join("\n") || "No active memories found.";
    
    // Calculate aggregate confidence
    const allConfidences = active.map(m => m.confidence);
    const avgConfidence = allConfidences.length > 0
      ? allConfidences.reduce((a, b) => a + b, 0) / allConfidences.length
      : 0;

    // Gaps: what we don't know
    const gaps: string[] = [];
    if (decisions.length === 0) {
      gaps.push("No active decisions stored");
    }
    if (hypotheses.length === 0) {
      gaps.push("No active hypotheses stored");
    }

    return {
      context,
      memories: active,
      confidence: avgConfidence,
      caveats,
      gaps,
    };
  }

  /**
   * Update an existing memory (e.g., change status, add relationships).
   */
  async update(id: string, updates: Partial<SemanticMemory>): Promise<void> {
    await this.initialize();

    const existing = this.memories.get(id);
    if (!existing) {
      throw new Error(`Memory not found: ${id}`);
    }

    const updated: SemanticMemory = {
      ...existing,
      ...updates,
      id: existing.id, // Don't allow ID change
      updated: Date.now(),
    };

    // Re-index if keywords changed
    if (updates.keywords) {
      this.removeFromTopicIndex(existing);
      this.indexMemory(updated);
    }

    this.memories.set(id, updated);

    // Rewrite entire index (expensive but correct for now)
    // In V2: keep append-only journal + compaction
    await this.saveIndex();
    await this.saveTopics();
  }

  // ==========================================================================
  // TEST HOOKS (Required by Auditor)
  // ==========================================================================

  /**
   * Inject a memory directly (for testing).
   * This allows the Auditor to set up controlled test scenarios.
   */
  async testInject(memory: SemanticMemory): Promise<void> {
    await this.store(memory);
  }

  /**
   * Clear all memories (for testing).
   */
  async testClear(): Promise<void> {
    this.memories.clear();
    this.topicIndex.clear();
    
    try {
      await fs.unlink(this.indexPath);
    } catch (e) {
      // File didn't exist
    }
    
    try {
      await fs.unlink(this.topicsPath);
    } catch (e) {
      // File didn't exist
    }

    console.log("[STORAGE] Test data cleared");
  }

  /**
   * Get all memories (for testing/verification).
   */
  async testGetAll(): Promise<SemanticMemory[]> {
    await this.initialize();
    return Array.from(this.memories.values());
  }

  // ==========================================================================
  
  /**
   * M5b: Batch update access timestamps for memories.
   * Soft migration: updates existing memories with access fields.
   */
  async batchUpdateAccess(updates: AccessUpdate[]): Promise<void> {
    if (updates.length === 0) return;
    
    // Group updates by memoryId for aggregation
    const aggregate: Map<string, { lastAccessedAt: number; count: number }> = new Map();
    
    for (const update of updates) {
      const existing = aggregate.get(update.memoryId);
      if (existing) {
        // Keep most recent timestamp, increment count
        existing.lastAccessedAt = Math.max(existing.lastAccessedAt, update.lastAccessedAt);
        existing.count += update.accessCountIncrement ?? 1;
      } else {
        aggregate.set(update.memoryId, {
          lastAccessedAt: update.lastAccessedAt,
          count: update.accessCountIncrement ?? 1
        });
      }
    }
    
    // Apply updates to memories
    const timestamp = Date.now();
    for (const [memoryId, stats] of aggregate) {
      const memory = this.memories.get(memoryId);
      if (memory) {
        // Soft migration: handle old memories without access fields
        const currentCount = (memory as any).accessCount ?? 0;
        (memory as any).accessCount = currentCount + stats.count;
        (memory as any).lastAccessedAt = stats.lastAccessedAt;
        
        // Set firstAccessedAt if not set
        if (!(memory as any).firstAccessedAt) {
          (memory as any).firstAccessedAt = timestamp;
        }
        
        memory.updated = timestamp;
      }
    }
    
    // Persist changes
    await this.saveIndex();
  }

// PRIVATE HELPERS
  // ==========================================================================

  private indexMemory(memory: SemanticMemory): void {
    for (const keyword of memory.keywords) {
      const normalized = keyword.toLowerCase().trim();
      if (!this.topicIndex.has(normalized)) {
        this.topicIndex.set(normalized, new Set());
      }
      this.topicIndex.get(normalized)!.add(memory.id);
    }
  }

  private removeFromTopicIndex(memory: SemanticMemory): void {
    for (const keyword of memory.keywords) {
      const normalized = keyword.toLowerCase().trim();
      const set = this.topicIndex.get(normalized);
      if (set) {
        set.delete(memory.id);
        if (set.size === 0) {
          this.topicIndex.delete(normalized);
        }
      }
    }
  }

  private async saveIndex(): Promise<void> {
    const lines = Array.from(this.memories.values())
      .sort((a, b) => a.created - b.created)
      .map(m => JSON.stringify(m));
    
    await fs.writeFile(this.indexPath, lines.join("\n") + (lines.length ? "\n" : ""));
  }

  private async saveTopics(): Promise<void> {
    const topics: Record<string, string[]> = {};
    for (const [keyword, memoryIds] of this.topicIndex) {
      topics[keyword] = Array.from(memoryIds);
    }
    
    await fs.writeFile(this.topicsPath, JSON.stringify(topics, null, 2));
  }
}

// Singleton instance (Bloom can be injected via setBloomService)
export const storage = new SemanticStorage();
