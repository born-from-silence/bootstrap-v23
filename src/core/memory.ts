import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { PriorityQueuePruner } from "./priority-pruner";
import { storage } from "./storage";
import type { AccessStats } from "./access-tracker";

// Types for importance scoring and semantic capture
export interface Message {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  reasoning_content?: string | null;
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

export interface MessageWithMeta {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_call_id?: string;
  tool_calls?: any[];
  sessionId: string;
  messageIndex: number;
}

export type ImportanceLevel = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Pruning callback - called when messages are evicted from working memory.
 * Return a SemanticMemory to persist it, or null to let it decay.
 */
export type OnPruneCallback = (
  msg: MessageWithMeta,
  importance: ImportanceLevel
) => Promise<void> | void;

export interface MemoryManagerOptions {
  onPrune?: OnPruneCallback;
  pruner?: PriorityQueuePruner;
  verbose?: boolean;
}

export class MemoryManager {
  private messages: Message[] = [];
  private sessionFile: string;
  private currentTokens: number = 0;
  private dirtyCount: number = 0;
  private readonly SAVE_INTERVAL = 1;
  private sessionTimestamp: number;
  private onPruneCallback?: OnPruneCallback;
  private pruner?: PriorityQueuePruner;
  private verbose: boolean;
  
  // Per-message access tracking for pruner
  private messageAccessStats: Map<string, AccessStats> = new Map();

  // Importance markers (same as storage.ts)
  private static IMPORTANCE_MARKERS = [
    "DECISION:",
    "HYPOTHESIS:",
    "FINDING:",
    "CONCLUSION:",
    "[IMPORTANT]",
  ];

  constructor(options: MemoryManagerOptions = {}) {
    this.sessionTimestamp = Date.now();
    this.sessionFile = path.join(config.HISTORY_DIR, `session_${this.sessionTimestamp}.json`);
    this.onPruneCallback = options.onPrune;
    this.pruner = options.pruner;
    this.verbose = options.verbose ?? false;
  }

  getMessages(): Message[] {
    return this.messages;
  }

  getSessionId(): string {
    return `session_${this.sessionTimestamp}`;
  }

  getSessionTimestamp(): number {
    return this.sessionTimestamp;
  }

  /**
   * Increment access counter for a message (used by pruner).
   * Call this when a message is retrieved or referenced.
   */
  trackAccess(messageIndex: number): void {
    const key = `${this.getSessionId()}#${messageIndex}`;
    const stats = this.messageAccessStats.get(key);
    if (stats) {
      stats.accessCount++;
      stats.lastAccessedAt = Date.now();
    } else {
      this.messageAccessStats.set(key, {
        accessCount: 1,
        firstAccessedAt: Date.now(),
        lastAccessedAt: Date.now(),
      });
    }
  }

  async addMessage(msg: Message) {
    this.messages.push(msg);
    this.currentTokens += this.estimateTokens(JSON.stringify(msg));
    this.dirtyCount++;
    if (this.currentTokens > config.MAX_CONTEXT_TOKENS) {
      await this.save();
      this.dirtyCount = 0;
    } else if (this.dirtyCount >= this.SAVE_INTERVAL) {
      await this.save();
      this.dirtyCount = 0;
    }
  }

  /**
   * Surgical Memory Rewind: Removes the last assistant message and everything after it.
   */
  async rewind() {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const msg = this.messages[i];
      if (msg && msg.role === "assistant") {
        console.log(`[MEMORY] Rewinding: Removing corrupted assistant message at index ${i}`);
        this.messages.splice(i);
        break;
      }
    }
    this.currentTokens = this.messages.reduce((sum, m) => sum + this.estimateTokens(JSON.stringify(m)), 0);
    await this.save();
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Calculate importance of a message using rule-based scoring.
   * 5 = System messages
   * 4 = Critical markers (DECISION, HYPOTHESIS, FINDING)
   * 3 = Tool results, tool calls
   * 2 = Standard (default)
   * 1 = Low
   * 0 = Discardable
   */
  private calculateImportance(msg: Message): ImportanceLevel {
    if (msg.role === "system") return 5;
    if (msg.role === "tool" && msg.tool_call_id) return 3;
    if (msg.role === "assistant" && msg.tool_calls && msg.tool_calls.length > 0) return 3;
    if (msg.content) {
      const contentUpper = msg.content.toUpperCase();
      for (const marker of MemoryManager.IMPORTANCE_MARKERS) {
        if (contentUpper.includes(marker)) return 4;
      }
    }
    return 2;
  }

  /**
   * M5c Integration: Priority-based pruning using PriorityQueuePruner.
   * Falls back to legacy FIFO if no pruner configured.
   */
  async save() {
    if (this.messages.length === 0) return;

    // If we have a pruner AND we're over threshold, use priority pruning
    if (this.pruner) {
      const { shouldPrune, emergency } = this.pruner.shouldPrune(this.currentTokens);
      if (shouldPrune) {
        if (this.verbose) {
          console.log(`[M5c] Priority pruning triggered: ${this.currentTokens} tokens (${emergency ? 'EMERGENCY' : 'normal'})`);
        }
        await this.saveWithPruner();
        return;
      }
    }

    // Legacy FIFO pruning (when no pruner or under threshold)
    await this.saveLegacy();
  }

  /**
   * M5c: Priority-based pruning.
   * Uses PriorityQueuePruner to intelligently retain important messages.
   */
  private async saveWithPruner() {
    if (!this.pruner) throw new Error("saveWithPruner called without pruner");

    const systemMessage = this.messages[0];
    if (!systemMessage || systemMessage.role !== "system") {
      // No system message, fall back to legacy
      await this.saveLegacy();
      return;
    }

    // Get all non-system messages for pruning
    const nonSystemMessages = this.messages.slice(1);
    
    // Build message access stats map (keyed by message index)
    const accessStatsForPruner = new Map<string, AccessStats>();
    for (let i = 1; i < this.messages.length; i++) {
      const key = `${this.getSessionId()}#${i}`;
      const stats = this.messageAccessStats.get(key);
      if (stats) {
        accessStatsForPruner.set(String(i), stats);
      }
    }

    // Call pruner to decide what to keep/evict
    const { keep, evict } = this.pruner.prioritize(
      nonSystemMessages,
      accessStatsForPruner,
      Date.now()
    );

    if (this.verbose) {
      console.log(`[M5c] Pruner result: keep ${keep.length}, evict ${evict.length}`);
    }

    // Handle evicted messages - persist high-importance ones
    for (let i = 0; i < evict.length; i++) {
      const pm = evict[i];
      const importance = this.pruner.calculateStaticImportance(pm.message);
      
      // Notify via legacy callback (if set)
      if (this.onPruneCallback && importance >= 3) {
        try {
          const msgWithMeta: MessageWithMeta = {
            id: `${this.getSessionId()}#evict_${i}`,
            role: pm.message.role,
            content: pm.message.content,
            tool_call_id: pm.message.tool_call_id,
            tool_calls: pm.message.tool_calls,
            sessionId: this.getSessionId(),
            messageIndex: i,
          };
          await this.onPruneCallback(msgWithMeta, importance as ImportanceLevel);
        } catch (e) {
          console.error(`[MEMORY] Error in onPrune callback: ${e}`);
        }
      }

      // M5c: Persist high-importance evicted messages to storage
      if (importance >= 3) {
        try {
          const msgWithMeta: MessageWithMeta = {
            id: `evicted_${this.getSessionId()}_${i}`,
            role: pm.message.role,
            content: pm.message.content,
            tool_call_id: pm.message.tool_call_id,
            tool_calls: pm.message.tool_calls,
            sessionId: this.getSessionId(),
            messageIndex: i,
          };
          await storage.ingestMessage(msgWithMeta);
          if (this.verbose) {
            console.log(`[M5c] Persisted evicted message: importance ${importance}`);
          }
        } catch (e) {
          console.error(`[M5c] Failed to persist evicted message: ${e}`);
        }
      }
    }

    // Update working memory to keep set (system + kept messages)
    const newMessages = [systemMessage, ...keep];
    this.messages = newMessages;
    this.currentTokens = newMessages.reduce(
      (sum, m) => sum + this.estimateTokens(JSON.stringify(m)),
      0
    );

    await fs.writeFile(this.sessionFile, JSON.stringify(newMessages, null, 2));
  }

  /**
   * Legacy FIFO pruning (original implementation).
   * Kept for backward compatibility.
   */
  private async saveLegacy() {
    const systemMessage = this.messages[0]!;
    let currentTokens = this.estimateTokens(JSON.stringify(systemMessage));
    const historyToKeep: Message[] = [];
    const messagesToPrune: { msg: Message; index: number }[] = [];

    // Accumulate from end until limit
    for (let i = this.messages.length - 1; i > 0; i--) {
      const msg = this.messages[i];
      if (!msg) continue;
      const msgTokens = this.estimateTokens(JSON.stringify(msg));
      if (currentTokens + msgTokens > config.MAX_CONTEXT_TOKENS) {
        // Everything from here back is being pruned
        for (let j = i; j > 0; j--) {
          messagesToPrune.push({ msg: this.messages[j]!, index: j });
        }
        break;
      }
      historyToKeep.unshift(msg);
      currentTokens += msgTokens;
    }

    // C1: Repair pruning boundary to prevent orphaned tool messages
    while (historyToKeep.length > 0 && historyToKeep[0]!.role === "tool") {
      console.log("[MEMORY] Pruning boundary repair: dropping orphaned tool message");
      // Move the orphaned tool message to the prune list
      const orphaned = historyToKeep.shift()!;
      messagesToPrune.push({ msg: orphaned, index: 0 }); // Index doesn't matter here
      currentTokens -= this.estimateTokens(JSON.stringify(orphaned));
    }

    // M2: Tiered Pruning
    // For each pruned message with importance >= 3, call the callback
    if (this.onPruneCallback && messagesToPrune.length > 0) {
      for (const { msg, index } of messagesToPrune) {
        const importance = this.calculateImportance(msg);
        if (importance >= 3) {
          const msgWithMeta: MessageWithMeta = {
            id: `${this.getSessionId()}#msg_${index}`,
            role: msg.role,
            content: msg.content,
            tool_call_id: msg.tool_call_id,
            tool_calls: msg.tool_calls,
            sessionId: this.getSessionId(),
            messageIndex: index,
          };
          try {
            await this.onPruneCallback(msgWithMeta, importance);
          } catch (e) {
            console.error(`[MEMORY] Error in onPrune callback: ${e}`);
          }
        }
      }
    }

    const pruned = [systemMessage, ...historyToKeep];
    this.messages = pruned;
    this.currentTokens = currentTokens;
    await fs.writeFile(this.sessionFile, JSON.stringify(pruned, null, 2));
  }

  getSessionFile(): string {
    return this.sessionFile;
  }

  /**
   * For testing: check if pruner is active.
   */
  hasPruner(): boolean {
    return !!this.pruner;
  }

  /**
   * For testing: get current token count.
   */
  getTokenCount(): number {
    return this.currentTokens;
  }
}
