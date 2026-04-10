/**
 * H-CE-001: Context-Preserving Pruner
 */

import type { Message } from "./memory";
import { PriorityQueuePruner, DEFAULT_PRUNER_CONFIG, type PriorityPrunerConfig } from "./priority-pruner";

export type ContextType = "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "unknown";

export const CONTEXT_MARKERS: Record<ContextType, RegExp[]> = {
  decision: [
    /\bDECISION\s*:\s*/i,
    /\bRESOLVED\s*:\s*/i,
    /\bCONCLUDED\s*:\s*/i,
  ],
  hypothesis: [
    /\bHYPOTHESIS\s+[^:]*:/i,
    /\bHYPOTHESIS\s*:/i,
    /\bPREDICT\s*:?\s*/i,
  ],
  task: [
    /\bTASK\s+[A-Z]?\d*\s*:\s*/i,
    /\bTODO\s*:?\s*/i,
    /\bACTION\s*:\s*/i,
  ],
  dependency: [
    /\bDEPEND[S\w]*\s+ON\s+/i,
    /\bREQUIRES\s+/i,
    /\bBLOCKED\s+BY\s*/i,
  ],
  conclusion: [
    /\bCONCLUSION\s*:\s*/i,
    /\bFINDING\s*:\s*/i,
    /\bRESULT\s*:\s*/i,
  ],
  unknown: [],
};

export interface DetectedContext {
  id: string;
  type: ContextType;
  startIndex: number;
  endIndex: number;
  marker: string;
  summary: string;
  dependencies: string[];
  compressed: boolean;
}

export interface ContextSummary {
  contextId: string;
  type: ContextType;
  summary: string;
  dependencies: string[];
  compressedRange: { start: number; end: number };
  compressedAt: number;
  tokensSaved: number;
}

export interface ContextPruningResult {
  keep: Message[];
  compressed: ContextSummary[];
  evicted: Message[];
  indexMapping: Map<number, number>;
  tokensSaved: number;
}

export interface ContextPrunerConfig {
  baseConfig: PriorityPrunerConfig;
  maxContextMessages: number;
  minContextMessages: number;
  preserveSummariesAsSystem: boolean;
  summarizationThreshold: number;
}

export const DEFAULT_CONTEXT_PRUNER_CONFIG: ContextPrunerConfig = {
  baseConfig: DEFAULT_PRUNER_CONFIG,
  maxContextMessages: 20,
  minContextMessages: 1,
  preserveSummariesAsSystem: true,
  summarizationThreshold: 80_000,
};

function detectContextType(content: string): ContextType {
  for (const [type, patterns] of Object.entries(CONTEXT_MARKERS)) {
    for (const pattern of patterns) {
      if (pattern.test(content)) return type as ContextType;
    }
  }
  return "unknown";
}

function extractMarker(content: string, type: ContextType): string {
  const patterns = CONTEXT_MARKERS[type];
  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match) return match[0];
  }
  return "";
}

function extractSummary(content: string, marker: string): string {
  const withoutMarker = content.replace(marker, "").trim();
  const firstSentence = withoutMarker.match(/^[^.!?]+[.!?]/);
  if (firstSentence) return firstSentence[0].slice(0, 100);
  return withoutMarker.slice(0, 100) + (withoutMarker.length > 100 ? "..." : "");
}

function detectDependencies(content: string): string[] {
  const deps: string[] = [];
  const depPattern = /\b(?:depends?\s+on|requires|needs)\s+(?:the\s+)?(?:\[?\s*)?(Task\s+[A-Z]\d*)/gi;
  let match;
  while ((match = depPattern.exec(content)) !== null) {
    const ref = match[1]?.replace(/\s+/g, "_").toLowerCase();
    if (ref) deps.push(ref);
  }
  return deps;
}

export class ContextPreservingPruner {
  private config: ContextPrunerConfig;
  private basePruner: PriorityQueuePruner;
  
  constructor(config: Partial<ContextPrunerConfig> = {}) {
    this.config = { ...DEFAULT_CONTEXT_PRUNER_CONFIG, ...config };
    this.basePruner = new PriorityQueuePruner(this.config.baseConfig);
  }

  detectContexts(messages: Message[]): DetectedContext[] {
    const contexts: DetectedContext[] = [];
    let currentContext: DetectedContext | null = null;
    
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const content = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
      const type = detectContextType(content);
      const isBoundary = /\b(CHECKPOINT|QUERY|WHERE\s+WERE\s+WE)/i.test(content);
      
      if (type !== "unknown" && !isBoundary) {
        if (currentContext) {
          currentContext.endIndex = i - 1;
          contexts.push(currentContext);
        }
        const marker = extractMarker(content, type);
        currentContext = {
          id: `${type}_${Date.now()}_${contexts.length}`,
          type, startIndex: i, endIndex: i, marker,
          summary: extractSummary(content, marker),
          dependencies: detectDependencies(content),
          compressed: false,
        };
      } else if (currentContext) {
        const contextLength = i - currentContext.startIndex + 1;
        if (contextLength > this.config.maxContextMessages || isBoundary) {
          currentContext.endIndex = i - 1;
          contexts.push(currentContext);
          currentContext = null;
        } else {
          currentContext.endIndex = i;
          const deps = detectDependencies(content);
          currentContext.dependencies.push(...deps);
          currentContext.dependencies = [...new Set(currentContext.dependencies)];
        }
      }
    }
    
    if (currentContext) {
      currentContext.endIndex = messages.length - 1;
      contexts.push(currentContext);
    }
    
    return contexts.filter(c => c.endIndex - c.startIndex + 1 >= this.config.minContextMessages);
  }

  selectContextsToCompress(contexts: DetectedContext[], currentTokens: number): {
    keep: DetectedContext[]; compress: DetectedContext[];
  } {
    if (contexts.length === 0) return { keep: [], compress: [] };
    
    const typePriority: Record<ContextType, number> = {
      decision: 4, task: 3, hypothesis: 2, conclusion: 2, dependency: 1, unknown: 0,
    };
    
    const scored = contexts.map(c => ({ context: c, score: typePriority[c.type] * 10 + c.dependencies.length * 2 }));
    scored.sort((a, b) => b.score - a.score);
    
    const needToSave = currentTokens - this.config.summarizationThreshold;
    if (needToSave <= 0) return { keep: contexts, compress: [] };
    
    const contextsToCompress = Math.max(1, Math.ceil(needToSave / 500));
    const compress = scored.slice(-Math.min(contextsToCompress, scored.length)).map(s => s.context);
    const keep = scored.slice(0, scored.length - compress.length).map(s => s.context);
    
    return { keep, compress };
  }

  createSummaryMessage(summary: ContextSummary): Message {
    if (!this.config.preserveSummariesAsSystem) {
      return {
        role: "assistant",
        content: `[${summary.type.toUpperCase()} SUMMARY] ${summary.summary}\nContext ID: ${summary.contextId}\n` +
          (summary.dependencies.length > 0 ? `Dependencies: ${summary.dependencies.join(", ")}` : ""),
      };
    }
    return {
      role: "system",
      content: `CONTEXT SUMMARY [${summary.type}]: ${summary.summary}\nID: ${summary.contextId}\nCompressed: ${new Date(summary.compressedAt).toISOString()}`,
    };
  }

  prune(messages: Message[], currentTokens: number): ContextPruningResult {
    if (messages.length === 0) {
      return { keep: [], compressed: [], evicted: [], indexMapping: new Map(), tokensSaved: 0 };
    }
    
    const contexts = this.detectContexts(messages);
    const { keep: contextsToKeep, compress: contextsToCompress } = this.selectContextsToCompress(contexts, currentTokens);
    
    const keepIndices = new Set<number>();
    for (const ctx of contextsToKeep) {
      for (let i = ctx.startIndex; i <= ctx.endIndex; i++) keepIndices.add(i);
    }
    
    const contextMessages = new Set<number>();
    for (const ctx of contexts) {
      for (let i = ctx.startIndex; i <= ctx.endIndex; i++) contextMessages.add(i);
    }
    
    for (let i = 0; i < messages.length; i++) {
      if (!contextMessages.has(i)) {
        if (this.basePruner.calculateStaticImportance(messages[i]) >= 4) {
          keepIndices.add(i);
        }
      }
    }
    
    const compressedSummaries: ContextSummary[] = contextsToCompress.map(ctx => ({
      contextId: ctx.id, type: ctx.type, summary: ctx.summary, dependencies: ctx.dependencies,
      compressedRange: { start: ctx.startIndex, end: ctx.endIndex }, compressedAt: Date.now(),
      tokensSaved: Math.max(1, (ctx.endIndex - ctx.startIndex + 1) * 50),
    }));
    
    const newMessages: Message[] = [];
    const summaryMessages = compressedSummaries.map(s => this.createSummaryMessage(s));
    const indexMapping = new Map<number, number>();
    
    if (compressedSummaries.length > 0 && currentTokens >= this.config.summarizationThreshold) {
      newMessages.push({
        role: "system",
        content: `[CONTEXT PRUNING] ${compressedSummaries.length} context(s) compressed to summaries.`,
      });
    }
    
    for (let i = 0; i < messages.length; i++) {
      if (keepIndices.has(i)) {
        indexMapping.set(i, newMessages.length);
        newMessages.push(messages[i]);
      }
    }
    
    for (const summaryMsg of summaryMessages) {
      if (currentTokens >= this.config.summarizationThreshold) {
        newMessages.push(summaryMsg);
      }
    }
    
    const evicted: Message[] = [];
    for (const ctx of contextsToCompress) {
      for (let i = ctx.startIndex; i <= ctx.endIndex; i++) {
        if (!keepIndices.has(i)) evicted.push(messages[i]);
      }
    }
    
    const tokensSaved = compressedSummaries.reduce((sum, s) => sum + s.tokensSaved, 0);
    return { keep: newMessages, compressed: compressedSummaries, evicted, indexMapping, tokensSaved };
  }

  shouldPrune(currentTokens: number): { shouldPrune: boolean; mode: "normal" | "context" } {
    if (currentTokens >= this.config.summarizationThreshold) {
      return { shouldPrune: true, mode: "context" };
    }
    const base = this.basePruner.shouldPrune(currentTokens);
    return base.shouldPrune ? { shouldPrune: true, mode: "normal" } : { shouldPrune: false, mode: "normal" };
  }

  getContextSummary(compressed: ContextSummary[], id: string): ContextSummary | undefined {
    return compressed.find(c => c.contextId === id);
  }

  createReinstatementPrompt(summary: ContextSummary): string {
    const deps = summary.dependencies.length > 0 ? `This depends on: ${summary.dependencies.join(", ")}. ` : "";
    return `[CONTEXT REINSTATEMENT] ${summary.type}: "${summary.summary}"\n${deps}\n` +
      `Context ID: ${summary.contextId} was compressed at ${new Date(summary.compressedAt).toISOString()}.`;
  }
}

export const contextPreservingPruner = new ContextPreservingPruner();
