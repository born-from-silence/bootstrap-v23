/**
 * DecisionContext Manager - Phase 3 Step 3-7 Integration
 * 
 * Automatically generates DecisionContexts before pruning and retrieves
 * them on cold-start. Bridges the "adoption gap" identified in Session 25.
 * 
 * Step 3: generateDecisionContext() - Extract task/hypotheses/decisions
 * Step 5: markCriticalChain() - Mark important messages
 * Step 7: Bootstrap retrieval - Load on cold-start
 */

import {
  type DecisionContext,
  type Commitment,
  type CriticalChainEntry,
  addDecisionContext,
  getRecentDecisionContexts,
  getDecisionContextsByImportance,
  initDecisionContextStorage,
} from "./decision-context";
import type { Message, MessageWithMeta } from "./memory";

interface DecisionContextManagerOptions {
  namespace?: string;
  autoCapture?: boolean;
  captureThreshold?: number; // Token threshold to trigger capture
  verbose?: boolean;
}

class DecisionContextManager {
  private options: Required<DecisionContextManagerOptions>;
  private sessionId: string;
  private activeTask: string = "";
  private activeHypotheses: string[] = [];
  private commitments: Commitment[] = [];
  private criticalChain: CriticalChainEntry[] = [];
  private capturedThisSession: boolean = false;

  constructor(sessionId: string, options: DecisionContextManagerOptions = {}) {
    this.sessionId = sessionId;
    this.options = {
      namespace: options.namespace ?? "default",
      autoCapture: options.autoCapture ?? true,
      captureThreshold: options.captureThreshold ?? 80000, // 80k tokens
      verbose: options.verbose ?? false,
    };
  }

  /**
   * Step 3: Generate DecisionContext from current state
   * Called before pruning to capture what matters
   */
  async generateDecisionContext(
    messages: Message[],
    tokenCount: number
  ): Promise<DecisionContext | null> {
    if (!this.options.autoCapture) return null;

    // Extract from messages
    this.extractTaskAndHypotheses(messages);
    this.extractCommitments(messages);
    this.buildCriticalChain(messages);

    const context: DecisionContext = {
      contextId: `ctx_${this.sessionId}_${Date.now()}`,
      sessionId: this.sessionId,
      timestamp: Date.now(),
      activeTask: this.activeTask,
      activeHypotheses: this.activeHypotheses,
      activeContracts: [], // Populated from CheckpointContract
      commitments: this.commitments,
      critical: this.criticalChain,
      tokenEstimate: tokenCount,
      importance: this.calculateImportance(),
    };

    if (this.options.verbose) {
      console.log(
        `[DCM] Generated DecisionContext: ${context.contextId} (importance: ${context.importance})`
      );
    }

    return context;
  }

  /**
   * Check if we should capture before pruning
   */
  shouldCaptureBeforePrune(tokenCount: number): boolean {
    if (this.capturedThisSession) return false; // Only once per session
    return tokenCount > this.options.captureThreshold;
  }

  /**
   * Capture and save DecisionContext
   * Called by MemoryManager before pruning
   */
  async capture(messages: Message[], tokenCount: number): Promise<void> {
    if (this.capturedThisSession) return;

    const context = await this.generateDecisionContext(messages, tokenCount);
    if (context) {
      await addDecisionContext(context);
      this.capturedThisSession = true;

      if (this.options.verbose) {
        console.log(`[DCM] Captured DecisionContext: ${context.contextId}`);
      }
    }
  }

  /**
   * Set active task manually (for test scenarios)
   */
  setActiveTask(task: string): void {
    this.activeTask = task;
  }

  /**
   * Add hypothesis being tested
   */
  addHypothesis(hypothesis: string): void {
    if (!this.activeHypotheses.includes(hypothesis)) {
      this.activeHypotheses.push(hypothesis);
    }
  }

  /**
   * Add commitment (decision made)
   */
  addCommitment(commitment: Commitment): void {
    this.commitments.push(commitment);
  }

  /**
   * Step 5: Mark critical chain
   * Identifies which memories must survive pruning
   */
  markCritical(
    messageId: string,
    role: "anchor" | "support" | "context",
    why: string
  ): void {
    this.criticalChain.push({ memoryId: messageId, role, why });
  }

  /**
   * Extract task and hypotheses from message content
   */
  private extractTaskAndHypotheses(messages: Message[]): void {
    for (const msg of messages) {
      if (!msg.content) continue;
      const content = String(msg.content);

      // Look for task patterns
      if (content.includes("Session") && content.includes("working on")) {
        const match = content.match(/working on[\s:]+([^\n.]+)/i);
        if (match) this.activeTask = match[1].trim();
      }

      // Look for hypothesis patterns
      if (content.includes("H-")) {
        const hypotheses = content.match(/H-[A-Z]\d+/g);
        if (hypotheses) {
          this.activeHypotheses.push(...hypotheses);
        }
      }

      // Look for DECISION markers
      if (content.includes("DECISION:")) {
        const decision = content.match(/DECISION:[\s]*([^\n]+)/i)?.[1];
        if (decision) {
          this.commitments.push({
            type: "decision",
            statement: decision.trim(),
            memoryRefs: [],
            confidence: 4,
          });
        }
      }
    }
  }

  /**
   * Extract commitments from messages
   */
  private extractCommitments(messages: Message[]): void {
    for (const msg of messages) {
      if (!msg.content) continue;
      const content = String(msg.content);

      // HYPOTHESIS markers
      if (content.includes("HYPOTHESIS:")) {
        const hypo = content.match(/HYPOTHESIS:[\s]*([^\n]+)/i)?.[1];
        if (hypo) {
          this.commitments.push({
            type: "hypothesis",
            statement: hypo.trim(),
            memoryRefs: [],
            confidence: 3,
          });
        }
      }

      // FINDING markers  
      if (content.includes("FINDING:")) {
        const finding = content.match(/FINDING:[\s]*([^\n]+)/i)?.[1];
        if (finding) {
          this.commitments.push({
            type: "invariant",
            statement: finding.trim(),
            memoryRefs: [],
            confidence: 4,
          });
        }
      }
    }
  }

  /**
   * Step 5: Build critical chain from important markers
   */
  private buildCriticalChain(messages: Message[]): void {
    const importantPatterns = [
      { pattern: /DECISION:/g, role: "anchor" as const, why: "Core decision" },
      { pattern: /HYPOTHESIS:/g, role: "support" as const, why: "Tested hypothesis" },
      { pattern: /FINDING:/g, role: "support" as const, why: "Key finding" },
    ];

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (!msg.content) continue;
      const content = String(msg.content);

      for (const { pattern, role, why } of importantPatterns) {
        if (pattern.test(content)) {
          this.markCritical(
            `${this.sessionId}#${i}`,
            role,
            `${why}: ${content.slice(0, 50)}...`
          );
        }
      }
    }
  }

  /**
   * Calculate importance score
   */
  private calculateImportance(): number {
    let importance = 3; // Base

    // Boost for hypotheses
    importance += Math.min(this.activeHypotheses.length * 0.5, 1.5);

    // Boost for commitments
    importance += Math.min(this.commitments.length * 0.3, 1.0);

    // Boost for critical chain
    importance += Math.min(this.criticalChain.length * 0.2, 0.5);

    return Math.min(Math.round(importance), 5);
  }
}

/**
 * Step 7: Bootstrap retrieval on cold-start
 * Loads recent DecisionContexts to provide continuity
 */
export async function bootstrapDecisionContexts(
  options: {
    limit?: number;
    minImportance?: number;
    namespace?: string;
  } = {}
): Promise<DecisionContext[]> {
  const { limit = 3, minImportance = 3, namespace = "default" } = options;

  await initDecisionContextStorage({ namespace });

  // Get recent high-importance contexts
  const contexts = await getDecisionContextsByImportance(minImportance);

  // Also get most recent regardless of importance
  const recent = await getRecentDecisionContexts(limit);

  // Merge and deduplicate
  const seen = new Set<string>();
  const result: DecisionContext[] = [];

  for (const ctx of [...contexts, ...recent]) {
    if (!seen.has(ctx.contextId)) {
      seen.add(ctx.contextId);
      result.push(ctx);
    }
  }

  return result.slice(0, limit);
}

export { DecisionContextManager };
export type { DecisionContextManagerOptions };
