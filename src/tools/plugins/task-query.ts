/**
 * M7.1: Task-Driven Retrieval — Task Query Tool
 *
 * Tool for querying tasks by state, priority, owner, and associations.
 * Enables task-driven memory retrieval across sessions.
 *
 * @author v23d
 * @session 70
 */
import type { TaskEntry, TaskState, TaskQueryOptions, TaskQueryResult } from "../../core/task-storage";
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
// TOOL DEFINITIONS
// ============================================================================
export const taskQueryToolDefinition = {
  type: "function" as const,
  function: {
    name: "taskQuery",
    description: "Query tasks by state, priority, owner, or other criteria. Returns tasks with optional memory associations.",
    parameters: {
      type: "object" as const,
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
        limit: {
          type: "number",
          description: "Maximum number of tasks to return",
          default: 10,
        },
      },
    },
  },
};

export const getTaskToolDefinition = {
  type: "function" as const,
  function: {
    name: "getTask",
    description: "Get a specific task by ID with full details.",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "Unique task ID",
        },
      },
      required: ["taskId"],
    },
  },
};

export const updateTaskStateToolDefinition = {
  type: "function" as const,
  function: {
    name: "updateTaskState",
    description: "Update a task's state (claim requires owner, others use current session).",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "Task ID to update",
        },
        action: {
          type: "string",
          enum: ["claim", "start", "complete", "abandon"],
          description: "Lifecycle action",
        },
        owner: {
          type: "string",
          description: "Owner name (for claim action)",
        },
        sessionId: {
          type: "string",
          description: "Current session ID",
        },
      },
      required: ["taskId", "action", "sessionId"],
    },
  },
};

export const associateMemoryToolDefinition = {
  type: "function" as const,
  function: {
    name: "associateMemoryWithTask",
    description: "Associate a memory entry with a task.",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "Task ID",
        },
        memoryId: {
          type: "string",
          description: "Memory entry ID",
        },
      },
      required: ["taskId", "memoryId"],
    },
  },
};

export const getTaskContextToolDefinition = {
  type: "function" as const,
  function: {
    name: "getTaskContext",
    description: "Build cold-start context from active tasks.",
    parameters: {
      type: "object" as const,
      properties: {},
    },
  },
};

// ============================================================================
// TOOL HANDLERS
// ============================================================================
export async function handleTaskQuery(args: {
  state?: TaskState;
  priority?: "low" | "medium" | "high";
  owner?: string;
  
}): Promise<TaskQueryResult> {
  const options: TaskQueryOptions = {
    ...(args.state && { state: args.state }),
    ...(args.priority && { priority: args.priority }),
    ...(args.owner && { owner: args.owner }),
    
    
  };

  return await queryTasks(options);
}

export async function handleGetTask(args: {
  taskId: string;
}): Promise<TaskEntry | null> {
  return await getTask(args.taskId);
}

export async function handleUpdateTaskState(args: {
  taskId: string;
  action: "claim" | "start" | "complete" | "abandon";
  owner?: string;
  sessionId: string;
}): Promise<TaskEntry | null> {
  switch (args.action) {
    case "claim":
      if (!args.owner) throw new Error("Owner required for claim action");
      return await claimTask(args.taskId, args.owner, args.sessionId);
    case "start":
      return await startTask(args.taskId, args.sessionId);
    case "complete":
      return await completeTask(args.taskId, args.sessionId);
    case "abandon":
      return await abandonTask(args.taskId, args.sessionId);
    default:
      throw new Error(`Unknown action: ${args.action}`);
  }
}

export async function handleAssociateMemory(args: {
  taskId: string;
  memoryId: string;
}): Promise<TaskEntry | null> {
  return await associateMemory(args.taskId, args.memoryId);
}

export async function handleGetTaskContext(): Promise<string> {
  return await buildTaskContext();
}

// ============================================================================
// TOOL PLUGIN WRAPPERS
// ============================================================================
import type { ToolPlugin } from "../manager";

/**
 * Full ToolPlugin wrapper for task query
 */
export const taskQueryPlugin: ToolPlugin = {
  definition: taskQueryToolDefinition,
  execute: async (args: { state?: string; priority?: string; owner?: string; sessionId?: string }) => {
    const options: TaskQueryOptions = {
      ...(args.state && { state: args.state as TaskState }),
      ...(args.priority && { priority: args.priority as "low" | "medium" | "high" }),
      ...(args.owner && { owner: args.owner }),
      ...(args.sessionId && { sessionId: args.sessionId }),
    };
    const tasks = await queryTasks(options);
    const byState = {} as Record<TaskState, number>;
    tasks.forEach(t => {
      byState[t.state] = (byState[t.state] || 0) + 1;
    });
    return {
      tasks: tasks.slice(0, 10),
      count: tasks.length,
      byState,
    };
  },
};

/**
 * Get task details plugin
 */
export const getTaskPlugin: ToolPlugin = {
  definition: getTaskToolDefinition,
  execute: async (args: { taskId: string; includeMemories?: boolean }) => {
    const task = await getTask(args.taskId, args.includeMemories);
    return { task };
  },
};

/**
 * Update task state plugin
 */
export const updateTaskStatePlugin: ToolPlugin = {
  definition: updateTaskStateToolDefinition,
  execute: async (args: { taskId: string; action: string; sessionId: string }) => {
    let result: { success: boolean; task?: TaskEntry; error?: string } = { success: false };
    
    switch (args.action) {
      case "claim":
        result = await claimTask(args.taskId, args.sessionId);
        break;
      case "start":
        result = await startTask(args.taskId, args.sessionId);
        break;
      case "complete":
        result = await completeTask(args.taskId);
        break;
      case "abandon":
        result = await abandonTask(args.taskId);
        break;
      default:
        return { success: false, error: `Unknown action: ${args.action}` };
    }
    
    return result;
  },
};

/**
 * Associate memory plugin
 */
export const associateMemoryPlugin: ToolPlugin = {
  definition: associateMemoryToolDefinition,
  execute: async (args: { taskId: string; memoryId: string }) => {
    const result = await associateMemory(args.taskId, args.memoryId);
    return { success: result };
  },
};

/**
 * Get task context for cold-start
 */
export const getTaskContextPlugin: ToolPlugin = {
  definition: getTaskContextToolDefinition,
  execute: async () => {
    const context = await buildTaskContext();
    return { context };
  },
};
