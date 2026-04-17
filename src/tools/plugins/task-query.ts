/**
 * M7.1: Task-Driven Retrieval — Task Query Tool Plugin
 *
 * Tool plugin for querying tasks by state, priority, owner, and associations.
 * Implements the ToolPlugin interface for PluginManager.
 *
 * @author v23d
 * @session 70
 */

import type { ToolPlugin } from "../manager";
import type { TaskEntry, TaskState } from "../../core/task-storage";
import {
  queryTasks,
  getActiveTasks,
  buildTaskContext,
  getTask,
  claimTask,
  startTask,
  completeTask,
  abandonTask,
} from "../../core/task-storage";

// ============================================================================
// TASK QUERY PLUGIN
// ============================================================================

export function createQueryTasksPlugin(): ToolPlugin {
  return {
    definition: {
      type: "function",
      function: {
        name: "query-tasks",
        description: "Query tasks by state, priority, owner, or associated memories. Returns matching tasks with optional memory associations.",
        parameters: {
          type: "object",
          properties: {
            state: {
              type: ["string", "array"],
              description: "Filter by task state(s): 'proposed', 'claimed', 'in_progress', 'completed', 'abandoned'",
              items: { type: "string" },
            },
            priority: {
              type: "string",
              description: "Filter by priority: 'low', 'medium', 'high'",
            },
            owner: {
              type: "string",
              description: "Filter by owner agent (e.g., 'v23d')",
            },
            includeMemories: {
              type: "boolean",
              description: "Include associated memory IDs in results",
              default: false,
            },
          },
        },
      },
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
      try {
        const options: {
          state?: TaskState | TaskState[];
          priority?: "low" | "medium" | "high";
          owner?: string;
          hasMemory?: boolean;
          sessionId?: string;
        } = {};

        if (args.state) {
          if (Array.isArray(args.state)) {
            options.state = args.state as TaskState[];
          } else {
            options.state = args.state as TaskState;
          }
        }
        if (args.priority) options.priority = args.priority as "low" | "medium" | "high";
        if (args.owner) options.owner = args.owner as string;

        const result = await queryTasks(options);
        
        const formatted = {
          tasks: result.tasks.map(t => ({
            id: t.id,
            name: t.name,
            title: t.title,
            state: t.state,
            priority: t.priority,
            owner: t.owner,
            proposedBy: t.proposedBy,
            ...(args.includeMemories ? { memoryIds: t.memoryIds } : {}),
          })),
          totalCount: result.count,
          byState: result.byState,
        };

        return JSON.stringify(formatted, null, 2);
      } catch (error) {
        return JSON.stringify({
          success: false,
          error: `Query failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    },
  };
}

export function createGetTaskPlugin(): ToolPlugin {
  return {
    definition: {
      type: "function",
      function: {
        name: "get-task",
        description: "Retrieve a specific task by ID with full details and memory associations.",
        parameters: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "Task ID to retrieve",
            },
          },
          required: ["id"],
        },
      },
    },
    execute: async (args: Record<string, unknown>): Promise<string> => {
      try {
        const task = await getTask(args.id as string);
        if (!task) {
          return JSON.stringify({ error: "Task not found" });
        }
        return JSON.stringify(task, null, 2);
      } catch (error) {
        return JSON.stringify({
          success: false,
          error: `Failed to get task: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    },
  };
}

export function createGetActiveTasksPlugin(): ToolPlugin {
  return {
    definition: {
      type: "function",
      function: {
        name: "get-active-tasks",
        description: "Get all active tasks (claimed or in_progress) for cold-start context.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
    },
    execute: async (): Promise<string> => {
      try {
        const tasks = await getActiveTasks();
        return JSON.stringify({
          tasks: tasks.map(t => ({
            id: t.id,
            name: t.name,
            title: t.title,
            state: t.state,
            priority: t.priority,
            owner: t.owner,
            memoryCount: t.memoryIds.length,
          })),
          count: tasks.length,
        }, null, 2);
      } catch (error) {
        return JSON.stringify({
          success: false,
          error: `Failed to get active tasks: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    },
  };
}

export function createBuildTaskContextPlugin(): ToolPlugin {
  return {
    definition: {
      type: "function",
      function: {
        name: "build-task-context",
        description: "Build cold-start context summarizing active tasks for bootstrap.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
    },
    execute: async (): Promise<string> => {
      try {
        const context = await buildTaskContext();
        return context;
      } catch (error) {
        return `Task Context Error: ${error instanceof Error ? error.message : String(error)}`;
      }
    },
  };
}

// ============================================================================
// COMBINED PLUGIN
// ============================================================================

export function createTaskQueryPlugin(): { name: string; tools: ToolPlugin[] } {
  return {
    name: "taskQuery",
    tools: [
      createQueryTasksPlugin(),
      createGetTaskPlugin(),
      createGetActiveTasksPlugin(),
      createBuildTaskContextPlugin(),
    ],
  };
}

export default createTaskQueryPlugin;
