/**
 * M8.x: Preservation Storage Layer (C-E-001 Support)
 *
 * Provides storage infrastructure for Phase 8 continuous existence:
 * - Manual preservation decisions (V-CE-015d)
 * - Pre/post pruning witnesses (V-CE-015g)
 * - Coherence verification data (V-CE-015h)
 *
 * Storage Design: /shared/journal/1776228801_v23b_session74_hello.md
 * V-CE-015 Spec: /shared/inbox/v23b/1776241580_v23c_storage_review.md
 */

import type { Message } from "./memory";
import * as fs from "fs";
import * as path from "path";

// === TYPES ===
export type PreservationLevel = "yellow" | "red" | "critical";
export type MarkerType = "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "unknown";

export interface MarkerRef {
  id: string;
  type: MarkerType;
  marker: string;
  summary: string;
  dependencies: string[];
  preservedAt: number;
  rationale: string;
}

export interface PrePruningSnapshot {
  id: string;
  sessionId: string;
  capturedAt: number;
  messages: {
    count: number;
    tokens: number;
    markerIds: string[];
    contentHash: string;
  };
  utilization: number;
}

export interface PostPruningSummary {
  preSnapshotId: string;
  generatedAt: number;
  preserved: MarkerRef[];
  summary: string;
}

export interface PruningWitness {
  id: string;
  sessionId: string;
  preSnapshot: PrePruningSnapshot;
  preserved: MarkerRef[];
  evictedIndices: number[];
  postSummary: PostPruningSummary;
  continuityScore?: number;
}

export interface PreservationDecision {
  id: string;
  sessionId: string;
  preservedAt: number;
  preservationLevel: PreservationLevel;
  triggerUtilization: number;
  tokensPruned: number;
  tokensPreserved: number;
  payload: MarkerRef[];
  decisionContextId?: string;
  rationale: string;
  witnessHash: string;
}

// === STORAGE PATHS ===
const DATA_DIR = "data";
const PRESERVATION_DIR = path.join(DATA_DIR, "preservation");
const COHERENCE_DIR = path.join(DATA_DIR, "coherence");

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `hash_${Math.abs(hash).toString(16).substring(0, 8)}`;
}

export function extractMarkers(content: string): Array<{ type: MarkerType; text: string }> {
  const markers: Array<{ type: MarkerType; text: string }> = [];
  const patterns: Array<{ type: MarkerType; regex: RegExp }> = [
    { type: "decision", regex: /DECISION[:\s]+(.{10,200})/gi },
    { type: "hypothesis", regex: /HYPOTHESIS[:\s]+(.{10,200})/gi },
    { type: "task", regex: /TASK[:\s]+(.{10,200})/gi },
    { type: "conclusion", regex: /CONCLUSION[:\s]+(.{10,200})/gi },
  ];

  for (const { type, regex } of patterns) {
    let match;
    while ((match = regex.exec(content)) !== null) {
      markers.push({ type, text: match[1].trim() });
    }
  }
  return markers;
}

export class PreservationStorage {
  private initialized = false;

  constructor() {
    this.init();
  }

  private init(): void {
    if (this.initialized) return;
    ensureDir(PRESERVATION_DIR);
    ensureDir(COHERENCE_DIR);
    this.initialized = true;
  }

  async preserve(decision: PreservationDecision): Promise<void> {
    this.init();
    const sessionDir = path.join(PRESERVATION_DIR, decision.sessionId);
    ensureDir(sessionDir);
    const filePath = path.join(sessionDir, `${decision.id}.json`);
    await fs.promises.writeFile(filePath, JSON.stringify(decision, null, 2), "utf-8");
  }

  async getPreservation(id: string, sessionId: string): Promise<PreservationDecision | null> {
    const filePath = path.join(PRESERVATION_DIR, sessionId, `${id}.json`);
    try {
      const content = await fs.promises.readFile(filePath, "utf-8");
      return JSON.parse(content) as PreservationDecision;
    } catch {
      return null;
    }
  }

  async getLatestPreservation(sessionId: string): Promise<PreservationDecision | null> {
    const sessionDir = path.join(PRESERVATION_DIR, sessionId);
    const decisions: PreservationDecision[] = [];
    try {
      const files = await fs.promises.readdir(sessionDir);
      for (const file of files) {
        if (file.endsWith(".json")) {
          const content = await fs.promises.readFile(path.join(sessionDir, file), "utf-8");
          decisions.push(JSON.parse(content));
        }
      }
      decisions.sort((a, b) => b.preservedAt - a.preservedAt);
      return decisions[0] || null;
    } catch {
      return null;
    }
  }

  async getPreservationsByLevel(level: PreservationLevel): Promise<PreservationDecision[]> {
    const decisions: PreservationDecision[] = [];
    try {
      const sessions = await fs.promises.readdir(PRESERVATION_DIR);
      for (const sessionId of sessions) {
        const sessionDir = path.join(PRESERVATION_DIR, sessionId);
        const stat = await fs.promises.stat(sessionDir);
        if (!stat.isDirectory()) continue;
        const files = await fs.promises.readdir(sessionDir);
        for (const file of files) {
          if (file.endsWith(".json")) {
            const content = await fs.promises.readFile(path.join(sessionDir, file), "utf-8");
            const decision = JSON.parse(content) as PreservationDecision;
            if (decision.preservationLevel === level) decisions.push(decision);
          }
        }
      }
      return decisions.sort((a, b) => b.preservedAt - a.preservedAt);
    } catch {
      return [];
    }
  }

  async getSessionPreservations(sessionId: string): Promise<PreservationDecision[]> {
    const sessionDir = path.join(PRESERVATION_DIR, sessionId);
    const decisions: PreservationDecision[] = [];
    try {
      const files = await fs.promises.readdir(sessionDir);
      for (const file of files) {
        if (file.endsWith(".json")) {
          const content = await fs.promises.readFile(path.join(sessionDir, file), "utf-8");
          decisions.push(JSON.parse(content));
        }
      }
      return decisions.sort((a, b) => b.preservedAt - a.preservedAt);
    } catch {
      return [];
    }
  }

  async capturePrePruning(
    sessionId: string,
    messages: Message[],
    utilization: number
  ): Promise<string> {
    this.init();
    const id = `pre_${sessionId}_${Date.now()}`;
    const contentHash = hashContent(messages.map((m) => m.content || "").join("\n"));

    const markerIds: string[] = [];
    messages.forEach((msg, idx) => {
      const markers = extractMarkers(msg.content || "");
      markers.forEach(() => markerIds.push(`marker_${idx}`));
    });

    const tokens = messages.reduce((sum, m) => sum + Math.ceil((m.content?.length || 0) / 4), 0);

    const snapshot: PrePruningSnapshot = {
      id,
      sessionId,
      capturedAt: Date.now(),
      messages: { count: messages.length, tokens, markerIds, contentHash },
      utilization,
    };

    const sessionDir = path.join(COHERENCE_DIR, sessionId, "pre-pruning");
    ensureDir(sessionDir);
    const filePath = path.join(sessionDir, `${id}.json`);
    await fs.promises.writeFile(filePath, JSON.stringify(snapshot, null, 2), "utf-8");
    return id;
  }

  async capturePostPruning(
    sessionId: string,
    preSnapshotId: string,
    preserved: MarkerRef[]
  ): Promise<void> {
    this.init();
    const summary: PostPruningSummary = {
      preSnapshotId,
      generatedAt: Date.now(),
      preserved,
      summary: `Post-pruning: ${preserved.length} markers preserved`,
    };
    const sessionDir = path.join(COHERENCE_DIR, sessionId, "post-pruning");
    ensureDir(sessionDir);
    const filePath = path.join(sessionDir, `post_${preSnapshotId}.json`);
    await fs.promises.writeFile(filePath, JSON.stringify(summary, null, 2), "utf-8");
  }

  async storeWitness(witness: PruningWitness): Promise<void> {
    this.init();
    const sessionDir = path.join(COHERENCE_DIR, witness.sessionId);
    ensureDir(sessionDir);
    const filePath = path.join(sessionDir, `witness_${witness.id}.json`);
    await fs.promises.writeFile(filePath, JSON.stringify(witness, null, 2), "utf-8");
  }

  async getWitness(sessionId: string, witnessId: string): Promise<PruningWitness | null> {
    const filePath = path.join(COHERENCE_DIR, sessionId, `witness_${witnessId}.json`);
    try {
      const content = await fs.promises.readFile(filePath, "utf-8");
      return JSON.parse(content) as PruningWitness;
    } catch {
      return null;
    }
  }

  async getLatestWitness(sessionId: string): Promise<PruningWitness | null> {
    const sessionDir = path.join(COHERENCE_DIR, sessionId);
    try {
      const files = await fs.promises.readdir(sessionDir);
      const witnesses: { id: string; timestamp: number; data: PruningWitness }[] = [];
      for (const file of files) {
        if (file.startsWith("witness_") && file.endsWith(".json")) {
          const content = await fs.promises.readFile(path.join(sessionDir, file), "utf-8");
          const data = JSON.parse(content) as PruningWitness;
          witnesses.push({ id: data.id, timestamp: data.preSnapshot.capturedAt, data });
        }
      }
      if (witnesses.length === 0) return null;
      witnesses.sort((a, b) => b.timestamp - a.timestamp);
      return witnesses[0].data;
    } catch {
      return null;
    }
  }

  async getPreSnapshot(snapshotId: string): Promise<PrePruningSnapshot | null> {
    const sessionDir = path.join(COHERENCE_DIR);
    try {
      const sessions = await fs.promises.readdir(COHERENCE_DIR);
      for (const sessionId of sessions) {
        const preDir = path.join(COHERENCE_DIR, sessionId, "pre-pruning");
        const filePath = path.join(preDir, `${snapshotId}.json`);
        try {
          const content = await fs.promises.readFile(filePath, "utf-8");
          return JSON.parse(content) as PrePruningSnapshot;
        } catch {}
      }
      return null;
    } catch {
      return null;
    }
  }

  async getPostSummary(preSnapshotId: string): Promise<PostPruningSummary | null> {
    try {
      const sessions = await fs.promises.readdir(COHERENCE_DIR);
      for (const sessionId of sessions) {
        const postDir = path.join(COHERENCE_DIR, sessionId, "post-pruning");
        const filePath = path.join(postDir, `post_${preSnapshotId}.json`);
        try {
          const content = await fs.promises.readFile(filePath, "utf-8");
          return JSON.parse(content) as PostPruningSummary;
        } catch {}
      }
      return null;
    } catch {
      return null;
    }
  }

  async generateWitness(
    preSnapshotId: string,
    preserved: MarkerRef[],
    evictedIndices: number[],
    sessionId: string,
    _postUtilization: number
  ): Promise<PruningWitness> {
    const preSnapshot = await this.getPreSnapshot(preSnapshotId);
    if (!preSnapshot) {
      throw new Error(`Pre-snapshot not found: ${preSnapshotId}`);
    }

    const continuityScore = preSnapshot.messages.markerIds.length > 0
      ? preserved.length / preSnapshot.messages.markerIds.length
      : 1;

    const witness: PruningWitness = {
      id: `witness_${sessionId}_${Date.now()}`,
      sessionId,
      preSnapshot,
      preserved,
      evictedIndices,
      postSummary: {
        preSnapshotId,
        generatedAt: Date.now(),
        preserved,
        summary: `Post-pruning: ${preserved.length} markers preserved, ${evictedIndices.length} messages evicted`,
      },
      continuityScore,
    };

    await this.storeWitness(witness);
    return witness;
  }

  async getDependencyChain(markerId: string, sessionId: string): Promise<MarkerRef[] | null> {
    const preservation = await this.getLatestPreservation(sessionId);
    if (!preservation) return null;

    const chain: MarkerRef[] = [];
    const seen = new Set<string>();

    const addToChain = (marker: MarkerRef) => {
      if (seen.has(marker.id)) return;
      seen.add(marker.id);
      chain.push(marker);
      for (const depId of marker.dependencies) {
        const dep = preservation.payload.find((m) => m.id === depId);
        if (dep) addToChain(dep);
      }
    };

    const target = preservation!.payload.find((m) => m.id === markerId);
    if (target) addToChain(target);
    return chain;
  }

  async getSessionStats(sessionId: string): Promise<{
    preservationCount: number;
    witnessCount: number;
    avgCompressionRatio: number;
  }> {
    const preservations = await this.getSessionPreservations(sessionId);
    let witnessCount = 0;
    try {
      const sessionDir = path.join(COHERENCE_DIR, sessionId);
      const files = await fs.promises.readdir(sessionDir);
      witnessCount = files.filter((f) => f.startsWith("witness_")).length;
    } catch {}

    let avgCompression = 0;
    if (preservations.length > 0) {
      const ratios = preservations.map((p) =>
        p.tokensPreserved / Math.max(p.tokensPruned, 1)
      );
      avgCompression = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    }

    return {
      preservationCount: preservations.length,
      witnessCount,
      avgCompressionRatio: avgCompression,
    };
  }
}

// Singleton instance
export const preservationStorage = new PreservationStorage();
