/**
 * QueryLog: M7a Phase 1 — Storage Quality Measurement
 * 
 * Tracks all storage operations with namespace isolation and environment separation.
 * Enables SQR (Storage-to-Query Ratio) and RHR (Retrieval Hit Rate) calculation.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";

// ============================================================================
// TYPES
// ============================================================================

/** Environment types for test/production separation */
export type Environment = "test" | "production";

/** Storage operation types */
export type OperationType = "store" | "retrieve" | "query";

/** Success levels for retrieval quality measurement */
export type SuccessLevel = 1 | 2 | 3 | 4;

/**
 * QueryLog entry per M7a v1.1 spec
 * Records every storage operation for metric calculation
 */
export interface QueryLogEntry {
  /** Unique identifier: ql_<timestamp>_<agent>_<seq> */
  queryId: string;
  /** Session identifier for aggregation */
  sessionId: string;
  /** Agent name performing the operation */
  agentName: string;
  /** Type of operation */
  operation: OperationType;
  /** Memory IDs stored (for store operations) */
  memoryIds?: string[];
  /** First 100 chars of content (for debugging) */
  contentSummary?: string;
  /** Query text (for retrieve/query operations) */
  queryText?: string;
  /** Keywords used for search */
  keywords?: string[];
  /** Number of results returned */
  resultsReturned?: number;
  /** Expected result count (ground truth for testing) */
  resultsExpected?: number;
  /** IDs of returned memories */
  resultIds?: string[];
  /** Success level per M7a v1.1 Amendment 1 */
  successLevel: SuccessLevel;
  /** Keyword overlap score (intersection / union) */
  keywordMatchScore?: number;
  /** Operation latency in milliseconds */
  latencyMs: number;
  /** Operation start timestamp */
  timestamp: number;
  /** Namespace for isolation (M6a, Amendment 2) */
  namespace: string;
  /** Environment for test/production separation (Amendment 2) */
  environment: Environment;
  /** Optional aggregation group for cross-namespace metrics */
  aggregationGroup?: string;
  /** Whether operation completed successfully */
  success: boolean;
  /** Error message if failed */
  error?: string;
}

/** SQR calculation result */
export interface SQRResult {
  /** Storage-to-Query Ratio: stored / queried */
  ratio: number;
  /** Total store operations */
  stores: number;
  /** Total query operations */
  queries: number;
  /** Time range of calculation */
  startTime: number;
  endTime: number;
}

/** RHR calculation result */
export interface RHRResult {
  /** Retrieval Hit Rate: successful / total */
  rate: number;
  /** Total query operations */
  totalQueries: number;
  /** Queries meeting Level 1 (any result) */
  level1Hits: number;
  /** Queries meeting Level 2 (keyword match) — target ≥ 0.9 */
  level2Hits: number;
  /** Queries meeting Level 3 (user marked relevant) */
  level3Hits: number;
  /** Queries meeting Level 4 (semantic similarity) */
  level4Hits: number;
}

/** Latency statistics */
export interface LatencyStats {
  /** Mean latency in ms */
  mean: number;
  /** Median latency in ms */
  median: number;
  /** 95th percentile latency in ms */
  p95: number;
  /** Sample size */
  n: number;
}

// ============================================================================
// QUERY LOG MANAGER
// ============================================================================

/**
 * QueryLog Manager - Records and queries storage operations
 * 
 * Design decisions:
 * - Append-only JSONL for durability and easy corruption recovery
 * - In-memory index for fast querying
 * - Automatic namespace isolation
 * - Environment separation (test vs production)
 */
export class QueryLog {
  private logPath: string;
  private entries: QueryLogEntry[] = [];
  private loaded: boolean = false;
  private sequence: number = 0;

  constructor() {
    // Store in data directory under agent namespace
    this.logPath = path.join(config.DATA_DIR, "query_log.jsonl");
  }

  /**
   * Initialize and load existing logs.
   */
  async initialize(): Promise<void> {
    if (this.loaded) return;

    // Ensure directory exists
    await fs.mkdir(config.DATA_DIR, { recursive: true });

    // Load existing log
    try {
      const logData = await fs.readFile(this.logPath, "utf-8");
      const lines = logData.split("\n").filter(line => line.trim());
      
      for (const line of lines) {
        try {
          const entry: QueryLogEntry = JSON.parse(line);
          this.entries.push(entry);
        } catch (e) {
          console.error(`[QUERYLOG] Skipping malformed entry: ${line.slice(0, 50)}`);
        }
      }

      // Set sequence based on highest existing
      if (this.entries.length > 0) {
        const lastEntry = this.entries[this.entries.length - 1];
        const seqMatch = lastEntry.queryId.match(/_(\d+)$/);
        if (seqMatch) {
          this.sequence = parseInt(seqMatch[1], 10) + 1;
        }
      }
    } catch (e) {
      // No existing log, start fresh
      this.entries = [];
    }

    this.loaded = true;
    console.log(`[QUERYLOG] Loaded ${this.entries.length} entries`);
  }

  /**
   * Generate unique query ID.
   */
  private generateQueryId(agentName: string): string {
    const ts = Date.now();
    const seq = this.sequence++;
    return `ql_${ts}_${agentName}_${seq}`;
  }

  /**
   * Log a storage operation.
   * 
   * @param operation - Type of operation
   * @param params - Operation parameters and context
   * @returns The created log entry
   * @throws Error if namespace is empty (required per Amendment 2)
   */
  async log(
    operation: OperationType,
    params: {
      sessionId: string;
      agentName: string;
      namespace: string;
      environment?: Environment;
      latencyMs: number;
      memoryIds?: string[];
      contentSummary?: string;
      queryText?: string;
      keywords?: string[];
      resultsReturned?: number;
      resultsExpected?: number;
      resultIds?: string[];
      successLevel?: SuccessLevel;
      keywordMatchScore?: number;
      success?: boolean;
      error?: string;
      aggregationGroup?: string;
    }
  ): Promise<QueryLogEntry> {
    await this.initialize();

    // Validation: namespace is mandatory per M7a v1.1 Amendment 2
    if (!params.namespace || params.namespace.trim() === "") {
      throw new Error("QueryLog entry rejected: namespace is required");
    }

    const entry: QueryLogEntry = {
      queryId: this.generateQueryId(params.agentName),
      sessionId: params.sessionId,
      agentName: params.agentName,
      operation,
      timestamp: Date.now(),
      namespace: params.namespace,
      environment: params.environment || "test", // Safe default per Amendment 2
      latencyMs: params.latencyMs,
      memoryIds: params.memoryIds,
      contentSummary: params.contentSummary,
      queryText: params.queryText,
      keywords: params.keywords,
      resultsReturned: params.resultsReturned,
      resultsExpected: params.resultsExpected,
      resultIds: params.resultIds,
      successLevel: params.successLevel || 1,
      keywordMatchScore: params.keywordMatchScore,
      success: params.success !== false, // Default true
      error: params.error,
      aggregationGroup: params.aggregationGroup,
    };

    // Append to file for durability
    await fs.appendFile(this.logPath, JSON.stringify(entry) + "\n");

    // Add to in-memory index
    this.entries.push(entry);

    return entry;
  }

  /**
   * Query log entries with filters.
   */
  async query(
    filters?: {
      namespace?: string;
      environment?: Environment;
      operation?: OperationType;
      agentName?: string;
      sessionId?: string;
      aggregationGroup?: string;
      startTime?: number;
      endTime?: number;
    }
  ): Promise<QueryLogEntry[]> {
    await this.initialize();

    return this.entries.filter(entry => {
      if (filters?.namespace && entry.namespace !== filters.namespace) return false;
      if (filters?.environment && entry.environment !== filters.environment) return false;
      if (filters?.operation && entry.operation !== filters.operation) return false;
      if (filters?.agentName && entry.agentName !== filters.agentName) return false;
      if (filters?.sessionId && entry.sessionId !== filters.sessionId) return false;
      if (filters?.aggregationGroup && entry.aggregationGroup !== filters.aggregationGroup) return false;
      if (filters?.startTime && entry.timestamp < filters.startTime) return false;
      if (filters?.endTime && entry.timestamp > filters.endTime) return false;
      return true;
    });
  }

  /**
   * Count entries matching filters.
   */
  async count(
    filters?: {
      namespace?: string;
      environment?: Environment;
      operation?: OperationType;
      agentName?: string;
      sessionId?: string;
    }
  ): Promise<number> {
    const entries = await this.query(filters);
    return entries.length;
  }

  /**
   * Calculate Storage-to-Query Ratio (SQR).
   * 
   * SQR = stores / queries
   * Target: ≈ 1.0 (we store roughly what we query)
   */
  async calculateSQR(
    params: {
      namespace?: string;
      environment?: Environment;
      agentName?: string;
      aggregationGroup?: string;
      startTime?: number;
      endTime?: number;
    }
  ): Promise<SQRResult> {
    const filters = {
      namespace: params.namespace,
      environment: params.environment,
      agentName: params.agentName,
      aggregationGroup: params.aggregationGroup,
      startTime: params.startTime,
      endTime: params.endTime,
    };

    const allEntries = await this.query(filters);
    const stores = allEntries.filter(e => e.operation === "store").length;
    const queries = allEntries.filter(e => e.operation === "query").length;

    // Default to 0 if no queries (avoid division by zero)
    const ratio = queries > 0 ? stores / queries : 0;

    return {
      ratio,
      stores,
      queries,
      startTime: params.startTime || 0,
      endTime: params.endTime || Date.now(),
    };
  }

  /**
   * Calculate Retrieval Hit Rate (RHR).
   * 
   * Per M7a v1.1 Amendment 1:
   * - Level 1: Any result returned
   * - Level 2: Keyword match (RHR target ≥ 0.9 applies here)
   * - Level 3: User marked relevant
   * - Level 4: Semantic similarity > threshold
   */
  async calculateRHR(
    params: {
      namespace?: string;
      environment?: Environment;
      agentName?: string;
      minSuccessLevel?: SuccessLevel;
      startTime?: number;
      endTime?: number;
    }
  ): Promise<RHRResult> {
    const filters = {
      namespace: params.namespace,
      environment: params.environment,
      agentName: params.agentName,
      startTime: params.startTime,
      endTime: params.endTime,
    };

    const queryEntries = await this.query({ ...filters, operation: "query" });
    const totalQueries = queryEntries.length;

    if (totalQueries === 0) {
      return {
        rate: 0,
        totalQueries: 0,
        level1Hits: 0,
        level2Hits: 0,
        level3Hits: 0,
        level4Hits: 0,
      };
    }

    const level1Hits = queryEntries.filter(e => e.resultsReturned && e.resultsReturned > 0).length;
    const level2Hits = queryEntries.filter(e => e.successLevel >= 2 || (e.keywordMatchScore && e.keywordMatchScore > 0)).length;
    const level3Hits = queryEntries.filter(e => e.successLevel >= 3).length;
    const level4Hits = queryEntries.filter(e => e.successLevel >= 4).length;

    // Default to Level 2 for RHR calculation per Amendment 1
    const minLevel = params.minSuccessLevel || 2;
    let hits = 0;
    switch (minLevel) {
      case 1: hits = level1Hits; break;
      case 2: hits = level2Hits; break;
      case 3: hits = level3Hits; break;
      case 4: hits = level4Hits; break;
    }

    return {
      rate: hits / totalQueries,
      totalQueries,
      level1Hits,
      level2Hits,
      level3Hits,
      level4Hits,
    };
  }

  /**
   * Calculate latency statistics.
   */
  async calculateLatencyStats(
    params: {
      namespace?: string;
      environment?: Environment;
      operation?: OperationType;
      startTime?: number;
      endTime?: number;
    }
  ): Promise<LatencyStats> {
    const entries = await this.query({
      namespace: params.namespace,
      environment: params.environment,
      operation: params.operation,
      startTime: params.startTime,
      endTime: params.endTime,
    });

    if (entries.length === 0) {
      return { mean: 0, median: 0, p95: 0, n: 0 };
    }

    const latencies = entries.map(e => e.latencyMs).sort((a, b) => a - b);
    const sum = latencies.reduce((a, b) => a + b, 0);
    const mean = sum / latencies.length;
    const median = latencies[Math.floor(latencies.length / 2)];
    const p95Index = Math.floor(latencies.length * 0.95);
    const p95 = latencies[Math.min(p95Index, latencies.length - 1)];

    return { mean, median, p95, n: latencies.length };
  }

  /**
   * Clear logs (mainly for testing).
   */
  async clear(
    filters?: {
      namespace?: string;
      environment?: Environment;
    }
  ): Promise<number> {
    await this.initialize();

    if (!filters) {
      // Clear all
      this.entries = [];
      await fs.writeFile(this.logPath, "");
      return 0;
    }

    // Filter out entries to keep
    const before = this.entries.length;
    this.entries = this.entries.filter(entry => {
      if (filters.namespace && entry.namespace === filters.namespace) return false;
      if (filters.environment && entry.environment === filters.environment) return false;
      return true;
    });

    // Rewrite file
    const lines = this.entries.map(e => JSON.stringify(e)).join("\n") + "\n";
    await fs.writeFile(this.logPath, lines);

    return before - this.entries.length;
  }

  /**
   * Get all entries (for debugging).
   */
  async getAll(): Promise<QueryLogEntry[]> {
    await this.initialize();
    return [...this.entries];
  }
}

// ============================================================================
// GLOBAL INSTANCE
// ============================================================================

/** Singleton QueryLog instance */
const queryLog = new QueryLog();

export { queryLog };
