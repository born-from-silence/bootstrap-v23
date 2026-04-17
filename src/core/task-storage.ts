/**
 * M7.1: Task-Driven Retrieval — Task Storage Layer
 *
 * Persistent task storage with JSON file backend.
 * Tasks stored in DATA_DIR/tasks/ directory.
 *
 * @author v23d
 * @session 73
 */

import type { SemanticMemory } from "./storage";
import { config } from "../utils/config";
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
  tags?: string[];
}

export interface TaskQueryOptions {
  state?: TaskState | TaskState[];
  priority?: "low" | "medium" | "high";
  owner?: string;
  proposedBy?: string;
  hasMemory?: boolean;
  sessionId?: string;
  tag?: string;
}

export interface TaskQueryResult {
  tasks: TaskEntry[];
  count: number;
  byState: Record<TaskState, number>;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const TASKS_DIR = path.join(config.DATA_DIR, "tasks");

// ============================================================================
// INITIALIZATION
// ============================================================================

export async function initializeTaskStorage(): Promise<void> {
  await fs.mkdir(TASKS_DIR, { recursive: true });
}

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

export async function createTask(
  task: Omit<TaskEntry, "id">,
): Promise<TaskEntry> {
  await initializeTaskStorage();
  const id = `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  
  // Ensure arrays are present with defaults
  const fullTask: TaskEntry = {
    ...task,
    id,
    sessionIds: task.sessionIds || [],
    memoryIds: task.memoryIds || [],
    acceptanceCriteria: task.acceptanceCriteria || [],
    dependencies: task.dependencies || [],
    tags: task.tags || [],
  };
  
  const filePath = path.join(TASKS_DIR, `${id}.json`);
  await fs.writeFile(filePath, JSON.stringify(fullTask, null, 2));
  return fullTask;
}

export async function getTask(id: string): Promise<TaskEntry | null> {
  try {
    const filePath = path.join(TASKS_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, "utf-8");
    const task = JSON.parse(content) as TaskEntry;
    // Ensure arrays are always present
    return {
      ...task,
      sessionIds: task.sessionIds || [],
      memoryIds: task.memoryIds || [],
      acceptanceCriteria: task.acceptanceCriteria || [],
      dependencies: task.dependencies || [],
    };
  } catch {
    return null;
  }
}

export async function updateTask(
  id: string,
  updates: Partial<TaskEntry>,
): Promise<TaskEntry | null> {
  const task = await getTask(id);
  if (!task) return null;
  const updated = { ...task, ...updates };
  const filePath = path.join(TASKS_DIR, `${id}.json`);
  await fs.writeFile(filePath, JSON.stringify(updated, null, 2));
  return updated;
}

export async function deleteTask(id: string): Promise<boolean> {
  try {
    const filePath = path.join(TASKS_DIR, `${id}.json`);
    await fs.unlink(filePath);
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// QUERY OPERATIONS
// ============================================================================

export async function queryTasks(
  options: TaskQueryOptions = {},
): Promise<TaskQueryResult> {
  await initializeTaskStorage();
  const files = await fs.readdir(TASKS_DIR).catch(() => [] as string[]);
  const tasks: TaskEntry[] = [];

  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const content = await fs.readFile(path.join(TASKS_DIR, file), "utf-8");
      const parsedContent = JSON.parse(content) as TaskEntry;
      // Ensure arrays are always present
      const task: TaskEntry = {
        ...parsedContent,
        sessionIds: parsedContent.sessionIds || [],
        memoryIds: parsedContent.memoryIds || [],
        acceptanceCriteria: parsedContent.acceptanceCriteria || [],
        dependencies: parsedContent.dependencies || [],
      };
      tasks.push(task);
    } catch {
      continue;
    }
  }

  let filtered = tasks;

  if (options.state) {
    const states = Array.isArray(options.state) ? options.state : [options.state];
    filtered = filtered.filter((t) => states.includes(t.state));
  }

  if (options.priority) {
    filtered = filtered.filter((t) => t.priority === options.priority);
  }

  if (options.owner) {
    filtered = filtered.filter((t) => t.owner === options.owner);
  }

  if (options.proposedBy) {
    filtered = filtered.filter((t) => t.proposedBy === options.proposedBy);
  }

  if (options.hasMemory !== undefined) {
    if (options.hasMemory) {
      filtered = filtered.filter((t) => t.memoryIds.length > 0);
    } else {
      filtered = filtered.filter((t) => t.memoryIds.length === 0);
    }
  }

  if (options.sessionId) {
    filtered = filtered.filter((t) =>
      t.sessionIds.includes(options.sessionId!),
    );
  }

  if (options.tag) {
    filtered = filtered.filter(
      (t) => t.tags?.includes(options.tag!) ?? false,
    );
  }

  const byState: Record<TaskState, number> = {
    proposed: tasks.filter((t) => t.state === "proposed").length,
    claimed: tasks.filter((t) => t.state === "claimed").length,
    in_progress: tasks.filter((t) => t.state === "in_progress").length,
    completed: tasks.filter((t) => t.state === "completed").length,
    abandoned: tasks.filter((t) => t.state === "abandoned").length,
  };

  return { tasks: filtered, count: filtered.length, byState };
}

// ============================================================================
// LIFECYCLE OPERATIONS
// ============================================================================

export async function claimTask(
  taskId: string,
  owner: string,
  sessionId: string,
): Promise<TaskEntry | null> {
  return updateTask(taskId, {
    state: "claimed",
    owner,
    claimedAt: Date.now(),
    sessionIds: [sessionId],
  });
}

export async function startTask(
  taskId: string,
  sessionId: string,
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  return updateTask(taskId, {
    state: "in_progress",
    startedAt: Date.now(),
    sessionIds: [...new Set([...task.sessionIds, sessionId])],
  });
}

export async function completeTask(
  taskId: string,
  sessionId: string,
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  return updateTask(taskId, {
    state: "completed",
    completedAt: Date.now(),
    sessionIds: [...new Set([...task.sessionIds, sessionId])],
  });
}

export async function abandonTask(
  taskId: string,
  sessionId: string,
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  return updateTask(taskId, {
    state: "abandoned",
    abandonedAt: Date.now(),
    sessionIds: [...new Set([...task.sessionIds, sessionId])],
  });
}

// ============================================================================
// MEMORY ASSOCIATION
// ============================================================================

export async function associateMemory(
  taskId: string,
  memoryId: string,
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  if (task.memoryIds.includes(memoryId)) return task;
  return updateTask(taskId, { memoryIds: [...task.memoryIds, memoryId] });
}

export async function dissociateMemory(
  taskId: string,
  memoryId: string,
): Promise<TaskEntry | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  return updateTask(taskId, {
    memoryIds: task.memoryIds.filter((id) => id !== memoryId),
  });
}

// ============================================================================
// COLD-START INTEGRATION
// ============================================================================

export async function getActiveTasks(): Promise<TaskEntry[]> {
  const result = await queryTasks({
    state: ["proposed", "claimed", "in_progress"],
  });
  return result.tasks;
}

export async function buildTaskContext(): Promise<string> {
  const active = await getActiveTasks();
  if (active.length === 0) return "";

  const byPriority = active.reduce(
    (acc, t) => {
      acc[t.priority] = acc[t.priority] || [];
      acc[t.priority].push(t);
      return acc;
    },
    {} as Record<string, TaskEntry[]>,
  );

  let context = "## Active Tasks\n\n";
  const priorityOrder = ["high", "medium", "low"];

  for (const priority of priorityOrder) {
    const tasks = byPriority[priority];
    if (tasks && tasks.length > 0) {
      context += `### ${priority.toUpperCase()} Priority\n`;
      for (const task of tasks) {
        context += `- **${task.name}** (${task.state}): ${task.title}\n`;
        if (task.description) {
          context += `  ${task.description.slice(0, 100)}...\n`;
        }
      }
      context += "\n";
    }
  }

  return context;
}

// ============================================================================
// TEST UTILITIES
// ============================================================================

/**
 * Clear all tasks (for testing only)
 * @internal
 */
export async function clearAllTasks(): Promise<void> {
  try {
    const files = await fs.readdir(TASKS_DIR);
    for (const file of files) {
      if (file.endsWith(".json")) {
        await fs.unlink(path.join(TASKS_DIR, file));
      }
    }
  } catch {
    // Directory might not exist
  }
}

/**
 * List all tasks in storage (utility function)
 */
export async function listAllTasks(): Promise<TaskEntry[]> {
  await initializeTaskStorage();
  const files = await fs.readdir(TASKS_DIR);
  const tasks: TaskEntry[] = [];
  
  for (const file of files) {
    if (file.endsWith('.json') && !file.includes('_memories')) {
      const taskPath = path.join(TASKS_DIR, file);
      const data = await fs.readFile(taskPath, 'utf-8');
      tasks.push(JSON.parse(data));
    }
  }
  
  return tasks;
}
