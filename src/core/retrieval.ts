/**
 * M3: Advanced Retrieval API
 * 
 * Features:
 * - Semantic search with relevance scoring
 * - Context-aware retrieval (consider current task context)
 * - Conflict detection and resolution hints
 * - Time-decay weighting for relevance
 */

import { SemanticStorage } from "./storage";
import type { SemanticMemory, SemanticType } from "./storage";

/**
 * Search query with optional context
 */
export interface SearchQuery {
  /** Keywords to search for */
  keywords?: string[];
  /** Natural language query for semantic matching */
  naturalQuery?: string;
  /** Current task context for relevance boosting */
  context?: string;
  /** Types to filter by */
  types?: SemanticType[];
  /** Only active memories */
  activeOnly?: boolean;
  /** Maximum results to return */
  limit?: number;
  /** Minimum relevance score (0-1) */
  minScore?: number;
}

/**
 * Search result with relevance score and explanation
 */
export interface SearchResult {
  memory: SemanticMemory;
  /** Relevance score 0-1 (higher = more relevant) */
  relevance: number;
  /** Why this was scored this way */
  explanation: string;
  /** Type of match (keyword, context, hybrid) */
  matchType: "keyword" | "context" | "context_boost" | "exact" | "semantic";
}

/**
 * Conflict information for contradicting memories
 */
export interface Conflict {
  /** Primary memory */
  memory: SemanticMemory;
  /** Conflicting memories */
  contradicts: SemanticMemory[];
  /** Confidence in each (from 0-1) */
  confidence: {
    primary: number;
    conflicting: number[];
  };
}

/**
 * Retrieval context for cold-start injection
 */
export interface RetrievalContext {
  /** What the agent should know */
  summary: string;
  /** Critical decisions */
  decisions: SemanticMemory[];
  /** Active hypotheses */
  hypotheses: SemanticMemory[];
  /** Confirmed findings */
  findings: SemanticMemory[];
  /** Any conflicts to be aware of */
  conflicts: Conflict[];
  /** Warnings about gaps */
  gaps: string[];
}

/**
 * Advanced retrieval service
 */
export class RetrievalService {
  private storage: SemanticStorage;
  
  constructor(storage: SemanticStorage) {
    this.storage = storage;
  }
  
  /**
   * Search with relevance scoring
   */
  async search(query: SearchQuery): Promise<SearchResult[]> {
    const allMemories = await this.storage.testGetAll();
    const results: SearchResult[] = [];
    
    for (const memory of allMemories) {
      // Filter by type if specified
      if (query.types && !query.types.includes(memory.type)) {
        continue;
      }
      
      // Filter by status if activeOnly
      if (query.activeOnly && memory.status !== "active") {
        continue;
      }
      
      // Calculate relevance
      const score = this.calculateRelevance(memory, query);
      
      if (score >= (query.minScore || 0.2)) {
        results.push({
          memory,
          relevance: score,
          explanation: this.explainScore(memory, query, score),
          matchType: this.determineMatchType(memory, query),
        });
      }
    }
    
    // Sort by relevance descending
    results.sort((a, b) => b.relevance - a.relevance);
    
    // Apply limit
    const limit = query.limit || 10;
    return results.slice(0, limit);
  }
  
  /**
   * Find conflicts in the memory set
   */
  async findConflicts(): Promise<Conflict[]> {
    const memories = await this.storage.testGetAll();
    const conflicts: Conflict[] = [];
    
    // Check each memory for contradictions
    for (const memory of memories) {
      if (memory.relationships?.contradicts && memory.relationships.contradicts.length > 0) {
        const contradictingMemories = memory.relationships.contradicts
          .map(id => memories.find(m => m.id === id))
          .filter((m): m is SemanticMemory => !!m);
        
        if (contradictingMemories.length > 0) {
          conflicts.push({
            memory,
            contradicts: contradictingMemories,
            confidence: {
              primary: memory.confidence,
              conflicting: contradictingMemories.map(m => m.confidence),
            },
          });
        }
      }
    }
    
    return conflicts;
  }
  
  /**
   * Get context for cold-start
   */
  async buildContext(): Promise<RetrievalContext> {
    const [decisions, hypotheses, findings] = await Promise.all([
      this.storage.getByType("decision"),
      this.storage.getByType("hypothesis"),
      this.storage.getByType("finding"),
    ]);
    
    const activeDecisions = decisions.filter(m => m.status === "active").slice(0, 5);
    const activeHypotheses = hypotheses.filter(m => m.status === "active").slice(0, 5);
    const confirmedFindings = findings.filter(m => m.status === "confirmed").slice(0, 5);
    
    const conflicts = await this.findConflicts();
    
    // Build gaps list
    const gaps: string[] = [];
    if (activeHypotheses.length === 0) {
      gaps.push("No active hypotheses from previous sessions");
    }
    if (activeDecisions.length === 0) {
      gaps.push("No active decisions from previous sessions");
    }
    
    // Generate summary
    const sessionCount = new Set([
      ...decisions.map(m => m.sessionId),
      ...hypotheses.map(m => m.sessionId),
      ...findings.map(m => m.sessionId),
    ]).size;
    
    const summary = `Prior work: ${decisions.length} decisions, ${hypotheses.length} hypotheses, ${findings.length} findings across ${sessionCount} sessions. ${conflicts.length} conflicts flagged.`;
    
    return {
      summary,
      decisions: activeDecisions,
      hypotheses: activeHypotheses,
      findings: confirmedFindings,
      conflicts,
      gaps,
    };
  }
  
  /**
   * Calculate relevance of a memory to a query
   */
  private calculateRelevance(memory: SemanticMemory, query: SearchQuery): number {
    let score = 0;
    let factors = 0;
    
    // Keyword matching
    if (query.keywords && query.keywords.length > 0) {
      const keywordMatches = query.keywords.filter(k => 
        memory.keywords.includes(k.toLowerCase())
      ).length;
      score += keywordMatches / query.keywords.length;
      factors++;
    }
    
    // Context boosting (if keywords in query.context match memory keywords)
    if (query.context) {
      const contextKeywords = this.extractKeywords(query.context);
      const contextMatches = contextKeywords.filter(k => 
        memory.keywords.includes(k)
      ).length;
      if (contextMatches > 0) {
        score += (contextMatches / contextKeywords.length) * 0.5;
        factors++;
      }
    }
    
    // Type importance boost
    const typeBoosts: Record<SemanticType, number> = {
      decision: 1.5,
      hypothesis: 1.3,
      finding: 1.4,
      question: 0.8,
      action: 0.9,
      note: 0.7,
    };
    score *= typeBoosts[memory.type] || 1.0;
    
    // Recency decay (simplfied: higher score for newer memories)
    const ageDays = (Date.now() - memory.created) / (1000 * 60 * 60 * 24);
    if (ageDays < 1) {
      score *= 1.2; // Very recent
    } else if (ageDays < 7) {
      score *= 1.1; // This week
    } else if (ageDays > 30) {
      score *= 0.9; // Older than a month
    }
    
    return score / (factors || 1);
  }
  
  /**
   * Explain why a memory was scored a certain way
   */
  private explainScore(memory: SemanticMemory, query: SearchQuery, score: number): string {
    const parts: string[] = [];
    
    if (query.keywords) {
      const matches = query.keywords.filter(k => memory.keywords.includes(k.toLowerCase()));
      if (matches.length > 0) {
        parts.push(`keywords: ${matches.join(", ")}`);
      }
    }
    
    if (score > 0.7) {
      parts.push("high relevance");
    } else if (score > 0.4) {
      parts.push("medium relevance");
    } else {
      parts.push("low relevance");
    }
    
    return parts.join("; ") || "default relevance";
  }
  
  /**
   * Determine match type for categorization
   */
  private determineMatchType(memory: SemanticMemory, query: SearchQuery): SearchResult["matchType"] {
    if (query.keywords && this.hasExactMatch(memory, query.keywords)) {
      return "exact";
    }
    
    if (query.context && this.hasContextMatch(memory, query.context)) {
      return "context";
    }
    
    if (query.context && this.hasContextBoost(memory, query.context)) {
      return "context_boost";
    }
    
    return "keyword";
  }
  
  private hasExactMatch(memory: SemanticMemory, keywords: string[]): boolean {
    return keywords.some(k => 
      memory.statement.toLowerCase().includes(k.toLowerCase())
    );
  }
  
  private hasContextMatch(memory: SemanticMemory, context: string): boolean {
    const contextKeywords = this.extractKeywords(context);
    const matchCount = contextKeywords.filter(k => memory.keywords.includes(k)).length;
    return matchCount > contextKeywords.length / 2;
  }
  
  private hasContextBoost(memory: SemanticMemory, context: string): boolean {
    const contextKeywords = this.extractKeywords(context);
    return contextKeywords.some(k => memory.keywords.includes(k));
  }
  
  private extractKeywords(text: string): string[] {
    const stopWords = new Set(["the", "a", "an", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did", "will", "would", "could", "should", "of", "in", "for", "on", "with", "from", "at", "as", "to", "and", "or", "but", "if", "then", "else", "when", "where", "how"]);
    
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word));
  }
}
