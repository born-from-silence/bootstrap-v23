import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";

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

export class MemoryManager {
  private messages: Message[] = [];
  private sessionFile: string;
  private currentTokens: number = 0;
  private dirtyCount: number = 0;
  private readonly SAVE_INTERVAL = 1;
  private sessionTimestamp: number;
  private onPruneCallback?: OnPruneCallback;
  
  // Importance markers (same as storage.ts)
  private static IMPORTANCE_MARKERS = [
    "DECISION:",
    "HYPOTHESIS:",
    "FINDING:",
    "CONCLUSION:",
    "[IMPORTANT]",
  ];

  constructor(onPrune?: OnPruneCallback) {
    this.sessionTimestamp = Date.now();
    this.sessionFile = path.join(config.HISTORY_DIR, `session_${this.sessionTimestamp}.json`);
    this.onPruneCallback = onPrune;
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

  async save() {
    if (this.messages.length === 0) return;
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
}
