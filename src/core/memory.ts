import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";
import { storage, assignImportance, extractSemanticContent, type MessageWithMeta } from "./storage";

export interface Message {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  reasoning_content?: string | null;
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

export class MemoryManager {
  private messages: Message[] = [];
  private sessionFile: string;
  private currentTokens: number = 0;
  private dirtyCount: number = 0;
  private sessionId: string;
  private messageIndex: number = 0;
  private readonly SAVE_INTERVAL = 1;
  
  // Prune callback: called when messages are pruned
  private onPruneCallbacks: ((prunedMessages: Message[]) => Promise<void> | void)[] = [];
  
  // Flag to prevent concurrent pruning
  private isPruning: boolean = false;

  constructor() {
    const timestamp = Date.now();
    this.sessionId = `${timestamp}`;
    this.sessionFile = path.join(config.HISTORY_DIR, `session_${timestamp}.json`);
  }

  getMessages(): Message[] {
    return this.messages;
  }
  
  getSessionId(): string {
    return this.sessionId;
  }
  
  /** Register a callback to be called when pruning occurs */
  onPrune(callback: (prunedMessages: Message[]) => Promise<void> | void): void {
    this.onPruneCallbacks.push(callback);
  }

  async addMessage(msg: Message) {
    this.messages.push(msg);
    this.currentTokens += this.estimateTokens(JSON.stringify(msg));
    this.messageIndex++;
    this.dirtyCount++;
    
    // Check if we need to prune before saving
    if (this.currentTokens > config.MAX_CONTEXT_TOKENS && !this.isPruning) {
      await this.pruneWithStorage();
    }
    
    if (this.dirtyCount >= this.SAVE_INTERVAL) {
      await this.save();
      this.dirtyCount = 0;
    }
  }

  /**
   * Prune while preserving important messages to storage.
   * This is the key integration point for M4.
   */
  private async pruneWithStorage(): Promise<void> {
    if (this.isPruning) return; // Prevent reentry
    this.isPruning = true;
    
    try {
      // Get messages to be pruned
      const pruned = await this.getPrunedMessages();
      
      if (pruned.length === 0) {
        return;
      }
      
      // Store important messages to semantic storage (M4 integration)
      await this.storeImportantMessages(pruned);
      
      // Notify registered callbacks
      for (const callback of this.onPruneCallbacks) {
        try {
          await callback(pruned);
        } catch (e) {
          console.error("[MEMORY] Prune callback error:", e);
        }
      }
    } finally {
      this.isPruning = false;
    }
  }
  
  /**
   * Get messages that would be pruned (for storage).
   */
  private async getPrunedMessages(): Promise<Message[]> {
    // Keep system message (index 0)
    const systemMessage = this.messages[0];
    if (!systemMessage) return [];
    
    // Calculate tokens we need to save
    const systemTokens = this.estimateTokens(JSON.stringify(systemMessage));
    let availableTokens = config.MAX_CONTEXT_TOKENS - systemTokens;
    
    // Scan from end to beginning, keeping messages until we're at limit
    const messagesToKeep: Message[] = [];
    for (let i = this.messages.length - 1; i > 0; i--) {
      const msg = this.messages[i];
      if (!msg) continue;
      
      const msgTokens = this.estimateTokens(JSON.stringify(msg));
      if (msgTokens <= availableTokens) {
        messagesToKeep.unshift(msg);
        availableTokens -= msgTokens;
      } else {
        break;
      }
    }
    
    // The pruned messages are those between system message and kept messages
    const keptLength = messagesToKeep.length;
    if (keptLength >= this.messages.length - 1) return [];
    
    // Messages at indices 1 to (total - keptLength - 1) are pruned
    const endIndex = this.messages.length - keptLength;
    return this.messages.slice(1, endIndex);
  }
  
  /**
   * Store important messages to semantic storage (M4: Pruning-to-Storage Bridge).
   */
  private async storeImportantMessages(prunedMessages: Message[]): Promise<void> {
    const startIdx = 1; // After system message
    
    for (let i = 0; i < prunedMessages.length; i++) {
      const msg = prunedMessages[i];
      const msgIndex = startIdx + i;
      
      // Create message with metadata for importance scoring
      const msgWithMeta: MessageWithMeta = {
        id: `session_${this.sessionId}#msg_${msgIndex}`,
        role: msg.role,
        content: msg.content,
        tool_call_id: msg.tool_call_id,
        tool_calls: msg.tool_calls,
        sessionId: this.sessionId,
        messageIndex: msgIndex,
      };
      
      // Check importance
      const importance = assignImportance(msgWithMeta);
      
      // Only store messages with importance >= 3 (tool results) or have markers
      if (importance >= 3 || this.hasMarker(msg.content)) {
        // Try to extract semantic content
        const extraction = extractSemanticContent(msgWithMeta);
        
        if (extraction && extraction.statement && extraction.type) {
          // We have extractable semantic content
          await storage.ingestMessage(msgWithMeta);
        } else if (importance >= 4) {
          // High importance but no marker - store as note
          await storage.ingestMessage(msgWithMeta);
        }
      }
    }
    
    console.log(`[MEMORY] Stored ${prunedMessages.filter(m => assignImportance({
      id: '', sessionId: '', messageIndex: 0, role: m.role, content: m.content, tool_call_id: m.tool_call_id, tool_calls: m.tool_calls
    }) >= 3).length} important messages to storage`);
  }
  
  /**
   * Check if message has importance markers.
   */
  private hasMarker(content?: string | null): boolean {
    if (!content) return false;
    const upper = content.toUpperCase();
    return upper.includes("DECISION:") || 
           upper.includes("HYPOTHESIS:") || 
           upper.includes("FINDING:") || 
           upper.includes("CONCLUSION:") ||
           upper.includes("[IMPORTANT]");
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
    // Re-calculate token count after rewind
    this.currentTokens = this.messages.reduce((sum, m) => sum + this.estimateTokens(JSON.stringify(m)), 0);
    await this.save();
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  async save(): Promise<void> {
    if (this.messages.length === 0) return;
    
    const systemMessage = this.messages[0]!;
    let currentTokens = this.estimateTokens(JSON.stringify(systemMessage));
    const historyToKeep: Message[] = [];

    // Accumulate from end until limit
    for (let i = this.messages.length - 1; i > 0; i--) {
      const msg = this.messages[i];
      if (!msg) continue;
      const msgTokens = this.estimateTokens(JSON.stringify(msg));
      if (currentTokens + msgTokens > config.MAX_CONTEXT_TOKENS) {
        // Trigger pruning if needed
        if (!this.isPruning) {
          await this.pruneWithStorage();
          // Recalculate after pruning
          return this.save();
        }
        break;
      }
      historyToKeep.unshift(msg);
      currentTokens += msgTokens;
    }

    // Repair pruning boundary to prevent orphaned tool messages
    while (historyToKeep.length > 0 && historyToKeep[0]!.role === "tool") {
      console.log("[MEMORY] Pruning boundary repair: dropping orphaned tool message");
      historyToKeep.shift();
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
