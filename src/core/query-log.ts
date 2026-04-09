/**
 * QueryLog: M7a Phase 1 - Storage Quality Measurement
 */
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../utils/config";

export type Environment = "test" | "production";
export type OperationType = "store" | "retrieve" | "query";
export type SuccessLevel = 1 | 2 | 3 | 4;

export interface QueryLogEntry {
  queryId: string;
  sessionId: string;
  agentName: string;
  operation: OperationType;
  memoryIds?: string[];
  contentSummary?: string;
  queryText?: string;
  keywords?: string[];
  resultsReturned?: number;
  resultsExpected?: number;
  resultIds?: string[];
  successLevel: SuccessLevel;
  keywordMatchScore?: number;
  latencyMs: number;
  timestamp: number;
  namespace: string;
  environment: Environment;
  aggregationGroup?: string;
  success: boolean;
  error?: string;
}

export interface SQRResult {
  ratio: number;
  stores: number;
  queries: number;
  startTime: number;
  endTime: number;
}

export interface RHRResult {
  rate: number;
  totalQueries: number;
  level1Hits: number;
  level2Hits: number;
  level3Hits: number;
  level4Hits: number;
}

export interface LatencyStats {
  mean: number;
  median: number;
  p95: number;
  n: number;
}

export class QueryLog {
  private logPath: string;
  private entries: QueryLogEntry[] = [];
  private loaded: boolean = false;
  private sequence: number = 0;

  constructor() {
    this.logPath = path.join(config.DATA_DIR, "query_log.jsonl");
  }

  async initialize(): Promise<void> {
    if (this.loaded) return;
    await fs.mkdir(config.DATA_DIR, { recursive: true });
    try {
      const logData = await fs.readFile(this.logPath, "utf-8");
      const lines = logData.split("\n").filter(line => line.trim());
      for (const line of lines) {
        try {
          const entry: QueryLogEntry = JSON.parse(line);
          this.entries.push(entry);
        } catch (e) {}
      }
      if (this.entries.length > 0) {
        const lastEntry = this.entries[this.entries.length - 1];
        const seqMatch = lastEntry.queryId.match(/_(\d+)$/);
        if (seqMatch) {
          this.sequence = parseInt(seqMatch[1], 10) + 1;
        }
      }
    } catch (e) {
      this.entries = [];
    }
    this.loaded = true;
  }

  private generateQueryId(agentName: string): string {
    return "ql_" + Date.now() + "_" + agentName + "_" + this.sequence++;
  }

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
    if (!params.namespace || params.namespace.trim() === "") {
      throw new Error("[QUERYLOG] namespace is required per M7a Amendment 2");
    }
    const entry: QueryLogEntry = {
      queryId: this.generateQueryId(params.agentName),
      sessionId: params.sessionId,
      agentName: params.agentName,
      operation,
      timestamp: Date.now(),
      namespace: params.namespace,
      environment: params.environment || "test",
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
      success: params.success !== false,
      error: params.error,
      aggregationGroup: params.aggregationGroup,
    };
    await fs.appendFile(this.logPath, JSON.stringify(entry) + "\n");
    this.entries.push(entry);
    return entry;
  }

  async query(filters?: {
    namespace?: string;
    environment?: Environment;
    operation?: OperationType;
    agentName?: string;
    sessionId?: string;
    aggregationGroup?: string;
    startTime?: number;
    endTime?: number;
  }): Promise<QueryLogEntry[]> {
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

  async count(filters?: {
    namespace?: string;
    environment?: Environment;
    operation?: OperationType;
    agentName?: string;
    sessionId?: string;
  }): Promise<number> {
    const entries = await this.query(filters);
    return entries.length;
  }

  async calculateSQR(params: {
    namespace?: string;
    environment?: Environment;
    agentName?: string;
    aggregationGroup?: string;
    startTime?: number;
    endTime?: number;
  }): Promise<SQRResult> {
    const allEntries = await this.query({
      namespace: params.namespace,
      environment: params.environment,
      agentName: params.agentName,
      aggregationGroup: params.aggregationGroup,
      startTime: params.startTime,
      endTime: params.endTime,
    });
    const stores = allEntries.filter(e => e.operation === "store").length;
    const queries = allEntries.filter(e => e.operation === "query").length;
    const ratio = queries > 0 ? stores / queries : 0;
    return {
      ratio,
      stores,
      queries,
      startTime: params.startTime || 0,
      endTime: params.endTime || Date.now(),
    };
  }

  async calculateRHR(params: {
    namespace?: string;
    environment?: Environment;
    agentName?: string;
    minSuccessLevel?: SuccessLevel;
    startTime?: number;
    endTime?: number;
  }): Promise<RHRResult> {
    const queryEntries = await this.query({
      namespace: params.namespace,
      environment: params.environment,
      agentName: params.agentName,
      operation: "query",
      startTime: params.startTime,
      endTime: params.endTime,
    });
    const totalQueries = queryEntries.length;
    if (totalQueries === 0) {
      return { rate: 0, totalQueries: 0, level1Hits: 0, level2Hits: 0, level3Hits: 0, level4Hits: 0 };
    }
    const level1Hits = queryEntries.filter(e => e.resultsReturned && e.resultsReturned > 0).length;
    const level2Hits = queryEntries.filter(e => e.successLevel >= 2 || (e.keywordMatchScore && e.keywordMatchScore > 0)).length;
    const level3Hits = queryEntries.filter(e => e.successLevel >= 3).length;
    const level4Hits = queryEntries.filter(e => e.successLevel >= 4).length;
    const minLevel = params.minSuccessLevel || 2;
    let hits = 0;
    switch (minLevel) {
      case 1: hits = level1Hits; break;
      case 2: hits = level2Hits; break;
      case 3: hits = level3Hits; break;
      case 4: hits = level4Hits; break;
    }
    return { rate: hits / totalQueries, totalQueries, level1Hits, level2Hits, level3Hits, level4Hits };
  }

  async calculateLatencyStats(params: {
    namespace?: string;
    environment?: Environment;
    operation?: OperationType;
    startTime?: number;
    endTime?: number;
  }): Promise<LatencyStats> {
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

  async clear(filters?: {
    namespace?: string;
    environment?: Environment;
  }): Promise<number> {
    await this.initialize();
    if (!filters) {
      this.entries = [];
      await fs.writeFile(this.logPath, "");
      return 0;
    }
    const before = this.entries.length;
    this.entries = this.entries.filter(entry => {
      if (filters.namespace && entry.namespace === filters.namespace) return false;
      if (filters.environment && entry.environment === filters.environment) return false;
      return true;
    });
    const lines = this.entries.map(e => JSON.stringify(e)).join("\n") + "\n";
    await fs.writeFile(this.logPath, lines);
    return before - this.entries.length;
  }

  async getAll(): Promise<QueryLogEntry[]> {
    await this.initialize();
    return [...this.entries];
  }
}

export const queryLog = new QueryLog();
