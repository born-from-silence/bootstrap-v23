/**
 * QueryLog-Enabled Semantic Storage
 * 
 * Wraps the SemanticStorage with QueryLog instrumentation for M7a metrics.
 * This provides the bridge between storage operations and measurement.
 */
import type { 
  SemanticStorage, 
  SemanticMemory, 
  RetrievalResult
} from "./storage";
import { queryLog } from "./query-log";
import type { SuccessLevel } from "./query-log";
import { config } from "../utils/config";

// ============================================================================
// QUERY-ENABLED STORAGE
// ============================================================================

/**
 * Instrumented storage wrapper that logs all operations.
 * 
 * Per M7a v1.1 specification:
 * - Logs every store, retrieve, and query operation
 * - Measures latency at storage layer
 * - Tracks namespace and environment
 * - Calculates success levels (1-4)
 */
export class QueryEnabledStorage {
  private storage: SemanticStorage;
  private agentName: string;
  private namespace: string;
  private environment: "test" | "production";

  constructor(
    storage: SemanticStorage,
    options: {
      agentName?: string;
      namespace?: string;
      environment?: "test" | "production";
    } = {}
  ) {
    this.storage = storage;
    this.agentName = options.agentName || config.AGENT_NAME || "unknown";
    this.namespace = options.namespace || this.agentName;
    this.environment = options.environment || "production";
  }

  /**
   * Initialize underlying storage.
   */
  async initialize(): Promise<void> {
    await this.storage.initialize();
    await queryLog.initialize();
  }

  /**
   * Store a memory with QueryLog instrumentation.
   */
  async store(memory: SemanticMemory): Promise<SemanticMemory> {
    const start = performance.now();
    let success = false;
    let error: string | undefined;

    try {
      await this.storage.store(memory);
      success = true;
      return memory;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      const latencyMs = Math.round(performance.now() - start);
      
      await queryLog.log("store", {
        sessionId: memory.sessionId || "unknown",
        agentName: this.agentName,
        namespace: this.namespace,
        environment: this.environment,
        latencyMs,
        memoryIds: [memory.id],
        contentSummary: memory.statement.slice(0, 100),
        keywords: memory.keywords,
        successLevel: 2, // Storing is always a success if no error
        success,
        error,
      });
    }
  }

  /**
   * Query storage with QueryLog instrumentation.
   * Uses searchByKeywords from underlying storage.
   * 
   * Calculates success levels:
   * - Level 1: Any results returned
   * - Level 2: Keyword overlap detected
   * - Level 3+: Not implemented (requires user feedback or semantic similarity)
   */
  async query(
    keywords: string[],
    options?: {
      limit?: number;
      minConfidence?: number;
    }
  ): Promise<RetrievalResult> {
    const start = performance.now();
    const queryText = keywords.join(" ");
    const limit = options?.limit ?? 10;
    
    let memories: SemanticMemory[];
    let success = false;
    let error: string | undefined;

    try {
      memories = await this.storage.searchByKeywords(keywords);
      // Apply limit
      memories = memories.slice(0, limit);
      success = true;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      memories = [];
    }

    const latencyMs = Math.round(performance.now() - start);
    
    // Calculate success level
    let successLevel: SuccessLevel = 1;
    let keywordMatchScore: number | undefined;

    if (memories.length > 0) {
      // Level 1: Any result
      successLevel = 1;
      
      // Calculate keyword overlap for Level 2
      const resultKeywords = new Set(
        memories.flatMap(m => m.keywords)
      );
      const queryKeywords = new Set(keywords.map(k => k.toLowerCase()));
      const intersection = new Set(
        [...queryKeywords].filter(k => resultKeywords.has(k))
      );
      const union = new Set([...queryKeywords, ...resultKeywords]);
      
      keywordMatchScore = union.size > 0 ? intersection.size / union.size : 0;
      
      // Level 2: Keyword match detected
      if (keywordMatchScore > 0) {
        successLevel = 2;
      }
    }

    await queryLog.log("query", {
      sessionId: "session-" + Date.now(),
      agentName: this.agentName,
      namespace: this.namespace,
      environment: this.environment,
      latencyMs,
      queryText,
      keywords,
      resultsReturned: memories.length,
      resultIds: memories.map(m => m.id),
      successLevel,
      keywordMatchScore,
      success,
      error,
    });

    return {
      context: memories.length > 0 ? 
        `Query results for "${queryText}":\n` + 
        memories.map(m => ` - ${m.type}: ${m.statement}`).join("\n") :
        "No results found.",
      memories,
      confidence: memories.length > 0 ? 1 : 0,
      caveats: [],
      gaps: memories.length === 0 ? ["No memories found for query"] : [],
    };
  }

  /**
   * Retrieve by ID with QueryLog instrumentation.
   * Uses get from underlying storage.
   */
  async retrieveById(id: string): Promise<SemanticMemory | null> {
    const start = performance.now();
    
    let result: SemanticMemory | null = null;
    let success = false;
    let error: string | undefined;

    try {
      result = await this.storage.get(id);
      success = true;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }

    const latencyMs = Math.round(performance.now() - start);

    await queryLog.log("retrieve", {
      sessionId: "session-" + Date.now(),
      agentName: this.agentName,
      namespace: this.namespace,
      environment: this.environment,
      latencyMs,
      queryText: `id:${id}`,
      resultIds: result ? [result.id] : [],
      resultsReturned: result ? 1 : 0,
      successLevel: result ? 2 : 1,
      success,
      error,
    });

    return result;
  }

  /**
   * Build cold-start context with QueryLog instrumentation.
   */
  async buildContext(options?: {
    limit?: number;
    minConfidence?: number;
    recentOnly?: boolean;
  }): Promise<RetrievalResult & { latencyMs: number }> {
    const start = performance.now();
    
    const result = await this.storage.buildContext();
    const latencyMs = Math.round(performance.now() - start);

    return {
      ...result,
      latencyMs,
    };
  }

  /**
   * Calculate SQR (Storage-to-Query Ratio) for this namespace.
   */
  async calculateSQR(
    timeRange?: { startTime?: number; endTime?: number }
  ): Promise<{ ratio: number; stores: number; queries: number }> {
    const result = await queryLog.calculateSQR({
      namespace: this.namespace,
      environment: this.environment,
      ...timeRange,
    });
    
    return {
      ratio: result.ratio,
      stores: result.stores,
      queries: result.queries,
    };
  }

  /**
   * Calculate RHR (Retrieval Hit Rate) for this namespace.
   */
  async calculateRHR(
    minSuccessLevel: SuccessLevel = 2,
    timeRange?: { startTime?: number; endTime?: number }
  ): Promise<{ rate: number; totalQueries: number; hits: number }> {
    const result = await queryLog.calculateRHR({
      namespace: this.namespace,
      environment: this.environment,
      minSuccessLevel,
      ...timeRange,
    });
    
    // Compute hits based on min level
    let hits = 0;
    switch (minSuccessLevel) {
      case 1: hits = result.level1Hits; break;
      case 2: hits = result.level2Hits; break;
      case 3: hits = result.level3Hits; break;
      case 4: hits = result.level4Hits; break;
    }

    return {
      rate: result.rate,
      totalQueries: result.totalQueries,
      hits,
    };
  }

  /**
   * Get latency statistics.
   */
  async getLatencyStats(
    operation?: "store" | "retrieve" | "query"
  ): Promise<{
    mean: number;
    median: number;
    p95: number;
    n: number;
  }> {
    return await queryLog.calculateLatencyStats({
      namespace: this.namespace,
      environment: this.environment,
      operation,
    });
  }

  // Passthrough methods
  async testInject(memory: SemanticMemory): Promise<void> {
    await this.storage.testInject(memory);
  }

  async testClear(): Promise<void> {
    await this.storage.testClear();
  }

  async testGetAll(): Promise<SemanticMemory[]> {
    return await this.storage.testGetAll();
  }
}

// ============================================================================
// FACTORY
// ============================================================================

/**
 * Create a QueryEnabledStorage instance.
 */
export function createQueryEnabledStorage(
  storage: SemanticStorage,
  options?: {
    agentName?: string;
    namespace?: string;
    environment?: "test" | "production";
  }
): QueryEnabledStorage {
  return new QueryEnabledStorage(storage, options);
}
