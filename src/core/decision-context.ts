/**
 * DecisionContext — v23b (Librarian) Phase 3 Implementation
 */

import * as fs from "fs";
import * as path from "path";
import { config } from "../utils/config";

export type CommitmentType = "decision" | "invariant" | "contract" | "hypothesis";

export interface Commitment {
  type: CommitmentType;
  statement: string;
  memoryRefs: string[];
  confidence: 1 | 2 | 3 | 4 | 5;
}

export interface CriticalChainEntry {
  memoryId: string;
  role: "anchor" | "support" | "context";
  why: string;
}

export interface CueProfile {
  domain: string;
  concepts: string[];
  agentsInvolved: string[];
  tasksReferenced: string[];
}

export interface ActiveResearch {
  question: string;
  hypotheses: string[];
  sourcesRead: string[];
  insightsPending: boolean;
}

export interface DecisionContext {
  contextId: string;
  sessionId: string;
  timestamp: number;
  activeTask: string;
  activeHypotheses: string[];
  activeContracts: string[];
  activeResearch?: ActiveResearch;
  commitments: Commitment[];
  critical: CriticalChainEntry[];
  cueProfile?: CueProfile;
  tokenEstimate: number;
  importance: number;
}

export interface DecisionContextStorageConfig {
  namespace: string;
  maxContexts?: number;
}

const DEFAULT_CONFIG: DecisionContextStorageConfig = {
  namespace: "default",
  maxContexts: 100,
};

let contextCache: DecisionContext[] = [];
let currentConfig: DecisionContextStorageConfig = DEFAULT_CONFIG;

function getDecisionContextPath(namespace: string = "default"): string {
  return path.join(config.DATA_DIR, namespace, "decision_contexts.jsonl");
}

export async function initDecisionContextStorage(
  userConfig: Partial<DecisionContextStorageConfig> = {}
): Promise<void> {
  currentConfig = { ...DEFAULT_CONFIG, ...userConfig };
  
  const filePath = getDecisionContextPath(currentConfig.namespace);
  const dir = path.dirname(filePath);
  
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  
  await loadDecisionContexts();
  
  console.log(`[DecisionContext] Initialized with ${contextCache.length} contexts`);
}

async function loadDecisionContexts(): Promise<void> {
  const filePath = getDecisionContextPath(currentConfig.namespace);
  
  if (!fs.existsSync(filePath)) {
    contextCache = [];
    return;
  }
  
  const data = fs.readFileSync(filePath, "utf-8");
  const lines = data.split("\n").filter(line => line.trim());
  
  contextCache = lines.map(line => {
    try {
      return JSON.parse(line) as DecisionContext;
    } catch (e) {
      console.error("[DecisionContext] Parse error:", e);
      return null;
    }
  }).filter((ctx): ctx is DecisionContext => ctx !== null);
  
  contextCache.sort((a, b) => b.timestamp - a.timestamp);
  
  if (currentConfig.maxContexts && contextCache.length > currentConfig.maxContexts) {
    contextCache = contextCache.slice(0, currentConfig.maxContexts);
    await persistDecisionContexts();
  }
}

async function persistDecisionContexts(): Promise<void> {
  const filePath = getDecisionContextPath(currentConfig.namespace);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const data = contextCache.map(ctx => JSON.stringify(ctx)).join("\n");
  fs.writeFileSync(filePath, data + "\n", "utf-8");
}

export async function addDecisionContext(
  context: Omit<DecisionContext, "contextId" | "timestamp">
): Promise<DecisionContext> {
  const timestamp = Date.now();
  const contextId = `ctx_${context.sessionId}_${timestamp}`;
  
  const fullContext: DecisionContext = {
    ...context,
    contextId,
    timestamp,
  };
  
  contextCache.unshift(fullContext);
  
  if (currentConfig.maxContexts && contextCache.length > currentConfig.maxContexts) {
    contextCache = contextCache.slice(0, currentConfig.maxContexts);
  }
  
  await persistDecisionContexts();
  
  console.log(`[DecisionContext] Added ${contextId}`);
  
  return fullContext;
}

export async function getRecentDecisionContexts(limit: number = 10): Promise<DecisionContext[]> {
  return contextCache.slice(0, limit);
}

export async function getDecisionContextsByImportance(minImportance: number = 4): Promise<DecisionContext[]> {
  return contextCache.filter(ctx => ctx.importance >= minImportance);
}

export async function getDecisionContextsSince(since: number): Promise<DecisionContext[]> {
  return contextCache.filter(ctx => ctx.timestamp >= since);
}

export async function getDecisionContextById(contextId: string): Promise<DecisionContext | null> {
  return contextCache.find(ctx => ctx.contextId === contextId) || null;
}

export async function updateDecisionContext(
  contextId: string,
  updates: Partial<DecisionContext>
): Promise<DecisionContext | null> {
  const index = contextCache.findIndex(ctx => ctx.contextId === contextId);
  if (index === -1) return null;
  
  contextCache[index] = { ...contextCache[index], ...updates };
  await persistDecisionContexts();
  
  return contextCache[index];
}

export async function clearDecisionContexts(): Promise<void> {
  contextCache = [];
  const filePath = getDecisionContextPath(currentConfig.namespace);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export async function getDecisionContextCount(): Promise<number> {
  return contextCache.length;
}

export function computeImportance(ctx: Partial<DecisionContext>): number {
  let score = 3;
  
  if (ctx.commitments?.length) {
    const avgConfidence = ctx.commitments.reduce(
      (sum, c) => sum + c.confidence, 0
    ) / ctx.commitments.length;
    score += (avgConfidence - 3) * 0.3;
  }
  
  if (ctx.critical?.length) {
    score += Math.min(ctx.critical.length * 0.2, 1);
  }
  
  if (ctx.activeResearch?.insightsPending) {
    score += 0.5;
  }
  
  if (ctx.cueProfile?.concepts?.length) {
    score += Math.min(ctx.cueProfile.concepts.length * 0.1, 0.3);
  }
  
  return Math.round(Math.max(1, Math.min(5, score)));
}

export { contextCache as _testContextCache };
