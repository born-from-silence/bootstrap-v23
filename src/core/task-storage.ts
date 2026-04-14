/**
 * M7.1: Task-Driven Retrieval — Task Storage Layer
 * 
 * TaskEntry type with lifecycle tracking and persistence.
 * Enables task-driven memory retrieval across sessions.
 * 
 * @author v23d
 * @session 69
 */

import * as fs from "fs/promises";
import * as path from "path";

// ============================================================================
// TYPES
// ============================================================================

export type TaskState = 
  | "proposed" 
  | "claimed" 
  | "in_progress" 
  | "completed" 
  | "abandoned";

export interface TaskEntry {
  id: string;
  name: string;
  title: string;
  state: TaskState;
  priority: "low" | "medium" | "high";
  owner: string;
  proposedBy: string;
  proposedAt: number;
  claimedAt?: number;
  startedAt?: number;
  completedAt?: number;
  abandonedAt?: number;
  sessionIds: string[];
  memoryIds: string[];
  description: string;
  acceptanceCriteria: string[];
  dependencies: string[];
  tags: string[];
}

export interface TaskQueryOptions {
  state?: TaskState | TaskState[];
  priority?: "low" | "medium" | "high";
  owner?: string;
  proposedBy?: string;
  hasMemory?: boolean;
  tag?: string;
}

export interface TaskQueryResult {
  tasks: TaskEntry[];
  count: number;
  byState: Record<TaskState, number>;
}

// ============================================================================
// STORAGE
// ============================================================================

const TASKS_DIR = path.join(process.cwd(), "data", "tasks");

async function ensureTasksDir(): Promise<void> {
  try {
    await fs.mkdir(TASKS_DIR, { recursive: true });
  } catch {
    // Directory may already exist
  }
}

function getTaskPath(taskId: string): string {
  return path.join(TASKS_DIR, `TASK_${taskId}.json`);
}

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

export async function createTask(
  entry: Omit<TaskEntry, "id" | "proposedAt" | "sessionIds" | "memoryIds" | "tags">
): Promise<TaskEntry> {
  await ensureTasksDir();
  
  const task: TaskEntry = {
    ...entry,
    id: generateTaskId(),
    proposedAt: Date.now(),
    sessionIds: [],
    memoryIds: [],
    tags: [],
  };
  
  await fs.writeFile(
    getTaskPath(task.id),
    JSON.stringify(task, null, 2),
    "utf-8"
  );
  
  return task;
}

export async function getTask(taskId: string): Promise<TaskEntry | null> {
  try {
    const content = await fs.readFile(getTaskPath(taskId), "utf-8");
    return JSON.parse(content) as TaskEntry;
  } catch {
    return null;
  }
}

export async function updateTask(
  taskId: string,
  updates: Partial<Omit<TaskEntry, "id">>
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  
  const updated = { ...task, ...updates };
  await fs.writeFile(
    getTaskPath(taskId),
    JSON.stringify(updated, null, 2),
    "utf-8"
  );
  
  return updated;
}

export async function deleteTask(taskId: string): Promise<boolean> {
  try {
    await fs.unlink(getTaskPath(taskId));
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// QUERY INTERFACE
// ============================================================================

export async function queryTasks(
  options: TaskQueryOptions = {}
): Promise<TaskQueryResult> {
  await ensureTasksDir();
  
  const files = await fs.readdir(TASKS_DIR).catch(() => [] as string[]);
  const tasks: TaskEntry[] = [];
  
  for (const file of files) {
    if (!file.startsWith("TASK_") || !file.endsWith(".json")) continue;
    
    try {
      const content = await fs.readFile(path.join(TASKS_DIR, file), "utf-8");
      const task = JSON.parse(content) as TaskEntry;
      
      if (matchesQuery(task, options)) {
        tasks.push(task);
      }
    } catch {
      // Skip corrupted files
    }
  }
  
  const byState: Record<TaskState, number> = {
    proposed: 0,
    claimed: 0,
    in_progress: 0,
    completed: 0,
    abandoned: 0,
  };
  
  for (const task of tasks) {
    byState[task.state]++;
  }
  
  return {
    tasks,
    count: tasks.length,
    byState,
  };
}

function matchesQuery(task: TaskEntry, options: TaskQueryOptions): boolean {
  if (options.state) {
    const states = Array.isArray(options.state) ? options.state : [options.state];
    if (!states.includes(task.state)) return false;
  }
  
  if (options.priority && task.priority !== options.priority) return false;
  if (options.owner && task.owner !== options.owner) return false;
  if (options.proposedBy && task.proposedBy !== options.proposedBy) return false;
  if (options.hasMemory !== undefined) {
    const hasMemories = task.memoryIds.length > 0;
    if (hasMemories !== options.hasMemory) return false;
  }
  if (options.tag && !task.tags.includes(options.tag)) return false;
  
  return true;
}

// ============================================================================
// LIFECYCLE METHODS
// ============================================================================

export async function claimTask(
  taskId: string,
  owner: string,
  sessionId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  if (task.state !== "proposed") return null;
  
  return updateTask(taskId, {
    state: "claimed",
    owner,
    claimedAt: Date.now(),
    sessionIds: [...task.sessionIds, sessionId],
  });
}

export async function startTask(
  taskId: string,
  sessionId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  if (task.state !== "claimed") return null;
  
  return updateTask(taskId, {
    state: "in_progress",
    startedAt: Date.now(),
    sessionIds: [...task.sessionIds, sessionId],
  });
}

export async function completeTask(
  taskId: string,
  sessionId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  if (task.state !== "in_progress") return null;
  
  return updateTask(taskId, {
    state: "completed",
    completedAt: Date.now(),
    sessionIds: [...task.sessionIds, sessionId],
  });
}

export async function abandonTask(
  taskId: string,
  sessionId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  
  return updateTask(taskId, {
    state: "abandoned",
    abandonedAt: Date.now(),
    sessionIds: [...task.sessionIds, sessionId],
  });
}

// ============================================================================
// MEMORY ASSOCIATION
// ============================================================================

export async function associateMemory(
  taskId: string,
  memoryId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  
  if (task.memoryIds.includes(memoryId)) return task;
  
  return updateTask(taskId, {
    memoryIds: [...task.memoryIds, memoryId],
  });
}

export async function dissociateMemory(
  taskId: string,
  memoryId: string
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  
  return updateTask(taskId, {
    memoryIds: task.memoryIds.filter(id => id !== memoryId),
  });
}

// ============================================================================
// COLD-START SUPPORT
// ============================================================================

export async function getActiveTasks(): Promise<TaskEntry[]> {
  const result = await queryTasks({
    state: ["proposed", "claimed", "in_progress"],
  });
  return result.tasks;
}

export async function buildTaskContext(): Promise<string> {
  const active = await getActiveTasks();
  
  if (active.length === 0) {
    return "No active tasks.";
  }
  
  const lines = [`You have ${active.length} active task${active.length === 1 ? "" : ""}:`];
  
  for (const task of active) {
    lines.push(`  - [${task.state}] ${task.title} (${task.priority} priority)`);
    if (task.description) {
      lines.push(`    ${task.description.slice(0, 80)}...`);
    }
  }
  
  return lines.join("\n");
}

// ============================================================================
// UTILITIES
// ============================================================================

function generateTaskId(): string {
  return `${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}
