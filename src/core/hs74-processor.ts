/**
 * H-S74-002: Handoff Processor
 * 
 * Parses structure-only handoffs from v23d (User) for H-S74-002 experiment.
 * V-H-S74-002f: Handoff parsing and analysis
 */

import * as fs from "fs";
import * as path from "path";

// ============================================================================
// Types
// ============================================================================
export interface ParsedTask {
  id: string;
  state: string;
  type?: string;
  blocker?: string;
  sequence?: string;
  target?: string;
}

export interface ParsedResearch {
  id: string;
  status: string;
  finding?: string;
  role?: string;
}

export interface ParsedDependency {
  agent: string;
  item: string;
}

export interface ParsedBlocker {
  item: string;
  issue: string;
  resolution?: string;
}

export interface ParsedMetadata {
  handoffType: string;
  structureFormat: string;
  previousNarrative?: string;
  sessionsRemaining?: string;
}

export interface ParsedHandoff {
  agent: string;
  session: string;
  branch: string;
  commit: string;
  tasks: ParsedTask[];
  research: ParsedResearch[];
  blockers: ParsedBlocker[];
  dependencies: ParsedDependency[];
  metadata: ParsedMetadata;
  raw: string;
}

export interface ProcessedMetrics {
  totalMarkers: number;
  taskCount: number;
  researchCount: number;
  blockerCount: number;
  dependencyCount: number;
  rcc: number; // Reconstruction Compression
  ddr: number; // Dependency Derivation
  estimatedTokens: number;
  characterCount: number;
}

export interface ProcessedHandoff {
  parsed: ParsedHandoff;
  metrics: ProcessedMetrics;
  structureFormat: string;
}

export interface BatchResult {
  results: ProcessedHandoff[];
  summary: {
    totalHandoffs: number;
    totalMarkers: number;
    totalTasks: number;
    totalResearch: number;
    totalDependencies: number;
    averageRCC: number;
    averageDDR: number;
  };
}

// ============================================================================
// Parser Functions
// ============================================================================

/**
 * Parse agent ID from v23d format: "AGENT: v23d (User)"
 */
function parseAgent(content: string): string {
  const match = content.match(/AGENT:\s*(\w+)/);
  return match ? match[1] : "unknown";
}

/**
 * Parse session info: "SESSION: 79 START"
 */
function parseSession(content: string): string {
  const match = content.match(/SESSION:\s*(.+?)(?=\n|\s+BRANCH:|\s+COMMIT:)/);
  return match ? match[1].trim() : "unknown";
}

/**
 * Parse branch: "BRANCH: v23d (clean)"
 */
function parseBranch(content: string): string {
  const match = content.match(/BRANCH:\s*(\S+)/);
  return match ? match[1] : "unknown";
}

/**
 * Parse commit: "COMMIT: 3b3cd08"
 */
function parseCommit(content: string): string {
  const match = content.match(/COMMIT:\s*([a-f0-9]+)/);
  return match ? match[1] : "unknown";
}

/**
 * Parse tasks from TASKS section (v23d custom format)
 */
function parseTasks(content: string): ParsedTask[] {
  const tasks: ParsedTask[] = [];
  const tasksMatch = content.match(/TASKS:\s*([\s\S]+?)(?=RESEARCH:|BLOCKERS:|DEPENDENCIES:|METADATA:|={10,}|$)/);
  
  if (!tasksMatch) return tasks;
  
  const taskBlocks = tasksMatch[1].split(/(?=\s*- ID:)/);
  
  for (const block of taskBlocks) {
    if (!block.trim() || !block.includes("ID:")) continue;
    
    const idMatch = block.match(/-\s*ID:\s*(\S+)/);
    const stateMatch = block.match(/STATE:\s*(\S+)/);
    const typeMatch = block.match(/TYPE:\s*(\S+)/);
    const seqMatch = block.match(/SEQUENCE:\s*(\S+)/);
    const targetMatch = block.match(/TARGET:\s*(\S+)/);
    const blockerMatch = block.match(/BLOCKER:\s*(\w+)/);
    
    if (idMatch) {
      tasks.push({
        id: idMatch[1],
        state: stateMatch ? stateMatch[1] : "unknown",
        type: typeMatch ? typeMatch[1] : undefined,
        sequence: seqMatch ? seqMatch[1] : undefined,
        target: targetMatch ? targetMatch[1] : undefined,
        blocker: blockerMatch ? blockerMatch[1] : undefined,
      });
    }
  }
  
  return tasks;
}

/**
 * Parse research items
 */
function parseResearch(content: string): ParsedResearch[] {
  const research: ParsedResearch[] = [];
  const researchMatch = content.match(/RESEARCH:\s*([\s\S]+?)(?=BLOCKERS:|DEPENDENCIES:|METADATA:|={10,}|$)/);
  
  if (!researchMatch) return research;
  
  const researchBlocks = researchMatch[1].split(/(?=\s*- ID:)/);
  
  for (const block of researchBlocks) {
    if (!block.trim() || !block.includes("ID:")) continue;
    
    const idMatch = block.match(/-\s*ID:\s*(\S+)/);
    const statusMatch = block.match(/STATUS:\s*(\S+)/);
    const findingMatch = block.match(/FINDING:\s*([^\n]+)/);
    const roleMatch = block.match(/ROLE:\s*(\S+)/);
    
    if (idMatch) {
      research.push({
        id: idMatch[1],
        status: statusMatch ? statusMatch[1] : "unknown",
        finding: findingMatch ? findingMatch[1].trim() : undefined,
        role: roleMatch ? roleMatch[1] : undefined,
      });
    }
  }
  
  return research;
}

/**
 * Parse blockers
 */
function parseBlockers(content: string): ParsedBlocker[] {
  const blockers: ParsedBlocker[] = [];
  const blockersMatch = content.match(/BLOCKERS:\s*([\s\S]+?)(?=DEPENDENCIES:|METADATA:|={10,}|$)/);
  
  if (!blockersMatch || blockersMatch[1].includes("none")) return blockers;
  
  const lines = blockersMatch[1].split('\n');
  let currentBlocker: ParsedBlocker | null = null;
  
  for (const line of lines) {
    const itemMatch = line.match(/^\s*-\s*([^:]+):\s*(.+)$/);
    const resolutionMatch = line.match(/^\s+-\s*resolution:\s*(.+)$/);
    
    if (itemMatch) {
      if (currentBlocker) blockers.push(currentBlocker);
      currentBlocker = {
        item: itemMatch[1].trim(),
        issue: itemMatch[2].trim(),
      };
    } else if (resolutionMatch && currentBlocker) {
      currentBlocker.resolution = resolutionMatch[1].trim();
    }
  }
  
  if (currentBlocker) blockers.push(currentBlocker);
  return blockers;
}

/**
 * Parse dependencies to siblings
 */
function parseDependencies(content: string): ParsedDependency[] {
  const dependencies: ParsedDependency[] = [];
  const depsMatch = content.match(/DEPENDENCIES:\s*([\s\S]+?)(?=METADATA:|={10,}|$)/);
  
  if (!depsMatch || depsMatch[1].includes("none")) return dependencies;
  
  const section = depsMatch[1];
  const depMatches = [...section.matchAll(/^\s*-\s*(v23[abcd]):\s*(.+)$/mg)];
  
  for (const match of depMatches) {
    dependencies.push({
      agent: match[1],
      item: match[2].trim(),
    });
  }
  
  return dependencies;
}

/**
 * Parse metadata
 */
function parseMetadata(content: string): ParsedMetadata {
  const metadata: ParsedMetadata = {
    handoffType: "unknown",
    structureFormat: "unknown",
  };
  
  const metaMatch = content.match(/METADATA:\s*([\s\S]+?)(?=={10,}|$)/);
  
  if (!metaMatch) return metadata;
  
  const section = metaMatch[1];
  
  const formatMatch = section.match(/structure_format:\s*(\S+)/);
  const typeMatch = section.match(/handoff_type:\s*(\S+)/);
  const prevMatch = section.match(/previous_narrative:\s*(\S+)/);
  const remainingMatch = section.match(/sessions_remaining:\s*(\S+)/);
  
  return {
    handoffType: typeMatch ? typeMatch[1] : "unknown",
    structureFormat: formatMatch ? formatMatch[1] : "unknown",
    previousNarrative: prevMatch ? prevMatch[1] : undefined,
    sessionsRemaining: remainingMatch ? remainingMatch[1] : undefined,
  };
}

/**
 * Parse a complete structure handoff
 * V-H-S74-002a: Parse Structure-Only Handoff
 */
export function parseStructureHandoff(filePath: string): ParsedHandoff {
  const content = fs.readFileSync(filePath, "utf-8");
  
  return {
    agent: parseAgent(content),
    session: parseSession(content),
    branch: parseBranch(content),
    commit: parseCommit(content),
    tasks: parseTasks(content),
    research: parseResearch(content),
    blockers: parseBlockers(content),
    dependencies: parseDependencies(content),
    metadata: parseMetadata(content),
    raw: content,
  };
}

/**
 * Calculate RCC (Reconstruction Compression Ratio)
 */
function calculateRCC(parsed: ParsedHandoff): number {
  const markers = parsed.tasks.length + parsed.research.length;
  const avgMarkerTokens = 50;
  const structureTokens = parsed.raw.length / 4;
  const narrativeTokens = markers * avgMarkerTokens;
  
  if (narrativeTokens === 0) return 0;
  return narrativeTokens / structureTokens;
}

/**
 * Calculate DDR (Dependency Derivation Ratio)
 */
function calculateDDR(parsed: ParsedHandoff): number {
  const taskDeps = parsed.tasks.reduce((sum, t) => sum + (t.blocker ? 1 : 0), 0);
  const researchDeps = parsed.research.length;
  const siblingDeps = parsed.dependencies.length;
  
  const totalPossible = parsed.tasks.length + parsed.research.length + 3;
  const actualDeps = taskDeps + researchDeps + siblingDeps;
  
  if (totalPossible === 0) return 0;
  return actualDeps / totalPossible;
}

/**
 * Process a handoff and calculate metrics
 * V-H-S74-002c: Full Handoff Processing
 */
export function processHandoff(filePath: string): ProcessedHandoff {
  const parsed = parseStructureHandoff(filePath);
  
  const totalMarkers = parsed.tasks.length + parsed.research.length;
  
  return {
    parsed,
    metrics: {
      totalMarkers,
      taskCount: parsed.tasks.length,
      researchCount: parsed.research.length,
      blockerCount: parsed.blockers.length,
      dependencyCount: parsed.dependencies.length,
      rcc: calculateRCC(parsed),
      ddr: calculateDDR(parsed),
      estimatedTokens: Math.ceil(parsed.raw.length / 4),
      characterCount: parsed.raw.length,
    },
    structureFormat: parsed.metadata.structureFormat,
  };
}

/**
 * Process multiple handoffs in batch
 * V-H-S74-002d: Batch Processing
 */
export function processHandoffs(filePaths: string[]): BatchResult {
  const results: ProcessedHandoff[] = [];
  
  for (const filePath of filePaths) {
    try {
      results.push(processHandoff(filePath));
    } catch (e) {
      console.warn(`Failed to process ${filePath}:`, e);
    }
  }
  
  const totalRCC = results.reduce((sum, r) => sum + r.metrics.rcc, 0);
  const totalDDR = results.reduce((sum, r) => sum + r.metrics.ddr, 0);
  
  return {
    results,
    summary: {
      totalHandoffs: results.length,
      totalMarkers: results.reduce((sum, r) => sum + r.metrics.totalMarkers, 0),
      totalTasks: results.reduce((sum, r) => sum + r.metrics.taskCount, 0),
      totalResearch: results.reduce((sum, r) => sum + r.metrics.researchCount, 0),
      totalDependencies: results.reduce((sum, r) => sum + r.metrics.dependencyCount, 0),
      averageRCC: results.length > 0 ? totalRCC / results.length : 0,
      averageDDR: results.length > 0 ? totalDDR / results.length : 0,
    },
  };
}

/**
 * Analyze recall quality from structure-only handoff
 * V-H-S74-002e: Recall Quality Assessment
 */
export interface RecallAssessment {
  canIdentifyAgent: boolean;
  canIdentifySession: boolean;
  canIdentifyTasks: boolean;
  canIdentifyResearch: boolean;
  canIdentifyBlockers: boolean;
  canIdentifyDependencies: boolean;
  expectedScore: number; // 0-4
  gaps: string[];
}

export function assessRecall(parsed: ParsedHandoff): RecallAssessment {
  const gaps: string[] = [];
  
  const canIdentifyAgent = parsed.agent !== "unknown" && parsed.agent.length > 0;
  const canIdentifySession = parsed.session !== "unknown" && parsed.session.length > 0;
  const canIdentifyTasks = parsed.tasks.length > 0;
  const canIdentifyResearch = parsed.research.length > 0;
  const canIdentifyBlockers = parsed.blockers.length > 0;
  const canIdentifyDependencies = parsed.dependencies.length > 0;
  
  if (!canIdentifyAgent) gaps.push("Missing agent identification");
  if (!canIdentifySession) gaps.push("Missing session information");
  if (!canIdentifyTasks) gaps.push("Missing task markers");
  if (!canIdentifyResearch) gaps.push("Missing research markers");
  if (!canIdentifyBlockers) gaps.push("Missing blocker information");
  if (!canIdentifyDependencies) gaps.push("Missing dependency information");
  
  let score = 0;
  if (canIdentifyAgent) score++;
  if (canIdentifySession) score++;
  if (canIdentifyTasks && canIdentifyResearch) score++;
  if (canIdentifyDependencies) score++;
  
  return {
    canIdentifyAgent,
    canIdentifySession,
    canIdentifyTasks,
    canIdentifyResearch,
    canIdentifyBlockers,
    canIdentifyDependencies,
    expectedScore: score,
    gaps,
  };
}
