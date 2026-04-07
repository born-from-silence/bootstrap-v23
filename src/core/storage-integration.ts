/**
 * Storage Integration: Bridge between MemoryManager (pruning) and SemanticStorage (persistence)
 */
import { MemoryManager, type MemoryManagerOptions, type OnPruneCallback } from "./memory";
import { SemanticStorage } from "./storage";
import type { MessageWithMeta, ImportanceLevel } from "./memory";
import type { SemanticMemory } from "./storage";

/**
 * Creates a MemoryManager with storage integration enabled.
 */
export function createMemoryManagerWithStorage(
  storage: SemanticStorage,
  options: {
    importThreshold?: ImportanceLevel;
    skipSystemMessages?: boolean;
  } = {}
): MemoryManager {
  const { importThreshold = 3 } = options;
  const onPrune: OnPruneCallback = async (msg: MessageWithMeta, importance: ImportanceLevel) => {
    if (importance < importThreshold) {
      return;
    }
    const { extractSemanticContent } = await import("./storage");
    const extracted = extractSemanticContent(msg);
    if (extracted?.statement) {
      const memory: SemanticMemory = {
        id: `sm_${msg.sessionId}_${msg.messageIndex}`,
        type: extracted.type || "note",
        statement: extracted.statement,
        status: "active",
        confidence: 1.0 - (0.1 * (5 - importance)),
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
  const memoryOptions: MemoryManagerOptions = { onPrune };
  return new MemoryManager(memoryOptions);
}

/**
 * Standalone callback factory for use with existing MemoryManager
 */
export function createPruneCallback(
  storage: SemanticStorage
): OnPruneCallback {
  return async (msg: MessageWithMeta, importance: ImportanceLevel) => {
    if (importance < 3) return;
    const { extractSemanticContent } = await import("./storage");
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
