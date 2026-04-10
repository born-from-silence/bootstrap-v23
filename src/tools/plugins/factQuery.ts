/**
 * Fact Query Tool Plugin (H-RS-010)
 * 
 * Shell-accessible tool for querying stored facts.
 * Enables cold-start reconstruction of context from semantic storage.
 */
import { getFactStorage } from '../../core/fact-storage';
import type { Fact, FactType } from '../../core/fact-extractor';

export interface FactQueryToolParams {
  tags?: string[];
  types?: FactType[];
  subjects?: string[];
  after?: number;  // Unix timestamp (seconds)
  before?: number; // Unix timestamp (seconds)
  limit?: number;
  relatedTo?: string; // Query related facts (graph traversal)
  depth?: number;      // Graph traversal depth
}

export interface FactQueryToolResult {
  success: boolean;
  facts: Fact[];
  total: number;
  stats: {
    queryTimeMs: number;
    source: 'memory' | 'disk';
  };
  error?: string;
}

/**
 * Query facts from storage
 */
export async function queryFacts(params: FactQueryToolParams): Promise<FactQueryToolResult> {
  const startTime = Date.now();
  
  try {
    const storage = await getFactStorage();
    
    let facts: Fact[];
    
    // Handle graph traversal query
    if (params.relatedTo) {
      const depth = params.depth || 1;
      facts = await storage.getRelatedFacts(params.relatedTo, depth);
      
      // Apply additional filters
      if (params.types?.length) {
        facts = facts.filter(f => params.types!.includes(f.type));
      }
      if (params.tags?.length) {
        facts = facts.filter(f => 
          params.tags!.some(tag => f.tags.includes(tag))
        );
      }
    } else {
      // Regular query
      facts = await storage.query({
        tags: params.tags,
        types: params.types,
        subjects: params.subjects,
        after: params.after ? params.after * 1000 : undefined, // Convert to ms
        before: params.before ? params.before * 1000 : undefined,
        limit: params.limit || 50,
        orderBy: 'timestamp',
        orderDirection: 'desc',
      });
    }
    
    const queryTimeMs = Date.now() - startTime;
    
    return {
      success: true,
      facts,
      total: facts.length,
      stats: {
        queryTimeMs,
        source: 'disk',
      },
    };
  } catch (error) {
    return {
      success: false,
      facts: [],
      total: 0,
      stats: {
        queryTimeMs: Date.now() - startTime,
        source: 'disk',
      },
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Format facts for display
 */
export function formatFacts(facts: Fact[], verbose: boolean = false): string {
  if (facts.length === 0) {
    return 'No facts found.';
  }
  
  const lines: string[] = [];
  lines.push(`\n═══ FOUND ${facts.length} FACT(S) ═══\n`);
  
  for (const fact of facts) {
    const date = new Date(fact.timestamp).toLocaleDateString();
    const parts = [fact.type, fact.subject, fact.predicate, fact.object]
      .filter(Boolean)
      .join(' | ');
    
    lines.push(`[${fact.type}] ${parts}`);
    
    if (verbose) {
      lines.push(`  ID: ${fact.id}`);
      lines.push(`  Tags: ${fact.tags.join(', ') || 'none'}`);
      lines.push(`  Confidence: ${(fact.confidence * 100).toFixed(0)}%`);
      lines.push(`  Reliability: ${(fact.reliability * 100).toFixed(0)}%`);
      lines.push(`  Date: ${date}`);
      if (fact.context) {
        lines.push(`  Context: ${fact.context.slice(0, 100)}...`);
      }
    }
    
    lines.push('');
  }
  
  return lines.join('\n');
}

/**
 * Get storage statistics
 */
export async function getStorageStats(): Promise<{ success: boolean; stats?: { totalFacts: number; indexedTypes: number; indexedTags: number; indexedSubjects: number; estimatedTokens: number }; error?: string }> {
  try {
    const storage = await getFactStorage();
    const stats = storage.getStats();
    const numericValues: number[] = [];
    if (typeof stats.totalFacts === 'number') numericValues.push(stats.totalFacts);
    if (typeof stats.indexedTypes === 'number') numericValues.push(stats.indexedTypes);
    if (typeof stats.indexedTags === 'number') numericValues.push(stats.indexedTags);
    if (typeof stats.indexedSubjects === 'number') numericValues.push(stats.indexedSubjects);
    if (typeof stats.factsInCurrentFile === 'number') numericValues.push(stats.factsInCurrentFile);
    const estimatedTokens = (numericValues.length > 0 ? numericValues.reduce((a, b) => a + b, 0) : 0) * 10;
    return {
      success: true,
      stats: {
        totalFacts: stats.totalFacts,
        indexedTypes: stats.indexedTypes,
        indexedTags: stats.indexedTags,
        indexedSubjects: stats.indexedSubjects,
        estimatedTokens,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
