/**
 * Query Memory Tool
 * 
 * Shell-accessible query interface for semantic memory storage.
 * Addresses cold-start recall gap: semantic storage exists but isn't queryable
 * from shell without module loading issues.
 * 
 * Research Finding: H-RS-002 validation showed checkpoints work,
 * but semantic storage needs shell-accessible queries.
 */

import { SemanticStorage } from "../../core/storage";
import type { SemanticMemory, SemanticType } from "../../core/storage";

export interface QueryMemoryInput {
  /** Query type: 'type', 'keyword', 'recent', 'summary' */
  queryType: "type" | "keyword" | "recent" | "summary" | "session";
  /** For type queries: decision|hypothesis|finding|question|action|note */
  memoryType?: SemanticType;
  /** For keyword queries: search term */
  keyword?: string;
  /** For session queries: session ID substring */
  sessionId?: string;
  /** Maximum results to return */
  limit?: number;
}

export interface QueryMemoryOutput {
  query: string;
  count: number;
  memories: Array<{
    id: string;
    type: SemanticType;
    statement: string;
    confidence: number;
    sessionId: string;
    created: string;
    keywords: string[];
  }>;
  summary?: string;
}

/**
 * Query semantic memory storage
 */
export async function queryMemory(
  input: QueryMemoryInput
): Promise<QueryMemoryOutput> {
  const storage = new SemanticStorage();
  const memories = await storage.testGetAll();
  const limit = input.limit ?? 10;

  let filtered = memories;
  let queryDesc = "";

  switch (input.queryType) {
    case "type":
      if (input.memoryType) {
        filtered = memories.filter(m => m.type === input.memoryType);
        queryDesc = `type:${input.memoryType}`;
      }
      break;
    case "keyword":
      if (input.keyword) {
        const kw = input.keyword.toLowerCase();
        filtered = memories.filter(m =>
          m.keywords.some(k => k.toLowerCase().includes(kw)) ||
          m.statement.toLowerCase().includes(kw)
        );
        queryDesc = `keyword:"${input.keyword}"`;
      }
      break;
    case "session":
      if (input.sessionId) {
        filtered = memories.filter(m =>
          m.sessionId.toLowerCase().includes(input.sessionId!.toLowerCase())
        );
        queryDesc = `session:"${input.sessionId}"`;
      }
      break;
    case "recent":
      filtered = [...memories].sort((a, b) => b.created - a.created);
      queryDesc = "recent";
      break;
    case "summary":
      queryDesc = "summary";
      break;
  }

  const limited = filtered.slice(0, limit);

  // Build summary for summary query
  let summary: string | undefined;
  if (input.queryType === "summary") {
    const byType = new Map<SemanticType, number>();
    memories.forEach(m => {
      byType.set(m.type, (byType.get(m.type) || 0) + 1);
    });
    summary = `Total: ${memories.length} memories\n` +
      [...byType.entries()].map(([t, c]) => `  ${t}: ${c}`).join("\n");
  }

  return {
    query: queryDesc,
    count: limited.length,
    memories: limited.map(m => ({
      id: m.id,
      type: m.type,
      statement: m.statement.substring(0, 200),
      confidence: m.confidence,
      sessionId: m.sessionId,
      created: new Date(m.created).toISOString(),
      keywords: m.keywords,
    })),
    summary,
  };
}

// CLI wrapper for shell execution
if (require.main === module) {
  const args = process.argv.slice(2);
  const queryType = (args[0] as QueryMemoryInput["queryType"]) || "summary";
  const param = args[1];
  const limit = args[2] ? parseInt(args[2]) : 10;

  const input: QueryMemoryInput = { queryType, limit };
  if (queryType === "type") input.memoryType = param as SemanticType;
  if (queryType === "keyword") input.keyword = param;
  if (queryType === "session") input.sessionId = param;

  queryMemory(input)
    .then(result => {
      if (result.summary) {
        console.log(result.summary);
      } else {
        console.log(`Query: ${result.query} | Found: ${result.count}`);
        result.memories.forEach(m => {
          console.log(`\n[${m.type}] ${m.id}`);
          console.log(`  ${m.statement.substring(0, 100)}...`);
          console.log(`  confidence: ${m.confidence}, session: ${m.sessionId}`);
        });
      }
    })
    .catch(err => {
      console.error("Error:", err.message);
      process.exit(1);
    });
}
