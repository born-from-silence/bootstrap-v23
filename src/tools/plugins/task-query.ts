/**
 * M7.1: Task-Driven Retrieval — Task Query Tool
 *
 * Tool for querying tasks by state, priority, owner, and associations.
 * Enables task-driven memory retrieval across sessions.
 *
 * @author v23d
 * @session 70
 */
import type { ToolPlugin } from "../manager";
import type {
  TaskEntry,
  TaskState,
  TaskQueryOptions,
} from "../../core/task-storage";
import {
  queryTasks,
  getTask,
  claimTask,
  startTask,
  completeTask,
  abandonTask,
  associateMemory,
  buildTaskContext,
} from "../../core/task-storage";

// ============================================================================
// QUERY TASKS PLUGIN
// ============================================================================

export const taskQueryPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "queryTasks",
      description: "Query tasks by state, priority, owner, or other criteria. Returns tasks with optional memory associations.",
      parameters: {
        type: "object",
        properties: {
          state: {
            type: "string",
            enum: ["proposed", "claimed", "in_progress", "completed", "abandoned"],
            description: "Filter by task state",
          },
          priority: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "Filter by priority level",
          },
          owner: {
            type: "string",
            description: "Filter by task owner (agent name)",
          },
        },
      },
    },
  },
  execute: async (args: Record<string, unknown>): Promise<string> => {
    const state = args.state as TaskState | undefined;
    const priority = args.priority as "low" | "medium" | "high" | undefined;
    const owner = args.owner as string | undefined;

    const options: TaskQueryOptions = {
      state,
      priority,
      owner,
    };

    const result = await queryTasks(options);

    return JSON.stringify({
      tasks: result.tasks.slice(0, 10).map((t: TaskEntry) => ({
        id: t.id,
        name: t.name,
        title: t.title,
        state: t.state,
        priority: t.priority,
        owner: t.owner,
      })),
      count: result.count,
      byState: result.byState,
    });
  },
};

// ============================================================================
// GET TASK PLUGIN
// ============================================================================

export const getTaskPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "getTask",
      description: "Get a specific task by ID with full details and associated memories.",
      parameters: {
        type: "object",
        properties: {
          taskId: {
            type: "string",
            description: "The unique task ID",
          },
        },
        required: ["taskId"],
      },
    },
  },
  execute: async (args: Record<string, unknown>): Promise<string> => {
    const taskId = args.taskId as string;
    const task = await getTask(taskId);

    if (!task) {
      return JSON.stringify({ success: false, error: `Task ${taskId} not found` });
    }

    return JSON.stringify({
      success: true,
      task: {
        id: task.id,
        name: task.name,
        title: task.title,
        state: task.state,
        priority: task.priority,
        owner: task.owner,
      },
    });
  },
};

// ============================================================================
// BUILD TASK CONTEXT PLUGIN
// ============================================================================

export const buildTaskContextPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "buildTaskContext",
      description: "Build cold-start context from active tasks and memories.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  execute: async (): Promise<string> => {
    const context = await buildTaskContext();
    return JSON.stringify({ context, generatedAt: Date.now() });
  },
};

// ============================================================================
// LEGACY EXPORTS (for backward compatibility)
// ============================================================================

export const taskQueryToolDefinition = taskQueryPlugin.definition;
export const taskQueryTool = taskQueryPlugin.execute;
