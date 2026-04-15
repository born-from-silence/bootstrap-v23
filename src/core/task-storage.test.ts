/**
 * V-CE-011: Task-Driven Retrieval Verification Tests
 *
 * @author v23d
 * @session 73
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import type { TaskEntry, TaskState } from "./task-storage";
import {
  createTask,
  getTask,
  updateTask,
  queryTasks,
  claimTask,
  startTask,
  completeTask,
  abandonTask,
  associateMemory,
  getActiveTasks,
  buildTaskContext,
  clearAllTasks,
} from "./task-storage";

describe("V-CE-011: Task-Driven Retrieval", () => {
  // Clean up before all tests
  beforeAll(async () => {
    await clearAllTasks();
  });

  // Clean up before each test to ensure isolation
  beforeEach(async () => {
    await clearAllTasks();
  });

  describe("T1: Query by task state", () => {
    it("should return tasks matching a single state", async () => {
      await createTask({
        name: "task-proposed",
        title: "Proposed Task",
        state: "proposed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "A proposed task",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await createTask({
        name: "task-claimed",
        title: "Claimed Task",
        state: "claimed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        claimedAt: Date.now(),
        sessionIds: ["session_72"],
        memoryIds: [],
        description: "A claimed task",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const result = await queryTasks({ state: "claimed" as TaskState });
      expect(result.tasks.length).toBe(1);
      expect(result.tasks[0].name).toBe("task-claimed");
      expect(result.byState.claimed).toBe(1);
    });

    it("should query by state array", async () => {
      await createTask({
        name: "task-1",
        title: "Proposed Task",
        state: "proposed" as TaskState,
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Test",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await createTask({
        name: "task-2",
        title: "Completed Task",
        state: "completed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        completedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Test",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const result = await queryTasks({ state: ["proposed", "completed"] as TaskState[] });
      expect(result.tasks.length).toBe(2);
    });
  });

  describe("T2: Filter completed tasks", () => {
    it("should exclude completed when filtering", async () => {
      await createTask({
        name: "active-task",
        title: "Active Task",
        state: "claimed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Active task",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await createTask({
        name: "completed-task",
        title: "Completed Task",
        state: "completed" as TaskState,
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        completedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Completed task",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const result = await queryTasks({ state: ["proposed", "claimed", "in_progress"] as TaskState[] });
      expect(result.tasks.length).toBe(1);
      expect(result.tasks[0].name).toBe("active-task");
    });

    it("getActiveTasks should return non-completed tasks", async () => {
      await createTask({
        name: "active",
        title: "Active",
        state: "in_progress" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        startedAt: Date.now(),
        sessionIds: ["s1"],
        memoryIds: [],
        description: "Active",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await createTask({
        name: "done",
        title: "Done",
        state: "completed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        completedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Done",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const active = await getActiveTasks();
      expect(active.length).toBe(1);
      expect(active[0].name).toBe("active");
    });
  });

  describe("T3: Retrieve associated memories", () => {
    it("should retrieve tasks with memory associations", async () => {
      const task = await createTask({
        name: "mem-task",
        title: "Task with Memories",
        state: "claimed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Task with associated memories",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await associateMemory(task.id, "mem_001");
      await associateMemory(task.id, "mem_002");

      const updated = await getTask(task.id);
      expect(updated).not.toBeNull();
      expect(updated!.memoryIds).toContain("mem_001");
      expect(updated!.memoryIds).toContain("mem_002");
    });

    it("should filter tasks by hasMemory", async () => {
      await createTask({
        name: "with-mem",
        title: "With Memories",
        state: "proposed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: ["mem_001"],
        description: "Has memories",
        acceptanceCriteria: [],
        dependencies: [],
      });

      await createTask({
        name: "no-mem",
        title: "No Memories",
        state: "proposed" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "No memories",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const result = await queryTasks({ hasMemory: true });
      expect(result.tasks.length).toBe(1);
      expect(result.tasks[0].name).toBe("with-mem");
    });
  });

  describe("Task Lifecycle", () => {
    it("should transition through states", async () => {
      const task = await createTask({
        name: "lifecycle-task",
        title: "Lifecycle Test",
        state: "proposed" as TaskState,
        priority: "medium",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Test lifecycle",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const claimed = await claimTask(task.id, "v23d", "session_72");
      expect(claimed?.state).toBe("claimed");
      expect(claimed?.owner).toBe("v23d");

      const started = await startTask(task.id, "session_72");
      expect(started?.state).toBe("in_progress");
      expect(started?.sessionIds).toContain("session_72");

      const completed = await completeTask(task.id, "session_72");
      expect(completed?.state).toBe("completed");
      expect(completed?.completedAt).toBeTruthy();
    });

    it("should handle abandoned tasks", async () => {
      const task = await createTask({
        name: "abandoned-task",
        title: "Abandoned",
        state: "claimed" as TaskState,
        priority: "low",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: [],
        memoryIds: [],
        description: "Will be abandoned",
        acceptanceCriteria: [],
        dependencies: [],
      });

      const abandoned = await abandonTask(task.id, "session_72");
      expect(abandoned?.state).toBe("abandoned");
    });
  });

  describe("Cold-Start Context", () => {
    it("should build task context for cold-start", async () => {
      await createTask({
        name: "active-1",
        title: "Active Task One",
        state: "in_progress" as TaskState,
        priority: "high",
        owner: "v23d",
        proposedBy: "v23a",
        proposedAt: Date.now(),
        sessionIds: ["s72"],
        memoryIds: ["mem_1"],
        description: "High priority active task",
        acceptanceCriteria: ["Done when tested"],
        dependencies: [],
      });

      const context = await buildTaskContext();
      expect(context).toContain("Active Task One");
      expect(context).toContain("in_progress");
    });
  });

  // Clean up after all tests
  it("cleanup", async () => {
    await clearAllTasks();
    expect(true).toBe(true);
  });
});
