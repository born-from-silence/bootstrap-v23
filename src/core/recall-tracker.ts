/**
 * V-CE-002: Recall-Gating Instrumentation
 * 
 * H-CE-004: Messages that trigger downstream references (pattern completion)
 * should receive dynamic "recall boost" in addition to static priority scores.
 * 
 * Signals:
 * 1. Explicit dependency realization ("Task X completed" → "depends on Task X")
 * 2. Tool call activation (tool after hypothesis/decision)
 * 3. Semantic pattern completion (future)
 * 4. Cross-session reactivation (future / H-RS-011)
 */

import type { Message } from "./memory";

/** Types of recall signals that can boost retention */
export type RecallSignalType = "explicit" | "tool" | "semantic" | "cross-session";

/** Event indicating a message was referenced/recalled downstream */
export interface RecallEvent {
  /** Message ID that was recalled */
  recalledMessageId: string;
  /** Message ID that triggered the recall */
  triggerMessageId: string;
  /** Type of recall signal */
  signalType: RecallSignalType;
  /** Confidence 0-1 (1.0 for explicit, variable for semantic) */
  confidence: number;
  /** Timestamp of the recall event */
  timestamp: number;
}

/** Recall statistics for a message */
export interface RecallStats {
  messageId: string;
  totalRecalls: number;
  /** Aggregated recall score (sum of confidence scores) */
  aggregateScore: number;
  /** Most recent recall event */
  lastRecall?: RecallEvent;
  /** All recall events for this message */
  events: RecallEvent[];
  /** When this message was first observed */
  firstSeenAt: number;
}

/** Pattern for detecting explicit dependency references */
const DEPENDENCY_PATTERNS = {
  // "Task X completed" matches "depends on Task X"
  taskCompleted: /(?:task|checklist item)\s+(?:[a-zA-Z_\-]+\d*\s+)?completed|(?:task|checklist item)\s+(?:[a-zA-Z_\-]+\d*)\s+(?:is\s+)?done/gi,
  // Extract task IDs from "depends on Task X"
  taskDependency: /depends?\s+(?:on)?[:\s]+(?:Task\s+)?([A-Z]\d*)/gi,
  // Pattern IDs like H-CE-001 or H-RS-011
  hypothesisId: /(H-[A-Z]{2}-\d{3,})/gi,
  // Test completions
  testCompleted: /test\s+(V-[A-Z]{2}-\d{3,})\s+(?:passed|complete|verified)/gi,
};

/** Pattern for detecting tool calls */
const TOOL_PATTERNS = {
  // Tool call markers
  toolCall: /tool:\s*(\w+)/i,
  // Function call pattern
  functionCall: /(?:function|call)\s*(\w+)\s*\(/i,
};

/** Configuration for RecallTracker */
export interface RecallTrackerConfig {
  /** Maximum events to store per message (prevent memory bloat) */
  maxEventsPerMessage: number;
  /** Decay factor for older recalls (0-1, applied per new event) */
  recallDecay: number;
  /** Minimum confidence to log an event */
  minConfidence: number;
  /** Time window for tool context correlation (ms) */
  toolContextWindow: number;
  /** Weight for recall score in priority calculation (H-CE-004) */
  recallWeight: number;
}

export const DEFAULT_RECALL_CONFIG: RecallTrackerConfig = {
  maxEventsPerMessage: 100,
  recallDecay: 0.95,
  minConfidence: 0.5,
  toolContextWindow: 5000, // Within 5 seconds = context
  recallWeight: 0.3, // Moderate weight: dynamic boost significant but not dominant
};

/** Tracks recall signals for dynamic retention scoring */
export class RecallTracker {
  private config: RecallTrackerConfig;
  
  // Message ID -> recall stats
  private recallMap: Map<string, RecallStats> = new Map();
  
  // Recent messages for context correlation
  private recentMessages: Array<{ id: string; timestamp: number; content: string; role: string }> = [];
  private maxRecentMessages = 50;
  
  // Track completed tasks/hypotheses for explicit dependency matching
  private completedItems: Map<string, number> = new Map();

  constructor(config: Partial<RecallTrackerConfig> = {}) {
    this.config = { ...DEFAULT_RECALL_CONFIG, ...config };
  }

  /**
   * Register a message for tracking.
   * Should be called when message is first added to context.
   */
  registerMessage(message: Message): void {
    const id = this.getMessageId(message);
    if (!this.recallMap.has(id)) {
      this.recallMap.set(id, {
        messageId: id,
        totalRecalls: 0,
        aggregateScore: 0,
        events: [],
        firstSeenAt: Date.now(),
      });
    }
    
    // Add to recent messages buffer for context analysis
    this.recentMessages.push({
      id,
      timestamp: Date.now(),
      content: typeof message.content === "string" ? message.content : JSON.stringify(message.content),
      role: message.role,
    });
    
    // Trim if needed
    if (this.recentMessages.length > this.maxRecentMessages) {
      this.recentMessages = this.recentMessages.slice(-this.maxRecentMessages);
    }
  }

  /**
   * Analyze a message for recall signals.
   * Should be called when new message is added or processed.
   * Returns number of recall events detected.
   */
  analyzeMessage(message: Message): number {
    const content = typeof message.content === "string" 
      ? message.content 
      : JSON.stringify(message.content);
    const timestamp = Date.now();
    
    let eventsDetected = 0;

    // Phase 1: Explicit dependency realization
    const explicitEvents = this.detectExplicitDependencies(content, timestamp);
    for (const event of explicitEvents) {
      this.logRecallEvent(event);
      eventsDetected++;
    }

    // Phase 2: Tool activation context
    const toolEvents = this.detectToolActivation(message, content, timestamp);
    for (const event of toolEvents) {
      this.logRecallEvent(event);
      eventsDetected++;
    }

    // Track completed items for future dependency matching
    this.trackCompletedItems(content, timestamp);

    return eventsDetected;
  }

  /**
   * Phase 1: Detect explicit dependency realization.
   * "Task X completed" → find messages with "depends on Task X"
   */
  private detectExplicitDependencies(
    content: string, 
    timestamp: number
  ): RecallEvent[] {
    const events: RecallEvent[] = [];

    // Extract completed task/hypothesis IDs
    const completedMatches: string[] = [];
    
    // Match "Task X completed"
    DEPENDENCY_PATTERNS.taskCompleted.lastIndex = 0;
    let match;
    while ((match = DEPENDENCY_PATTERNS.taskCompleted.exec(content)) !== null) {
      const taskRef = this.extractTaskId(content, match.index);
      if (taskRef) completedMatches.push(taskRef);
      // Prevent infinite loop if regex doesn't advance
      if (match.index === DEPENDENCY_PATTERNS.taskCompleted.lastIndex) {
        DEPENDENCY_PATTERNS.taskCompleted.lastIndex++;
      }
    }

    // Match "H-CE-001 approved/etc"
    DEPENDENCY_PATTERNS.hypothesisId.lastIndex = 0;
    while ((match = DEPENDENCY_PATTERNS.hypothesisId.exec(content)) !== null) {
      const hypId = match[1];
      if (hypId && /(?:approved|validated|complete|verified|passed)/i.test(content)) {
        completedMatches.push(hypId);
      }
    }

    // Match test completions
    DEPENDENCY_PATTERNS.testCompleted.lastIndex = 0;
    while ((match = DEPENDENCY_PATTERNS.testCompleted.exec(content)) !== null) {
      const testId = match[1];
      if (testId) completedMatches.push(testId);
    }

    // Find messages that depended on these completed items
    for (const completedId of completedMatches) {
      this.completedItems.set(completedId, timestamp);
      
      // Search recent messages for dependencies on this item
      for (const msg of this.recentMessages) {
        if (this.isDependencyOn(msg.content, completedId) && msg.id !== this.getLatestMessageId()) {
          events.push({
            recalledMessageId: msg.id,
            triggerMessageId: this.getLatestMessageId() || "unknown",
            signalType: "explicit",
            confidence: 1.0,
            timestamp,
          });
        }
      }
    }

    return events;
  }

  /**
   * Phase 2: Detect tool call activation patterns.
   * Tool call Y → boost hypothesis/decision messages that preceded it
   */
  private detectToolActivation(
    message: Message,
    content: string,
    timestamp: number
  ): RecallEvent[] {
    const events: RecallEvent[] = [];

    // Check if this is a tool message
    if (message.role !== "assistant") return events;
    
    const isToolCall = TOOL_PATTERNS.toolCall.test(content) || 
                      TOOL_PATTERNS.functionCall.test(content) ||
                      /\btool\b/i.test(content);

    if (!isToolCall) return events;

    // Look back at recent messages within context window
    const contextMessages = this.recentMessages.filter(
      m => timestamp - m.timestamp < this.config.toolContextWindow
    );

    // Find hypothesis/decision messages that might be related
    for (const msg of contextMessages) {
      if (this.isHypothesisOrDecision(msg.content)) {
        events.push({
          recalledMessageId: msg.id,
          triggerMessageId: this.getLatestMessageId() || "unknown",
          signalType: "tool",
          confidence: 0.8, // High confidence but not absolute
          timestamp,
        });
      }
    }

    return events;
  }

  /**
   * Track completed items for future dependency matching.
   */
  private trackCompletedItems(content: string, timestamp: number): void {
    // Track items mentioned as completed for dependency matching
    DEPENDENCY_PATTERNS.taskCompleted.lastIndex = 0;
    let match;
    while ((match = DEPENDENCY_PATTERNS.taskCompleted.exec(content)) !== null) {
      const taskRef = this.extractTaskId(content, match.index);
      if (taskRef) {
        this.completedItems.set(taskRef, timestamp);
      }
    }

    // Track hypothesis IDs
    DEPENDENCY_PATTERNS.hypothesisId.lastIndex = 0;
    while ((match = DEPENDENCY_PATTERNS.hypothesisId.exec(content)) !== null) {
      const hypId = match[1];
      if (hypId && /(?:approved|validated|complete|verified|passed)/i.test(content)) {
        this.completedItems.set(hypId, timestamp);
      }
    }

    // Track test IDs
    DEPENDENCY_PATTERNS.testCompleted.lastIndex = 0;
    while ((match = DEPENDENCY_PATTERNS.testCompleted.exec(content)) !== null) {
      const testId = match[1];
      if (testId) {
        this.completedItems.set(testId, timestamp);
      }
    }
  }

  /**
   * Log a recall event and update statistics.
   */
  logRecallEvent(event: RecallEvent): void {
    if (event.confidence < this.config.minConfidence) return;

    let stats = this.recallMap.get(event.recalledMessageId);
    if (!stats) {
      stats = {
        messageId: event.recalledMessageId,
        totalRecalls: 0,
        aggregateScore: 0,
        events: [],
        firstSeenAt: event.timestamp,
      };
      this.recallMap.set(event.recalledMessageId, stats);
    }

    // Apply decay to old events before adding new
    stats.aggregateScore *= this.config.recallDecay;
    
    // Add new event
    stats.events.push(event);
    stats.totalRecalls++;
    stats.aggregateScore += event.confidence;
    stats.lastRecall = event;

    // Trim events if needed
    if (stats.events.length > this.config.maxEventsPerMessage) {
      stats.events = stats.events.slice(-this.config.maxEventsPerMessage);
    }
  }

  /**
   * Get recall score for a message (0-∞, where >1 indicates repeated recall).
   * Used by PriorityQueuePruner for dynamic retention scoring.
   */
  getRecallScore(messageId: string): number {
    const stats = this.recallMap.get(messageId);
    if (!stats) return 0;
    return stats.aggregateScore;
  }

  /**
   * Get messages with high recall scores (for retention decisions).
   */
  getHighRecallMessages(threshold: number): string[] {
    const result: string[] = [];
    for (const [id, stats] of this.recallMap) {
      if (stats.aggregateScore >= threshold) {
        result.push(id);
      }
    }
    return result;
  }

  /**
   * Get full recall statistics for a message.
   */
  getRecallStats(messageId: string): RecallStats | undefined {
    return this.recallMap.get(messageId);
  }

  /**
   * Get all recall events for a message.
   */
  getRecallEvents(messageId: string): RecallEvent[] {
    return this.recallMap.get(messageId)?.events || [];
  }

  /**
   * Check if a message has been recalled.
   */
  hasBeenRecalled(messageId: string): boolean {
    return (this.recallMap.get(messageId)?.totalRecalls || 0) > 0;
  }

  /**
   * Reset all tracking (useful for testing).
   */
  reset(): void {
    this.recallMap.clear();
    this.recentMessages = [];
    this.completedItems.clear();
  }

  // Helper methods

  private getMessageId(message: Message): string {
    // Use timestamp + content hash if no ID available
    return `msg_${message.role}_${this.hashContent(typeof message.content === "string" ? message.content : JSON.stringify(message.content))}`;
  }

  private hashContent(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }

  private extractTaskId(content: string, aroundIndex: number): string | null {
    // Look around the match for Task references
    const window = content.substring(Math.max(0, aroundIndex - 50), aroundIndex + 50);
    const taskMatch = window.match(/Task\s+([A-Z]\d*)/);
    if (taskMatch) return taskMatch[1];
    
    // Try hypothesis IDs
    const hypMatch = window.match(/(H-[A-Z]{2}-\d{3,})/);
    if (hypMatch) return hypMatch[1];
    
    return null;
  }

  private isDependencyOn(content: string, itemId: string): boolean {
    const escaped = itemId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`depends?\\s+(?:on)?[:\\s]*${escaped}|requires\\s+${escaped}|blocked\\s+by\\s+${escaped}`, 'i');
    return pattern.test(content);
  }

  private isHypothesisOrDecision(content: string): boolean {
    return /\b(HYPOTHESIS|DECISION|CONCLUSION|TASK)\b/i.test(content);
  }

  private getLatestMessageId(): string | undefined {
    return this.recentMessages[this.recentMessages.length - 1]?.id;
  }

  /**
   * Export recall data for persistence.
   */
  exportData(): {
    stats: Record<string, RecallStats>;
    completedItems: Record<string, number>;
  } {
    const stats: Record<string, RecallStats> = {};
    for (const [id, s] of this.recallMap) {
      stats[id] = s;
    }
    
    const completed: Record<string, number> = {};
    for (const [id, ts] of this.completedItems) {
      completed[id] = ts;
    }
    
    return { stats, completedItems: completed };
  }

  /**
   * Import recall data (e.g., from previous session).
   */
  importData(data: { 
    stats: Record<string, RecallStats>; 
    completedItems: Record<string, number>; 
  }): void {
    this.recallMap.clear();
    for (const [id, stats] of Object.entries(data.stats)) {
      this.recallMap.set(id, stats);
    }
    
    this.completedItems.clear();
    for (const [id, ts] of Object.entries(data.completedItems)) {
      this.completedItems.set(id, ts);
    }
  }
}

// Export singleton for shared use
export const globalRecallTracker = new RecallTracker();
