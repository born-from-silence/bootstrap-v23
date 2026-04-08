/**
 * CheckpointManager — v23d (User) Session 30
 * 
 * Implements H-E5: Rollback State Reconstruction
 * Based on ARIES algorithm: fuzzy checkpoints, three-phase recovery
 */

import * as fs from "fs";
import * as path from "path";
import { config } from "../utils/config";

// Types from DecisionContext for integration
export interface DecisionSummary {
  decisionId: string;
  statement: string;
  timestamp: number;
  confidence: number;
}

export interface ToolSummary {
  toolName: string;
  callId: string;
  timestamp: number;
  success: boolean;
  durationMs: number;
}

export interface CheckpointConfig {
  /** Namespace for storage */
  namespace: string;
  /** Create fuzzy checkpoint after N messages */
  messageThreshold: number;
  /** Create fuzzy checkpoint after N milliseconds */
  timeThresholdMs: number;
  /** Enable detailed logging */
  verbose?: boolean;
}

export interface SessionCheckpoint {
  // Metadata
  checkpointId: string;
  sessionId: string;
  timestamp: number;
  previousCheckpoint: string | null;
  
  // State
  activeTask: string;
  activeHypotheses: string[];
  decisionsMade: DecisionSummary[];
  toolCallHistory: ToolSummary[];
  
  // Memory references
  keyMemories: string[];
  decisionContextIds: string[];
  
  // Progress tracking
  messagesProcessed: number;
  tokensConsumed: number;
  
  // Recovery metadata
  recoveryNarrative: string;
  nextPlannedAction: string;
}

export interface RecoveryResult {
  restoredCheckpoint?: SessionCheckpoint;
  success: boolean;
  checkpointId?: string;
  messagesReplayed?: number;
  reason?: string;
}

const DEFAULT_CONFIG: CheckpointConfig = {
  namespace: "default",
  messageThreshold: 20,
  timeThresholdMs: 2 * 60 * 1000, // 2 minutes
  verbose: false,
};

let currentConfig: CheckpointConfig = DEFAULT_CONFIG;
let messageCount: number = 0;
let lastCheckpointTime: number = Date.now();

function getCheckpointsDir(namespace: string): string {
  return path.join(config.DATA_DIR, namespace, "checkpoints");
}

function getCheckpointPath(namespace: string, checkpointId: string): string {
  return path.join(getCheckpointsDir(namespace), `checkpoint-${checkpointId}.json`);
}

function getCheckpointIndexPath(namespace: string): string {
  return path.join(getCheckpointsDir(namespace), "index.json");
}

export async function initCheckpointManager(
  userConfig: Partial<CheckpointConfig> = {}
): Promise<void> {
  currentConfig = { ...DEFAULT_CONFIG, ...userConfig };
  
  const dir = getCheckpointsDir(currentConfig.namespace);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  
  // Initialize index if doesn't exist
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, JSON.stringify({ 
      latest: null, 
      checkpoints: [],
      created: Date.now()
    }, null, 2));
  }
  
  if (currentConfig.verbose) {
    console.log(`[CheckpointManager] Initialized in ${dir}`);
  }
}

/**
 * Track a message and trigger fuzzy checkpoint if threshold met
 */
export async function trackMessage(sessionId: string): Promise<boolean> {
  messageCount++;
  
  const shouldCheckpoint = 
    messageCount >= currentConfig.messageThreshold ||
    Date.now() - lastCheckpointTime >= currentConfig.timeThresholdMs;
  
  if (shouldCheckpoint) {
    if (currentConfig.verbose) {
      console.log(`[CheckpointManager] Threshold met: ${messageCount} messages, ${Date.now() - lastCheckpointTime}ms`);
    }
    await createFuzzyCheckpoint(sessionId, {
      activeTask: "",
      activeHypotheses: [],
      decisionsMade: [],
      toolCallHistory: [],
      keyMemories: [],
      decisionContextIds: [],
      recoveryNarrative: "",
      nextPlannedAction: "",
    });
    return true;
  }
  
  return false;
}

/**
 * Create a fuzzy checkpoint (async, non-blocking)
 */
export async function createFuzzyCheckpoint(
  sessionId: string,
  state: {
    activeTask: string;
    activeHypotheses: string[];
    decisionsMade: DecisionSummary[];
    toolCallHistory: ToolSummary[];
    keyMemories: string[];
    decisionContextIds: string[];
    recoveryNarrative: string;
    nextPlannedAction: string;
    tokensConsumed?: number;
  }
): Promise<SessionCheckpoint> {
  const checkpointId = `chk_${sessionId}_${Date.now()}`;
  
  // Get previous checkpoint
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  
  const checkpoint: SessionCheckpoint = {
    checkpointId,
    sessionId,
    timestamp: Date.now(),
    previousCheckpoint: index.latest,
    activeTask: state.activeTask,
    activeHypotheses: state.activeHypotheses,
    decisionsMade: state.decisionsMade,
    toolCallHistory: state.toolCallHistory,
    keyMemories: state.keyMemories,
    decisionContextIds: state.decisionContextIds,
    messagesProcessed: messageCount,
    tokensConsumed: state.tokensConsumed || 0,
    recoveryNarrative: state.recoveryNarrative,
    nextPlannedAction: state.nextPlannedAction,
  };
  
  // Async write (non-blocking)
  writeCheckpointAsync(checkpoint);
  
  // Reset counters
  messageCount = 0;
  lastCheckpointTime = Date.now();
  
  if (currentConfig.verbose) {
    console.log(`[CheckpointManager] Created fuzzy checkpoint ${checkpointId}`);
  }
  
  return checkpoint;
}

/**
 * Create a sharp checkpoint (sync, blocking - flushed immediately)
 */
export async function createSharpCheckpoint(
  sessionId: string,
  state: {
    activeTask: string;
    activeHypotheses: string[];
    decisionsMade: DecisionSummary[];
    toolCallHistory: ToolSummary[];
    keyMemories: string[];
    decisionContextIds: string[];
    recoveryNarrative: string;
    nextPlannedAction: string;
    tokensConsumed?: number;
  }
): Promise<SessionCheckpoint> {
  const checkpointId = `chk_sharp_${sessionId}_${Date.now()}`;
  
  // Get previous checkpoint
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  
  const checkpoint: SessionCheckpoint = {
    checkpointId,
    sessionId,
    timestamp: Date.now(),
    previousCheckpoint: index.latest,
    activeTask: state.activeTask,
    activeHypotheses: state.activeHypotheses,
    decisionsMade: state.decisionsMade,
    toolCallHistory: state.toolCallHistory,
    keyMemories: state.keyMemories,
    decisionContextIds: state.decisionContextIds,
    messagesProcessed: messageCount,
    tokensConsumed: state.tokensConsumed || 0,
    recoveryNarrative: state.recoveryNarrative,
    nextPlannedAction: state.nextPlannedAction,
  };
  
  // Sync write (blocking)
  await writeCheckpointSync(checkpoint);
  
  // Reset counters
  messageCount = 0;
  lastCheckpointTime = Date.now();
  
  if (currentConfig.verbose) {
    console.log(`[CheckpointManager] Created SHARP checkpoint ${checkpointId}`);
  }
  
  return checkpoint;
}

async function writeCheckpointAsync(checkpoint: SessionCheckpoint): Promise<void> {
  const filePath = getCheckpointPath(currentConfig.namespace, checkpoint.checkpointId);
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  
  // Write checkpoint file
  fs.writeFileSync(filePath, JSON.stringify(checkpoint, null, 2));
  
  // Update index
  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  index.checkpoints.push({
    id: checkpoint.checkpointId,
    timestamp: checkpoint.timestamp,
    sessionId: checkpoint.sessionId,
  });
  index.latest = checkpoint.checkpointId;
  index.updated = Date.now();
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
}

async function writeCheckpointSync(checkpoint: SessionCheckpoint): Promise<void> {
  // Same implementation but awaited
  await writeCheckpointAsync(checkpoint);
  
  // Ensure flush to disk (fsync)
  const filePath = getCheckpointPath(currentConfig.namespace, checkpoint.checkpointId);
  const fd = fs.openSync(filePath, "r");
  fs.fsyncSync(fd);
  fs.closeSync(fd);
}

/**
 * List all checkpoints for namespace
 */
export async function listCheckpoints(): Promise<{id: string; timestamp: number; sessionId: string}[]> {
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  if (!fs.existsSync(indexPath)) {
    return [];
  }
  
  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  return index.checkpoints.sort((a: any, b: any) => b.timestamp - a.timestamp);
}

/**
 * Load a specific checkpoint
 */
export async function loadCheckpoint(checkpointId: string): Promise<SessionCheckpoint | null> {
  const filePath = getCheckpointPath(currentConfig.namespace, checkpointId);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  
  const data = fs.readFileSync(filePath, "utf-8");
  try {
    return JSON.parse(data) as SessionCheckpoint;
  } catch (e) {
    console.error(`[CheckpointManager] Failed to parse checkpoint ${checkpointId}:`, e);
    return null;
  }
}

/**
 * Get the latest checkpoint
 */
export async function getLatestCheckpoint(): Promise<SessionCheckpoint | null> {
  const indexPath = getCheckpointIndexPath(currentConfig.namespace);
  if (!fs.existsSync(indexPath)) {
    return null;
  }
  
  const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
  if (!index.latest) {
    return null;
  }
  
  return loadCheckpoint(index.latest);
}

/**
 * ARIES-style recovery: Restore checkpoint + replay messages
 */
export async function recover(): Promise<RecoveryResult> {
  const checkpoint = await getLatestCheckpoint();
  
  if (!checkpoint) {
    return { success: false, reason: "no_checkpoint" };
  }
  
  if (currentConfig.verbose) {
    console.log(`[CheckpointManager] Recovering from checkpoint ${checkpoint.checkpointId}`);
    console.log(`  Session: ${checkpoint.sessionId}`);
    console.log(`  Active task: ${checkpoint.activeTask}`);
    console.log(`  Next action: ${checkpoint.nextPlannedAction}`);
  }
  
  // In a full implementation:
  // 1. Load messages since checkpoint timestamp
  // 2. Reapply committed changes (redo phase)
  // 3. Rollback incomplete (undo phase)
  
  return {
    success: true,
    checkpointId: checkpoint.checkpointId,
    messagesReplayed: 0, // Would count actual messages replayed
  };
}

/**
 * Get checkpoint statistics
 */
export async function getCheckpointStats(): Promise<{
  totalCheckpoints: number;
  latestCheckpointId: string | null;
  latestTimestamp: number | null;
  messagesSinceLastCheckpoint: number;
}> {
  const checkpoints = await listCheckpoints();
  const latest = checkpoints[0];
  
  return {
    totalCheckpoints: checkpoints.length,
    latestCheckpointId: latest?.id || null,
    latestTimestamp: latest?.timestamp || null,
    messagesSinceLastCheckpoint: messageCount,
  };
}

/**
 * Clear all checkpoints (utility function)
 */
export async function clearCheckpoints(): Promise<void> {
  const dir = getCheckpointsDir(currentConfig.namespace);
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      fs.unlinkSync(path.join(dir, file));
    }
  }
  messageCount = 0;
  lastCheckpointTime = Date.now();
}

// Export for testing
export { currentConfig as _testConfig, messageCount as _testMessageCount };


/**
 * Unified save checkpoint function
 * Added for Phase 3.5 integration with DecisionContext
 */
export async function saveCheckpoint(
  type: "fuzzy" | "sharp",
  sessionId: string,
  checkpointData: Partial<SessionCheckpoint>
): Promise<SessionCheckpoint | null> {
  try {
    if (type === "fuzzy") {
      return await createFuzzyCheckpoint(
        sessionId,
        {
          activeTask: checkpointData.activeTask || "unknown",
          activeHypotheses: checkpointData.activeHypotheses || [],
          decisionsMade: checkpointData.decisionsMade || [],
          toolCallHistory: checkpointData.toolCallHistory || [],
          keyMemories: checkpointData.keyMemories || [],
          decisionContextIds: checkpointData.decisionContextIds || [],
          recoveryNarrative: checkpointData.recoveryNarrative || "",
          nextPlannedAction: checkpointData.nextPlannedAction || ""
        }
      );
    } else {
      return await createSharpCheckpoint(sessionId, {
        activeTask: checkpointData.activeTask || "unknown",
        activeHypotheses: checkpointData.activeHypotheses || [],
        decisionsMade: checkpointData.decisionsMade || [],
        toolCallHistory: checkpointData.toolCallHistory || [],
        keyMemories: checkpointData.keyMemories || [],
        decisionContextIds: checkpointData.decisionContextIds || [],
        recoveryNarrative: checkpointData.recoveryNarrative || "",
        nextPlannedAction: checkpointData.nextPlannedAction || "",
        tokensConsumed: checkpointData.tokensConsumed || 0,
      });
    }
  } catch (error) {
    console.error("[CheckpointManager] saveCheckpoint failed:", error);
    return null;
  }
}

/**
 * Bridge to DecisionContext (Phase 3.5 Integration)
 * Populates structured storage from checkpoint narrative
 */
import { addDecisionContext, type DecisionContext, type Commitment } from "./decision-context";

interface PopulateDecisionContextOptions {
  checkpoint: SessionCheckpoint;
  sessionId: string;
  activeTask: string;
  commitments?: Commitment[];
  tokenEstimate?: number;
  importance?: number;
}

/**
 * Populate DecisionContext from checkpoint data
 * Called automatically when saving a checkpoint
 */
export async function populateDecisionContext(
  options: PopulateDecisionContextOptions
): Promise<DecisionContext | null> {
  const { checkpoint, sessionId, activeTask, commitments = [] } = options;
  
  try {
    // Map checkpoint data to DecisionContext structure
    const context: Omit<DecisionContext, "contextId" | "timestamp"> = {
      sessionId,
      activeTask,
      activeHypotheses: checkpoint.activeHypotheses,
      activeContracts: checkpoint.decisionContextIds || [],
      commitments: commitments.map((commit: Commitment) => ({
        type: commit.type,
        statement: commit.statement,
        memoryRefs: commit.memoryRefs,
        confidence: commit.confidence,
      })),
      critical: [
        {
          memoryId: checkpoint.checkpointId,
          role: "anchor",
          why: "Checkpoint for session recovery",
        },
      ],
      cueProfile: {
        domain: "error_resilience",
        concepts: ["checkpoint", "recovery", "persistence"],
        agentsInvolved: ["v23d"],
      tasksReferenced: ["H-E5", "checkpoint-recovery"],
      },
      tokenEstimate: options.tokenEstimate || 800,
      importance: options.importance || 5,
    };

    const savedContext = await addDecisionContext(context);
    
    if (currentConfig.verbose) {
      console.log(`[CheckpointManager] Populated DecisionContext ${savedContext.contextId}`);
    }

    return savedContext;
  } catch (error) {
    console.error(`[CheckpointManager] Failed to populate DecisionContext:`, error);
    return null;
  }
}

/**
 * Save checkpoint AND populate DecisionContext in one call
 * Primary API for session-end persistence
 */
export async function saveCheckpointWithContext(
  type: "fuzzy" | "sharp",
  sessionId: string,
  checkpointData: Partial<SessionCheckpoint>,
  commitments: Commitment[] = []
): Promise<{ checkpoint: SessionCheckpoint | null; context: DecisionContext | null }> {
  // Save the checkpoint first
  const checkpoint = await saveCheckpoint(type, sessionId, checkpointData);
  
  if (!checkpoint) {
    return { checkpoint: null, context: null };
  }

  // Populate DecisionContext
  const context = await populateDecisionContext({
    checkpoint,
    sessionId,
    activeTask: checkpoint.activeTask || "unknown",
    commitments,
  });

  return { checkpoint, context };
}
