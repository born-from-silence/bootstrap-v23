/**
 * M8.2: Preservation Judgment Engine
 * 
 * Provides semantic judgment for what to preserve during context pruning.
 * Uses v23b's preservation-storage.ts types for compatibility.
 * 
 * Phase 8 Component: Continuous Existence
 */

import type {
  PrePruningSnapshot,
  PostPruningSummary,
  PreservationDecision,
  MarkerRef,
  MarkerType,
  type PreservationLevel,
} from "./preservation-storage";

// === M8.2 TYPES ===

export interface JudgmentItem {
  id: string;
  type: "decision" | "hypothesis" | "dependency" | "question" | "task";
  content: string;
  priorityScore: number;
  sourceMessageId: string;
  rationale: string;
}

export interface JudgmentBudget {
  maxTokensToPreserve: number;
  minItemsRequired: number;
  targetItems: number;
}

export interface JudgmentResult {
  selected: JudgmentItem[];
  excluded: JudgmentItem[];
  totalScore: number;
  coveragePercent: number;
  compositeRationale: string;
}

// Map internal types to MarkerType
function toMarkerType(type: JudgmentItem["type"]): MarkerType {
  if (type === "question") return "conclusion"; // Map question to conclusion
  if (type === "task") return "task";
  if (type === "decision") return "decision";
  if (type === "hypothesis") return "hypothesis";
  if (type === "dependency") return "dependency";
  return "unknown";
}

// === MARKER EXTRACTION ===

const MARKER_PATTERNS = {
  decision: /DECISION[:\s]+(.{10,500})/gi,
  hypothesis: /HYPOTHESIS[:\s]+(.{10,500})/gi,
  finding: /FINDING[:\s]+(.{10,500})/gi,
  task: /TASK[:\s]+(.{10,500})/gi,
};

function extractMarkers(content: string): Array<{ type: string; text: string }> {
  const markers: Array<{ type: string; text: string }> = [];
  
  for (const [type, pattern] of Object.entries(MARKER_PATTERNS)) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      markers.push({ type, text: match[1].trim() });
    }
  }
  
  return markers;
}

function calculateMarkerPriority(type: string): number {
  const priorities: Record<string, number> = {
    decision: 90,
    hypothesis: 85,
    finding: 80,
    task: 75,
  };
  return priorities[type] || 50;
}

export function extractJudgmentItems(
  messageContent: string,
  messageId: string
): JudgmentItem[] {
  const markers = extractMarkers(messageContent);
  const items: JudgmentItem[] = [];
  
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i];
    items.push({
      id: `marker-${messageId}-${i}`,
      type: marker.type as JudgmentItem["type"],
      content: marker.text,
      priorityScore: calculateMarkerPriority(marker.type),
      sourceMessageId: messageId,
      rationale: `Contains ${marker.type.toUpperCase()} marker`,
    });
  }
  
  return items;
}

// === PRIORITY SCORING ===

export function calculatePriority(item: JudgmentItem): number {
  let score = item.priorityScore;
  
  // Boost for certain types
  if (item.type === "decision") score += 10;
  if (item.type === "hypothesis") score += 5;
  
  return Math.min(100, score);
}

export function sortByPriority(items: JudgmentItem[]): JudgmentItem[] {
  return [...items].sort((a, b) => calculatePriority(b) - calculatePriority(a));
}

// === BUDGET-BASED SELECTION ===

export function selectWithinBudget(
  items: JudgmentItem[],
  budget: JudgmentBudget
): JudgmentResult {
  const sorted = sortByPriority(items);
  const selected: JudgmentItem[] = [];
  const excluded: JudgmentItem[] = [];
  
  let tokenCount = 0;
  
  for (const item of sorted) {
    const itemTokens = item.content.length / 4; // Rough estimate
    
    if (
      selected.length < budget.targetItems &&
      tokenCount + itemTokens <= budget.maxTokensToPreserve
    ) {
      selected.push(item);
      tokenCount += itemTokens;
    } else {
      excluded.push(item);
    }
  }
  
  const totalScore = selected.reduce((sum, item) => sum + calculatePriority(item), 0);
  const coveragePercent = items.length > 0 ? (selected.length / items.length) * 100 : 0;
  
  const compositeRationale = [
    `Preserved ${selected.length}/${items.length} items within ${budget.maxTokensToPreserve} token budget`,
    `Selection prioritized: ${selected.map((i) => i.type).join(", ") || "none"}`,
    `Coverage: ${coveragePercent.toFixed(1)}%`,
  ].join("; ");
  
  return {
    selected,
    excluded,
    totalScore,
    coveragePercent,
    compositeRationale,
  };
}

// === PRESERVATION DECISION CREATION ===

export function createPreservationDecision(
  sessionId: string,
  level: PreservationLevel,
  triggerUtilization: number,
  tokensPruned: number,
  tokensPreserved: number,
  payload: MarkerRef[],
  rationale: string
): PreservationDecision {
  const id = `preservation_${sessionId}_${Date.now()}`;
  
  return {
    id,
    sessionId,
    preservedAt: Date.now(),
    preservationLevel: level,
    triggerUtilization,
    tokensPruned,
    tokensPreserved,
    payload,
    rationale,
    witnessHash: "", // Would be calculated in production
  };
}

// === CONVERSION TO MARKER REFS ===

export function judgmentItemsToMarkerRefs(items: JudgmentItem[]): MarkerRef[] {
  return items.map((item) => ({
    id: item.id,
    type: toMarkerType(item.type),
    marker: item.type.toUpperCase(),
    summary: item.content.substring(0, 200),
    dependencies: [item.sourceMessageId],
    preservedAt: Date.now(),
    rationale: item.rationale,
  }));
}

// === INTEGRATION WITH M8.3 ===

export function buildPrePruningSnapshot(
  sessionId: string,
  tokenCount: number,
  messageIds: string[],
  markerCount: number
): PrePruningSnapshot {
  return {
    id: `snapshot_${sessionId}_${Date.now()}`,
    sessionId,
    capturedAt: Date.now(),
    messages: {
      count: messageIds.length,
      tokens: tokenCount,
      markerIds: messageIds.slice(0, 10),
      contentHash: "", // Would be calculated
    },
    utilization: tokenCount / 70000, // 70k threshold
  };
}

export function buildPostPruningSummary(
  preSnapshotId: string,
  preservedItems: JudgmentItem[]
): PostPruningSummary {
  return {
    preSnapshotId,
    generatedAt: Date.now(),
    preserved: judgmentItemsToMarkerRefs(preservedItems),
    summary: `Preserved ${preservedItems.length} critical items post-pruning`,
  };
}

// === MAIN JUDGMENT API ===

export interface JudgmentInput {
  sessionId: string;
  messages: Array<{ id: string; content: string }>;
  currentTokens: number;
  preservationLevel: PreservationLevel;
}

export interface JudgmentOutput {
  decision: PreservationDecision;
  preSnapshot: PrePruningSnapshot;
  postSummary: PostPruningSummary;
}

export function executeJudgment(input: JudgmentInput): JudgmentOutput {
  // Extract all judgment items
  const allItems: JudgmentItem[] = [];
  for (const msg of input.messages) {
    const items = extractJudgmentItems(msg.content, msg.id);
    allItems.push(...items);
  }
  
  // Budget: target ~5% of context for preservation metadata
  const budget: JudgmentBudget = {
    maxTokensToPreserve: Math.floor(input.currentTokens * 0.05),
    minItemsRequired: 3,
    targetItems: Math.min(10, allItems.length),
  };
  
  // Select items
  const result = selectWithinBudget(allItems, budget);
  
  // Convert to marker refs
  const payload = judgmentItemsToMarkerRefs(result.selected);
  
  // Calculate token metrics
  const tokensPreserved = payload.reduce(
    (sum, p) => sum + p.summary.length / 4,
    0
  );
  
  // Create preservation decision
  const decision = createPreservationDecision(
    input.sessionId,
    input.preservationLevel,
    input.currentTokens / 70000,
    input.currentTokens - tokensPreserved,
    tokensPreserved,
    payload,
    result.compositeRationale
  );
  
  // Build snapshots
  const preSnapshot = buildPrePruningSnapshot(
    input.sessionId,
    input.currentTokens,
    input.messages.map((m) => m.id),
    allItems.length
  );
  
  const postSummary = buildPostPruningSummary(
    preSnapshot.id,
    result.selected
  );
  
  return {
    decision,
    preSnapshot,
    postSummary,
  };
}

// === UTILITY EXPORTS ===

export function formatJudgmentResult(result: JudgmentResult): string {
  const lines = [
    `=== JUDGMENT RESULT ===`,
    `Selected: ${result.selected.length} items`,
    `Excluded: ${result.excluded.length} items`,
    `Total Score: ${result.totalScore}`,
    `Coverage: ${result.coveragePercent.toFixed(1)}%`,
    "",
    "PRESERVED ITEMS:",
    ...result.selected.map((item) => `  [${item.priorityScore}] ${item.type}: ${item.content.substring(0, 60)}...`),
    "",
    "RATIONALE:",
    result.compositeRationale,
  ];
  
  return lines.join("\n");
}

export const M82_VERSION = "M8.2-0.1.0";
