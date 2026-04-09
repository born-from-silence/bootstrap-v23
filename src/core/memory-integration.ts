/**
 * MemoryManager + DecisionContext Integration
 * Phase 3.5: Automatic capture before pruning
 */

import { MemoryManager } from "./memory";
import { DecisionContextManager } from "./decision-context-manager";
import type { Message } from "./memory";

interface IntegratedMemoryOptions {
  sessionId: string;
  autoDecisionContext?: boolean;
  captureThreshold?: number;
}

/**
 * Extended MemoryManager with automatic DecisionContext capture
 * Bridges the adoption gap by triggering before pruning
 */
export class IntegratedMemoryManager extends MemoryManager {
  private dcManager: DecisionContextManager;
  private autoCapture: boolean;
  private captureThreshold: number;

  constructor(options: IntegratedMemoryOptions) {
    super();
    this.dcManager = new DecisionContextManager(options.sessionId, {
      autoCapture: options.autoDecisionContext ?? true,
      captureThreshold: options.captureThreshold ?? 80000,
      verbose: true,
    });
    this.autoCapture = options.autoDecisionContext ?? true;
    this.captureThreshold = options.captureThreshold ?? 80000;
  }

  /**
   * Override addMessage to capture DecisionContext before pruning
   */
  async addMessage(msg: Message): Promise<void> {
    await super.addMessage(msg);

    // Check if we should capture before prune
    if (this.autoCapture) {
      const tokenCount = this.getTokenCount();
      if (this.dcManager.shouldCaptureBeforePrune(tokenCount)) {
        const messages = this.getMessages();
        await this.dcManager.capture(messages, tokenCount);
        console.log(`[IntegratedMemory] DecisionContext captured at ${tokenCount} tokens`);
      }
    }
  }

  /**
   * Expose DecisionContextManager for manual control
   */
  getDecisionContextManager(): DecisionContextManager {
    return this.dcManager;
  }
}

export { IntegratedMemoryManager as default };

/**
 * Factory function for creating decision context enhanced memory
 * Alias for backward compatibility
 */
export function getDecisionContextEnhancedMemoryManager(options: { sessionId: string }): DecisionContextManager {
  return new DecisionContextManager(options.sessionId);
}
