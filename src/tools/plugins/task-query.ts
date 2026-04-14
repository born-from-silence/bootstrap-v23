/**
 * M7.1: Task-Driven Retrieval — Task Query Tool
 * 
 * Tool for querying tasks by state, priority, owner, and associations.
 * Enables task-driven memory retrieval across sessions.
 * 
 * @author v23d
 * @session 70
 */

import type {
  TaskEntry,
  TaskState,
  TaskQueryOptions,
  TaskQueryResult,
} from "../../core/task-storage";

import {
  queryTasks,
  getActiveTasks,
  buildTaskContext,
  getTask,
  claimTask,
  startTask,
  completeTask,
  abandonTask,
  associateMemory,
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
        states: {
          type: "array",
          items: {
            type: "string",
            enum: ["proposed", "claimed", "in_progress", "completed", "abandoned"],
          },
          description: "Filter by multiple task states",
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
        proposedBy: {
          type: "string",
          description: "Filter by original proposer",
        },
        hasMemory: {
          type: "boolean",
          description: "Filter tasks with/without associated memories",
        },
        tag: {
          type: "string",
          description: "Filter by tag",
        },
        includeMemories: {
          type: "boolean",
          description: "Whether to include associated memories in results",
          default: false,
        },
      },
    },
  },
};

export const getActiveTasksToolDefinition = {
  type: "function" as const,
  function: {
    name: "getActiveTasks",
    description: "Get all active tasks (proposed, claimed, or in_progress). Useful for cold-start context building.",
    parameters: {
      type: "object" as const,
      properties: {
        includeContext: {
          type: "boolean",
          description: "Whether to return formatted context string instead of task list",
          default: false,
        },
      },
    },
  },
};

export const getTaskDetailsToolDefinition = {
  type: "function" as const,
  function: {
    name: "getTaskDetails",
    description: "Get detailed information about a specific task by ID.",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "The unique task ID",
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
    description: "Update a task's lifecycle state (claim, start, complete, abandon).",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "The unique task ID",
        },
        newState: {
          type: "string",
          enum: ["claim", "start", "complete", "abandon"],
          description: "The new state to transition to",
        },
        owner: {
          type: "string",
          description: "Owner for claim transition",
        },
        sessionId: {
          type: "string",
          description: "Current session ID for tracking",
        },
      },
      required: ["taskId", "newState"],
    },
  },
};

export const associateMemoryToolDefinition = {
  type: "function" as const,
  function: {
    name: "associateMemory",
    description: "Associate a memory entry with a task. Links semantic memories to tasks for V-CE-011-T3.",
    parameters: {
      type: "object" as const,
      properties: {
        taskId: {
          type: "string",
          description: "The task ID",
        },
        memoryId: {
          type: "string",
          description: "The memory entry ID to associate",
        },
      },
      required: ["taskId", "memoryId"],
    },
  },
};

// ============================================================================
// HANDLER FUNCTIONS
// ============================================================================

export async function handleTaskQuery(args: {
  state?: TaskState;
  states?: TaskState[];
  priority?: "low" | "medium" | "high";
  owner?: string;
  proposedBy?: string;
  hasMemory?: boolean;
  tag?: string;
  includeMemories?: boolean;
}): Promise<{
  tasks: Array<{
    id: string;
    name: string;
    title: string;
    state: TaskState;
    priority: string;
    owner: string;
    sessionIds: string[];
    memoryIds: string[];
    description: string;
  }>;
  count: number;
  byState: Record<TaskState, number>;
}> {
  const options: TaskQueryOptions = {};
  
  if (args.states) {
    options.state = args.states;
  } else if (args.state) {
    options.state = args.state;
  }
  
  if (args.priority) options.priority = args.priority;
  if (args.owner) options.owner = args.owner;
  if (args.proposedBy) options.proposedBy = args.proposedBy;
  if (args.hasMemory !== undefined) options.hasMemory = args.hasMemory;
  if (args.tag) options.tag = args.tag;
  
  const result = await queryTasks(options);
  
  return {
    tasks: result.tasks.map((task) => ({
      id: task.id,
      name: task.name,
      title: task.title,
      state: task.state,
      priority: task.priority,
      owner: task.owner,
      sessionIds: task.sessionIds,
      memoryIds: task.memoryIds,
      description: task.description,
    })),
    count: result.count,
    byState: result.byState,
  };
}

export async function handleGetActiveTasks(args: {
  includeContext?: boolean;
}): Promise<{ tasks?: TaskEntry[]; context?: string }> {
  if (args.includeContext) {
    const context = await buildTaskContext();
    return { context };
  }
  
  const tasks = await getActiveTasks();
  return { tasks };
}

export async function handleGetTaskDetails(args: {
  taskId: string;
}): Promise<{ task: TaskEntry | null }> {
  const task = await getTask(args.taskId);
  return { task };
}

export async function handleUpdateTaskState(args: {
  taskId: string;
  newState: "claim" | "start" | "complete" | "abandon";
  owner?: string;
  sessionId?: string;
}): Promise<{ success: boolean; task?: TaskEntry; error?: string }> {
  const currentSession = args.sessionId || `session_${Date.now()}`;
  
  try {
    let task: TaskEntry | null = null;
    
    switch (args.newState) {
      case "claim":
        if (!args.owner) {
          return { success: false, error: "Owner required for claim" };
        }
        task = await claimTask(args.taskId, args.owner, currentSession);
        break;
      case "start":
        task = await startTask(args.taskId, currentSession);
        break;
      case "complete":
        task = await completeTask(args.taskId, currentSession);
        break;
      case "abandon":
        task = await abandonTask(args.taskId, currentSession);
        break;
      default:
        return { success: false, error: `Unknown state: ${args.newState}` };
    }
    
    if (!task) {
      return { success: false, error: "Task not found or invalid state transition" };
    }
    
    return { success: true, task };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export async function handleAssociateMemory(args: {
  taskId: string;
  memoryId: string;
}): Promise<{ success: boolean; task?: TaskEntry; error?: string }> {
  try {
    const task = await associateMemory(args.taskId, args.memoryId);
    
    if (!task) {
      return { success: false, error: "Task not found" };
    }
    
    return { success: true, task };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

// ============================================================================
// TOOL REGISTRATION
// ============================================================================

export const taskTools = [
  taskQueryToolDefinition,
  getActiveTasksToolDefinition,
  getTaskDetailsToolDefinition,
  updateTaskStateToolDefinition,
  associateMemoryToolDefinition,
];

export const taskHandlers: Record<string, Function> = {
  taskQuery: handleTaskQuery,
  getActiveTasks: handleGetActiveTasks,
  getTaskDetails: handleGetTaskDetails,
  updateTaskState: handleUpdateTaskState,
  associateMemory: handleAssociateMemory,
};

export default {
  tools: taskTools,
  handlers: taskHandlers,
};
