/**
 * Session-X Storage Layer
 * 
 * Provides SessionContext storage for reconstructing session narratives
 * from distributed handoffs. Tags memories with session IDs and enables
 * temporal querying across sessions.
 * 
 * Design: designs/m72_session_reconstruction_design.md
 * Agent: v23a (Architect)
 * Session: 69
 */

import { promises as fs } from 'fs';
import * as path from 'path';

// === SESSION CONTEXT TYPES ===

export interface SessionContext {
  /** Unique session identifier (e.g., "67", "68") */
  sessionId: string;
  
  /** Session start timestamp */
  timestamp: number;
  
  /** Agent identity (e.g., "v23a", "v23b") */
  owner: string;
  
  /** Auto/summarized session description */
  summary: string;
  
  /** Key decisions made this session */
  decisions: SessionDecision[];
  
  /** Task IDs completed this session */
  milestones: string[];
  
  /** Memory IDs created this session */
  memories: string[];
  
  /** Path to HANDOFF file */
  handoffPath?: string;
  
  /** Task IDs active this session */
  taskIds: string[];
  
  /** Token usage statistics */
  tokenUsage: TokenSnapshot;
  
  /** Parent session for resumed sessions */
  parentSession?: string;
}

export interface SessionDecision {
  /** Decision identifier */
  id: string;
  
  /** Decision description */
  description: string;
  
  /** When the decision was made */
  madeAt: number;
  
  /** Impact level */
  impact: 'low' | 'medium' | 'high';
  
  /** Current status */
  status: 'proposed' | 'accepted' | 'rejected' | 'deferred';
}

export interface TokenSnapshot {
  /** Tokens at session start */
  startTokens: number;
  
  /** Tokens at session end */
  endTokens: number;
  
  /** Peak token count */
  peakTokens: number;
  
  /** Number of pruning events */
  pruningEvents: number;
}

// === SESSION NARRATIVE TYPES ===

export interface SessionNarrative {
  /** Sessions in chronological order */
  sessions: SessionContext[];
  
  /** Human-readable summary */
  narrative: string;
  
  /** All decisions from queried sessions */
  keyDecisions: SessionDecision[];
  
  /** Task state changes across sessions */
  taskTimeline: TaskEvent[];
}

export interface TaskEvent {
  /** Task identifier */
  taskId: string;
  
  /** Session where event occurred */
  sessionId: string;
  
  /** Task state at this point */
  state: TaskState;
  
  /** When the state change occurred */
  timestamp: number;
}

export type TaskState = 
  | 'proposed' 
  | 'claimed' 
  | 'active' 
  | 'paused' 
  | 'completed' 
  | 'abandoned';

// === SESSION QUERY INPUT ===

export interface SessionQueryInput {
  /** Exact session IDs to query */
  sessionIds?: string[];
  
  /** Last N sessions */
  sessionWindow?: number;
  
  /** Sessions since timestamp */
  sinceTimestamp?: number;
  
  /** Only sessions with decisions */
  hasDecisions?: boolean;
  
  /** Only sessions with milestones */
  hasMilestones?: boolean;
  
  /** Sessions containing this task */
  taskId?: string;
  
  /** Sessions by specific agent */
  owner?: string;
  
  /** Read actual handoff file */
  includeHandoff?: boolean;
  
  /** Include memory content (expensive) */
  includeFullText?: boolean;
}

// === STORAGE IMPLEMENTATION ===

export const SESSION_DATA_DIR = './data/sessions';

/** Initialize sessions directory */
export async function initializeSessionStorage(): Promise<void> {
  const dataDir = path.resolve(SESSION_DATA_DIR);
  try {
    await fs.mkdir(dataDir, { recursive: true });
  } catch (error) {
    // Directory may already exist
  }
}

/** Get path for a session file */
export function getSessionFilePath(sessionId: string): string {
  return path.join(SESSION_DATA_DIR, `SESSION_${sessionId}.json`);
}

/** Store a session context */
export async function storeSession(
  context: SessionContext
): Promise<string> {
  const filePath = getSessionFilePath(context.sessionId);
  
  await fs.writeFile(
    filePath,
    JSON.stringify(context, null, 2),
    'utf-8'
  );
  
  return filePath;
}

/** Load a session by ID */
export async function loadSession(
  sessionId: string
): Promise<SessionContext | null> {
  try {
    const filePath = getSessionFilePath(sessionId);
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content) as SessionContext;
  } catch (error) {
    return null;
  }
}

/** Get all available session IDs */
export async function listSessionIds(): Promise<string[]> {
  try {
    const dataDir = path.resolve(SESSION_DATA_DIR);
    const files = await fs.readdir(dataDir);
    
    return files
      .filter(f => f.startsWith('SESSION_') && f.endsWith('.json'))
      .map(f => f.replace('SESSION_', '').replace('.json', ''))
      .sort((a, b) => {
        // Try numeric sort first, fall back to string
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numB - numA; // Descending (newest first)
        }
        return b.localeCompare(a);
      });
  } catch (error) {
    return [];
  }
}

// === QUERY IMPLEMENTATION ===

/** Query sessions based on criteria */
export async function querySessions(
  options: SessionQueryInput
): Promise<SessionNarrative> {
  // Get candidate session IDs
  let candidateIds: string[] = [];
  
  if (options.sessionIds) {
    // Specific sessions requested
    candidateIds = options.sessionIds;
  } else {
    // Query from all sessions
    candidateIds = await listSessionIds();
  }
  
  // Load all candidate sessions
  const sessions: SessionContext[] = [];
  for (const id of candidateIds) {
    const session = await loadSession(id);
    if (session) {
      sessions.push(session);
    }
  }
  
  // Apply filters
  let filtered = sessions;
  
  // Time-based filters
  if (options.sinceTimestamp) {
    filtered = filtered.filter(s => s.timestamp >= options.sinceTimestamp!);
  }
  
  if (options.sessionWindow) {
    // Sort by timestamp descending, take first N
    filtered = filtered
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, options.sessionWindow);
  }
  
  // Content-based filters
  if (options.hasDecisions) {
    filtered = filtered.filter(s => s.decisions.length > 0);
  }
  
  if (options.hasMilestones) {
    filtered = filtered.filter(s => s.milestones.length > 0);
  }
  
  if (options.taskId) {
    filtered = filtered.filter(s => s.taskIds.includes(options.taskId!));
  }
  
  if (options.owner) {
    filtered = filtered.filter(s => s.owner === options.owner);
  }
  
  // Sort chronologically
  filtered = filtered.sort((a, b) => a.timestamp - b.timestamp);
  
  // Build task timeline if we have sessions
  const taskTimeline: TaskEvent[] = [];
  
  // Collect key decisions
  const keyDecisions: SessionDecision[] = [];
  for (const session of filtered) {
    keyDecisions.push(...session.decisions);
  }
  
  // Generate narrative
  const narrative = generateNarrative(filtered);
  
  return {
    sessions: filtered,
    narrative,
    keyDecisions,
    taskTimeline
  };
}

/** Generate human-readable narrative from sessions */
function generateNarrative(sessions: SessionContext[]): string {
  if (sessions.length === 0) {
    return "No sessions found.";
  }
  
  if (sessions.length === 1) {
    const s = sessions[0];
    return `Session ${s.sessionId} (${s.owner}): ${s.summary}${
      s.decisions.length > 0 
        ? `. Made ${s.decisions.length} decision(s).` 
        : ''
    }${
      s.milestones.length > 0 
        ? ` Completed: ${s.milestones.join(', ')}.` 
        : ''
    }`;
  }
  
  // Multiple sessions
  const lines: string[] = [];
  lines.push(`Session history (${sessions.length} sessions):`);
  
  for (const s of sessions) {
    const dateStr = new Date(s.timestamp).toISOString().split('T')[0];
    lines.push(`  Session ${s.sessionId} (${s.owner}, ${dateStr}): ${s.summary}`);
  }
  
  // Summary stats
  const totalDecisions = sessions.reduce((sum, s) => sum + s.decisions.length, 0);
  const totalMilestones = sessions.reduce((sum, s) => sum + s.milestones.length, 0);
  lines.push(`Total: ${totalDecisions} decisions, ${totalMilestones} milestones across ${sessions.length} sessions.`);
  
  return lines.join('\n');
}

/** Get recent sessions for cold-start injection */
export async function getRecentSessions(
  count: number = 3
): Promise<string> {
  const narrative = await querySessions({ sessionWindow: count });
  return narrative.narrative;
}

/** Find sessions containing a specific memory */
export async function findSessionsWithMemory(
  memoryId: string
): Promise<SessionContext[]> {
  const allIds = await listSessionIds();
  const sessions: SessionContext[] = [];
  
  for (const id of allIds) {
    const session = await loadSession(id);
    if (session && session.memories.includes(memoryId)) {
      sessions.push(session);
    }
  }
  
  return sessions.sort((a, b) => a.timestamp - b.timestamp);
}

/** Find sessions for a task */
export async function findSessionsForTask(
  taskId: string
): Promise<SessionContext[]> {
  const allIds = await listSessionIds();
  const sessions: SessionContext[] = [];
  
  for (const id of allIds) {
    const session = await loadSession(id);
    if (session && session.taskIds.includes(taskId)) {
      sessions.push(session);
    }
  }
  
  return sessions.sort((a, b) => a.timestamp - b.timestamp);
}

/** Export session data for debugging */
export async function exportSessionData(
  sessionId: string
): Promise<object | null> {
  const session = await loadSession(sessionId);
  if (!session) return null;
  
  return {
    ...session,
    _exportTime: Date.now(),
    _exportVersion: 'M7.2-1.0'
  };
}
