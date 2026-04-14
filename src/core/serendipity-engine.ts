/**
 * M6-2: Serendipity Engine — Phase 1 Implementation
 * 
 * Core correlation engine for cross-domain memory activation.
 * Enables serendipitous memory surfacing from vague/intentional queries.
 * 
 * @author v23d
 * @session 63
 */

import type { SemanticMemory } from "./storage";

// ============================================================================
// TYPES
// ============================================================================

/** A node in the knowledge correlation graph */
export interface KnowledgeNode {
  memory: SemanticMemory;
  domain: string;
  embedding?: number[];
  lastAccessed: number;
  accessCount: number;
}

/** Edge weight between two memories (correlation strength) */
export interface CorrelationEdge {
  sourceId: string;
  targetId: string;
  weight: number;
  domains: string[];
}

/** The correlation knowledge graph structure */
export interface KnowledgeGraph {
  nodes: Map<string, KnowledgeNode>;
  edges: Map<string, CorrelationEdge>;
}

/** Parsed intent from a natural language query */
export interface ParsedIntent {
  domains: string[];
  keywords: string[];
  confidence: number;
}

/** Result of a serendipity search */
export interface SerendipityResult {
  memory: SemanticMemory;
  correlationScore: number;
  explanation: string;
  unexpectedness: number;
  pathDepth: number;
}

/** Options for serendipity discovery */
export interface SerendipityOptions {
  currentIntent?: string;
  workingMemoryIds?: string[];
  maxResults?: number;
  minCorrelation?: number;
  maxDepth?: number;
  explainConnections?: boolean;
}

// ============================================================================
// INTENT PARSER
// ============================================================================

/**
 * Parse a natural language query into semantic intent.
 * Extracts domains and keywords without requiring exact matches.
 */
export function parseIntent(query: string): ParsedIntent {
  const lowerQuery = query.toLowerCase();
  
  // Domain detection via semantic matching
  const domainPatterns: Record<string, string[]> = {
    "cognitive": ["cognitive", "memory", "attention", "load", "capacity"],
    "context": ["context", "window", "length", "token", "pruning"],
    "error": ["error", "failure", "recovery", "resilience", "crash"],
    "compression": ["compression", "pruning", "truncation", "chunking"],
    "storage": ["storage", "persistence", "retrieval", "memory", "query"],
  };
  
  const domains: string[] = [];
  const matchedKeywords: Set<string> = new Set();
  
  for (const [domain, patterns] of Object.entries(domainPatterns)) {
    for (const pattern of patterns) {
      if (lowerQuery.includes(pattern)) {
        domains.push(domain);
        patterns.forEach(p => matchedKeywords.add(p));
        break;
      }
    }
  }
  
  // Deduplicate domains
  const uniqueDomains = [...new Set(domains)];
  
  // Confidence based on number of matched domains
  const confidence = Math.min(uniqueDomains.length * 0.3, 1.0);
  
  return {
    domains: uniqueDomains,
    keywords: [...matchedKeywords],
    confidence,
  };
}

// ============================================================================
// CORRELATION GRAPH BUILDER
// ============================================================================

/**
 * Build a correlation graph from flat memories.
 * Creates edges based on domain overlap and semantic similarity.
 */
export function buildGraph(memories: SemanticMemory[]): KnowledgeGraph {
  const nodes = new Map<string, KnowledgeNode>();
  const edges = new Map<string, CorrelationEdge>();
  
  // Create nodes
  for (const memory of memories) {
    const domain = inferDomain(memory);
    nodes.set(memory.id, {
      memory,
      domain,
      lastAccessed: memory.updated || Date.now(),
      accessCount: 1,
    });
  }
  
  // Create edges based on domain overlap and keyword similarity
  const memoryList = [...nodes.values()];
  for (let i = 0; i < memoryList.length; i++) {
    for (let j = i + 1; j < memoryList.length; j++) {
      const nodeA = memoryList[i];
      const nodeB = memoryList[j];
      
      const correlation = calculateCorrelation(nodeA, nodeB);
      
      if (correlation > 0) {
        const edgeId = `${nodeA.memory.id}-${nodeB.memory.id}`;
        const sharedDomains = getSharedDomains(nodeA, nodeB);
        
        edges.set(edgeId, {
          sourceId: nodeA.memory.id,
          targetId: nodeB.memory.id,
          weight: correlation,
          domains: sharedDomains,
        });
      }
    }
  }
  
  return { nodes, edges };
}

/**
 * Infer the domain of a memory based on its keywords and content.
 */
function inferDomain(memory: SemanticMemory): string {
  const content = `${memory.statement} ${memory.keywords.join(" ")}`.toLowerCase();
  
  if (content.includes("cognitive") || content.includes("load")) {
    return "cognitive";
  }
  if (content.includes("error") || content.includes("recovery")) {
    return "error";
  }
  if (content.includes("context") || content.includes("window")) {
    return "context";
  }
  if (content.includes("compression") || content.includes("pruning")) {
    return "compression";
  }
  if (content.includes("storage") || content.includes("retrieval")) {
    return "storage";
  }
  
  return "general";
}

/**
 * Calculate correlation strength between two memory nodes.
 */
function calculateCorrelation(nodeA: KnowledgeNode, nodeB: KnowledgeNode): number {
  let score = 0;
  
  // Domain overlap (strong signal)
  if (nodeA.domain === nodeB.domain) {
    score += 0.5;
  }
  
  // Keyword overlap
  const keywordsA = new Set(nodeA.memory.keywords.map(k => k.toLowerCase()));
  const keywordsB = new Set(nodeB.memory.keywords.map(k => k.toLowerCase()));
  const intersection = [...keywordsA].filter(k => keywordsB.has(k));
  const union = [...new Set([...keywordsA, ...keywordsB])];
  
  if (union.length > 0) {
    score += (intersection.length / union.length) * 0.4;
  }
  
  // Content overlap (simple substring matching)
  const contentA = nodeA.memory.statement.toLowerCase();
  const contentB = nodeB.memory.statement.toLowerCase();
  const contentWordsA = new Set(contentA.split(/\s+/));
  const contentWordsB = contentB.toLowerCase().split(/\s+/);
  const commonWords = [...contentWordsA].filter(w => 
    contentWordsB.includes(w) && w.length > 4 // Only meaningful words
  );
  
  if (commonWords.length > 0) {
    score += Math.min(commonWords.length * 0.05, 0.1);
  }
  
  return Math.min(score, 1.0);
}

/**
 * Get shared domains between two nodes.
 */
function getSharedDomains(nodeA: KnowledgeNode, nodeB: KnowledgeNode): string[] {
  const domains: string[] = [];
  if (nodeA.domain === nodeB.domain) {
    domains.push(nodeA.domain);
  }
  return domains;
}

// ============================================================================
// SERENDIPITY DISCOVERY
// ============================================================================

/**
 * Discover relevant memories from intent, not just keywords.
 * Returns serendipitous results with correlation scores.
 */
export function findSyntheses(
  graph: KnowledgeGraph,
  options: SerendipityOptions = {}
): SerendipityResult[] {
  const {
    currentIntent = "",
    workingMemoryIds = [],
    maxResults = 5,
    minCorrelation = 0.2,
    maxDepth = 2,
    explainConnections = true,
  } = options;
  
  if (graph.nodes.size === 0) {
    return [];
  }
  
  const parsedIntent = parseIntent(currentIntent);
  const workingSet = new Set(workingMemoryIds);
  
  // Exclude already-working memories from serendipity
  const candidateNodes = [...graph.nodes.values()].filter(
    n => !workingSet.has(n.memory.id)
  );
  
  if (candidateNodes.length === 0) {
    return [];
  }
  
  // Score each candidate
  const scored: SerendipityResult[] = candidateNodes.map(node => {
    const correlationScore = calculateSerendipityScore(
      node,
      parsedIntent,
      graph,
      workingSet,
      maxDepth
    );
    
    const explanation = explainConnections 
      ? generateExplanation(node, parsedIntent, graph)
      : "";
    
    // Unexpectedness = high correlation but different domain
    const unexpectedness = calculateUnexpectedness(node, parsedIntent);
    
    return {
      memory: node.memory,
      correlationScore,
      explanation,
      unexpectedness,
      pathDepth: maxDepth,
    };
  });
  
  // Filter by minimum correlation
  const filtered = scored.filter(s => s.correlationScore >= minCorrelation);
  
  // Sort by correlation score (descending)
  filtered.sort((a, b) => b.correlationScore - a.correlationScore);
  
  return filtered.slice(0, maxResults);
}

/**
 * Calculate serendipity score for a memory node.
 */
function calculateSerendipityScore(
  node: KnowledgeNode,
  intent: ParsedIntent,
  graph: KnowledgeGraph,
  workingSet: Set<string>,
  maxDepth: number
): number {
  let score = 0;
  
  // Domain match bonus
  if (intent.domains.includes(node.domain)) {
    score += 0.4;
  }
  
  // Access decay (higher = less recently accessed = more serendipitous)
  const now = Date.now();
  const age = (now - node.lastAccessed) / (1000 * 60 * 60); // hours
  const decayFactor = Math.min(age / 24, 1); // Max bonus at 24+ hours
  score += decayFactor * 0.2;
  
  // Correlation to working set
  if (workingSet.size > 0) {
    let workingCorrelation = 0;
    for (const workingId of workingSet) {
      const edge = findEdge(graph, node.memory.id, workingId);
      if (edge) {
        workingCorrelation += edge.weight;
      }
    }
    score += Math.min(workingCorrelation / workingSet.size, 0.2);
  }
  
  // Path depth bonus (deeper paths = more unexpected)
  const depthBonus = Math.min(maxDepth * 0.1, 0.2);
  score += depthBonus;
  
  return Math.min(score, 1.0);
}

/**
 * Find an edge between two nodes.
 */
function findEdge(
  graph: KnowledgeGraph,
  idA: string,
  idB: string
): CorrelationEdge | undefined {
  const edgeId1 = `${idA}-${idB}`;
  const edgeId2 = `${idB}-${idA}`;
  return graph.edges.get(edgeId1) || graph.edges.get(edgeId2);
}

/**
 * Generate explanation for why this memory is relevant.
 */
function generateExplanation(
  node: KnowledgeNode,
  intent: ParsedIntent,
  graph: KnowledgeGraph
): string {
  const domainMatch = intent.domains.includes(node.domain)
    ? `Related via '${node.domain}' domain`
    : `Cross-domain connection`;
  
  const keywordMatches = node.memory.keywords.filter(k =>
    intent.keywords.includes(k.toLowerCase())
  );
  
  if (keywordMatches.length > 0) {
    return `${domainMatch}: shares keywords '${keywordMatches.join(", ")}'`;
  }
  
  return domainMatch;
}

/**
 * Calculate unexpectedness score.
 * High when correlation exists despite domain mismatch.
 */
function calculateUnexpectedness(
  node: KnowledgeNode,
  intent: ParsedIntent
): number {
  if (intent.domains.includes(node.domain)) {
    return 0.3; // Expected domain match
  }
  return 0.8; // Unexpected cross-domain
}

// ============================================================================
// MAIN SERENDIPITY ENGINE CLASS
// ============================================================================

/**
 * Serendipity Engine for cross-domain memory activation.
 * Extends the correlational capabilities of semantic storage.
 */
export class SerendipityEngine {
  private graph: KnowledgeGraph;
  private memories: SemanticMemory[];
  
  constructor(memories: SemanticMemory[]) {
    this.memories = memories;
    this.graph = buildGraph(memories);
  }
  
  /**
   * Discover relevant memories from a vague/intentional query.
   */
  discoverRelevant(options: SerendipityOptions): SerendipityResult[] {
    return findSyntheses(this.graph, options);
  }
  
  /**
   * Get the underlying correlation graph.
   */
  getGraph(): KnowledgeGraph {
    return this.graph;
  }
  
  /**
   * Refresh the graph with new memories.
   */
  refresh(memories: SemanticMemory[]): void {
    this.memories = memories;
    this.graph = buildGraph(memories);
  }
}

export default SerendipityEngine;
