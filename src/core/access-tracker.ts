/**
 * M5a: Access Tracker for LRU-Aware Pruning
 * 
 * Tracks memory access events for retrieval-based priority scoring.
 * In-memory only (persistence in M5b via batchUpdateAccess).
 * 
 * Design: /shared/journal/1775387470_v23a_m5_refined.md
 */

import type { SemanticMemory } from "./storage";

/** Single access event */
export interface AccessEvent {
  memoryId: string;
  timestamp: number;
  query?: string;
}

/** In-memory tracking data for a memory */
export interface AccessStats {
  accessCount: number;
  firstAccessedAt?: number;
  lastAccessedAt?: number;
}

/**
 * AccessTracker: In-memory retrieval tracking
 * 
 * Captures access events and calculates priority scores
 * without per-retrieval writes. Batches updates for persistence.
 */
export class AccessTracker {
  private pending: AccessEvent[] = [];
  private stats: Map<string, AccessStats> = new Map();
  
  private flushInterval: number = 5000; // ms
  private maxQueueSize: number = 100;
  private flushTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options?: { 
    flushInterval?: number; 
    maxQueueSize?: number;
  }) {
    if (options?.flushInterval !== undefined) {
      this.flushInterval = options.flushInterval;
    }
    if (options?.maxQueueSize !== undefined) {
      this.maxQueueSize = options.maxQueueSize;
    }
    
    // Start periodic flush for non-test environments
	    this.startFlushTimer();
  }

  /**
   * Track an access event in memory.
   * Increments stats and queues for persistence.
   */
  trackAccess(memoryId: string, query?: string): void {
    const now = Date.now();
    
    // Update in-memory stats immediately
    const current = this.stats.get(memoryId) || {
      accessCount: 0,
      firstAccessedAt: now,
      lastAccessedAt: now,
    };
    
    current.accessCount++;
    current.lastAccessedAt = now;
    if (!current.firstAccessedAt) {
      current.firstAccessedAt = now;
    }
    
    this.stats.set(memoryId, current);
    
    // Queue for persistence
    this.pending.push({
      memoryId,
      timestamp: now,
      query,
    });
    
    // Auto-flush if queue is full
    if (this.pending.length >= this.maxQueueSize) {
      // In test mode, don't auto-flush to avoid async issues
      if (process.env.NODE_ENV !== "test") {
        this.flush().catch(err => {
          console.error("[ACCESS] Flush failed:", err);
        });
      }
    }
  }

  /**
   * Get access stats for a memory (in-memory only).
   */
  getStats(memoryId: string): AccessStats | undefined {
    return this.stats.get(memoryId);
  }

  /**
   * Check if memory has been accessed.
   */
  hasBeenAccessed(memoryId: string): boolean {
    const stats = this.stats.get(memoryId);
    return !!stats && stats.accessCount > 0;
  }

  /**
   * Get all tracked memory IDs.
   */
  getTrackedMemoryIds(): string[] {
    return Array.from(this.stats.keys());
  }

  /**
   * Flush pending events.
   * Returns events for persistence (caller handles storage).
   */
  async flush(): Promise<AccessEvent[]> {
    if (this.pending.length === 0) {
      return [];
    }
    
    const batch = this.pending.splice(0, this.pending.length);
    
    // In M5a: no actual persistence, just return events
    // In M5b: storage.batchUpdateAccess(batch)
    
    return batch;
  }

  /**
   * Calculate priority score for LRU-aware pruning.
   * 
   * Formula (Config B: Importance 50%, Recency 30%, Access 20%):
   * priority = (importance_norm * 0.5) + 
   *            (recency_norm * 0.3) + 
   *            (access_norm * 0.2)
   * 
   * Where:
   * - importance_norm = importance / 5
   * - recency_norm = 1 / (1 + hours_since_created)^0.5
   * - access_norm = min(access_count / 10, 1.0)
   */
  calculatePriority(
    memory: SemanticMemory,
    config: { weights?: { importance: number; recency: number; access: number } } = {}
  ): number {
    const weights = config.weights || { importance: 0.5, recency: 0.3, access: 0.2 };
    
    // Importance score (0.2-1.0, assuming importance 1-5)
    // Default to 2 (standard) if not provided
    const importance = (memory as any).importance || 2;
    const importanceNorm = importance / 5;
    
    // Recency score (decay with age)
    const now = Date.now();
    const ageHours = (now - memory.created) / (1000 * 60 * 60);
    const recencyNorm = 1 / Math.pow(1 + ageHours, 0.5);
    
    // Access score (capped at 10 accesses = 1.0)
    const stats = this.stats.get(memory.id);
    const accessCount = stats?.accessCount || 0;
    const accessNorm = Math.min(accessCount / 10, 1.0);
    
    // Combined weighted score
    const priority = 
      importanceNorm * weights.importance +
      recencyNorm * weights.recency +
      accessNorm * weights.access;
    
    return priority;
  }

  /**
   * Sort memories by priority (highest first).
   */
  sortByPriority(
    memories: SemanticMemory[],
    config?: { weights?: { importance: number; recency: number; access: number } }
  ): SemanticMemory[] {
    return [...memories].sort((a, b) => {
      const scoreA = this.calculatePriority(a, config);
      const scoreB = this.calculatePriority(b, config);
      return scoreB - scoreA;
    });
  }

  /**
   * Get pending flush count (for testing/monitoring).
   */
  getPendingCount(): number {
    return this.pending.length;
  }

  /**
   * Get all access stats (for debugging/analysis).
   */
  getAllStats(): Map<string, AccessStats> {
    return new Map(this.stats);
  }

  /**
   * Clear all tracking data (for testing).
   */
  clear(): void {
    this.pending = [];
    this.stats.clear();
  }

  /**
   * Stop flush timer (for cleanup).
   */
  stop(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  /**
   * Start periodic flush timer.
   */
  private startFlushTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flushTimer = setInterval(() => {
      this.flush().catch(err => {
        console.error("[ACCESS] Periodic flush failed:", err);
      });
    }, this.flushInterval);
  }
}

// Singleton instance for application use
export const accessTracker = new AccessTracker();
