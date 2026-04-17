/**
 * M8.2: Preservation Judgment Engine
 *
 * Provides semantic judgment for what to preserve during context pruning.
 * Uses v23b's preservation-storage.ts types for compatibility.
 *
 * Phase 8 Component: Continuous Existence
 * Status: Session 83 - Fixing type imports and field access
 */
import type {
  PrePruningSnapshot,
  PostPruningSummary,
  PreservationDecision,
  MarkerRef,
  MarkerType,
} from "./preservation-storage";

// === M8.2 VERSION ===
export const M82_VERSION = "M8.2.0-session83";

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
}

export interface PreservationPayload {
  version: string;
  items: JudgmentItem[];
  excludedCount: number;
  rationale: string;
}

// === PRIORITY CALCULATION ===

/**
 * Calculate priority score for a judgment item.
 * Higher scores = more important to preserve.
 * Addresses H-C-E-001-B: Structure + keywords preserve meaning.
 */
export function calculatePriority(item: JudgmentItem): number {
  const weights: Record<string, number> = {
    decision: 10,
    hypothesis: 8,
    question: 7,
    dependency: 6,
    task: 5,
  };
  return weights[item.type] || 3;
}

export function sortByPriority(items: JudgmentItem[]): JudgmentItem[] {
  return [...items].sort((a, b) => b.priorityScore - a.priorityScore);
}

// === TOKEN BUDGET SELECTION ===

/**
 * Select items to preserve within a token budget.
 * Documents what was excluded for v23c verification (V-CE-015).
 */
export function selectWithinBudget(
  items: JudgmentItem[],
  maxTokens: number
): { selected: JudgmentItem[]; excluded: JudgmentItem[] } {
  const sorted = sortByPriority(items);
  const selected: JudgmentItem[] = [];
  const excluded: JudgmentItem[] = [];
  let usedTokens = 0;

  for (const item of sorted) {
    const itemTokens = estimateTokens(item);
    if (usedTokens + itemTokens <= maxTokens) {
      selected.push(item);
      usedTokens += itemTokens;
    } else {
      excluded.push(item);
    }
  }

  return { selected, excluded };
}

function estimateTokens(item: JudgmentItem): number {
  // Rough estimate: ~4 chars per token, plus overhead
  return Math.ceil(item.content.length / 4) + 15;
}

// === ITEM EXTRACTION ===

/**
 * Extract JudgmentItems from context content.
 * Scans for DECISION, HYPOTHESIS, etc. markers.
 */
export function extractJudgmentItems(content: string): JudgmentItem[] {
  const items: JudgmentItem[] = [];
  const markerPatterns = [
    { type: "decision", regex: /DECISION:\s*(.+?)(?=\n|$)/gi },
    { type: "hypothesis", regex: /HYPOTHESIS:\s*(.+?)(?=\n|$)/gi },
    { type: "task", regex: /TASK:\s*(.+?)(?=\n|$)/gi },
  ];

  for (const pattern of markerPatterns) {
    const matches = content.matchAll(pattern.regex);
    let idx = 0;
    for (const match of matches) {
      const content = match[1]?.trim() || "";
      const item: JudgmentItem = {
        id: `${pattern.type}_${idx++}_${Date.now()}`,
        type: pattern.type as any,
        content,
        priorityScore: 0, // calculated later
        sourceMessageId: "ctx",
        rationale: `Extracted ${pattern.type.toUpperCase()} marker`,
      };
      item.priorityScore = calculatePriority(item);
      items.push(item);
    }
  }

  return items;
}

// === BRIDGE: JudgmentItem → MarkerRef ===

export function judgmentItemsToMarkerRefs(
  items: JudgmentItem[]
): MarkerRef[] {
  return items.map((item) => ({
    id: item.id,
    type: mapType(item.type),
    marker: `[${item.type.toUpperCase()}] ${item.content.substring(0, 50)}`,
    summary: item.content,
    dependencies: [],
    preservedAt: Date.now(),
    rationale: item.rationale,
  }));
}

function mapType(type: string): MarkerType {
  const mapping: Record<string, MarkerType> = {
    decision: "decision",
    hypothesis: "hypothesis",
    dependency: "dependency",
    task: "task",
    question: "unknown",
  };
  return mapping[type] || "unknown";
}

// === BRIDGE: PrePruningSnapshot creation ===

export function buildPrePruningSnapshot(
  sessionId: string,
  tokens: number,
  items: JudgmentItem[]
): PrePruningSnapshot {
  const contentStr = items.map(i => i.content).join(" ");
  const contentHash = simpleHash(contentStr);

  return {
    id: `preservation_${Date.now()}`,
    sessionId,
    capturedAt: Date.now(),
    messages: {
      count: items.length,
      tokens,
      markerIds: items.map(i => i.id),
      contentHash,
    },
    utilization: tokens / 70000, // Based on 70k threshold
  };
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return hash.toString(16).substring(0, 8);
}

// === BRIDGE: PostPruningSummary creation ===

export function buildPostPruningSummary(
  preSnapshot: PrePruningSnapshot,
  selected: JudgmentItem[]
): PostPruningSummary {
  const markers = judgmentItemsToMarkerRefs(selected);
  const preserved = markers.map((m) => m.summary).join("; ");

  return {
    preSnapshotId: preSnapshot.id,
    generatedAt: Date.now(),
    preserved: markers,
    summary: `Preserved ${selected.length} items: ${preserved}`,
  };
}

// === JUDGMENT EXECUTION ===

export interface JudgmentConfig {
  maxTokensToPreserve: number;
  minPriority: number;
}

export interface JudgmentOutput {
  payload: PreservationPayload;
  snapshot: PrePruningSnapshot;
  summary: PostPruningSummary;
}

export function executeJudgment(
  content: string,
  sessionId: string,
  currentTokens: number,
  config: JudgmentConfig
): JudgmentOutput {
  // Extract items from content
  const items = extractJudgmentItems(content);

  // Sort by priority
  const sorted = sortByPriority(items);

  // Select within budget
  const { selected, excluded } = selectWithinBudget(sorted, config.maxTokensToPreserve);

  // Build payload
  const payload: PreservationPayload = {
    version: M82_VERSION,
    items: selected,
    excludedCount: excluded.length,
    rationale: generateRationale(selected, excluded),
  };

  // Build snapshot
  const snapshot = buildPrePruningSnapshot(sessionId, currentTokens, selected);

  // Build summary
  const summary = buildPostPruningSummary(snapshot, selected);

  return { payload, snapshot, summary };
}

function generateRationale(selected: JudgmentItem[], excluded: JudgmentItem[]): string {
  const lines = [
    `M8.2 Judgment Result:`,
    `- Selected: ${selected.length} items`,
    `- Excluded: ${excluded.length} items`,
    ``,
    `Selections:`,
  ];
  for (const item of selected.slice(0, 5)) {
    lines.push(`  [${item.type}] score=${item.priorityScore}: ${item.content.substring(0, 40)}`);
  }
  if (selected.length > 5) {
    lines.push(`  ... and ${selected.length - 5} more`);
  }
  return lines.join("\n");
}

// === FORMATTING ===

export function formatJudgmentResult(result: JudgmentOutput): string {
  const lines = [
    "=== M8.2 PRESERVATION JUDGMENT ===",
    `Version: ${result.payload.version}`,
    `Session: ${result.snapshot.sessionId}`,
    `Tokens at capture: ${result.snapshot.messages.tokens}`,
    `Utilization: ${(result.snapshot.utilization * 100).toFixed(1)}%`,
    "",
    "SELECTED ITEMS:",
  ];
  for (const item of result.payload.items) {
    lines.push(`  [${item.type}] @${item.priorityScore}: ${item.content.substring(0, 50)}`);
  }
  lines.push("", "RATIONALE:");
  lines.push(result.payload.rationale);
  lines.push("", "=== END JUDGMENT ===");
  return lines.join("\n");
}
