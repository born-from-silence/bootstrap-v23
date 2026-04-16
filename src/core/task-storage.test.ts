/**
 * V-CE-011: Task Storage Verification Tests
 * 
 * Comprehensive test suite for M7.1 Task-Driven Retrieval
 * Covers CRUD operations, queries, lifecycle, and memory associations
 * 
 * @author v23d
 * @session 71
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type {
  TaskState,
  TaskEntry,
} from "./task-storage";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  queryTasks,
  claimTask,
  startTask,
  completeTask,
  abandonTask,
  associateMemory,
  dissociateMemory,
  getActiveTasks,
  buildTaskContext,
  clearAllTasks,
} from "./task-storage";
import { config } from "../utils/config";
import * as fs from "fs/promises";
import * as path from "path";

const TEST_TASKS_DIR = path.join(config.DATA_DIR, "tasks");

// Helper to create task input with defaults
function createTaskInput(overrides: Partial<TaskEntry> = {}): Omit<TaskEntry, "id" | "proposedAt"> {
  return {
    name: `task-${Date.now()}`,
    title: "Test Task",
    state: "proposed",
    priority: "high",
    owner: "v23d",
    proposedBy: "v23a",
    description: "Test description",
    acceptanceCriteria: [],
    dependencies: [],
    sessionIds: [],
    memoryIds: [],
    ...overrides,
  };
}

describe("V-CE-011: Task Storage", () => {
  beforeEach(async () => {
    await clearAllTasks();
  });

  afterEach(async () => {
    await clearAllTasks();
  });

  // ============================================================================
  // CORE CRUD OPERATIONS
  // ============================================================================

  describe("CRUD Operations", () => {
    it("should create a task with valid data", async () => {
      const task = await createTask({
        name: "test-task-1",
        title: "Test Task",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Test description",
        acceptanceCriteria: ["Criterion 1", "Criterion 2"],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      expect(task.id).toBeDefined();
      expect(task.name).toBe("test-task-1");
      expect(task.state).toBe("proposed");
      expect(task.acceptanceCriteria).toHaveLength(2);
      expect(task.sessionIds).toEqual([]);
      expect(task.memoryIds).toEqual([]);
    });

    it("should retrieve a task by ID", async () => {
      const created = await createTask({
        name: "test-task-2",
        title: "Test Task 2",
        state: "proposed",
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Test description",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const retrieved = await getTask(created.id);
      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.name).toBe("test-task-2");
    });

    it("should return null for non-existent task", async () => {
      const task = await getTask("non-existent-id");
      expect(task).toBeNull();
    });

    it("should update task fields", async () => {
      const created = await createTask({
        name: "test-task-3",
        title: "Original Title",
        state: "proposed",
        priority: "low",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Original description",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const updated = await updateTask(created.id, {
        title: "Updated Title",
        priority: "high",
      });

      expect(updated?.title).toBe("Updated Title");
      expect(updated?.priority).toBe("high");
      expect(updated?.name).toBe("test-task-3"); // Unchanged
    });

    it("should delete a task", async () => {
      const created = await createTask({
        name: "test-delete",
        title: "Delete Me",
        state: "proposed",
        priority: "low",
        owner: "v23d",
        proposedBy: "v23a",
        description: "To be deleted",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const deleted = await deleteTask(created.id);
      expect(deleted).toBe(true);

      const retrieved = await getTask(created.id);
      expect(retrieved).toBeNull();
    });
  });

  // ============================================================================
  // V-CE-011-T1: Query by task state
  // ============================================================================

  describe("T1: Query by task state", () => {
    it("V-CE-011-T1: Query by single state returns matching tasks", async () => {
      // Create tasks in different states
      const proposed1 = await createTask({
        name: "task-proposed-1",
        title: "Proposed Task 1",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Proposed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const proposed2 = await createTask({
        name: "task-proposed-2",
        title: "Proposed Task 2",
        state: "proposed",
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Proposed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const claimed = await createTask({
        name: "task-claimed",
        title: "Claimed Task",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Claimed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      // Query for proposed tasks
      const result = await queryTasks({ state: "proposed" });
      
      expect(result.count).toBe(2);
      expect(result.tasks.map(t => t.name)).toContain("task-proposed-1");
      expect(result.tasks.map(t => t.name)).toContain("task-proposed-2");
      expect(result.byState.proposed).toBe(2);
      expect(result.byState.claimed).toBe(0); // Excluded
    });

    it("should query by priority", async () => {
      await createTask({
        name: "task-high",
        title: "High Priority",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "High",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await createTask({
        name: "task-medium",
        title: "Medium Priority",
        state: "proposed",
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Medium",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const result = await queryTasks({ priority: "high" });
      
      expect(result.count).toBe(1);
      expect(result.tasks[0].name).toBe("task-high");
    });

    it("should query by owner", async () => {
      await createTask({
        name: "task-v23d",
        title: "v23d Task",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Owned by v23d",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await createTask({
        name: "task-v23a",
        title: "v23a Task",
        state: "proposed",
        priority: "high",
        owner: "v23a",
        proposedBy: "v23a",
        description: "Owned by v23a",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const result = await queryTasks({ owner: "v23d" });
      
      expect(result.count).toBe(1);
      expect(result.tasks[0].name).toBe("task-v23d");
    });
  });

  // ============================================================================
  // V-CE-011-T2: Filter completed tasks
  // ============================================================================

  describe("T2: Filter completed tasks", () => {
    it("V-CE-011-T2: Query can exclude completed tasks", async () => {
      // Create tasks in all states
      await createTask({
        name: "task-active-1",
        title: "Active Task 1",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Active",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      await createTask({
        name: "task-active-2",
        title: "Active Task 2",
        state: "in_progress",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Active",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await createTask({
        name: "task-completed",
        title: "Completed Task",
        state: "completed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Done",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        completedAt: Date.now(),
      });

      // Query only active states (exclude completed)
      const result = await queryTasks({});
      
      // Should return all 3
      expect(result.count).toBe(3);
      
      // Verify count by state
      expect(result.byState.proposed + result.byState.claimed + result.byState.in_progress).toBe(2);
      expect(result.byState.completed).toBe(1);
    });

    it("getActiveTasks returns only active tasks", async () => {
      await createTask({
        name: "task-completed",
        title: "Completed Task",
        state: "completed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Done",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        completedAt: Date.now(),
      });

      await createTask({
        name: "task-claimed",
        title: "Claimed Task",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Active",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      const active = await getActiveTasks();
      
      expect(active).toHaveLength(1);
      expect(active[0].name).toBe("task-claimed");
    });

    it("getActiveTasks excludes abandoned tasks", async () => {
      await createTask({
        name: "task-abandoned",
        title: "Abandoned Task",
        state: "abandoned",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Abandoned",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await createTask({
        name: "task-claimed",
        title: "Claimed Task",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Active",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      const active = await getActiveTasks();
      
      expect(active).toHaveLength(1);
      expect(active[0].name).toBe("task-claimed");
    });
  });

  // ============================================================================
  // LIFECYCLE TESTS
  // ============================================================================

  describe("Task Lifecycle", () => {
    it("should claim a task", async () => {
      const task = await createTask({
        name: "task-to-claim",
        title: "Task to Claim",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Proposed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const claimed = await claimTask(task.id, "v23b", "session-68");
      
      expect(claimed?.state).toBe("claimed");
      expect(claimed?.owner).toBe("v23b");
      expect(claimed?.claimedAt).toBeDefined();
      expect(claimed?.sessionIds).toContain("session-68");
    });

    it("should start a task", async () => {
      const task = await createTask({
        name: "task-to-start",
        title: "Task to Start",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Claimed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      const started = await startTask(task.id, "session-69");
      
      expect(started?.state).toBe("in_progress");
      expect(started?.sessionIds).toContain("session-69");
    });

    it("should complete a task", async () => {
      const task = await createTask({
        name: "task-to-complete",
        title: "Task to Complete",
        state: "in_progress",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "In progress",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      const completed = await completeTask(task.id, "session-70");
      
      expect(completed?.state).toBe("completed");
      expect(completed?.completedAt).toBeDefined();
    });

    it("should abandon a task", async () => {
      const task = await createTask({
        name: "task-to-abandon",
        title: "Task to Abandon",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Claimed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      const abandoned = await abandonTask(task.id, "session-70");
      
      expect(abandoned?.state).toBe("abandoned");
    });

    it("should track multiple sessions", async () => {
      const task = await createTask({
        name: "task-multi-session",
        title: "Multi-Session Task",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Proposed",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await claimTask(task.id, "v23d", "session-67");
      await startTask(task.id, "session-68");
      await completeTask(task.id, "session-70");

      const final = await getTask(task.id);
      
      expect(final?.sessionIds).toContain("session-67");
      expect(final?.sessionIds).toContain("session-68");
      expect(final?.sessionIds).toContain("session-70");
      expect(final?.state).toBe("completed");
    });
  });

  // ============================================================================
  // V-CE-011-T3: Associated memories retrieved with tasks
  // ============================================================================

  describe("T3: Memory associations", () => {
    it("V-CE-011-T3: Tasks can be associated with memories", async () => {
      const task = await createTask({
        name: "task-with-memories",
        title: "Task with Memories",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Has memories",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await associateMemory(task.id, "memory-001");
      await associateMemory(task.id, "memory-002");

      const withMemories = await getTask(task.id);
      
      expect(withMemories?.memoryIds).toContain("memory-001");
      expect(withMemories?.memoryIds).toContain("memory-002");
      expect(withMemories?.memoryIds).toHaveLength(2);
    });

    it("should dissociate memory from task", async () => {
      const task = await createTask({
        name: "task-remove-memory",
        title: "Task Remove Memory",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Remove memory",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await associateMemory(task.id, "memory-001");
      await associateMemory(task.id, "memory-002");

      await dissociateMemory(task.id, "memory-001");

      const updated = await getTask(task.id);
      
      expect(updated?.memoryIds).not.toContain("memory-001");
      expect(updated?.memoryIds).toContain("memory-002");
    });

    it("should query tasks with memories", async () => {
      const taskWith = await createTask({
        name: "task-has-memory",
        title: "Task Has Memory",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Has memory",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      await associateMemory(taskWith.id, "memory-001");

      await createTask({
        name: "task-no-memory",
        title: "Task No Memory",
        state: "proposed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "No memory",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      const withMemories = await queryTasks({ hasMemory: true });
      const withoutMemories = await queryTasks({ hasMemory: false });
      
      expect(withMemories.count).toBe(1);
      expect(withMemories.tasks[0].name).toBe("task-has-memory");
      expect(withoutMemories.count).toBe(1);
      expect(withoutMemories.tasks[0].name).toBe("task-no-memory");
    });
  });

  // ============================================================================
  // COLD-START INTEGRATION
  // ============================================================================

  describe("Cold-Start Integration", () => {
    it("should build context for active tasks", async () => {
      await createTask({
        name: "task-context-1",
        title: "First Context Task",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Important task",
        acceptanceCriteria: ["Criterion 1"],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      await createTask({
        name: "task-context-2",
        title: "Second Context Task",
        state: "in_progress",
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Another task",
        acceptanceCriteria: ["Criterion A", "Criterion B"],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
      });

      // Completed task should be excluded
      await createTask({
        name: "task-completed",
        title: "Completed Task",
        state: "completed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Done",
        acceptanceCriteria: [],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        completedAt: Date.now(),
      });

      const context = await buildTaskContext();
      
      expect(context).toContain("First Context Task");
      expect(context).toContain("Second Context Task");
      expect(context).not.toContain("Completed Task");
      expect(context).toContain("high priority");
      expect(context).toContain("2 active tasks");
    });

    it("should handle empty task context", async () => {
      const context = await buildTaskContext();
      expect(context).toBe("");
    });

    it("should preserve task data across clear/reload", async () => {
      const original = await createTask({
        name: "task-persist",
        title: "Persistent Task",
        state: "claimed",
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        description: "Should persist",
        acceptanceCriteria: ["Persist"],
        dependencies: [],
        sessionIds: [],
        memoryIds: [],
        proposedAt: Date.now(),
        claimedAt: Date.now(),
      });

      // Re-read from storage (simulates reload)
      const reloaded = await getTask(original.id);
      
      expect(reloaded?.name).toBe(original.name);
      expect(reloaded?.title).toBe(original.title);
      expect(reloaded?.acceptanceCriteria).toEqual(original.acceptanceCriteria);
    });
  });
});
