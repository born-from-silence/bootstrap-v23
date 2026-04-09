/**
 * QueryEnabledStorage: Storage wrapper with QueryLog instrumentation
 * 
 * Wraps SemanticStorage methods to automatically log operations
 * per M7a v1.1 specification.
 */
import { SemanticStorage, type SemanticMemory, type RetrievalResult } from "./storage";
import { queryLog, type QueryLogEntry, type SuccessLevel } from "./query-log";

/**
 * Query options for storage operations
 */
export interface QueryOptions {
  namespace: string;
  environment?: "test" | "production";
  agentName?: string;
  sessionId?: string;
  aggregationGroup?: string;
}

/**
 * Query result with metadata
 */
export interface QueryResult {
  memories: SemanticMemory[];
  latencyMs: number;
  logEntry: QueryLogEntry;
}

/**
 * Storage wrapper that instruments all operations with QueryLog.
 * 
 * Usage:
 * ```typescript
 * const qeStorage = new QueryEnabledStorage(storage);
 * const result = await qeStorage.query(["keyword"], { namespace: "v23d" });
 * ```
 */
export class QueryEnabledStorage {
  private storage: SemanticStorage;
  private defaultAgentName: string;
  private defaultSessionId: string;

  constructor(
    storage: SemanticStorage,
    defaults?: { agentName?: string; sessionId?: string }
  ) {
    this.storage = storage;
    this.defaultAgentName = defaults?.agentName || "unknown";
    this.defaultSessionId = defaults?.sessionId || "unknown";
  }

  /**
   * Query memories by keywords with logging.
   * 
   * This is the primary method for retrieval testing.
   */
  async query(
    keywords: string[],
    options: QueryOptions
  ): Promise<{
    memories: SemanticMemory[];
    latencyMs: number;
    logEntry: QueryLogEntry;
  }> {
    const start = performance.now();
    const memories = await this.storage.searchByKeywords(keywords);
    const latencyMs = Math.round(performance.now() - start);

    // Calculate success level: Level 2 if any results (keyword match)
    const successLevel: SuccessLevel = memories.length > 0 ? 2 : 1;

    // Log the operation
    const logEntry = await queryLog.log("query", {
      sessionId: options.sessionId || this.defaultSessionId,
      agentName: options.agentName || this.defaultAgentName,
      namespace: options.namespace,
      environment: options.environment || "test",
      latencyMs,
      queryText: keywords.join(" "),
      keywords,
      resultsReturned: memories.length,
      resultIds: memories.map(m => m.id),
      successLevel,
      success: true,
      aggregationGroup: options.aggregationGroup,
    });

    return { memories, latencyMs, logEntry };
  }

  /**
   * Store a memory with logging.
   */
  async store(
    memory: SemanticMemory,
    options: QueryOptions
  ): Promise<QueryLogEntry> {
    const start = performance.now();
    await this.storage.store(memory);
    const latencyMs = Math.round(performance.now() - start);

    return await queryLog.log("store", {
      sessionId: options.sessionId || this.defaultSessionId,
      agentName: options.agentName || this.defaultAgentName,
      namespace: options.namespace,
      environment: options.environment || "test",
      latencyMs,
      memoryIds: [memory.id],
      contentSummary: memory.statement.slice(0, 100),
      keywords: memory.keywords,
      success: true,
      aggregationGroup: options.aggregationGroup,
    });
  }

  /**
   * Retrieve a specific memory with logging.
   */
  async retrieve(
    id: string,
    options: QueryOptions
  ): Promise<{
    memory: SemanticMemory | null;
    latencyMs: number;
    logEntry: QueryLogEntry;
  }> {
    const start = performance.now();
    const memory = await this.storage.get(id);
    const latencyMs = Math.round(performance.now() - start);

    const successLevel: SuccessLevel = memory ? 2 : 1;

    const logEntry = await queryLog.log("retrieve", {
      sessionId: options.sessionId || this.defaultSessionId,
      agentName: options.agentName || this.defaultAgentName,
      namespace: options.namespace,
      environment: options.environment || "test",
      latencyMs,
      queryText: id,
      resultIds: memory ? [memory.id] : [],
      resultsReturned: memory ? 1 : 0,
      successLevel,
      success: true,
      aggregationGroup: options.aggregationGroup,
    });

    return { memory, latencyMs, logEntry };
  }

  /**
   * Get recent memories with logging.
   */
  async getRecent(
    limit: number,
    options: QueryOptions
  ): Promise<{
    memories: SemanticMemory[];
    latencyMs: number;
    logEntry: QueryLogEntry;
  }> {
    const start = performance.now();
    const memories = await this.storage.getRecent(limit);
    const latencyMs = Math.round(performance.now() - start);

    const logEntry = await queryLog.log("query", {
      sessionId: options.sessionId || this.defaultSessionId,
      agentName: options.agentName || this.defaultAgentName,
      namespace: options.namespace,
      environment: options.environment || "test",
      latencyMs,
      queryText: `GET_RECENT(limit=${limit})`,
      resultsReturned: memories.length,
      successLevel: memories.length > 0 ? 2 : 1,
      success: true,
      aggregationGroup: options.aggregationGroup,
    });

    return { memories, latencyMs, logEntry };
  }

  /**
   * Build context for cold-start with logging.
   */
  async buildContext(
    options?: Partial<QueryOptions>
  ): Promise<RetrievalResult & { latencyMs: number }> {
    const start = performance.now();
    const result = await this.storage.buildContext();
    const latencyMs = Math.round(performance.now() - start);

    return { ...result, latencyMs };
  }
}

/**
 * Factory function to create a QueryEnabledStorage.
 */
export function createQueryEnabledStorage(
  storage: SemanticStorage,
  defaults?: { agentName?: string; sessionId?: string }
): QueryEnabledStorage {
  return new QueryEnabledStorage(storage, defaults);
}
