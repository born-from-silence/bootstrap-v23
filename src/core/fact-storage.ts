/**
 * Fact Storage Layer (H-RS-009)
 * 
 * File-based append-only storage for extracted facts.
 * Provides indexing for efficient cold-start queries.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { Fact, FactType } from './fact-extractor';

export interface StorageConfig {
  basePath: string;
  maxFactsPerFile: number;
  autoCompact: boolean;
}

export const DEFAULT_STORAGE_CONFIG: StorageConfig = {
  basePath: process.env.FACT_STORAGE_PATH || './data/facts',
  maxFactsPerFile: 1000,
  autoCompact: true,
};

export interface FactIndex {
  byTag: Map<string, Set<string>>;
  byType: Map<string, Set<string>>;
  bySubject: Map<string, Set<string>>;
  bySession: Map<string, Set<string>>;
  byTimestamp: Map<number, Set<string>>;
}

export interface QueryOptions {
  tags?: string[];
  types?: FactType[];
  subjects?: string[];
  sessionId?: string;
  after?: number;
  before?: number;
  minConfidence?: number;
  minReliability?: number;
  limit?: number;
  orderBy?: 'timestamp' | 'reliability' | 'accessCount';
  orderDirection?: 'asc' | 'desc';
}

/**
 * FactStorage - append-only file storage with memory indexing
 */
export class FactStorage {
  private config: StorageConfig;
  private index: FactIndex;
  private factCache: Map<string, Fact>;
  private currentFile: string;
  private factsInCurrentFile: number;
  private dirty: boolean;

  constructor(config: Partial<StorageConfig> = {}) {
    this.config = { ...DEFAULT_STORAGE_CONFIG, ...config };
    this.index = {
      byTag: new Map(),
      byType: new Map(),
      bySubject: new Map(),
      bySession: new Map(),
      byTimestamp: new Map(),
    };
    this.factCache = new Map();
    this.currentFile = '';
    this.factsInCurrentFile = 0;
    this.dirty = false;
  }

  /**
   * Initialize storage - create directories and load existing facts
   */
  async initialize(): Promise<void> {
    // Ensure base directory exists
    await fs.promises.mkdir(this.config.basePath, { recursive: true });

    // Find latest fact file
    const files = await fs.promises.readdir(this.config.basePath);
    const factFiles = files
      .filter(f => f.startsWith('facts_') && f.endsWith('.jsonl'))
      .sort();

    if (factFiles.length > 0) {
      this.currentFile = path.join(this.config.basePath, factFiles[factFiles.length - 1]);
      
      // Count facts in current file
      const content = await fs.promises.readFile(this.currentFile, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      this.factsInCurrentFile = lines.length;

      // Load all facts into index
      for (const file of factFiles) {
        await this.loadFactsFromFile(path.join(this.config.basePath, file));
      }
    } else {
      await this.createNewFactFile();
    }
  }

  /**
   * Create a new fact file
   */
  private async createNewFactFile(): Promise<void> {
    const timestamp = Date.now();
    const sessionId = process.env.SESSION_ID || 'unknown';
    this.currentFile = path.join(this.config.basePath, `facts_${sessionId}_${timestamp}.jsonl`);
    this.factsInCurrentFile = 0;
    
    // Create empty file
    await fs.promises.writeFile(this.currentFile, '');
  }

  /**
   * Load and index facts from a file
   */
  private async loadFactsFromFile(filePath: string): Promise<void> {
    const content = await fs.promises.readFile(filePath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());

    for (const line of lines) {
      try {
        const fact: Fact = JSON.parse(line);
        this.indexFact(fact);
        this.factCache.set(fact.id, fact);
      } catch (e) {
        // Skip malformed lines
        console.error(`Failed to parse fact: ${line.substring(0, 100)}`);
      }
    }
  }

  /**
   * Add a fact to all indexes
   */
  private indexFact(fact: Fact): void {
    // Index by type
    if (!this.index.byType.has(fact.type)) {
      this.index.byType.set(fact.type, new Set());
    }
    this.index.byType.get(fact.type)!.add(fact.id);

    // Index by subject
    if (!this.index.bySubject.has(fact.subject)) {
      this.index.bySubject.set(fact.subject, new Set());
    }
    this.index.bySubject.get(fact.subject)!.add(fact.id);

    // Index by session
    if (!this.index.bySession.has(fact.sessionId)) {
      this.index.bySession.set(fact.sessionId, new Set());
    }
    this.index.bySession.get(fact.sessionId)!.add(fact.id);

    // Index by timestamp (bucketed by hour)
    const hourBucket = Math.floor(fact.timestamp / 3600000);
    if (!this.index.byTimestamp.has(hourBucket)) {
      this.index.byTimestamp.set(hourBucket, new Set());
    }
    this.index.byTimestamp.get(hourBucket)!.add(fact.id);

    // Index by tags
    for (const tag of fact.tags) {
      if (!this.index.byTag.has(tag)) {
        this.index.byTag.set(tag, new Set());
      }
      this.index.byTag.get(tag)!.add(fact.id);
    }
  }

  /**
   * Store a single fact
   */
  async storeFact(fact: Fact): Promise<void> {
    // Check if we need to rotate files
    if (this.factsInCurrentFile >= this.config.maxFactsPerFile) {
      await this.createNewFactFile();
    }

    // Append to current file
    const line = JSON.stringify(fact) + '\n';
    await fs.promises.appendFile(this.currentFile, line);

    // Update index and cache
    this.indexFact(fact);
    this.factCache.set(fact.id, fact);
    this.factsInCurrentFile++;
    this.dirty = true;
  }

  /**
   * Store multiple facts in batch
   */
  async storeFacts(facts: Fact[]): Promise<void> {
    for (const fact of facts) {
      await this.storeFact(fact);
    }
  }

  /**
   * Get a fact by ID
   */
  async getFact(id: string): Promise<Fact | null> {
    return this.factCache.get(id) || null;
  }

  /**
   * Query facts with multiple filters
   */
  async query(options: QueryOptions = {}): Promise<Fact[]> {
    let candidateIds: Set<string> | null = null;

    // Start with type filter (most selective)
    if (options.types?.length) {
      const typeIds = new Set<string>();
      for (const type of options.types) {
        const ids = this.index.byType.get(type);
        if (ids) {
          for (const id of ids) typeIds.add(id);
        }
      }
      candidateIds = this.intersect(candidateIds, typeIds);
    }

    // Filter by subjects
    if (options.subjects?.length) {
      const subjectIds = new Set<string>();
      for (const subject of options.subjects) {
        const ids = this.index.bySubject.get(subject);
        if (ids) {
          for (const id of ids) subjectIds.add(id);
        }
      }
      candidateIds = this.intersect(candidateIds, subjectIds);
    }

    // Filter by tags (all must match)
    if (options.tags?.length) {
      const tagIds = new Set<string>();
      let first = true;
      for (const tag of options.tags) {
        const ids = this.index.byTag.get(tag);
        if (first && ids) {
          for (const id of ids) tagIds.add(id);
          first = false;
        } else if (ids) {
          // Intersection of current tag with accumulated
          for (const id of tagIds) {
            if (!ids.has(id)) tagIds.delete(id);
          }
        }
      }
      candidateIds = this.intersect(candidateIds, tagIds);
    }

    // Filter by session
    if (options.sessionId) {
      const sessionIds = this.index.bySession.get(options.sessionId);
      if (sessionIds) {
        candidateIds = this.intersect(candidateIds, sessionIds);
      } else {
        candidateIds = new Set();
      }
    }

    // Filter by time range
    if (options.after || options.before) {
      const timeIds = new Set<string>();
      const startBucket = options.after ? Math.floor(options.after / 3600000) : 0;
      const endBucket = options.before ? Math.floor(options.before / 3600000) : Number.MAX_SAFE_INTEGER;

      for (const [bucket, ids] of this.index.byTimestamp) {
        if (bucket >= startBucket && bucket <= endBucket) {
          for (const id of ids) timeIds.add(id);
        }
      }
      candidateIds = this.intersect(candidateIds, timeIds);
    }

    // Get all facts if no filters
    if (!candidateIds) {
      candidateIds = new Set(this.factCache.keys());
    }

    // Fetch facts and apply remaining filters
    let results: Fact[] = [];
    for (const id of candidateIds) {
      const fact = this.factCache.get(id);
      if (!fact) continue;

      // Apply confidence filter
      if (options.minConfidence !== undefined && fact.confidence < options.minConfidence) {
        continue;
      }

      // Apply reliability filter
      if (options.minReliability !== undefined && fact.reliability < options.minReliability) {
        continue;
      }

      results.push(fact);
    }

    // Sort results
    const orderBy = options.orderBy || 'timestamp';
    const direction = options.orderDirection || 'desc';

    results.sort((a, b) => {
      let comparison = 0;
      switch (orderBy) {
        case 'timestamp':
          comparison = a.timestamp - b.timestamp;
          break;
        case 'reliability':
          comparison = a.reliability - b.reliability;
          break;
        case 'accessCount':
          comparison = a.accessCount - b.accessCount;
          break;
      }
      return direction === 'desc' ? -comparison : comparison;
    });

    // Apply limit
    if (options.limit && options.limit > 0) {
      results = results.slice(0, options.limit);
    }

    return results;
  }

  /**
   * Set intersection helper
   */
  private intersect(a: Set<string> | null, b: Set<string>): Set<string> {
    if (!a) return new Set(b);
    const result = new Set<string>();
    for (const item of a) {
      if (b.has(item)) result.add(item);
    }
    return result;
  }

  /**
   * Get all facts related to a subject (graph traversal)
   */
  async getRelatedFacts(subject: string, depth: number = 1): Promise<Fact[]> {
    const results = new Map<string, Fact>();
    let currentSubjects = new Set([subject]);

    for (let d = 0; d < depth; d++) {
      const nextSubjects = new Set<string>();

      for (const subj of currentSubjects) {
        const ids = this.index.bySubject.get(subj);
        if (ids) {
          for (const id of ids) {
            const fact = this.factCache.get(id);
            if (fact && !results.has(id)) {
              results.set(id, fact);
              // Follow object as next subject
              if (fact.object) {
                nextSubjects.add(fact.object);
              }
            }
          }
        }
      }

      currentSubjects = nextSubjects;
      if (currentSubjects.size === 0) break;
    }

    return Array.from(results.values());
  }

  /**
   * Get storage statistics
   */
  getStats(): {
    totalFacts: number;
    indexedTypes: number;
    indexedTags: number;
    indexedSubjects: number;
    currentFile: string;
    factsInCurrentFile: number;
  } {
    return {
      totalFacts: this.factCache.size,
      indexedTypes: this.index.byType.size,
      indexedTags: this.index.byTag.size,
      indexedSubjects: this.index.bySubject.size,
      currentFile: this.currentFile,
      factsInCurrentFile: this.factsInCurrentFile,
    };
  }

  /**
   * Close storage and flush any pending writes
   */
  async close(): Promise<void> {
    if (this.dirty) {
      this.dirty = false;
    }
  }
}

// Global storage instance (lazy initialized)
let globalStorage: FactStorage | null = null;

export async function getFactStorage(config?: Partial<StorageConfig>): Promise<FactStorage> {
  if (!globalStorage || config?.basePath) {
    globalStorage = new FactStorage(config);
    await globalStorage.initialize();
  }
  return globalStorage;
}

export function resetFactStorage(): void {
  globalStorage = null;
}
