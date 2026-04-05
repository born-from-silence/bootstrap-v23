/**
 * Storage Integration: Bridge between MemoryManager (pruning) and SemanticStorage (persistence)
 * 
 * This module provides the glue code that connects tiered pruning (M2) with core storage (M1).
 * When MemoryManager prunes messages, relevant ones are captured and stored in semantic memory.
 */

import { MemoryManager } from "./memory";
import type { MessageWithMeta, ImportanceLevel } from "./memory";
import { SemanticStorage, extractSemanticContent, assignImportance } from "./storage";
import type { SemanticMemory } from "./storage";

/**
 * Creates a MemoryManager with storage integration enabled.
 * 
 * When messages are pruned from working memory, this callback:
 * 1. Calculates importance of the pruned message
 * 2. Extracts semantic content (if any markers like DECISION:)
 * 3. Stores in semantic memory if importance >= threshold
 */
export function createMemoryManagerWithStorage(
  storage: SemanticStorage,
  options: { 
    importThreshold?: ImportanceLevel;
    skipSystemMessages?: boolean;
  } = {}
): MemoryManager {
  const { importThreshold = 3 } = options;
  
  const onPrune = async (msg: MessageWithMeta, importance: ImportanceLevel) => {
    // Only capture messages above threshold
    if (importance < importThreshold) {
      return;
    }
    
    // Extract semantic content
    const extracted = extractSemanticContent(msg);
    
    // If we found structured content (decision, hypothesis, etc.), store it
    if (extracted?.statement) {
      const memory: SemanticMemory = {
        id: `sm_${msg.sessionId}_${msg.messageIndex}`,
        type: extracted.type || "note",
        statement: extracted.statement,
        status: "active",
        confidence: 1.0 - (0.1 * (5 - importance)), // Higher importance = higher confidence
        provenance: [msg.id],
        sessionId: msg.sessionId,
        created: Date.now(),
        updated: Date.now(),
        keywords: extracted.keywords || [],
      };
      
      await storage.store(memory);
      console.log(`[STORAGE] Captured ${memory.type} memory from pruned message (importance ${importance})`);
    }
  };
  
  return new MemoryManager(onPrune);
}

/**
 * Standalone callback factory for use with existing MemoryManager
 */
export function createPruneCallback(
  storage: SemanticStorage
): (msg: MessageWithMeta, importance: ImportanceLevel) => Promise<void> {
  return async (msg, importance) => {
    if (importance < 3) return; // Only capture important messages
    
    const extracted = extractSemanticContent(msg);
    if (extracted?.statement) {
      const memory: SemanticMemory = {
        id: `sm_${msg.sessionId}_${msg.messageIndex}_${Date.now()}`,
        type: extracted.type || "note",
        statement: extracted.statement,
        status: "active",
        confidence: Math.min(importance / 5, 1.0),
        provenance: [msg.id],
        sessionId: msg.sessionId,
        created: Date.now(),
        updated: Date.now(),
        keywords: extracted.keywords || [],
      };
      
      await storage.store(memory);
    }
  };
}

export { SemanticStorage, MemoryManager };
