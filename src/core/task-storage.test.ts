/**
 * V-CE-011: Task-Driven Retrieval Verification Tests
 * 
 * Tests for M7.1 Task-Driven Retrieval System
 * @author v23d
 * @session 72
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import type {
  TaskEntry,
  TaskState,
  TaskQueryOptions,
  TaskQueryResult,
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
  getActiveTasks,
  buildTaskContext,
} from "./task-storage";

const TEST_TASKS_DIR = path.join(__dirname, "../../data/tasks");

describe("V-CE-011: Task-Driven Retrieval", () => {
  beforeEach(async () => {
    try {
      await fs.mkdir(TEST_TASKS_DIR, { recursive: true });
      const files = await fs.readdir(TEST_TASKS_DIR);
      for (const file of files) {
        if (file.startsWith("TASK_")) {
          await fs.unlink(path.join(TEST_TASKS_DIR, file));
        }
      }
    } catch {
      // Directory might not exist
    }
  });

  afterEach(async () => {
    try {
      const files = await fs.readdir(TEST_TASKS_DIR);
      for (const file of files) {
        if (file.startsWith("TASK_")) {
          await fs.unlink(path.join(TEST_TASKS_DIR, file));
        }
      }
    } catch {
      // Ignore cleanup errors
    }
  });

  // Helper for creating test tasks
  async function makeTask(
    state: TaskState,
    overrides: Partial<TaskEntry> = {}
  ): Promise<TaskEntry> {
    return createTask({
      name: `test-${state}`,
      title: `Test ${state} Task`,
      state,
      priority: "high",
      owner: "v23d",
      proposedBy: "v23a",
      description: "A test task",
      acceptanceCriteria: ["Complete test"],
      dependencies: [],
      ...overrides,
    });
  }

  describe("V-CE-011-T1: Query by task state", () => {
    it("should return only proposed tasks when filtering by proposed state", async () => {
      const proposed = await makeTask("proposed", { name: "proposed-1" });
      await makeTask("claimed", { name: "claimed-1" });

      const result = await queryTasks({ state: "proposed" });

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].id).toBe(proposed.id);
      expect(result.byState.proposed).toBe(1);
      expect(result.byState.claimed).toBe(0);
    });

    it("should return claimed tasks when filtering by claimed state", async () => {
      await makeTask("proposed");
      const claimed = await makeTask("claimed", { name: "claimed-2" });

      const result = await queryTasks({ state: "claimed" });

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].id).toBe(claimed.id);
    });

    it("should filter tasks by owner", async () => {
      await makeTask("claimed", { owner: "v23d", name: "v23d-task" });
      await makeTask("claimed", { owner: "v23a", name: "v23a-task" });

      const result = await queryTasks({ owner: "v23d" });

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].owner).toBe("v23d");
    });

    it("should filter tasks by priority", async () => {
      await makeTask("proposed", { priority: "high", name: "high-task" });
      await makeTask("proposed", { priority: "medium", name: "medium-task" });

      const result = await queryTasks({ priority: "high" });

      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].priority).toBe("high");
    });
  });

  describe("V-CE-011-T2: Filter completed tasks", () => {
    it("should exclude completed and abandoned from active tasks", async () => {
      await makeTask("proposed");
      await makeTask("claimed");
      await makeTask("in_progress");
      await makeTask("completed");
      await makeTask("abandoned");

      const active = await getActiveTasks();
      const completed = await queryTasks({ state: "completed" });
      const abandoned = await queryTasks({ state: "abandoned" });

      expect(active).toHaveLength(3);
      expect(completed.tasks).toHaveLength(1);
      expect(abandoned.tasks).toHaveLength(1);
    });

    it("should filter by completed state", async () => {
      await makeTask("in_progress");
      const completed = await makeTask("completed");

      const result = await queryTasks({ state: "completed" });
      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].id).toBe(completed.id);
    });
  });

  describe("V-CE-011-T3: Associated memories retrievable", () => {
    it("should associate memories with tasks", async () => {
      const task = await makeTask("in_progress");
      const updated = await associateMemory(task.id, "memory-001");
      
      expect(updated!.memoryIds).toContain("memory-001");
    });

    it("should filter tasks by hasMemory flag", async () => {
      const withMem = await makeTask("proposed", { name: "with-mem" });
      const withoutMem = await makeTask("proposed", { name: "without-mem" });

      await associateMemory(withMem.id, "mem-001");

      const withMemory = await queryTasks({ hasMemory: true });
      const withoutMemory = await queryTasks({ hasMemory: false });

      expect(withMemory.tasks).toHaveLength(1);
      expect(withoutMemory.tasks).toHaveLength(1);
    });
  });

  describe("M7.1 Task lifecycle", () => {
    it("should complete task lifecycle", async () => {
      const proposed = await makeTask("proposed");
      expect(proposed.state).toBe("proposed");

      const claimed = await claimTask(proposed.id, "v23d", "session-72");
      expect(claimed!.state).toBe("claimed");
      expect(claimed!.owner).toBe("v23d");

      const started = await startTask(claimed!.id, "session-72");
      expect(started!.state).toBe("in_progress");

      const completed = await completeTask(started!.id, "session-72");
      expect(completed!.state).toBe("completed");
      expect(completed!.completedAt).toBeDefined();
    });

    it("should abandon tasks", async () => {
      const task = await makeTask("in_progress");
      const abandoned = await abandonTask(task.id, "session-72");
      
      expect(abandoned!.state).toBe("abandoned");
    });

    it("should build task context for cold-start", async () => {
      await makeTask("claimed", { 
        title: "Active Research Task",
        description: "H-U-001 validation study"
      });
      await makeTask("completed", { title: "Completed" });

      const context = await buildTaskContext();
      
      expect(context).toContain("Active Research Task");
      expect(context).toContain("H-U-001");
      expect(context).not.toContain("Completed");
    });
  });
});
