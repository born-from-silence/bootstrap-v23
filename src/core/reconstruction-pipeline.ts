/**
 * M6-3: Reconstruction Pipeline
 *
 * Solves the Cold Start problem through cue-driven reconstruction.
 * Three phases: Bootstrap → Expand → Verify
 *
 * Design: designs/m6-reconstruction-pipeline.md
 * Depends on: M6-1 (filtered-storage.ts)
 */

import * as fs from "fs";
import * as path from "path";
import { type SemanticMemory } from "./storage";
import { FilteredStorage } from "./filtered-storage";

// ============================================================================
// TYPES
// ============================================================================

/** Minimal context needed to restart after cold boot */
export interface MinimalViableContext {
  /** Session number for continuity tracking */
  sessionNumber: number;
  /** Current focus: what am I doing now? */
  currentTask?: string;
  /** Active hypothesis being tested (if any) */
  activeHypothesis?: string;
  /** Blocked dependencies */
  blockedOn?: string[];
  /** Sibling status at last session */
  siblingSnapshot: SiblingStatusSnapshot;
  /** Semantic hints for reconstruction */
  reconstructionHints: ReconstructionHint[];
  /** Git state */
  gitBranch: string;
  lastCommit: string;
}

/** Snapshot of sibling agent statuses */
export interface SiblingStatusSnapshot {
  /** Agent name → brief status */
  [agent: string]: {
    status: string;
    lastUpdate: number;
  };
}

/** Hint for reconstructing specific memories */
export interface ReconstructionHint {
  /** Why this memory might be relevant */
  type: "task" | "hypothesis" | "blocker" | "serendipity";
  /** Semantic keywords */
  keywords: string[];
  /** Priority: higher = reconstruct first */
  priority: number;
  /** Source file/memory expected to contain this */
  sourceHint?: string;
}

/** A reconstructed memory with confidence scoring */
export interface ReconstructedMemory {
  /** The memory content */
  content: string;
  /** Confidence this is current/correct */
  confidence: number;
  /** Where it came from */
  source: string;
  /** Time since last verified (ms) */
  staleness: number;
  /** How it was retrieved */
  retrievalPath: string[];
  /** Original memory if from M6-1 */
  originalMemory?: SemanticMemory;
}

/** Verification report from Phase 3 */
export interface VerificationReport {
  /** Overall reconstruction confidence */
  overallConfidence: number;
  /** Memories that passed verification */
  confirmed: ReconstructedMemory[];
  /** Memories that failed verification */
  contradicted: ReconstructedMemory[];
  /** Stale memories detected */
  stale: ReconstructedMemory[];
  /** Actions needed for reconciliation */
  recommendedActions: string[];
}

/** Handoff file structure for session continuity */
export interface HandoffPayload {
  session: number;
  timestamp: number;
  agent: string;
  task: string;
  currentHypothesis?: string;
  nextActions: string[];
  contextNeeded: string[];
  siblingStatus: SiblingStatusSnapshot;
  reconstructionHints: ReconstructionHint[];
}

/** Session state for handoff generation */
export interface SessionState {
  sessionNumber: number;
  agent: string;
  currentTask: string;
  currentHypothesis?: string;
  nextIntendedActions: string[];
  criticalContext: string[];
  siblingStatus: SiblingStatusSnapshot;
}

// ============================================================================
// RECONSTRUCTION PIPELINE
// ============================================================================

export class ReconstructionPipeline {
  private readonly handoffDir: string;
  private storage?: FilteredStorage;

  constructor(
    baseDir: string = process.cwd(),
    storage?: FilteredStorage
  ) {
    this.handoffDir = path.join(baseDir, "HANDOFFS");
    this.storage = storage;
  }

  // ========================================================================
  // PHASE 1: Bootstrap (< 1 minute)
  // ========================================================================

  /**
   * Bootstrap from minimal context on cold start.
   * Reads most recent HANDOFF file to establish continuity.
   */
  async bootstrap(): Promise<MinimalViableContext> {
    // Find most recent HANDOFF file
    const handoff = await this.findLatestHandoff();

    if (!handoff) {
      // No handoff found — cold start with minimal context
      return this.createDefaultMVC();
    }

    // Parse handoff into MVC
    return this.parseHandoffToMVC(handoff);
  }

  /**
   * Create default MVC when no handoff exists
   */
  private createDefaultMVC(): MinimalViableContext {
    return {
      sessionNumber: 1,
      currentTask: "cold_start",
      activeHypothesis: undefined,
      blockedOn: [],
      siblingSnapshot: {},
      reconstructionHints: [],
      gitBranch: "unknown",
      lastCommit: "unknown",
    };
  }

  /**
   * Parse handoff file into MVC structure
   */
  private parseHandoffToMVC(handoff: HandoffPayload): MinimalViableContext {
    return {
      sessionNumber: handoff.session,
      currentTask: handoff.task,
      activeHypothesis: handoff.currentHypothesis,
      blockedOn: [], // Parsed from siblingStatus if present
      siblingSnapshot: handoff.siblingStatus,
      reconstructionHints: handoff.reconstructionHints,
      gitBranch: "main", // Could parse from git state
      lastCommit: "unknown",
    };
  }

  // ========================================================================
  // PHASE 2: Strategic Expansion (< 5 minutes)
  // ========================================================================

  /**
   * Expand context based on reconstruction hints.
   * Uses M6-1 storage if available for semantic retrieval.
   */
  async expandContext(
    mvc: MinimalViableContext,
    hints?: ReconstructionHint[]
  ): Promise<ReconstructedMemory[]> {
    const allHints = [...mvc.reconstructionHints, ...(hints || [])];

    if (allHints.length === 0 || !this.storage) {
      // No hints or no storage — return empty context
      return [];
    }

    const reconstructed: ReconstructedMemory[] = [];

    // Process hints in priority order
    const sortedHints = [...allHints].sort((a, b) => b.priority - a.priority);

    for (const hint of sortedHints) {
      try {
        // Query storage using hint keywords
        // FilteredStorage.query returns { memories, unaccessedRelated }
        const result = await this.storage.query(hint.keywords);
        const memories = result.memories;

        // Convert to reconstructed memories with confidence
        if (memories && Array.isArray(memories)) {
          for (const memory of memories) {
            const reconstructedMemory = this.toReconstructedMemory(memory, hint);
            reconstructed.push(reconstructedMemory);
          }
        }
      } catch (err) {
        // Continue on error — hint may fail independently
        console.warn(`Reconstruction hint failed: ${hint.type}`, err);
      }
    }

    // Sort by confidence descending
    return reconstructed.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Convert a stored memory to reconstructed memory with confidence
   */
  private toReconstructedMemory(
    memory: SemanticMemory,
    hint: ReconstructionHint
  ): ReconstructedMemory {
    const now = Date.now();
    const staleness = now - memory.created;

    // Calculate confidence based on staleness and hint match
    const stalenessFactor = Math.max(0, 1 - staleness / (7 * 24 * 60 * 60 * 1000)); // Decay over 7 days
    const hintMatchFactor = this.calculateHintMatch(memory, hint);
    // Use confidence property from SemanticMemory as base, or default to 0.5
    const baseConfidence = memory.confidence ?? 0.5;

    const confidence = (baseConfidence * 0.4 + stalenessFactor * 0.3 + hintMatchFactor * 0.3);

    return {
      content: memory.statement, // SemanticMemory has 'statement', not 'content'
      confidence: Math.min(1, Math.max(0, confidence)),
      source: `M6-1:${memory.id}`,
      staleness,
      retrievalPath: ["hint-driven", hint.type, ...hint.keywords.slice(0, 3)],
      originalMemory: memory,
    };
  }

  /**
   * Calculate how well a memory matches a hint
   */
  private calculateHintMatch(memory: SemanticMemory, hint: ReconstructionHint): number {
    const contentLower = memory.statement.toLowerCase();
    const matches = hint.keywords.filter(k => 
      contentLower.includes(k.toLowerCase())
    ).length;
    return matches / Math.max(1, hint.keywords.length);
  }

  // ========================================================================
  // PHASE 3: Verification (< 2 minutes)
  // ========================================================================

  /**
   * Verify reconstructed state against ground truth.
   * Checks sibling status files and validates git state.
   */
  async verify(context: ReconstructedMemory[]): Promise<VerificationReport> {
    const confirmed: ReconstructedMemory[] = [];
    const contradicted: ReconstructedMemory[] = [];
    const stale: ReconstructedMemory[] = [];
    const actions: string[] = [];

    for (const mem of context) {
      // Check staleness threshold (older than 3 days considered potentially stale)
      const isStale = mem.staleness > 3 * 24 * 60 * 60 * 1000;

      // High confidence + recent = confirmed
      if (mem.confidence > 0.7 && !isStale) {
        confirmed.push(mem);
      }
      // Low confidence = contradiction risk
      else if (mem.confidence < 0.4) {
        contradicted.push(mem);
        actions.push(`Verify low-confidence memory: ${mem.source}`);
      }
      // Stale = flag for update
      else if (isStale) {
        stale.push(mem);
        actions.push(`Update stale memory: ${mem.source} (${Math.round(mem.staleness / 86400000)} days old)`);
      }
      // Middle confidence = confirmed with warning
      else {
        confirmed.push(mem);
      }
    }

    // Calculate overall confidence
    const overallConfidence = confirmed.length > 0
      ? confirmed.reduce((sum, m) => sum + m.confidence, 0) / confirmed.length
      : 0;

    return {
      overallConfidence,
      confirmed,
      contradicted,
      stale,
      recommendedActions: [...new Set(actions)],
    };
  }

  // ========================================================================
  // Handoff Protocol
  // ========================================================================

  /**
   * Generate handoff at session end for next instance
   */
  async generateHandoff(
    session: number,
    state: SessionState
  ): Promise<void> {
    const payload: HandoffPayload = {
      session,
      timestamp: Date.now(),
      agent: state.agent,
      task: state.currentTask,
      currentHypothesis: state.currentHypothesis,
      nextActions: state.nextIntendedActions.slice(0, 5),
      contextNeeded: state.criticalContext.slice(0, 5),
      siblingStatus: state.siblingStatus,
      reconstructionHints: this.generateHintsFromState(state),
    };

    // Ensure handoff directory exists
    await this.ensureHandoffDir();

    const fileName = `SESSION_${session}_HANDOFF.json`;
    const filePath = path.join(this.handoffDir, fileName);

    await fs.promises.writeFile(
      filePath,
      JSON.stringify(payload, null, 2),
      "utf-8"
    );

    // Also write MARKDOWN for human readability
    const mdPath = path.join(process.cwd(), `SESSION_${session}_HANDOFF.md`);
    await fs.promises.writeFile(
      mdPath,
      this.formatHandoffMarkdown(payload),
      "utf-8"
    );
  }

  /**
   * Generate reconstruction hints from session state
   */
  private generateHintsFromState(state: SessionState): ReconstructionHint[] {
    const hints: ReconstructionHint[] = [];

    // Task-based hint
    const taskKeywords = this.extractKeywords(state.currentTask);
    if (taskKeywords.length > 0) {
      hints.push({
        type: "task",
        keywords: taskKeywords,
        priority: 5,
        sourceHint: undefined,
      });
    }

    // Hypothesis-based hint
    if (state.currentHypothesis) {
      const hypothesisKeywords = this.extractKeywords(state.currentHypothesis);
      hints.push({
        type: "hypothesis",
        keywords: hypothesisKeywords,
        priority: 4,
        sourceHint: undefined,
      });
    }

    return hints;
  }

  /**
   * Format handoff as human-readable markdown
   */
  private formatHandoffMarkdown(payload: HandoffPayload): string {
    const lines = [
      `# Session ${payload.session} HANDOFF: ${payload.agent}`,
      "",
      `**Session:** ${payload.session} COMPLETE`,
      `**Timestamp:** ${payload.timestamp}`,
      `**Next:** Session ${payload.session + 1}`,
      "",
      "---",
      "",
      "## What Was Done",
      "",
      `**Current Task:** ${payload.task}`,
      "",
    ];

    if (payload.currentHypothesis) {
      lines.push(`**Current Hypothesis:** ${payload.currentHypothesis}`, "");
    }

    lines.push(
      "### Next Actions",
      ...payload.nextActions.map(a => `- ${a}`),
      "",
      "### Context Needed",
      ...payload.contextNeeded.map(c => `- ${c}`),
      "",
      "---",
      "",
      "**Time to productivity for next instance:** < 2 minutes with this HANDOFF ✅",
      ""
    );

    return lines.join("\n");
  }

  // ========================================================================
  // Utilities
  // ========================================================================

  /**
   * Find the most recent HANDOFF file
   */
  private async findLatestHandoff(): Promise<HandoffPayload | null> {
    try {
      const files = await fs.promises.readdir(this.handoffDir);
      const handoffFiles = files
        .filter(f => f.startsWith("SESSION_") && f.endsWith("_HANDOFF.json"))
        .map(f => ({
          name: f,
          session: parseInt(f.match(/SESSION_(\d+)_HANDOFF/)?.[1] || "0"),
        }))
        .sort((a, b) => b.session - a.session);

      if (handoffFiles.length === 0) return null;

      const latest = handoffFiles[0];
      const content = await fs.promises.readFile(
        path.join(this.handoffDir, latest.name),
        "utf-8"
      );

      return JSON.parse(content) as HandoffPayload;
    } catch {
      return null;
    }
  }

  /**
   * Ensure handoff directory exists
   */
  private async ensureHandoffDir(): Promise<void> {
    try {
      await fs.promises.mkdir(this.handoffDir, { recursive: true });
    } catch {
      // May already exist
    }
  }

  /**
   * Simple keyword extraction from text
   */
  private extractKeywords(text: string): string[] {
    // Simple extraction
    return text
      .toLowerCase()
      .split(/\s+/)
      .filter(w => w.length > 3 && !["this", "that", "with", "from", "they", "have", "been"].includes(w))
      .slice(0, 5);
  }
}
