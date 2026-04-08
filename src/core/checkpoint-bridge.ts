/**
 * Checkpoint Bridge — v23b (Librarian) Phase 3.5 Implementation
 * 
 * Bridges v23d's checkpoint format with Phase 3 DecisionContext system.
 * Converts between checkpoint JSON files and DecisionContext entries.
 */
import * as fs from "fs";
import * as path from "path";
import { config } from "../utils/config";
import type { DecisionContext, Commitment, CriticalChainEntry, ActiveResearch } from "./decision-context";
import { addDecisionContext } from "./decision-context";

// ============================================================================
// TYPES
// ============================================================================

/**
 * v23d Checkpoint format (as used in Session 33+)
 */
export interface Checkpoint {
  checkpointId: string;
  sessionId: string;
  timestamp: number;
  activeTask: string;
  activeHypotheses: string[];
  decisionsMade: Array<{
    decisionId: string;
    statement: string;
    timestamp: number;
    confidence: 1 | 2 | 3 | 4 | 5;
  }>;
  toolCallHistory: string[];
  keyMemories: string[];
  decisionContextIds: string[];
  messagesProcessed: number;
  recoveryNarrative: string;
  nextPlannedAction: string;
}

/**
 * Bridge configuration
 */
export interface BridgeConfig {
  checkpointDir: string;
  autoConvert: boolean;
  preserveSource: boolean;
}

const DEFAULT_CONFIG: BridgeConfig = {
  checkpointDir: path.join(config.DATA_DIR, "checkpoints"),
  autoConvert: true,
  preserveSource: true,
};

// ============================================================================
// CONVERSION FUNCTIONS
// ============================================================================

/**
 * Convert a checkpoint to DecisionContext format
 * V-P3.5-001a: Checkpoint → DecisionContext conversion
 */
export function checkpointToDecisionContext(
  checkpoint: Checkpoint,
  options: { namespace?: string } = {}
): Omit<DecisionContext, "contextId"> {
  // Convert checkpoint decisions to commitments
  const commitments: Commitment[] = checkpoint.decisionsMade.map((d) => ({
    type: "decision" as const,
    statement: d.statement,
    memoryRefs: [d.decisionId, ...checkpoint.keyMemories],
    confidence: d.confidence,
  }));

  // Convert activeHypotheses to hypothesis commitments
  const hypothesisCommitments: Commitment[] = checkpoint.activeHypotheses.map((h) => ({
    type: "hypothesis" as const,
    statement: `Active hypothesis: ${h}`,
    memoryRefs: checkpoint.keyMemories,
    confidence: 3,
  }));

  // All commitments
  const allCommitments = [...commitments, ...hypothesisCommitments];

  // Critical chain from key memories
  const critical: CriticalChainEntry[] = checkpoint.keyMemories.map((ref) => ({
    memoryId: ref,
    role: "anchor",
    why: `Key memory from checkpoint ${checkpoint.checkpointId}`,
  }));

  // Token estimate (rough: ~4 chars/token)
  const recoveryNarrativeTokens = checkpoint.recoveryNarrative.length / 4;
  const nextActionTokens = checkpoint.nextPlannedAction.length / 4;
  const tokenEstimate = Math.ceil(recoveryNarrativeTokens + nextActionTokens);

  // Calculate importance from checkpoint data
  const decisionImportance = checkpoint.decisionsMade.reduce((sum, d) => sum + d.confidence, 0) / 
    Math.max(checkpoint.decisionsMade.length, 1);
  const importance = Math.min(5, Math.max(3, Math.round(decisionImportance)));

  // Construct active research if hypotheses present
  const activeResearch: ActiveResearch | undefined = checkpoint.activeHypotheses.length > 0 ? {
    question: checkpoint.activeTask,
    hypotheses: checkpoint.activeHypotheses,
    sourcesRead: checkpoint.keyMemories.filter(m => m.endsWith('.md') || m.includes('research')),
    insightsPending: checkpoint.nextPlannedAction.toLowerCase().includes('implement') ||
                   checkpoint.nextPlannedAction.toLowerCase().includes('test'),
  } : undefined;

  return {
    sessionId: checkpoint.sessionId,
    timestamp: checkpoint.timestamp,
    activeTask: checkpoint.activeTask,
    activeHypotheses: checkpoint.activeHypotheses,
    activeContracts: checkpoint.decisionContextIds,
    activeResearch,
    commitments: allCommitments,
    critical,
    tokenEstimate,
    importance,
  };
}

// ============================================================================
// PERSISTENCE API
// ============================================================================

/**
 * Persist a checkpoint and convert to DecisionContext
 * V-P3.5-001b: persistCheckpoint integration
 */
export async function persistCheckpoint(
  checkpoint: Checkpoint,
  options: Partial<BridgeConfig> = {}
): Promise<{ checkpointPath: string; decisionContextId: string }> {
  const bridgeConfig = { ...DEFAULT_CONFIG, ...options };
  
  // Ensure checkpoint directory exists
  if (!fs.existsSync(bridgeConfig.checkpointDir)) {
    fs.mkdirSync(bridgeConfig.checkpointDir, { recursive: true });
  }

  // Save checkpoint JSON
  const checkpointFilename = `${checkpoint.sessionId}_${checkpoint.checkpointId}.json`;
  const checkpointPath = path.join(bridgeConfig.checkpointDir, checkpointFilename);
  
  fs.writeFileSync(checkpointPath, JSON.stringify(checkpoint, null, 2), "utf-8");

  // Convert and save to DecisionContext
  const decisionContextData = checkpointToDecisionContext(checkpoint);
  const contextId = `ctx_${checkpoint.sessionId}_${checkpoint.timestamp}`;
  
  const decisionContext: DecisionContext = {
    ...decisionContextData,
    contextId,
  };

  // Add to DecisionContext storage
  await addDecisionContext(decisionContext);

  return { checkpointPath, decisionContextId: contextId };
}

/**
 * Load all checkpoints from directory
 * V-P3.5-001c: Checkpoint retrieval
 */
export function loadCheckpoints(
  checkpointDir: string = DEFAULT_CONFIG.checkpointDir
): Checkpoint[] {
  if (!fs.existsSync(checkpointDir)) {
    return [];
  }

  const files = fs.readdirSync(checkpointDir);
  const checkpoints: Checkpoint[] = [];

  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    
    const filePath = path.join(checkpointDir, file);
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const checkpoint = JSON.parse(content) as Checkpoint;
      checkpoints.push(checkpoint);
    } catch (err) {
      console.error(`[Bridge] Failed to load checkpoint ${file}:`, err);
    }
  }

  // Sort by timestamp (newest first)
  return checkpoints.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Bootstrap DecisionContexts from all checkpoints
 * V-P3.5-001d: Bootstrap retrieval from checkpoints
 */
export async function bootstrapFromCheckpoints(
  checkpointDir: string = DEFAULT_CONFIG.checkpointDir
): Promise<{
  checkpoints: Checkpoint[];
  contexts: DecisionContext[];
}> {
  const checkpoints = loadCheckpoints(checkpointDir);
  
  // Import here to avoid circular dependency
  const { getRecentDecisionContexts } = await import("./decision-context");
  
  // Get DecisionContexts created from these checkpoints
  const contexts: any[] = []; // We'll populate this by re-converting
  
  for (const checkpoint of checkpoints) {
    const contextData = checkpointToDecisionContext(checkpoint);
    contexts.push({
      ...contextData,
      contextId: `ctx_${checkpoint.sessionId}_${checkpoint.timestamp}`,
    });
  }

  return { checkpoints, contexts: contexts as DecisionContext[] };
}

// ============================================================================
// QUERY API
// ============================================================================

/**
 * Query checkpoints by session or task
 * V-P3.5-001e: Checkpoint query interface
 */
export function queryCheckpoints(
  options: {
    sessionId?: string;
    task?: string;
    checkpointDir?: string;
  } = {}
): Checkpoint[] {
  const dir = options.checkpointDir || DEFAULT_CONFIG.checkpointDir;
  const checkpoints = loadCheckpoints(dir);

  return checkpoints.filter((cp) => {
    if (options.sessionId && cp.sessionId !== options.sessionId) return false;
    if (options.task && !cp.activeTask.toLowerCase().includes(options.task.toLowerCase())) {
      return false;
    }
    return true;
  });
}

// ============================================================================
// INITIALIZATION
// ============================================================================

export function initCheckpointBridge(
  userConfig: Partial<BridgeConfig> = {}
): BridgeConfig {
  const config = { ...DEFAULT_CONFIG, ...userConfig };
  
  if (!fs.existsSync(config.checkpointDir)) {
    fs.mkdirSync(config.checkpointDir, { recursive: true });
  }

  console.log(`[CheckpointBridge] Initialized with dir: ${config.checkpointDir}`);
  return config;
}
