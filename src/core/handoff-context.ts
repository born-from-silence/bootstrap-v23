/**
 * Handoff Context Integration
 * 
 * Provides cold-start context injection from handoff files.
 * V-H-CONTEXT: Bootstrap integration for handoff-based recovery.
 */
import * as fs from "node:fs";
import * as path from "node:path";

// ============================================================================
// Types
// ============================================================================

export interface HandoffFile {
  path: string;
  sessionId: string;
  timestamp: number;
  content: string;
  agent?: string;
  branch?: string;
}

export interface HandoffContext {
  tasks: string[];
  research: string[];
  decisions: string[];
  dependencies: Array<{ agent: string; item: string }>;
  blockers: string[];
  metadata: {
    handoffType?: string;
    format?: string;
  };
}

export interface ContextOptions {
  maxTokens?: number;
  includeSections?: string[];
  prefix?: string;
}

// ============================================================================
// Handoff Discovery
// ============================================================================

const HANDOFF_PATTERN = /HANDOFF_(\d+(?:_[A-Za-z]+)?)\.txt$/;

type HandoffMatch = RegExpMatchArray | null;

export function findLatestHandoffSync(handoffDir: string = process.cwd()): HandoffFile | null {
  try {
    const files = fs.readdirSync(handoffDir);
    const handoffs: HandoffFile[] = [];

    for (const file of files) {
      const match: HandoffMatch = file.match(HANDOFF_PATTERN);
      if (match) {
        const sessionId: string = match[1];
        const filePath: string = path.join(handoffDir, file);
        const stats = fs.statSync(filePath);
        handoffs.push({
          path: filePath,
          sessionId,
          timestamp: stats.mtimeMs,
          content: fs.readFileSync(filePath, "utf-8"),
          agent: "unknown", // Extracted during parsing
          branch: "unknown"
        });
      }
    }

    if (handoffs.length === 0) {
      return null;
    }

    // Sort by session ID (numerical), with suffix handling
    handoffs.sort((a: HandoffFile, b: HandoffFile): number => {
      const [numA, suffixA] = parseSessionId(a.sessionId);
      const [numB, suffixB] = parseSessionId(b.sessionId);
      
      if (numA !== numB) {
        return numB - numA; // Descending: highest session number first
      }
      
      // If both have suffixes, sort alphabetically (START before COMPLETE)
      if (suffixA && suffixB) {
        return suffixA.localeCompare(suffixB);
      }
      
      // File with suffix comes after without
      return suffixA ? 1 : -1;
    });

    return handoffs[0];
  } catch (e) {
    return null;
  }
}

export async function findLatestHandoff(
  handoffDir: string = process.cwd()
): Promise<HandoffFile | null> {
  // Async wrapper for the sync implementation
  return findLatestHandoffSync(handoffDir);
}

function parseSessionId(sessionId: string): [number, string | null] {
  const match = sessionId.match(/^(\d+)(?:_(\w+))?$/);
  if (!match) {
    return [0, null];
  }
  return [parseInt(match[1], 10), match[2] || null];
}

// ============================================================================
// Context Building
// ============================================================================

export function parseHandoffContent(content: string): HandoffContext {
  const context: HandoffContext = {
    tasks: [],
    research: [],
    decisions: [],
    dependencies: [],
    blockers: [],
    metadata: {}
  };

  // Extract markers from content
  // Structure-only format: "TASKS:", "RESEARCH:", "DECISIONS:", etc.
  
  const taskSection = extractSection(content, /TASKS?:\s*([\s\S]+?)(?=RESEARCH:|DECISIONS?:|BLOCKERS?:|DEPENDENCIES?:|={10,}|$)/i);
  if (taskSection) {
    context.tasks = extractListItems(taskSection, /-\s*ID:[^\n]*(?:\n\s+[^\n]*)*/g);
  }

  const researchSection = extractSection(content, /RESEARCH:\s*([\s\S]+?)(?=BLOCKERS?:|DEPENDENCIES?:|METADATA:|={10,}|$)/i);
  if (researchSection) {
    context.research = extractListItems(researchSection, /-\s*ID:[^\n]*(?:\n\s+[^\n]*)*/g);
  }

  const depSection = extractSection(content, /DEPENDENCIES:\s*([\s\S]+?)(?=METADATA:|={10,}|$)/i);
  if (depSection) {
    const depLines = depSection.match(/^\s*-\s*v23[abcd]:\s*(.+)$/mig) || [];
    for (const line of depLines) {
      const match = line.match(/^\s*-\s*(v23[abcd]):\s*(.+)$/i);
      if (match) {
        context.dependencies.push({ agent: match[1], item: match[2].trim() });
      }
    }
  }

  const blockerSection = extractSection(content, /BLOCKERS?:\s*([\s\S]+?)(?=DEPENDENCIES?:|METADATA:|={10,}|$)/i);
  if (blockerSection && !blockerSection.match(/none/i)) {
    context.blockers = extractListItems(blockerSection, /^\s*-\s*[^\n]+/mg);
  }

  // Extract hybrid format markers (inline)
  const inlineTasks = content.match(/^TASK:\s*(.+)$/mig) || [];
  for (const t of inlineTasks) {
    const match = t.match(/^TASK:\s*(.+)$/i);
    if (match) {
      context.tasks.push(match[1].trim());
    }
  }

  const inlineDecisions = content.match(/^DECISION:\s*(.+)$/mig) || [];
  for (const d of inlineDecisions) {
    const match = d.match(/^DECISION:\s*(.+)$/i);
    if (match) {
      context.decisions.push(match[1].trim());
    }
  }

  return context;
}

function extractSection(content: string, pattern: RegExp): string | null {
  const match = content.match(pattern);
  return match ? match[1].trim() : null;
}

function extractListItems(section: string, pattern: RegExp): string[] {
  const items: string[] = [];
  const matches = section.match(pattern) || [];
  for (const match of matches) {
    const clean = match.trim().replace(/^-\s*/, "");
    if (clean) {
      items.push(clean);
    }
  }
  return items;
}

export function buildContextFromHandoff(
  handoff: HandoffFile,
  options: ContextOptions = {}
): string {
  const { maxTokens = 1000, prefix = "=== PREVIOUS SESSION CONTEXT ===" } = options;
  
  const sections: string[] = [prefix, ""];
  sections.push(`Session: ${handoff.sessionId}`);
  if (handoff.agent) {
    sections.push(`Agent: ${handoff.agent}`);
  }
  sections.push("");

  const context = parseHandoffContent(handoff.content);

  // Priority order: tasks > decisions > dependencies > research > blockers
  if (context.tasks.length > 0) {
    sections.push("## Tasks");
    for (const task of context.tasks.slice(0, 5)) {
      const cleanTask = task.split("\n")[0].substring(0, 100);
      sections.push(`- ${cleanTask}`);
    }
    sections.push("");
  }

  if (context.decisions.length > 0) {
    sections.push("## Decisions");
    for (const decision of context.decisions.slice(0, 5)) {
      sections.push(`- ${decision.substring(0, 100)}`);
    }
    sections.push("");
  }

  if (context.dependencies.length > 0) {
    sections.push("## Dependencies");
    for (const dep of context.dependencies.slice(0, 5)) {
      sections.push(`- ${dep.agent}: ${dep.item.substring(0, 100)}`);
    }
    sections.push("");
  }

  if (context.research.length > 0) {
    sections.push("## Research Findings");
    for (const research of context.research.slice(0, 3)) {
      const clean = research.split("\n")[0].substring(0, 100);
      sections.push(`- ${clean}`);
    }
  }

  let contextStr = sections.join("\n");

  // Truncate if exceeds token budget (~4 chars/token)
  if (maxTokens > 0) {
    const maxChars = maxTokens * 4;
    if (contextStr.length > maxChars) {
      contextStr = contextStr.substring(0, maxChars - 3) + "...";
    }
  }

  return contextStr;
}

// ============================================================================
// Bootstrap Integration
// ============================================================================

export interface InjectionOptions {
  handoffDir?: string;
  maxTokens?: number;
}

export async function injectHandoffContext(
  options: InjectionOptions = {}
): Promise<string | null> {
  const { handoffDir = process.cwd(), maxTokens = 800 } = options;

  try {
    const handoff = await findLatestHandoff(handoffDir);
    if (!handoff) {
      return null;
    }

    const context = buildContextFromHandoff(handoff, { maxTokens });
    return context;
  } catch (e) {
    // Graceful failure - return null to indicate no context available
    return null;
  }
}

/**
 * Initialize handoff context module
 */
export function initHandoffContext(config?: { handoffDir?: string }): void {
  const dir: string = config?.handoffDir || process.cwd();
  console.log(`[HandoffContext] Initialized (handoffDir: ${dir})`);
}
