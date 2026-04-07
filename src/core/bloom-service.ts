/**
 * M6: Bloom Filter Service - Integration Layer
 *
 * Provides semantic redundancy detection for storage operations.
 * "Probably seen before?" → Skip redundant queries
 * "Definitely new?" → Full cold-start search
 *
 * Located between: Context pruning / Retrieval queries
 *                  ↓
 *              Bloom service
 *                  ↓
 *              Cold-start storage
 */

import { SemanticBloomFilter, createLongTermBloomFilter, createSessionBloomFilter } from "./bloom_filter";
import type { SemanticMemory, SemanticType } from "./storage";
import * as fs from "fs/promises";
import * as path from "path";
import { config } from "../utils/config";

/**
 * Semantic hash for Bloom filter
 * Format: "type:sessionId:sorted_normalized_keywords"
 *
 * Example: "decision:1775499:cold-start,storage,verified"
 */
export interface SemanticHash {
  type: SemanticType;
  sessionId: string;
  keywords: string[];
  hash: string; // Combined hash string
}

/**
 * Bloom service configuration
 */
export interface BloomServiceConfig {
  /** Path to persist bloom filter */
  persistPath: string;
  /** Expected number of items */
  expectedItems: number;
  /** False positive rate */
  falsePositiveRate: number;
  /** Whether to skip insert on likely duplicate (default: false) */
  skipOnDuplicate: boolean;
}

const DEFAULT_CONFIG: BloomServiceConfig = {
  persistPath: path.join(config.DATA_DIR, "bloom_filter.json"),
  expectedItems: 10000,
  falsePositiveRate: 0.01,
  skipOnDuplicate: false, // Conservative: Bloom can false-positive
};

/**
 * Bloom Service: Semantic-level "have we seen this?"
 *
 * Key insight: 15KB Bloom filter can efficiently track 10K concepts
 * with 1% false positive rate. This saves expensive cold-start queries
 * for content we definitely haven't seen before.
 */
export class BloomService {
  private filter: SemanticBloomFilter;
  private config: BloomServiceConfig;
  private loaded: boolean = false;
  private pendingSaves: number = 0;

  constructor(config: Partial<BloomServiceConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    // Create filter with correct config from the start
    this.filter = new SemanticBloomFilter(
      this.config.expectedItems,
      this.config.falsePositiveRate
    );
  }

  /**
   * Initialize - load persisted Bloom filter if exists
   */
  async initialize(): Promise<void> {
    if (this.loaded) return;

    try {
      const data = await fs.readFile(this.config.persistPath, "utf-8");
      this.filter = SemanticBloomFilter.deserialize(data);
      this.loaded = true;
      console.log(`[Bloom] Loaded ${this.filter.getStats().insertions} concepts`);
    } catch (e) {
      // No persisted filter - fresh start (already created in constructor)
      this.loaded = true;
      console.log("[Bloom] Fresh filter initialized");
    }
  }

  /**
   * Create semantic hash from memory
   * Filters keywords: min length 2, lowercase, sorted, unique
   * Limit to top 5 keywords
   */
  createHash(memory: SemanticMemory): SemanticHash {
    // Normalize: lowercase, sorted unique keywords
    // Filter: min length 2 characters
    const normalized = [...memory.keywords]
      .map(k => k.toLowerCase().trim())
      .filter(k => k.length >= 2) // Min 2 chars
      .sort();

    const unique = [...new Set(normalized)].slice(0, 5); // Deduplicate and limit to 5

    return {
      type: memory.type,
      sessionId: memory.sessionId || "unknown",
      keywords: unique,
      hash: `${memory.type}:${unique.join(",")}`,
    };
  }

  /**
   * Check if concept was probably seen before
   * Returns: true = probably seen (query cold-start)
   *          false = definitely not seen (save query)
   */
  mightContain(memory: SemanticMemory): boolean {
    const hash = this.createHash(memory);
    return this.filter.mightContain(hash.hash);
  }

  /**
   * Insert concept into Bloom filter
   * Idempotent: safe to call multiple times
   */
  insert(memory: SemanticMemory): void {
    const hash = this.createHash(memory);
    this.filter.insert(hash.hash);
    this.pendingSaves++;

    // Periodic save (every 10 inserts)
    if (this.pendingSaves >= 10) {
      void this.persist();
      this.pendingSaves = 0;
    }
  }

  /**
   * Check-and-insert: return "isNew" and insert
   */
  checkAndInsert(memory: SemanticMemory): { isNew: boolean; hash: SemanticHash } {
    const hash = this.createHash(memory);
    const mightContain = this.filter.mightContain(hash.hash);

    if (!mightContain) {
      // Definitely new - insert
      this.filter.insert(hash.hash);
      this.pendingSaves++;
    }

    return {
      isNew: !mightContain, // Note: false positive possible
      hash,
    };
  }

  /**
   * Persist Bloom filter to disk
   */
  async persist(): Promise<void> {
    await fs.mkdir(path.dirname(this.config.persistPath), { recursive: true });
    await fs.writeFile(this.config.persistPath, this.filter.serialize());
  }

  /**
   * Get current statistics
   */
  getStats() {
    return {
      ...this.filter.getStats(),
      config: this.config,
    };
  }

  /**
   * Clear all tracked concepts (for testing)
   */
  async clear(): Promise<void> {
    this.filter = new SemanticBloomFilter(
      this.config.expectedItems,
      this.config.falsePositiveRate
    );
    try {
      await fs.unlink(this.config.persistPath);
    } catch {
      // File might not exist
    }
  }

  /**
   * Check if Bloom service has been initialized
   */
  isLoaded(): boolean {
    return this.loaded;
  }
}

// Singleton for runtime use
export const bloomService = new BloomService();

/**
 * Factory: Create service sized for session
 */
export function createSessionBloomService(): BloomService {
  return new BloomService({
    expectedItems: 100,
    falsePositiveRate: 0.005,
    persistPath: path.join(config.DATA_DIR, "bloom_session.json"),
    skipOnDuplicate: false,
  });
}
