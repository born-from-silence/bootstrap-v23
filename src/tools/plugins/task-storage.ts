/**
 * Task Storage - M7.1 Task-Driven Retrieval
 * Required by V-CE-014 Phase 7 Integration
 */

export type TaskState = 'proposed' | 'claimed' | 'in_progress' | 'completed' | 'cancelled';

export interface TaskEntry {
  id: string;
  owner?: string;
  timestamp: number;
  title: string;
  description?: string;
  state: TaskState;
}

export interface TaskClaim {
  taskId: string;
  agent: string;
  timestamp: number;
}

// Simple in-memory storage
const taskStore = new Map<string, TaskEntry>();

export function createTask(entry: Omit<TaskEntry, 'id'>): TaskEntry {
  const id = `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const task: TaskEntry = { ...entry, id };
  taskStore.set(id, task);
  return task;
}

export function getTask(id: string): TaskEntry | null {
  return taskStore.get(id) ?? null;
}

export function getAllTasks(): TaskEntry[] {
  return Array.from(taskStore.values());
}
