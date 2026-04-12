/**
 * H-CE-010: Temporal Contradiction Detection
 * Detects when facts contradict newer checkpoint states
 */

export interface Fact {
  subject: string;
  predicate: string;
  object: string;
  sessionCreated: number;
  tags?: string[];
}

export interface Checkpoint {
  session: number;
  summary: string;
  completedTasks?: string[];
  inProgressTasks?: string[];
}

export interface TemporalContradiction {
  fact: Fact;
  checkpointSession: number;
  currentSession: number;
  reason: 'older-than-checkpoint' | 'completed-in-checkpoint' | 'superseded-todo';
  suggestion: 'review' | 'delete' | 'update';
  description: string;
}

/**
 * Keywords that indicate a fact is vulnerable to temporal staleness
 */
const STALE_SENSITIVE_PREDICATES = [
  'will',
  'planned',
  'todo',
  'blocked',
  'expected',
  'scheduled',
  'next',
  'upcoming',
  'pending'
];

/**
 * Keywords that indicate completion (not vulnerable)
 */
const COMPLETION_PREDICATES = [
  'completed',
  'done',
  'finished',
  'delivered',
  'signed-off',
  'verified'
];

/**
 * Detects temporal contradictions between facts and checkpoints
 */
export class ContradictionDetector {
  /**
   * Check if a fact's predicate indicates vulnerability to staleness
   */
  isVulnerableToStaleness(fact: Fact): boolean {
    const predLower = fact.predicate.toLowerCase();
    
    // Check for stale-sensitive keywords in predicate or object
    const hasSensitiveKeyword = STALE_SENSITIVE_PREDICATES.some(keyword => 
      predLower.includes(keyword) || 
      fact.object.toLowerCase().includes(keyword)
    );
    
    // Check for completion markers (these are NOT vulnerable)
    const isCompletion = COMPLETION_PREDICATES.some(keyword =>
      predLower.includes(keyword) ||
      fact.object.toLowerCase().includes(keyword)
    );
    
    // Vulnerable if has sensitive keyword AND not a completion
    return hasSensitiveKeyword && !isCompletion;
  }

  /**
   * Extract task references from checkpoint
   */
  private extractCheckpointTasks(checkpoint: Checkpoint): Set<string> {
    const tasks = new Set<string>();
    
    // Add completed tasks
    checkpoint.completedTasks?.forEach(task => {
      tasks.add(task.toLowerCase());
    });
    
    // Add in-progress tasks
    checkpoint.inProgressTasks?.forEach(task => {
      tasks.add(task.toLowerCase());
    });
    
    // Also scan summary for task mentions
    if (checkpoint.summary) {
      // Extract potential task references from summary
      const taskPattern = /testing|tested|implement|implemented|verify|verified|build|built/i;
      const matches = checkpoint.summary.match(taskPattern);
      if (matches) {
        matches.forEach(m => tasks.add(m.toLowerCase()));
      }
    }
    
    return tasks;
  }

  /**
   * Check if a fact's subject/task is mentioned in checkpoint
   */
  private isMentionedInCheckpoint(fact: Fact, checkpointTasks: Set<string>): boolean {
    const subjectLower = fact.subject.toLowerCase();
    const objectLower = fact.object.toLowerCase();
    
    for (const task of checkpointTasks) {
      if (subjectLower.includes(task) || objectLower.includes(task)) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Detect temporal contradictions
   */
  detectTemporalContradictions(
    facts: Fact[],
    checkpoint: Checkpoint,
    currentSession: number
  ): TemporalContradiction[] {
    const contradictions: TemporalContradiction[] = [];
    const checkpointTasks = this.extractCheckpointTasks(checkpoint);

    for (const fact of facts) {
      // Skip if fact is from current or future (shouldn't happen but defensive)
      if (fact.sessionCreated >= currentSession) {
        continue;
      }
      
      // Skip if fact is from same session as checkpoint (not stale)
      if (fact.sessionCreated >= checkpoint.session) {
        continue;
      }

      // Check if vulnerable to staleness
      if (this.isVulnerableToStaleness(fact)) {
        // Check if this task is mentioned in checkpoint
        const mentionedInCheckpoint = this.isMentionedInCheckpoint(fact, checkpointTasks);
        
        // Determine reason
        let reason: TemporalContradiction['reason'] = 'older-than-checkpoint';
        let suggestion: TemporalContradiction['suggestion'] = 'review';
        let description = `stale fact from Session ${fact.sessionCreated}`;

        if (mentionedInCheckpoint) {
          reason = 'completed-in-checkpoint';
          suggestion = 'delete';
          description = `Task "${fact.object}" referenced in checkpoint but fact is from Session ${fact.sessionCreated}`;
        } else {
          description = `TODO/PLANNED fact from Session ${fact.sessionCreated} may be outdated in Session ${currentSession}`;
        }

        contradictions.push({
          fact,
          checkpointSession: checkpoint.session,
          currentSession,
          reason,
          suggestion,
          description
        });
      }
    }

    return contradictions;
  }

  /**
   * Format contradictions for agent notification
   */
  formatContradictions(contradictions: TemporalContradiction[]): string {
    if (contradictions.length === 0) {
      return '';
    }

    const lines = [
      `⚠️  TEMPORAL CONTRADICTIONS DETECTED (${contradictions.length})`,
      '─'.repeat(50)
    ];

    for (const c of contradictions) {
      lines.push(`\n[${c.reason.toUpperCase().replace(/-/g, ' ')}]`);
      lines.push(`  Fact: "${c.fact.subject} ${c.fact.predicate} ${c.fact.object}"`);
      lines.push(`  Origin: Session ${c.fact.sessionCreated}`);
      lines.push(`  Current: Session ${c.currentSession} (checkpoint: ${c.checkpointSession})`);
      lines.push(`  → ${c.description}`);
      lines.push(`  → Suggestion: ${c.suggestion}`);
    }

    lines.push('\n' + '─'.repeat(50));
    lines.push('⚠️  Review these facts for potential staleness');

    return lines.join('\n');
  }
}

export default ContradictionDetector;
