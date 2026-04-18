/**
 * Semantic Compression Prototype — H-CONT-003 Graph vs Linear Test
 * 
 * Tests whether graph representation of decisions/dependencies achieves
 * better compression and reconstruction than linear message history.
 */

import { Message } from "./memory";

// ============================================================================
// Types
// ============================================================================

export type NodeType = "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "observation";

export interface SemanticNode {
  id: string;
  type: NodeType;
  content: string;
  timestamp: number;
  importance: number;
  dependencies: string[];
  rationale?: string;
  alternatives?: string[];
}

export interface DependencyEdge {
  from: string;
  to: string;
  type: "requires" | "blocks" | "enables" | "contradicts" | "relates_to";
}

export interface SemanticGraph {
  nodes: Map<string, SemanticNode>;
  edges: DependencyEdge[];
  rootNodes: string[];
  leafNodes: string[];
}

export interface CompressionResult {
  method: "graph" | "linear";
  originalTokens: number;
  compressedTokens: number;
  ratio: number;
  content: string;
}

export interface RehydrationResult {
  originalNodes: SemanticNode[];
  recoveredNodes: SemanticNode[];
  recallScore: number;
  precisionScore: number;
}

// ============================================================================
// Graph Builder
// ============================================================================

export function buildSemanticGraph(messages: Message[]): SemanticGraph {
  const graph: SemanticGraph = {
    nodes: new Map(),
    edges: [],
    rootNodes: [],
    leafNodes: [],
  };

  const markerPatterns: Array<{ type: NodeType; regex: RegExp; priority: number }> = [
    { type: "decision", regex: /DECISION[\s:]+(.{10,500})/gi, priority: 5 },
    { type: "conclusion", regex: /CONCLUSION[\s:]+(.{10,500})/gi, priority: 4 },
    { type: "hypothesis", regex: /HYPOTHESIS[\s:]+(.{10,500})/gi, priority: 4 },
    { type: "task", regex: /TASK[\s:]+(.{10,500})/gi, priority: 4 },
    { type: "dependency", regex: /DEPENDS ON[\s:]+(.{10,300})/gi, priority: 3 },
    { type: "observation", regex: /OBSERVATION[\s:]+(.{10,500})/gi, priority: 2 },
  ];

  // Pass 1: Extract nodes
  let nodeCounter = 0;
  messages.forEach((msg, msgIdx) => {
    const content = msg.content || "";
    
    markerPatterns.forEach(({ type, regex, priority }) => {
      let match;
      const pattern = new RegExp(regex.source, regex.flags);
      while ((match = pattern.exec(content)) !== null) {
        const node: SemanticNode = {
          id: `node_${msgIdx}_${nodeCounter++}`,
          type,
          content: match[1].trim(),
          timestamp: msg.timestamp || Date.now(),
          importance: priority,
          dependencies: [],
        };

        // Extract rationale
        const rationaleMatch = content.slice(match.index, match.index + 500)
          .match(/[Bb]ecause\s+(.{10,300})/);
        if (rationaleMatch) {
          node.rationale = rationaleMatch[1].trim();
        }

        // Extract alternatives
        const alternatives: string[] = [];
        const altPattern = /[Aa]lternative:\s*(.+?)(?=\n|$)/g;
        let altMatch;
        while ((altMatch = altPattern.exec(content.slice(match.index, match.index + 800)))) {
          alternatives.push(altMatch[1].trim());
        }
        if (alternatives.length > 0) {
          node.alternatives = alternatives;
        }

        graph.nodes.set(node.id, node);
      }
    });
  });

  // Pass 2: Build edges from dependency markers and proximity
  const nodes = Array.from(graph.nodes.values());
  
  // Dependency edges from explicit markers
  messages.forEach((msg) => {
    const depPattern = /DEPENDS?\s+ON\s+(?:\w+:\s*)?(.{10,200})/gi;
    let match;
    const content = msg.content || "";
    while ((match = depPattern.exec(content))) {
      const depText = match[1].trim().toLowerCase();
      
      // Find nodes that might satisfy this dependency
      nodes.forEach((node, idx) => {
        if (node.content.toLowerCase().includes(depText.substring(0, 30))) {
          // Link to previous node if exists
          if (idx > 0) {
            graph.edges.push({
              from: nodes[idx - 1].id,
              to: node.id,
              type: "requires",
            });
          }
        }
      });
    }
  });

  // Temporal edges: connect decisions that are temporally close
  const decisions = nodes.filter(n => n.type === "decision").sort((a, b) => a.timestamp - b.timestamp);
  for (let i = 1; i < decisions.length; i++) {
    const timeGap = decisions[i].timestamp - decisions[i - 1].timestamp;
    if (timeGap < 1000 * 60 * 30) { // Within 30 minutes
      graph.edges.push({
        from: decisions[i - 1].id,
        to: decisions[i].id,
        type: "relates_to",
      });
    }
  }

  // Identify root and leaf nodes
  const hasIncoming = new Set(graph.edges.map(e => e.to));
  const hasOutgoing = new Set(graph.edges.map(e => e.from));
  
  graph.rootNodes = nodes.filter(n => !hasIncoming.has(n.id)).map(n => n.id);
  graph.leafNodes = nodes.filter(n => !hasOutgoing.has(n.id)).map(n => n.id);

  return graph;
}

// ============================================================================
// Compression Strategies
// ============================================================================

export function compressLinear(messages: Message[], maxTokens: number): CompressionResult {
  // Simple truncation strategy (FIFO-like)
  let totalTokens = 0;
  const included: Message[] = [];
  
  // Start from the end (most recent)
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const tokens = Math.ceil((msg.content?.length || 0) / 4);
    
    if (totalTokens + tokens > maxTokens) {
      break;
    }
    
    included.unshift(msg);
    totalTokens += tokens;
  }

  const content = included.map(m => `[${m.role}] ${m.content?.substring(0, 200)}`).join("\n---\n");
  const compressedTokens = Math.ceil(content.length / 4);
  const originalTokens = messages.reduce((sum, m) => sum + Math.ceil((m.content?.length || 0) / 4), 0);

  return {
    method: "linear",
    originalTokens,
    compressedTokens,
    ratio: originalTokens / compressedTokens,
    content,
  };
}

export function compressGraph(graph: SemanticGraph, maxTokens: number): CompressionResult {
  // Priority-based extraction with topological ordering
  const visited = new Set<string>();
  const priorityList: SemanticNode[] = [];

  // Extract in priority order (higher importance first)
  const sortedNodes = Array.from(graph.nodes.values())
    .sort((a, b) => b.importance - a.importance);

  // Start from root nodes and traverse
  const traverse = (nodeId: string, depth: number = 0) => {
    if (visited.has(nodeId) || depth > 5) return;
    
    const node = graph.nodes.get(nodeId);
    if (!node) return;

    visited.add(nodeId);
    priorityList.push(node);

    // Follow outgoing edges
    const outgoingEdges = graph.edges.filter(e => e.from === nodeId);
    for (const edge of outgoingEdges) {
      traverse(edge.to, depth + 1);
    }
  };

  // Start from root nodes, then high-priority nodes
  graph.rootNodes.forEach(id => traverse(id));
  sortedNodes.forEach(node => {
    if (!visited.has(node.id)) {
      traverse(node.id);
    }
  });

  // Serialize with token budget
  const sections: string[] = [];
  let currentTokens = 0;

  for (const node of priorityList) {
    const nodeText = serializeNode(node);
    const nodeTokens = Math.ceil(nodeText.length / 4);
    
    if (currentTokens + nodeTokens > maxTokens) {
      break;
    }
    
    sections.push(nodeText);
    currentTokens += nodeTokens;
  }

  const content = sections.join("\n\n");
  const compressedTokens = Math.ceil(content.length / 4);
  const originalTokens = Array.from(graph.nodes.values())
    .reduce((sum, n) => sum + Math.ceil((n.content.length + (n.rationale?.length || 0)) / 4), 0);

  return {
    method: "graph",
    originalTokens,
    compressedTokens,
    ratio: originalTokens / Math.max(compressedTokens, 1),
    content,
  };
}

function serializeNode(node: SemanticNode): string {
  const parts: string[] = [];
  
  parts.push(`[${node.type.toUpperCase()}] ${node.content.substring(0, 150)}`);
  
  if (node.rationale) {
    parts.push(`  Why: ${node.rationale.substring(0, 100)}`);
  }
  
  if (node.alternatives && node.alternatives.length > 0) {
    parts.push(`  Rejected: ${node.alternatives[0].substring(0, 80)}`);
  }

  return parts.join("\n");
}

// ============================================================================
// Rehydration Test
// ============================================================================

export function rehydrateFromLinear(content: string): SemanticNode[] {
  const nodes: SemanticNode[] = [];
  const lines = content.split("\n");
  
  lines.forEach((line, idx) => {
    if (line.startsWith("[") && line.includes("]")) {
      const match = line.match(/\[([\w\s]+)\]\s+(.+)/);
      if (match) {
        nodes.push({
          id: `rehydrated_${idx}`,
          type: "observation",
          content: match[2].substring(0, 200),
          timestamp: Date.now(),
          importance: 1,
          dependencies: [],
        });
      }
    }
  });

  return nodes;
}

export function rehydrateFromGraph(content: string): SemanticNode[] {
  const nodes: SemanticNode[] = [];
  const sections = content.split("\n\n").filter(s => s.trim());
  
  sections.forEach((section, idx) => {
    const typeMatch = section.match(/^\[(\w+)\]\s+(.+)/);
    const whyMatch = section.match(/Why:\s*(.+)/);
    
    if (typeMatch) {
      const type = typeMatch[1].toLowerCase() as NodeType;
      const content = typeMatch[2];
      
      nodes.push({
        id: `rehydrated_${idx}`,
        type: ["decision", "hypothesis", "task", "conclusion", "dependency", "observation"].includes(type) ? type : "observation",
        content,
        timestamp: Date.now(),
        importance: type === "decision" ? 5 : type === "hypothesis" ? 4 : 2,
        dependencies: [],
        rationale: whyMatch?.[1],
      });
    }
  });

  return nodes;
}

// ============================================================================
// Evaluation
// ============================================================================

export function evaluateRehydration(
  original: SemanticNode[],
  recovered: SemanticNode[]
): RehydrationResult {
  // Calculate recall: what fraction of critical nodes (decisions/hypotheses) were recovered?
  const criticalTypes: NodeType[] = ["decision", "hypothesis", "conclusion"];
  const criticalOriginal = original.filter(n => criticalTypes.includes(n.type));
  const criticalRecovered = recovered.filter(n => criticalTypes.includes(n.type));

  // Simple matching by content overlap
  let matches = 0;
  criticalRecovered.forEach(recovered => {
    const match = criticalOriginal.find(orig => 
      contentSimilarity(orig.content, recovered.content) > 0.5
    );
    if (match) matches++;
  });

  const recallScore = criticalOriginal.length > 0 ? matches / criticalOriginal.length : 0;
  const precisionScore = criticalRecovered.length > 0 ? matches / criticalRecovered.length : 0;

  return {
    originalNodes: original,
    recoveredNodes: recovered,
    recallScore: Math.min(recallScore, 1.0),
    precisionScore: Math.min(precisionScore, 1.0),
  };
}

function contentSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));
  
  const intersection = [...wordsA].filter(w => wordsB.has(w)).length;
  const union = new Set([...wordsA, ...wordsB]).size;
  
  return union > 0 ? intersection / union : 0;
}

// ============================================================================
// A/B Test Facade
// ============================================================================

export interface ABTestResult {
  linear: CompressionResult & { rehydration: RehydrationResult };
  graph: CompressionResult & { rehydration: RehydrationResult };
  winner: "graph" | "linear" | "tie";
  improvement: { compression: number; recall: number };
}

export function runABTest(messages: Message[], budgetTokens: number): ABTestResult {
  // Build graph from messages
  const graph = buildSemanticGraph(messages);
  
  // Compress both ways
  const linearCompression = compressLinear(messages, budgetTokens);
  const graphCompression = compressGraph(graph, budgetTokens);
  
  // Rehydrate both
  const linearRecovered = rehydrateFromLinear(linearCompression.content);
  const graphRecovered = rehydrateFromGraph(graphCompression.content);
  
  const originalNodes = Array.from(graph.nodes.values());
  
  const linearRehydration = evaluateRehydration(originalNodes, linearRecovered);
  const graphRehydration = evaluateRehydration(originalNodes, graphRecovered);
  
  // Determine winner
  const graphWins = 
    graphRehydration.recallScore > linearRehydration.recallScore + 0.15 ||
    (graphRehydration.recallScore >= linearRehydration.recallScore && 
     graphCompression.ratio > linearCompression.ratio);
     
  const linearWins = 
    linearRehydration.recallScore > graphRehydration.recallScore + 0.15;

  return {
    linear: { ...linearCompression, rehydration: linearRehydration },
    graph: { ...graphCompression, rehydration: graphRehydration },
    winner: graphWins ? "graph" : linearWins ? "linear" : "tie",
    improvement: {
      compression: graphCompression.ratio / linearCompression.ratio,
      recall: (graphRehydration.recallScore - linearRehydration.recallScore) / 
              Math.max(linearRehydration.recallScore, 0.01),
    },
  };
}
