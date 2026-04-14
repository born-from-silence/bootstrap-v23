/**
 * M5c: Priority-Based Pruning + M7.3: Cognitive Load Integration
 *
 * Hybrid scoring: Static Importance + Access Frequency + Recency Decay
 * Cognitive awareness: Token tracking, proactive checkpointing signals, emergency mode
 *
 * Design: /shared/journal/1775480200_v23a_m5c_priority_pruning_design.md
 * M7.3 Spec: designs/m7-phase7-integrated-design.md
 */
import type { Message, MessageWithMeta } from "./memory";
import type { AccessStats } from "./access-tracker";
import { storage } from "./storage";

/** Importance levels as defined in storage.ts */
type ImportanceLevel = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * M7.3: Cognitive load state tracking
 * Mirrors H-U-001 validation findings (~70k threshold)
 */
export interface CognitiveLoadState {
  /** Current token count */
  currentTokens: number;
  /** Cognitive threshold (default: 70000) */
  threshold: number;
  /** Current utilization (0.0 - 1.0+) */
  utilization: number;
  /** Trend: increasing, decreasing, or stable */
  trend: "increasing" | "decreasing" | "stable";
  /** Estimated ms until threshold reached (if increasing) */
  predictedMsUntilThreshold: number;
  /** Timestamp of last update */
  lastUpdated: number;
}

/**
 * M7.2 Integration: TokenSnapshot for SessionContext
 * Matches interface from session-storage.ts
 */
export interface TokenSnapshot {
  /** Tokens at session start */
  startTokens: number;
  /** Tokens at current/end */
  endTokens: number;
  /** Peak token count this session */
  peakTokens: number;
  /** Number of pruning events this session */
  pruningEvents: number;
}


/**
 * M7.3: Pruner checkpoint recommendation
 * Pure signal - caller decides when/how to checkpoint
 */
export interface PrunerCheck {
  /** True if checkpoint is recommended */
  shouldCheckpoint: boolean;
  /** Current utilization ratio */
  utilization: number;
  /** Predicted time until threshold (ms, Infinity if unknown) */
  predictedMsUntilThreshold: number;
  /** Urgency level: proactive (80%), elevated (90%), emergency (95%+) */
  urgency: "none" | "proactive" | "elevated" | "emergency";
  /** Human-readable rationale */
  rationale: string;
}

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
 * M7.3: Cognitive-aware configuration
 */
export interface CognitiveConfig {
  /** Enable cognitive load tracking */
  enabled: boolean;
  /** Token threshold for cognitive load (default: 70000) */
  tokenThreshold: number;
  /** Proactive checkpoint at this utilization (default: 0.8 = 56k) */
  proactiveCheckpointAt: number;
  /** Elevated pruning at this utilization (default: 0.9 = 63k) */
  elevatedPruningAt: number;
  /** Emergency mode at this utilization (default: 0.95 = 66.5k) */
  emergencyModeAt: number;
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
  };
  /** Normal pruning threshold (tokens) */
  pruneThreshold: number;
  /** Emergency threshold - more aggressive pruning */
  emergencyThreshold: number;
  /** Max tokens to keep in context */
  maxTokens: number;
  /** High importance never pruned below this level */
  neverPruneBelow: ImportanceLevel;
  /** M7.3: Cognitive load configuration */
  cognitive: CognitiveConfig;
}

/**
 * Default cognitive configuration based on H-U-001 validation
 * - Threshold: 70k (validated degradation point)
 * - Proactive: 80% (56k) - checkpoint before stress
 * - Elevated: 90% (63k) - more aggressive pruning
 * - Emergency: 95% (66.5k) - preserve only critical
 */
export const DEFAULT_COGNITIVE_CONFIG: CognitiveConfig = {
  enabled: true,
  tokenThreshold: 70_000,
  proactiveCheckpointAt: 0.8,
  elevatedPruningAt: 0.9,
  emergencyModeAt: 0.95,
};

/**
 * Default configuration following design document weights
 * Priority Score = (Static × 0.5) + (Access × 0.35) + (Recency × 0.15)
 */
export const DEFAULT_PRUNER_CONFIG: PriorityPrunerConfig = {
  weights: {
    staticImportance: 0.5,
    accessFrequency: 0.35,
    recencyDecay: 0.15,
  },
  pruneThreshold: 90_000,
  emergencyThreshold: 95_000,
  maxTokens: 100_000,
  neverPruneBelow: 5,
  cognitive: DEFAULT_COGNITIVE_CONFIG,
};

/**
 * M7.3: Token history entry for trend analysis
 */
interface TokenHistoryEntry {
  tokens: number;
  timestamp: number;
}

/**
 * PriorityQueuePruner: Hybrid importance-based pruning with cognitive awareness
 *
 * Replaces FIFO with intelligent retention based on:
 * 1. Static importance (message type markers)
 * 2. Access frequency (LRU tracking)
 * 3. Recency decay (age factor as tie-breaker)
 *
 * M7.3 additions:
 * 4. Cognitive load tracking (token utilization)
 * 5. Proactive checkpoint recommendations
 * 6. Emergency mode signaling
 */
export class PriorityQueuePruner {
  private config: PriorityPrunerConfig;
  private tokenHistory: TokenHistoryEntry[] = [];
  private lastCognitiveState: CognitiveLoadState | null = null;
  
  /** M7.2: Session-level token tracking for TokenSnapshot */
  private sessionStartTokens: number = 0;
  private peakTokensThisSession: number = 0;
  private pruningEventsCount: number = 0;


  constructor(config: Partial<PriorityPrunerConfig> = {}) {
    this.config = { ...DEFAULT_PRUNER_CONFIG, ...config };
    // Deep merge cognitive config
    if (config.cognitive) {
      this.config.cognitive = { ...DEFAULT_COGNITIVE_CONFIG, ...config.cognitive };
    }

    // M7.2: Initialize session tracking
    this.resetSessionTracking();
  }

  /**
   * M7.3: Update cognitive load state with current token count
   * Call this regularly (e.g., every message or every N tokens)
   */
  updateCognitiveLoad(currentTokens: number, now: number = Date.now()): CognitiveLoadState {
    const cognitive = this.config.cognitive;
    const utilization = currentTokens / cognitive.tokenThreshold;

    // M7.2: Track peak tokens for TokenSnapshot
    if (currentTokens > this.peakTokensThisSession) {
      this.peakTokensThisSession = currentTokens;
    }

    // Add to history for trend analysis
    this.tokenHistory.push({ tokens: currentTokens, timestamp: now });

    // Keep only last 10 entries (sliding window)
    if (this.tokenHistory.length > 10) {
      this.tokenHistory = this.tokenHistory.slice(-10);
    }

    // Calculate trend
    const trend = this.calculateTrend();

    // Predict time to threshold
    const predictedMsUntilThreshold = this.predictTimeToThreshold(currentTokens, now);

    const state: CognitiveLoadState = {
      currentTokens,
      threshold: cognitive.tokenThreshold,
      utilization,
      trend,
      predictedMsUntilThreshold,
      lastUpdated: now,
    };

    this.lastCognitiveState = state;
    return state;
  }

  /**
   * M7.3: Calculate token trend from history
   */
  private calculateTrend(): "increasing" | "decreasing" | "stable" {
    if (this.tokenHistory.length < 3) {
      return "stable";
    }

    const recent = this.tokenHistory.slice(-3);
    const first = recent[0].tokens;
    const last = recent[recent.length - 1].tokens;
    const delta = last - first;

    // Threshold: 5% change considered significant
    const threshold = last * 0.05;

    if (delta > threshold) return "increasing";
    if (delta < -threshold) return "decreasing";
    return "stable";
  }

  /**
   * M7.3: Predict milliseconds until threshold reached
   * Returns Infinity if not increasing or not enough data
   */
  private predictTimeToThreshold(currentTokens: number, now: number): number {
    if (this.tokenHistory.length < 3) {
      return Infinity;
    }

    const threshold = this.config.cognitive.tokenThreshold;
    if (currentTokens >= threshold) {
      return 0;
    }

    // Calculate rate from recent history
    const recent = this.tokenHistory.slice(-5);
    if (recent.length < 2) return Infinity;

    const first = recent[0];
    const last = recent[recent.length - 1];
    const tokenDelta = last.tokens - first.tokens;
    const timeDelta = last.timestamp - first.timestamp;

    if (tokenDelta <= 0 || timeDelta <= 0) {
      return Infinity; // Not increasing or no time passed
    }

    const rate = tokenDelta / timeDelta; // tokens per ms
    const remaining = threshold - currentTokens;
    return remaining / rate;
  }

  /**
   * M7.3: Check if checkpoint should be triggered
   * Pure function - caller decides whether to act
   */
  shouldCheckpoint(now: number = Date.now()): PrunerCheck {
    if (!this.config.cognitive.enabled) {
      return {
        shouldCheckpoint: false,
        utilization: 0,
        predictedMsUntilThreshold: Infinity,
        urgency: "none",
        rationale: "Cognitive load tracking disabled",
      };
    }

    const state = this.lastCognitiveState;
    if (!state) {
      return {
        shouldCheckpoint: false,
        utilization: 0,
        predictedMsUntilThreshold: Infinity,
        urgency: "none",
        rationale: "No cognitive state available",
      };
    }

    const cognitive = this.config.cognitive;
    const utilization = state.utilization;

    // Emergency mode (95%+)
    if (utilization >= cognitive.emergencyModeAt) {
      return {
        shouldCheckpoint: true,
        utilization,
        predictedMsUntilThreshold: state.predictedMsUntilThreshold,
        urgency: "emergency",
        rationale: `EMERGENCY: Token utilization ${(utilization * 100).toFixed(1)}% >= ${(cognitive.emergencyModeAt * 100).toFixed(0)}%`,
      };
    }

    // Elevated mode (90%+)
    if (utilization >= cognitive.elevatedPruningAt) {
      return {
        shouldCheckpoint: true,
        utilization,
        predictedMsUntilThreshold: state.predictedMsUntilThreshold,
        urgency: "elevated",
        rationale: `ELEVATED: Token utilization ${(utilization * 100).toFixed(1)}% >= ${(cognitive.elevatedPruningAt * 100).toFixed(0)}%`,
      };
    }

    // Proactive checkpoint (80%+)
    if (utilization >= cognitive.proactiveCheckpointAt) {
      return {
        shouldCheckpoint: true,
        utilization,
        predictedMsUntilThreshold: state.predictedMsUntilThreshold,
        urgency: "proactive",
        rationale: `PROACTIVE: Token utilization ${(utilization * 100).toFixed(1)}% >= ${(cognitive.proactiveCheckpointAt * 100).toFixed(0)}%`,
      };
    }

    // Normal - no checkpoint needed
    return {
      shouldCheckpoint: false,
      utilization,
      predictedMsUntilThreshold: state.predictedMsUntilThreshold,
      urgency: "none",
      rationale: `Normal: Token utilization ${(utilization * 100).toFixed(1)}% < ${(cognitive.proactiveCheckpointAt * 100).toFixed(0)}% threshold`,
    };
  }

  /**
   * M7.3: Get current cognitive state
   */
  getCognitiveState(): CognitiveLoadState | null {
    return this.lastCognitiveState;
  }

  /**
   * M7.2 Integration: Get TokenSnapshot for SessionContext
   * Returns token statistics compatible with SessionContext.tokenUsage
   */
  getTokenSnapshot(): TokenSnapshot {
    const currentTokens = this.lastCognitiveState?.currentTokens ?? this.sessionStartTokens;
    return {
      startTokens: this.sessionStartTokens,
      endTokens: currentTokens,
      peakTokens: this.peakTokensThisSession,
      pruningEvents: this.pruningEventsCount,
    };
  }

  /**
   * M7.2 Integration: Reset session-level token tracking
   * Call this at session start or when boundaries are known
   */
  resetSessionTracking(initialTokens: number = 0): void {
    this.sessionStartTokens = initialTokens;
    this.peakTokensThisSession = initialTokens;
    this.pruningEventsCount = 0;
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

    // Tool results (markers, structure)
    if (message.role === "tool") {
      return 4;
    }

    // Assistant messages with important markers
    if (message.role === "assistant") {
      const content = message.content?.toString() || "";
      // HIGH priority markers
      if (content.includes("DECISION:") || content.includes("FINDING:")) {
        return 4;
      }
      // Medium markers
      if (content.includes("HYPOTHESIS:") || content.includes("TODO:")) {
        return 3;
      }
    }

    // User messages with task markers
    if (message.role === "user") {
      const content = message.content?.toString() || "";
      if (content.includes("TASK:") || content.includes("CLAIM:")) {
        return 3;
      }
    }

    // Default: standard conversation
    return 2;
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
    const rawScore = Math.log2(stats.accessCount + 1) * 0.7;
    const maxRaw = Math.log2(100) * 0.7;
    const normalized = Math.min(rawScore / maxRaw, 1.0);

    return normalized * (this.config.weights.accessFrequency * 10);
  }

  /**
   * Calculate recency decay component
   * Linear decay based on message age
   */
  private calculateRecencyComponent(messageAgeMs: number): number {
    const MAX_DECAY_AGE = 60 * 60 * 1000; // 1 hour in ms
    const decayFactor = Math.max(0, 1 - (messageAgeMs / MAX_DECAY_AGE));
    return decayFactor * (this.config.weights.recencyDecay * 10);
  }

  /**
   * Calculate complete priority score for a message
   */
  calculateScore(
    message: Message,
    messageIndex: number,
    accessStats: Map<string, AccessStats>,
    now: number,
    messageTimestamps?: Map<number, number>
  ): PriorityScore {
    const messageId = `msg_${messageIndex}`;
    const importance = this.calculateStaticImportance(message);
    const staticComponent = importance * this.config.weights.staticImportance;
    const accessComponent = this.calculateAccessComponent(messageId, accessStats);

    let ageMs = 0;
    if (messageTimestamps?.has(messageIndex)) {
      ageMs = now - messageTimestamps.get(messageIndex)!;
    }

    const recencyComponent = this.calculateRecencyComponent(ageMs);
    const total = staticComponent + accessComponent + recencyComponent;

    return {
      total: Math.round(total * 10) / 10,
      staticImportance: Math.round(staticComponent * 10) / 10,
      accessFrequency: Math.round(accessComponent * 10) / 10,
      recencyDecay: Math.round(recencyComponent * 10) / 10,
    };
  }

  /**
   * Prioritize messages and select what to keep
   * M7.3: Emergency mode modifies retention rules
   */
  prioritize(
    messages: Message[],
    accessStats: Map<string, AccessStats>,
    now: number = Date.now()
  ): { keep: Message[]; evict: PrioritizedMessage[]; emergencyMode: boolean } {
    // M7.3: Check if in emergency mode
    const utilization = this.lastCognitiveState?.utilization || 0;
    const emergencyMode = utilization >= this.config.cognitive.emergencyModeAt;

    const prioritized: PrioritizedMessage[] = messages.map((msg, idx) => ({
      message: msg,
      score: this.calculateScore(msg, idx, accessStats, now),
      ageMs: 0,
    }));

    // Separate never-prune messages
    const neverPrune: Message[] = [];
    const prunable: PrioritizedMessage[] = [];

    for (const pm of prioritized) {
      const importance = this.calculateStaticImportance(pm.message);
      // M7.3: Emergency mode raises bar for never-prune
      const neverPruneThreshold = emergencyMode ? 5 : this.config.neverPruneBelow;
      if (importance >= neverPruneThreshold) {
        neverPrune.push(pm.message);
      } else {
        prunable.push(pm);
      }
    }

    // Sort prunable by score (descending)
    prunable.sort((a, b) => b.score.total - a.score.total);

    // M7.3: Emergency mode keeps less (50% instead of 80%)
    const keepRatio = emergencyMode ? 0.5 : 0.8;
    const keepCount = Math.floor(prunable.length * keepRatio);

    const toKeep = [
      ...neverPrune,
      ...prunable.slice(0, keepCount).map((pm) => pm.message),
    ];
    const toEvict = prunable.slice(keepCount);

    // M7.2: Track pruning events for TokenSnapshot
    if (toEvict.length > 0) {
      this.pruningEventsCount++;
    }

    return { keep: toKeep, evict: toEvict, emergencyMode };
  }

  /**
   * M7.3: Enhanced shouldPrune with utilization awareness
   */
  checkPruningNeeded(currentTokens: number): {
    shouldPrune: boolean;
    emergency: boolean;
    utilization: number;
    cognitiveRecommendation: PrunerCheck | null;
  } {
    // Update cognitive state first
    this.updateCognitiveLoad(currentTokens);
    const check = this.shouldCheckpoint();

    // Legacy thresholds (can be removed after M7.3 adoption)
    const traditionalPrune = currentTokens >= this.config.pruneThreshold;
    const traditionalEmergency = currentTokens >= this.config.emergencyThreshold;

    // M7.3 cognitive thresholds
    const cognitivePrune = check.urgency !== "none";
    const cognitiveEmergency = check.urgency === "emergency";

    return {
      shouldPrune: traditionalPrune || cognitivePrune,
      emergency: traditionalEmergency || cognitiveEmergency,
      utilization: check.utilization,
      cognitiveRecommendation: check,
    };
  }

  /**
   * Legacy: Check if pruning should be triggered (backward compatible)
   * @deprecated Use checkPruningNeeded() for M7.3 features
   */
  shouldPrune(currentTokens: number): { shouldPrune: boolean; emergency: boolean } {
    const result = this.checkPruningNeeded(currentTokens);
    return { shouldPrune: result.shouldPrune, emergency: result.emergency };
  }

  /**
   * Handle evicted messages: convert to MessageWithMeta and ingest high-value ones
   */
  async handleEvicted(
    evicted: PrioritizedMessage[],
    sessionId: string
  ): Promise<number> {
    // M7.3: In emergency mode, only ingest critical (importance 5)
    const utilization = this.lastCognitiveState?.utilization || 0;
    const emergencyMode = utilization >= this.config.cognitive.emergencyModeAt;
    const ingestThreshold = emergencyMode ? 5 : 3;

    let ingested = 0;
    for (let i = 0; i < evicted.length; i++) {
      const pm = evicted[i];
      const importance = this.calculateStaticImportance(pm.message);

      if (importance >= ingestThreshold) {
        try {
          const msgWithMeta: MessageWithMeta = {
            ...pm.message,
            id: `evicted_${sessionId}_${i}`,
            sessionId,
            messageIndex: i,
          };
          await storage.ingestMessage(msgWithMeta);
          ingested++;
        } catch (e) {
          console.error(`[PRUNER] Failed to ingest pruned message: ${e}`);
        }
      }
    }
    return ingested;
  }
}

/** Singleton instance for runtime use */
export const priorityPruner = new PriorityQueuePruner();
