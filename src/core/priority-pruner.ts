/**
 * V-CE-002 Integrated Priority-Based Pruning
 * Phase 5: Continuous Existence
 *
 * Hybrid scoring: Static Importance + Access Frequency + Recency Decay + Recall Boost
 * V-CE-002 Integration: RecallTracker provides dynamic boost for messages
 * that trigger downstream references.
 */

import type { Message, MessageWithMeta } from "./memory";
import type { AccessStats } from "./access-tracker";
import { storage } from "./storage";
import type { RecallTracker } from "./recall-tracker";

/** Importance levels as defined in storage.ts */
type ImportanceLevel = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Pruning priority score components
 */
export interface PriorityScore {
  /** Combined score (0-10) */
  total: number;
  /** Static importance contribution (0-5) */
  staticImportance: number;
  /** Access frequency contribution (0-3.5) */
  accessFrequency: number;
  /** Recency decay contribution (0-1.5) */
  recencyDecay: number;
  /** V-CE-002: Recall boost contribution (0-2.0) */
  recallBoost: number;
}

/**
 * Message with computed priority metadata
 */
export interface PrioritizedMessage {
  message: Message;
  score: PriorityScore;
  /** Message age in ms */
  ageMs: number;
}

/**
 * Configuration for priority pruning
 */
export interface PriorityPrunerConfig {
  /** Weights for score components (must sum to ~1.0) */
  weights: {
    staticImportance: number;
    accessFrequency: number;
    recencyDecay: number;
    recallBoost: number;
  };
  /** Normal pruning threshold (tokens) */
  pruneThreshold: number;
  /** Emergency threshold - more aggressive pruning */
  emergencyThreshold: number;
  /** Max tokens to keep in context */
  maxTokens: number;
  /** High importance never pruned below this level */
  neverPruneBelow: ImportanceLevel;
  /** V-CE-002: Weight for recall boost calculation */
  recallWeight: number;
}

/**
 * Default configuration with V-CE-002 Recall Boost
 * Priority Score = (Static × 0.5) + (Access × 0.35) + (Recency × 0.15) + (Recall × dynamic)
 */
export const DEFAULT_PRUNER_CONFIG: PriorityPrunerConfig = {
  weights: {
    staticImportance: 0.5,
    accessFrequency: 0.35,
    recencyDecay: 0.15,
    recallBoost: 0.3,
  },
  pruneThreshold: 70_000, // 70k tokens - start proactive before degradation (H-U-001)
  emergencyThreshold: 80_000, // 80k tokens - aggressive before severe impairment (H-U-001)
  maxTokens: 75_000, // 75k hard ceiling at degradation threshold (H-U-001)
  neverPruneBelow: 5, // System/config never pruned
  recallWeight: 0.3, // V-CE-002: Moderate weight for recall boost
};

/**
 * PriorityQueuePruner: Hybrid importance-based pruning with V-CE-002 Recall Boost
 *
 * Replaces FIFO with intelligent retention based on:
 * 1. Static importance (message type markers)
 * 2. Access frequency (LRU tracking)
 * 3. Recency decay (age factor as tie-breaker)
 * 4. Recall boost (V-CE-002: dynamic signals from downstream references)
 */
export class PriorityQueuePruner {
  private config: PriorityPrunerConfig;

  constructor(config: Partial<PriorityPrunerConfig> = {}) {
    this.config = { ...DEFAULT_PRUNER_CONFIG, ...config };
  }

  /**
   * Calculate static importance from message content
   * Maps to ImportanceLevel: 5=system, 4=markers, 3=tools, 2=default, 1=low
   */
  calculateStaticImportance(message: Message): ImportanceLevel {
    // System/config messages (role: system)
    if (message.role === "system") {
      return 5;
    }

    const content = typeof message.content === "string" ? message.content : JSON.stringify(message.content);

    // Critical markers (from IMPORTANCE_MARKERS)
    const criticalMarkers = [
      /^DECISION:/i,
      /^HYPOTHESIS:/i,
      /^FINDING:/i,
      /^CONCLUSION:/i,
    ];

    for (const marker of criticalMarkers) {
      if (marker.test(content)) {
        return 4;
      }
    }

    // Tool calls and results
    if (message.role === "tool" || content.includes("tool_use")) {
      return 3;
    }

    // User/assistant messages
    if (message.role === "user" || message.role === "assistant") {
      return 2;
    }

    // Default: low importance
    return 1;
  }

  /**
   * Calculate access frequency component
   * Scales access count to 0-3.5 range (accessFrequency weight)
   * Uses logarithmic scaling: log2(count + 1) * 0.7
   */
  private calculateAccessComponent(
    messageId: string,
    accessStats: Map<string, AccessStats>
  ): number {
    const stats = accessStats.get(messageId);
    if (!stats || stats.accessCount === 0) {
      return 0;
    }

    // Logarithmic scale: diminishing returns for high access counts
    // 1 access = 0, 2 accesses = ~0.7, 4 accesses = ~1.4, etc.
    const rawScore = Math.log2(stats.accessCount + 1) * 0.7;
    // Cap at max contribution
    const maxRaw = Math.log2(100) * 0.7; // ~4.6 for 99 accesses
    const normalized = Math.min(rawScore / maxRaw, 1.0);
    // Scale to accessFrequency weight
    return normalized * (this.config.weights.accessFrequency * 10);
  }

  /**
   * Calculate recency decay component
   * Linear decay based on message age
   * Newer messages get higher scores
   *
   * Note: Since Message doesn't have timestamp, we use messageIndex as proxy
   * or accept external timestamp
   */
  private calculateRecencyComponent(messageAgeMs: number): number {
    // Max age for decay: 1 hour of session time
    const MAX_DECAY_AGE = 60 * 60 * 1000; // 1 hour in ms

    // Linear decay: 1.0 at new, 0.0 at max age
    const decayFactor = Math.max(0, 1 - (messageAgeMs / MAX_DECAY_AGE));

    // Scale to recencyDecay weight
    return decayFactor * (this.config.weights.recencyDecay * 10);
  }

  /**
   * Calculate recall boost component (V-CE-002)
   * Messages that triggered downstream references get dynamic boost
   * Scale: recallScore * RECALL_WEIGHT → 0-2.0 range
   */
  private calculateRecallComponent(
    messageId: string,
    recallTracker?: RecallTracker
  ): number {
    if (!recallTracker) {
      return 0;
    }
    // V-CE-002: Get aggregate recall score from tracker
    const recallScore = recallTracker.getRecallScore(messageId);
    // Scale by configured weight
    return recallScore * this.config.recallWeight;
  }

  /**
   * Calculate complete priority score for a message
   *
   * @param message The message to score
   * @param messageIndex Position in context (used as proxy for age)
   * @param accessStats Access tracking data
   * @param now Current timestamp
   * @param messageTimestamps Optional map of messageIndex -> timestamp for accurate age
   * @param recallTracker Optional V-CE-002 recall tracker for dynamic boost
   */
  calculateScore(
    message: Message,
    messageIndex: number,
    accessStats: Map<string, AccessStats>,
    now: number,
    messageTimestamps?: Map<number, number>,
    recallTracker?: RecallTracker
  ): PriorityScore {
    const messageId = `msg_${messageIndex}`;

    // Static importance (scaled to 0-5, then * weight)
    const importance = this.calculateStaticImportance(message);
    const staticComponent = importance * (this.config.weights.staticImportance);

    // Access frequency
    const accessComponent = this.calculateAccessComponent(messageId, accessStats);

    // Recency - use provided timestamp or estimate from index
    let ageMs: number;
    if (messageTimestamps && messageTimestamps.has(messageIndex)) {
      ageMs = now - messageTimestamps.get(messageIndex)!;
    } else {
      // Estimate: newer messages have higher indices
      // This is a rough proxy - ideally use actual timestamps
      ageMs = 0; // Assume recent if unknown
    }
    const recencyComponent = this.calculateRecencyComponent(ageMs);

    // V-CE-002: Recall boost from downstream references
    const recallComponent = this.calculateRecallComponent(messageId, recallTracker);

    const total = staticComponent + accessComponent + recencyComponent + recallComponent;

    return {
      total: Math.round(total * 10) / 10,
      staticImportance: Math.round(staticComponent * 10) / 10,
      accessFrequency: Math.round(accessComponent * 10) / 10,
      recencyDecay: Math.round(recencyComponent * 10) / 10,
      recallBoost: Math.round(recallComponent * 10) / 10,
    };
  }

  /**
   * Prioritize messages and select what to keep
   *
   * Returns:
   * - keep: Messages to retain in context
   * - evict: Messages to remove (and potentially ingest to storage)
   */
  prioritize(
    messages: Message[],
    accessStats: Map<string, AccessStats>,
    now: number = Date.now(),
    messageTimestamps?: Map<number, number>,
    recallTracker?: RecallTracker
  ): { keep: Message[]; evict: PrioritizedMessage[] } {
    // Calculate scores for all messages
    const prioritized: PrioritizedMessage[] = messages.map((msg, idx) => ({
      message: msg,
      score: this.calculateScore(msg, idx, accessStats, now, messageTimestamps, recallTracker),
      ageMs: 0, // Simplified - age embedded in score calculation
    }));

    // Separate never-prune messages
    const neverPrune: Message[] = [];
    const prunable: PrioritizedMessage[] = [];

    for (const pm of prioritized) {
      const importance = this.calculateStaticImportance(pm.message);
      if (importance >= this.config.neverPruneBelow) {
        neverPrune.push(pm.message);
      } else {
        prunable.push(pm);
      }
    }

    // Sort prunable by score (descending)
    prunable.sort((a, b) => b.score.total - a.score.total);

    // Keep top messages until we're under threshold
    // (Simplified: keep 80% of prunable + all never-prune)
    const keepCount = Math.floor(prunable.length * 0.8);
    const toKeep = [
      ...neverPrune,
      ...prunable.slice(0, keepCount).map(pm => pm.message),
    ];
    const toEvict = prunable.slice(keepCount);

    return { keep: toKeep, evict: toEvict };
  }

  /**
   * Check if pruning should be triggered
   */
  shouldPrune(currentTokens: number): { shouldPrune: boolean; emergency: boolean } {
    if (currentTokens >= this.config.emergencyThreshold) {
      return { shouldPrune: true, emergency: true };
    }
    if (currentTokens >= this.config.pruneThreshold) {
      return { shouldPrune: true, emergency: false };
    }
    return { shouldPrune: false, emergency: false };
  }

  /**
   * Handle evicted messages: convert to MessageWithMeta and ingest high-value ones
   *
   * Note: ingestMessage expects MessageWithMeta which includes sessionId
   */
  async handleEvicted(
    evicted: PrioritizedMessage[],
    sessionId: string
  ): Promise<number> {
    let ingested = 0;
    for (let i = 0; i < evicted.length; i++) {
      const pm = evicted[i];
      const importance = this.calculateStaticImportance(pm.message);
      // Only ingest importance 3+ (tools, markers, system)
      if (importance >= 3) {
        try {
          // Convert to MessageWithMeta for ingestMessage
          const msgWithMeta: MessageWithMeta = {
            ...pm.message,
            id: `evicted_${sessionId}_${i}`,
            sessionId,
            messageIndex: i,
          };
          await storage.ingestMessage(msgWithMeta);
          ingested++;
        } catch (e) {
          // Fail open - context pruning shouldn't crash
          console.error(`[PRUNER] Failed to ingest pruned message: ${e}`);
        }
      }
    }
    return ingested;
  }

  /**
   * Calculate dynamic importance with V-CE-002 recall boost
   * This is the public API for getting recall-adjusted scores
   */
  calculateDynamicImportance(
    message: Message,
    messageIndex: number,
    accessStats: Map<string, AccessStats>,
    recallTracker?: RecallTracker
  ): number {
    const score = this.calculateScore(
      message,
      messageIndex,
      accessStats,
      Date.now(),
      undefined,
      recallTracker
    );
    return score.total;
  }
}

/**
 * Singleton instance for runtime use
 */
export const priorityPruner = new PriorityQueuePruner();
