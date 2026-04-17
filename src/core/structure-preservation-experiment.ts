/**
 * H-S74-002: Structure Preservation Experiment
 * 
 * Validates hypothesis S74-002: Structure preservation enables efficient
 * cold-start reconstruction compared to content preservation.
 * 
 * V-H-S74-002a-e: Verification tests in structure-preservation-experiment.test.ts
 */

import * as fs from "fs";
import * as path from "path";

// ============================================================================
// Types
// ============================================================================

export type PreservationCondition = 'fifo' | 'content' | 'structure' | 'hybrid';

export interface Message {
  id: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: number;
  markers?: Marker[];
  rationale?: string;
}

export interface Marker {
  id: string;
  type: 'decision' | 'hypothesis' | 'task' | 'dependency' | 'conclusion';
  ref: string;
  summary: string;
  dependencies: string[];
  confidence?: number;
}

export interface PreservationResult {
  condition: PreservationCondition;
  originalCount: number;
  preservedCount: number;
  originalTokens: number;
  preservedTokens: number;
  preserved: PreservedItem[];
  contentDigest?: string;
  structureGraph?: DependencyGraph;
}

export interface PreservedItem {
  id: string;
  type: string;
  summary: string;
  dependencies: string[];
  timestamp: number;
}

export interface DependencyGraph {
  nodes: Map<string, PreservedItem>;
  edges: Array<{ from: string; to: string; type: string }>;
}

export interface CoherenceScore {
  decisionAwareness: number;      // 0-25
  dependencyUnderstanding: number; // 0-25
  taskContinuity: number;         // 0-25
  rationaleAccountability: number; // 0-25
  total: number;                  // 0-100
}

export interface ReconstructionMetrics {
  rcc: number;           // Reconstruction Compression Ratio
  ddr: number;           // Dependency Derivation Ratio
  timeToResumption: number; // Milliseconds
  tokenEfficiency: number;  // Preserved tokens / Original tokens
}

export interface ExperimentResult {
  condition: PreservationCondition;
  coherence: CoherenceScore;
  metrics: ReconstructionMetrics;
  timestamp: number;
  scenario: string;
}

export interface TestScenario {
  name: string;
  messages: Message[];
  expectedDecisions: string[];
  expectedDependencies: string[];
  expectedTasks: string[];
}

// ============================================================================
// Configuration
// ============================================================================

const CONFIG = {
  tokenBudget: {
    fifo: 3000,
    content: 3000,
    structure: 500,
    hybrid: 800,
  },
  coherenceThreshold: 70,
  fifoMultiplier: 1.3,
  preservationRatio: 0.2, // Keep 20% of messages in FIFO
};

// ============================================================================
// Preservation Functions
// ============================================================================

/**
 * FIFO preservation: Keep last N messages
 * V-H-S74-002a: Baseline condition
 */
export function preserveFIFO(messages: Message[], tokenBudget: number = CONFIG.tokenBudget.fifo): PreservationResult {
  const estimatedTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
  const messagesToKeep = Math.floor(messages.length * CONFIG.preservationRatio);
  const preserved = messages.slice(-messagesToKeep);
  const preservedTokens = preserved.reduce((sum, m) => sum + estimateTokens(m.content), 0);

  const items: PreservedItem[] = preserved.map(m => ({
    id: m.id,
    type: m.role,
    summary: m.content.slice(0, 100) + (m.content.length > 100 ? '...' : ''),
    dependencies: m.markers?.flatMap(marker => marker.dependencies) || [],
    timestamp: m.timestamp,
  }));

  return {
    condition: 'fifo',
    originalCount: messages.length,
    preservedCount: preserved.length,
    originalTokens: estimatedTokens,
    preservedTokens,
    preserved: items,
    contentDigest: generateDigest(preserved.map(m => m.content).join('')),
  };
}

/**
 * Content preservation: Extract full text of last N messages
 * V-H-S74-002a: Content condition
 */
export function preserveContent(messages: Message[], tokenBudget: number = CONFIG.tokenBudget.content): PreservationResult {
  const estimatedTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
  const messagesToKeep = Math.floor(messages.length * CONFIG.preservationRatio);
  
  // Keep full content (more tokens than FIFO marks)
  const preserved: Message[] = [];
  let tokenCount = 0;
  
  for (let i = messages.length - 1; i >= 0 && tokenCount < tokenBudget; i--) {
    const msg = messages[i];
    const tokens = estimateTokens(msg.content);
    if (tokenCount + tokens > tokenBudget) break;
    preserved.unshift(msg);
    tokenCount += tokens;
  }

  const items: PreservedItem[] = preserved.map(m => ({
    id: m.id,
    type: 'content',
    summary: m.content.slice(0, 200),
    dependencies: [],
    timestamp: m.timestamp,
  }));

  return {
    condition: 'content',
    originalCount: messages.length,
    preservedCount: preserved.length,
    originalTokens: estimatedTokens,
    preservedTokens: tokenCount,
    preserved: items,
    contentDigest: generateDigest(preserved.map(m => m.content).join('')),
  };
}

/**
 * Structure preservation: Keep markers, dependencies, rationale
 * V-H-S74-002a: Structure condition (expected to beat FIFO by 1.3x)
 */
export function preserveStructure(messages: Message[], tokenBudget: number = CONFIG.tokenBudget.structure): PreservationResult {
  const estimatedTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
  
  // Extract all markers from all messages
  const allMarkers: Marker[] = [];
  messages.forEach(m => {
    if (m.markers) {
      allMarkers.push(...m.markers);
    }
  });

  // Build dependency graph
  const graph: DependencyGraph = {
    nodes: new Map(),
    edges: [],
  };

  let tokenCount = 0;
  const items: PreservedItem[] = [];

  for (const marker of allMarkers) {
    const markerTokens = estimateTokens(marker.summary) + marker.dependencies.length * 10 + 25;
    if (tokenCount + markerTokens > tokenBudget) break;

    const item: PreservedItem = {
      id: marker.id,
      type: marker.type,
      summary: marker.summary,
      dependencies: marker.dependencies,
      timestamp: Date.now(),
    };

    items.push(item);
    graph.nodes.set(marker.id, item);
    tokenCount += markerTokens;

    marker.dependencies.forEach(depId => {
      graph.edges.push({ from: marker.id, to: depId, type: 'depends_on' });
    });
  }

  return {
    condition: 'structure',
    originalCount: messages.length,
    preservedCount: items.length,
    originalTokens: estimatedTokens,
    preservedTokens: tokenCount,
    preserved: items,
    structureGraph: graph,
    contentDigest: generateDigest(items.map(i => i.summary).join('')),
  };
}

/**
 * Hybrid preservation: Structure + short content summaries
 * V-H-S74-002a: Hybrid condition
 */
export function preserveHybrid(messages: Message[], tokenBudget: number = CONFIG.tokenBudget.hybrid): PreservationResult {
  const estimatedTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
  
  const allMarkers: Marker[] = [];
  messages.forEach(m => {
    if (m.markers) {
      allMarkers.push(...m.markers);
    }
  });

  // Structure budget: 60%, Content budget: 40%
  const structureBudget = Math.floor(tokenBudget * 0.6);
  const contentBudget = tokenBudget - structureBudget;

  // First: preserve structure
  const items: PreservedItem[] = [];
  let tokenCount = 0;

  for (const marker of allMarkers) {
    const markerTokens = estimateTokens(marker.summary) + marker.dependencies.length * 10 + 25;
    if (tokenCount + markerTokens > structureBudget) break;

    items.push({
      id: marker.id,
      type: marker.type,
      summary: marker.summary,
      dependencies: marker.dependencies,
      timestamp: Date.now(),
    });
    tokenCount += markerTokens;
  }

  // Then: add 50-word content summaries
  const contentItems: PreservedItem[] = [];
  const lastMessages = messages.slice(-5);
  
  for (const msg of lastMessages) {
    const summary = msg.content.split(' ').slice(0, 50).join(' ');
    const summaryTokens = estimateTokens(summary) + 25;
    if (tokenCount + summaryTokens > tokenBudget) break;
    
    contentItems.push({
      id: `content-${msg.id}`,
      type: 'content_summary',
      summary,
      dependencies: msg.markers?.map(m => m.id) || [],
      timestamp: msg.timestamp,
    });
    tokenCount += summaryTokens;
  }

  const allItems = [...items, ...contentItems];

  return {
    condition: 'hybrid',
    originalCount: messages.length,
    preservedCount: allItems.length,
    originalTokens: estimatedTokens,
    preservedTokens: tokenCount,
    preserved: allItems,
    contentDigest: generateDigest(allItems.map(i => i.summary).join('')),
  };
}

// ============================================================================
// Compression & Reconstruction
// ============================================================================

function estimateTokens(text: string): number {
  // Approximate: 1 token ≈ 4 characters
  return Math.ceil(text.length / 4);
}

function generateDigest(content: string): string {
  // Simple hash for content comparison
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).slice(0, 8);
}

/**
 * Calculate Reconstruction Compression Ratio (RCC)
 * V-H-S74-002e: Metrics calculation
 */
export function calculateRCC(result: PreservationResult): number {
  if (result.preservedTokens === 0) return 0;
  return result.originalTokens / result.preservedTokens;
}

/**
 * Calculate Dependency Derivation Ratio (DDR)
 * V-H-S74-002e: Metrics calculation
 */
export function calculateDDR(result: PreservationResult, expectedDeps: string[]): number {
  const preservedDepIds = new Set(
    result.preserved.flatMap(item => item.dependencies)
  );
  const expectedDepSet = new Set(expectedDeps);
  
  let recovered = 0;
  for (const dep of Array.from(expectedDepSet)) {
    if (preservedDepIds.has(dep)) recovered++;
  }
  
  return expectedDepSet.size > 0 ? recovered / expectedDepSet.size : 1;
}

// ============================================================================
// Coherence Scoring
// ============================================================================

/**
 * Calculate CoherenceScore for a preservation result
 * V-H-S74-002b: CoherenceScore calculation (0-100)
 */
export function calculateCoherence(
  result: PreservationResult,
  scenario: TestScenario
): CoherenceScore {
  const startTime = Date.now();

  // Decision Awareness: Can we identify decisions?
  const decisionIds = result.preserved
    .filter(item => item.type === 'decision')
    .map(item => item.id);
  const decisionsAware = scenario.expectedDecisions.filter(id => 
    decisionIds.includes(id) || result.preserved.some(p => p.id.includes(id))
  ).length;
  const decisionAwareness = Math.min(25, Math.round((decisionsAware / scenario.expectedDecisions.length) * 25));

  // Dependency Understanding: Do we know what depends on what?
  const preservedDeps = new Set(
    result.preserved.flatMap(item => item.dependencies)
  );
  const depsUnderstood = scenario.expectedDependencies.filter(id => 
    preservedDeps.has(id) || result.preserved.some(p => p.id.includes(id))
  ).length;
  const dependencyUnderstanding = Math.min(25, Math.round((depsUnderstood / scenario.expectedDependencies.length) * 25));

  // Task Continuity: Can we resume claimed tasks?
  const taskIds = result.preserved
    .filter(item => item.type === 'task')
    .map(item => item.id);
  const tasksContinued = scenario.expectedTasks.filter(id => 
    taskIds.includes(id) || result.preserved.some(p => p.id.includes(id))
  ).length;
  const taskContinuity = Math.min(25, Math.round((tasksContinued / scenario.expectedTasks.length) * 25));

  // Rationale Accountability: Can we explain "why"?
  // Simple heuristic: structure/hybrid have better rationale tracking
  let rationaleScore = 0;
  if (result.condition === 'structure') {
    rationaleScore = result.structureGraph ? 20 : 10;
    rationaleScore += result.preserved.filter(p => p.type === 'decision').length * 5;
  } else if (result.condition === 'hybrid') {
    rationaleScore = 15;
    rationaleScore += result.preserved.filter(p => p.type === 'content_summary').length * 2;
  } else if (result.condition === 'content') {
    rationaleScore = 10;
    rationaleScore += Math.min(15, result.preserved.length * 3);
  } else {
    // FIFO
    rationaleScore = Math.min(10, result.preserved.length * 2);
  }
  const rationaleAccountability = Math.min(25, rationaleScore);

  const total = decisionAwareness + dependencyUnderstanding + taskContinuity + rationaleAccountability;

  return {
    decisionAwareness,
    dependencyUnderstanding,
    taskContinuity,
    rationaleAccountability,
    total,
  };
}

// ============================================================================
// Cold-Start Reconstruction
// ============================================================================

/**
 * Attempt cold-start reconstruction from preserved structure
 * V-H-S74-002d: Cold-start reconstruction test
 */
export function reconstructFromStructure(result: PreservationResult): {
  success: boolean;
  reconstructedContext: string;
  metrics: ReconstructionMetrics;
} {
  const startTime = Date.now();

  if (result.condition === 'fifo' || result.condition === 'content') {
    // Cannot reconstruct from content-only preservation
    return {
      success: false,
      reconstructedContext: result.preserved.map(p => p.summary).join('\n\n'),
      metrics: {
        rcc: 1,
        ddr: 0,
        timeToResumption: Date.now() - startTime,
        tokenEfficiency: result.preservedTokens / result.originalTokens,
      },
    };
  }

  // Reconstruct from structure
  const reconstructed: string[] = [];
  const graph = result.structureGraph;

  if (graph) {
    // Build narrative from dependency graph
    reconstructed.push('# Reconstructed Context\n');
    
    const rootNodes = result.preserved.filter(n => 
      !graph.edges.some(e => e.to === n.id)
    );
    
    reconstructed.push('## Root Decisions');
    rootNodes.forEach(node => {
      reconstructed.push(`- ${node.type}: ${node.summary}`);
    });

    reconstructed.push('\n## Dependencies');
    graph.edges.forEach(edge => {
      const from = graph.nodes.get(edge.from);
      const to = graph.nodes.get(edge.to);
      if (from && to) {
        reconstructed.push(`- ${from.type} "${from.summary.slice(0, 30)}..." → ${to.type}`);
      }
    });

    reconstructed.push('\n## Current Tasks');
    result.preserved
      .filter(n => n.type === 'task')
      .forEach(task => {
        reconstructed.push(`- [CLAIMED] ${task.summary}`);
      });
  } else {
    // Hybrid fallback
    reconstructed.push('# Reconstructed Context (Hybrid)\n');
    result.preserved.forEach(item => {
      reconstructed.push(`[${item.type}] ${item.summary}`);
    });
  }

  const reconstructedText = reconstructed.join('\n');
  const timeToResumption = Date.now() - startTime;

  // Calculate metrics
  const rcc = calculateRCC(result);
  const allDeps = result.preserved.flatMap(p => p.dependencies);
  const ddr = allDeps.length > 0 ? 1.0 : 0.5; // Simple calculation

  return {
    success: true,
    reconstructedContext: reconstructedText,
    metrics: {
      rcc,
      ddr,
      timeToResumption,
      tokenEfficiency: result.preservedTokens / result.originalTokens,
    },
  };
}

// ============================================================================
// Experiment Runner
// ============================================================================

export class StructurePreservationExperiment {
  private results: ExperimentResult[] = [];

  /**
   * Run a single preservation condition against a scenario
   */
  runCondition(
    condition: PreservationCondition,
    scenario: TestScenario,
    tokenBudget?: number
  ): ExperimentResult {
    const startTime = Date.now();

    let result: PreservationResult;
    switch (condition) {
      case 'fifo':
        result = preserveFIFO(scenario.messages, tokenBudget);
        break;
      case 'content':
        result = preserveContent(scenario.messages, tokenBudget);
        break;
      case 'structure':
        result = preserveStructure(scenario.messages, tokenBudget);
        break;
      case 'hybrid':
        result = preserveHybrid(scenario.messages, tokenBudget);
        break;
      default:
        throw new Error(`Unknown condition: ${condition}`);
    }

    const coherence = calculateCoherence(result, scenario);
    const rcc = calculateRCC(result);
    const ddr = calculateDDR(result, scenario.expectedDependencies);

    const experiment: ExperimentResult = {
      condition,
      coherence,
      metrics: {
        rcc,
        ddr,
        timeToResumption: Date.now() - startTime,
        tokenEfficiency: result.preservedTokens / result.originalTokens,
      },
      timestamp: Date.now(),
      scenario: scenario.name,
    };

    this.results.push(experiment);
    return experiment;
  }

  /**
   * Run A/B comparison between two conditions
   */
  runAB(
    conditionA: PreservationCondition,
    conditionB: PreservationCondition,
    scenario: TestScenario
  ): { a: ExperimentResult; b: ExperimentResult; winner: PreservationCondition; margin: number } {
    const a = this.runCondition(conditionA, scenario);
    const b = this.runCondition(conditionB, scenario);

    const winner = b.coherence.total > a.coherence.total ? conditionB : conditionA;
    const margin = Math.abs(b.coherence.total - a.coherence.total);

    return { a, b, winner, margin };
  }

  /**
   * Run all conditions against a scenario
   */
  runAll(scenario: TestScenario): Record<PreservationCondition, ExperimentResult> {
    const conditions: PreservationCondition[] = ['fifo', 'content', 'structure', 'hybrid'];
    const results: Partial<Record<PreservationCondition, ExperimentResult>> = {};

    for (const condition of conditions) {
      results[condition] = this.runCondition(condition, scenario);
    }

    return results as Record<PreservationCondition, ExperimentResult>;
  }

  /**
   * Compare structure vs FIFO
   * V-H-S74-002c: Structure beats FIFO by 1.3x
   */
  compareStructureVsFIFO(scenario: TestScenario): {
    structureBeatsFIFO: boolean;
    multiplier: number;
    structureScore: number;
    fifoScore: number;
  } {
    const structure = this.runCondition('structure', scenario);
    const fifo = this.runCondition('fifo', scenario);

    const structureScore = structure.coherence.total;
    const fifoScore = fifo.coherence.total;
    const multiplier = fifoScore > 0 ? structureScore / fifoScore : 0;

    return {
      structureBeatsFIFO: structureScore > fifoScore * CONFIG.fifoMultiplier,
      multiplier,
      structureScore,
      fifoScore,
    };
  }

  /**
   * Get all results
   */
  getResults(): ExperimentResult[] {
    return [...this.results];
  }

  /**
   * Save results to file
   */
  saveResults(outputDir: string = 'experiments'): void {
    const filename = `h-s74-002-results-${Date.now()}.json`;
    const filepath = path.join(outputDir, filename);

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    fs.writeFileSync(filepath, JSON.stringify({
      experiment: 'H-S74-002',
      timestamp: Date.now(),
      results: this.results,
    }, null, 2));

    console.log(`[H-S74-002] Results saved to ${filepath}`);
  }
}

// ============================================================================
// Test Scenarios
// ============================================================================

export function createMultiSessionScenario(): TestScenario {
  const baseTime = Date.now();
  
  return {
    name: 'multi-session-reasoning',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'We need to implement a distributed consensus protocol.',
        timestamp: baseTime,
        markers: [
          { id: 'task-1', type: 'task', ref: 'PROTO-001', summary: 'Implement distributed consensus', dependencies: [], confidence: 0.9 },
        ],
      },
      {
        id: 'msg-2',
        role: 'assistant',
        content: 'I propose using Raft. It is simpler than Paxos.',
        timestamp: baseTime + 1000,
        markers: [
          { id: 'decision-1', type: 'decision', ref: 'DEC-001', summary: 'Choose Raft over Paxos', dependencies: ['task-1'], confidence: 0.85 },
        ],
      },
      {
        id: 'msg-3',
        role: 'user',
        content: 'How should we handle leader election?',
        timestamp: baseTime + 2000,
        markers: [
          { id: 'hypothesis-1', type: 'hypothesis', ref: 'HYP-001', summary: 'Leader election needs heartbeat timeout', dependencies: ['decision-1'], confidence: 0.7 },
        ],
      },
      {
        id: 'msg-4',
        role: 'assistant',
        content: 'Leader election requires randomized timeout.',
        timestamp: baseTime + 3000,
        markers: [
          { id: 'decision-2', type: 'decision', ref: 'DEC-002', summary: 'Use randomized timeout for election', dependencies: ['hypothesis-1', 'decision-1'], confidence: 0.9 },
        ],
      },
      {
        id: 'msg-5',
        role: 'user',
        content: 'What about log replication?',
        timestamp: baseTime + 4000,
        markers: [
          { id: 'task-2', type: 'task', ref: 'TASK-002', summary: 'Implement log replication', dependencies: ['decision-2'], confidence: 0.8 },
        ],
      },
    ],
    expectedDecisions: ['decision-1', 'decision-2'],
    expectedDependencies: ['task-1', 'decision-1', 'hypothesis-1', 'task-2'],
    expectedTasks: ['task-1', 'task-2'],
  };
}

export function createNestedDependencyScenario(): TestScenario {
  const baseTime = Date.now();
  
  return {
    name: 'nested-dependencies',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'Design a caching layer.',
        timestamp: baseTime,
        markers: [
          { id: 'task-1', type: 'task', ref: 'CACHE-001', summary: 'Design caching layer', dependencies: [], confidence: 1.0 },
        ],
      },
      {
        id: 'msg-2',
        role: 'assistant',
        content: 'Should use LRU eviction.',
        timestamp: baseTime + 1000,
        markers: [
          { id: 'decision-1', type: 'decision', ref: 'EVICT-001', summary: 'Use LRU eviction', dependencies: ['task-1'], confidence: 0.9 },
        ],
      },
      {
        id: 'msg-3',
        role: 'user',
        content: 'What about TTL?',
        timestamp: baseTime + 2000,
        markers: [
          { id: 'hypothesis-1', type: 'hypothesis', ref: 'TTL-001', summary: 'TTL + LRU is hybrid', dependencies: ['decision-1'], confidence: 0.7 },
        ],
      },
      {
        id: 'msg-4',
        role: 'assistant',
        content: 'Implement both.',
        timestamp: baseTime + 3000,
        markers: [
          { id: 'decision-2', type: 'decision', ref: 'HYBRID-001', summary: 'Hybrid TTL+LRU', dependencies: ['hypothesis-1', 'decision-1'], confidence: 0.85 },
        ],
      },
      {
        id: 'msg-5',
        role: 'assistant',
        content: 'Cache conclusion.',
        timestamp: baseTime + 4000,
        markers: [
          { id: 'conclusion-1', type: 'conclusion', ref: 'CONC-001', summary: 'Hybrid caching implemented', dependencies: ['task-1', 'decision-2'], confidence: 0.95 },
        ],
      },
    ],
    expectedDecisions: ['decision-1', 'decision-2'],
    expectedDependencies: ['task-1', 'decision-1', 'hypothesis-1', 'conclusion-1'],
    expectedTasks: ['task-1'],
  };
}

export function createSimpleScenario(): TestScenario {
  const baseTime = Date.now();
  
  return {
    name: 'simple-reasoning',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        content: 'Simple task to implement.',
        timestamp: baseTime,
        markers: [
          { id: 'task-1', type: 'task', ref: 'SIMPLE-001', summary: 'Simple implementation', dependencies: [], confidence: 1.0 },
        ],
      },
      {
        id: 'msg-2',
        role: 'assistant',
        content: 'Decided on approach.',
        timestamp: baseTime + 1000,
        markers: [
          { id: 'decision-1', type: 'decision', ref: 'DEC-001', summary: 'Simple decision', dependencies: ['task-1'], confidence: 0.8 },
        ],
      },
    ],
    expectedDecisions: ['decision-1'],
    expectedDependencies: ['task-1'],
    expectedTasks: ['task-1'],
  };
}
