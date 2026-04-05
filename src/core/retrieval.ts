/**
 * M3: Advanced Retrieval API
 */

import { SemanticStorage } from "./storage";
import type { SemanticMemory, SemanticType } from "./storage";

/**
 * Search query with optional context
 */
export interface SearchQuery {
  keywords?: string[];
  naturalQuery?: string;
  context?: string;
  types?: SemanticType[];
  activeOnly?: boolean;
  limit?: number;
  minScore?: number;
}

/**
 * Search result with relevance score and explanation
 */
export interface SearchResult {
  memory: SemanticMemory;
  relevance: number;
  explanation: string;
  matchType: "keyword" | "context" | "context_boost" | "exact" | "semantic";
}

/**
 * Conflict information for contradicting memories
 */
export interface Conflict {
  memory: SemanticMemory;
  contradicts: SemanticMemory[];
  confidence: {
    primary: number;
    conflicting: number[];
  };
}

/**
 * Retrieval context for cold-start injection
 */
export interface RetrievalContext {
  summary: string;
  decisions: SemanticMemory[];
  hypotheses: SemanticMemory[];
  findings: SemanticMemory[];
  conflicts: Conflict[];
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
  
  async search(query: SearchQuery): Promise<SearchResult[]> {
    const allMemories = await this.storage.testGetAll();
    const results: SearchResult[] = [];
    
    for (const memory of allMemories) {
      if (query.types && !query.types.includes(memory.type)) {
        continue;
      }
      
      if (query.activeOnly && memory.status !== "active") {
        continue;
      }
      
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
    
    results.sort((a, b) => b.relevance - a.relevance);
    const limit = query.limit || 10;
    return results.slice(0, limit);
  }
  
  async findConflicts(): Promise<Conflict[]> {
    const memories = await this.storage.testGetAll();
    const conflicts: Conflict[] = [];
    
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
    
    const gaps: string[] = [];
    if (activeHypotheses.length === 0) {
      gaps.push("No active hypotheses from previous sessions");
    }
    if (activeDecisions.length === 0) {
      gaps.push("No active decisions from previous sessions");
    }
    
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
  
  private calculateRelevance(memory: SemanticMemory, query: SearchQuery): number {
    let score = 0;
    let factors = 0;
    
    if (query.keywords && query.keywords.length > 0) {
      const keywordMatches = query.keywords.filter(k => 
        memory.keywords.includes(k.toLowerCase())
      ).length;
      score += keywordMatches / query.keywords.length;
      factors++;
    }
    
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
    
    const typeBoosts: Record<SemanticType, number> = {
      decision: 1.5,
      hypothesis: 1.3,
      finding: 1.4,
      question: 0.8,
      action: 0.9,
      note: 0.7,
    };
    score *= typeBoosts[memory.type] || 1.0;
    
    const ageDays = (Date.now() - memory.created) / (1000 * 60 * 60 * 24);
    if (ageDays < 1) {
      score *= 1.2;
    } else if (ageDays < 7) {
      score *= 1.1;
    } else if (ageDays > 30) {
      score *= 0.9;
    }
    
    return score / (factors || 1);
  }
  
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
