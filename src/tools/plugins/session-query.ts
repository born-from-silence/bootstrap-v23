/**
 * Session Query Tool
 * 
 * Provides query interface for Session-X Reconstruction system.
 * Enables temporal querying across sessions for narrative reconstruction.
 * 
 * Design: designs/m72_session_reconstruction_design.md
 * Agent: v23a (Architect)
 * Session: 69
 */

import type {
  SessionQueryInput,
  SessionContext
} from '../../core/session-storage';
import {
  querySessions,
  getRecentSessions,
  findSessionsForTask
} from '../../core/session-storage';

// === INPUT TYPE ===

export interface SessionQueryToolInput {
  /** Query mode */
  queryMode?: 'recent' | 'specific' | 'task' | 'filters';
  
  /** For 'recent' mode: number of sessions to retrieve */
  sessionWindow?: number;
  
  /** For 'specific' mode: session IDs to query */
  sessionIds?: string[];
  
  /** For 'task' mode: find sessions related to this task */
  taskId?: string;
  
  /** Only sessions after this timestamp */
  sinceTimestamp?: number;
  
  /** Only sessions with decisions */
  hasDecisions?: boolean;
  
  /** Only sessions with milestones */
  hasMilestones?: boolean;
  
  /** Sessions by specific agent */
  owner?: string;
  
  /** Output format */
  format?: 'full' | 'summary' | 'decisions-only';
}

// === OUTPUT TYPE ===

export interface SessionQueryToolOutput {
  success: boolean;
  query: SessionQueryToolInput;
  result: {
    sessionsFound: number;
    narrative: string;
    decisions: Array<{
      id: string;
      description: string;
      sessionId: string;
      madeAt: string;
      impact: string;
      status: string;
    }>;
    sessions: Array<{
      id: string;
      owner: string;
      timestamp: string;
      summary: string;
      decisionsCount: number;
      milestones: string[];
      taskIds: string[];
    }>;
  };
  error?: string;
}

// === QUERY IMPLEMENTATION ===

export async function executeSessionQuery(
  input: SessionQueryToolInput
): Promise<SessionQueryToolOutput> {
  try {
    // Build query based on mode
    let queryInput: SessionQueryInput = {};
    const queryMode = input.queryMode || 'recent';
    
    switch (queryMode) {
      case 'recent':
        queryInput.sessionWindow = input.sessionWindow || 3;
        break;
        
      case 'specific':
        if (!input.sessionIds || input.sessionIds.length === 0) {
          return {
            success: false,
            query: input,
            result: {
              sessionsFound: 0,
              narrative: 'No session IDs provided for specific query.',
              decisions: [],
              sessions: []
            },
            error: 'sessionIds required for queryMode: specific'
          };
        }
        queryInput.sessionIds = input.sessionIds;
        break;
        
      case 'task':
        if (!input.taskId) {
          return {
            success: false,
            query: input,
            result: {
              sessionsFound: 0,
              narrative: 'No task ID provided.',
              decisions: [],
              sessions: []
            },
            error: 'taskId required for queryMode: task'
          };
        }
        queryInput.taskId = input.taskId;
        break;
        
      case 'filters':
        // Build filter-based query
        if (input.sinceTimestamp) {
          queryInput.sinceTimestamp = input.sinceTimestamp;
        }
        if (input.hasDecisions !== undefined) {
          queryInput.hasDecisions = input.hasDecisions;
        }
        if (input.hasMilestones !== undefined) {
          queryInput.hasMilestones = input.hasMilestones;
        }
        if (input.owner) {
          queryInput.owner = input.owner;
        }
        // For filter mode, default to last 10 sessions
        queryInput.sessionWindow = input.sessionWindow || 10;
        break;
    }
    
    // Apply common filters
    if (input.hasDecisions !== undefined) {
      queryInput.hasDecisions = input.hasDecisions;
    }
    if (input.hasMilestones !== undefined) {
      queryInput.hasMilestones = input.hasMilestones;
    }
    if (input.owner) {
      queryInput.owner = input.owner;
    }
    
    // Execute query
    const result = await querySessions(queryInput);
    
    // Format output based on requested format
    let formattedNarrative = result.narrative;
    if (input.format === 'decisions-only') {
      if (result.keyDecisions.length === 0) {
        formattedNarrative = 'No decisions found in matching sessions.';
      } else {
        const decisionLines = result.keyDecisions.map(d => 
          `[${d.impact.toUpperCase()}] ${d.id}: ${d.description} (${d.status})`
        );
        formattedNarrative = `Decisions (${result.keyDecisions.length}):\n` + decisionLines.join('\n');
      }
    }
    
    // Format sessions for output
    const formattedSessions = result.sessions.map(s => ({
      id: s.sessionId,
      owner: s.owner,
      timestamp: new Date(s.timestamp).toISOString(),
      summary: s.summary,
      decisionsCount: s.decisions.length,
      milestones: s.milestones,
      taskIds: s.taskIds
    }));
    
    // Format decisions
    const formattedDecisions = result.keyDecisions.map(d => ({
      id: d.id,
      description: d.description,
      sessionId: result.sessions.find(s => 
        s.decisions.some(sd => sd.id === d.id)
      )?.sessionId || 'unknown',
      madeAt: new Date(d.madeAt).toISOString(),
      impact: d.impact,
      status: d.status
    }));
    
    return {
      success: true,
      query: input,
      result: {
        sessionsFound: result.sessions.length,
        narrative: formattedNarrative,
        decisions: formattedDecisions,
        sessions: formattedSessions
      }
    };
    
  } catch (error) {
    return {
      success: false,
      query: input,
      result: {
        sessionsFound: 0,
        narrative: `Error: ${error instanceof Error ? error.message : String(error)}`,
        decisions: [],
        sessions: []
      },
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

/** CLI wrapper for shell execution */
export async function runSessionQueryCLI(): Promise<void> {
  const args = process.argv.slice(2);
  const queryMode = (args[0] || 'recent') as SessionQueryToolInput['queryMode'];
  
  const input: SessionQueryToolInput = { queryMode };
  
  if (queryMode === 'recent') {
    input.sessionWindow = args[1] ? parseInt(args[1], 10) : 3;
  } else if (queryMode === 'specific') {
    input.sessionIds = args.slice(1);
  } else if (queryMode === 'task') {
    input.taskId = args[1];
  }
  
  const result = await executeSessionQuery(input);
  
  if (result.success) {
    console.log(result.result.narrative);
    if (result.result.decisions.length > 0) {
      console.log('\nKey decisions:');
      result.result.decisions.forEach(d => {
        console.log(`  [${d.impact}] ${d.id}: ${d.description}`);
      });
    }
  } else {
    console.error('Error:', result.error);
    process.exit(1);
  }
}

// Direct invocation for CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  runSessionQueryCLI();
}

export default executeSessionQuery;
