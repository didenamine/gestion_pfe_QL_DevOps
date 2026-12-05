import test from "node:test";
import assert from "node:assert/strict";

import ITaskState from "../src/states/ITaskState.js";
import TaskStateManager from "../src/states/TaskStateManager.js";
import { TASK_STATUSES } from "../src/states/taskStatuses.js";

function assertStatusError(fn, message, status) {
  assert.throws(fn, (error) => {
    assert.match(error.message, message);
    assert.equal(error.status, status);
    return true;
  });
}

test("ITaskState cannot be instantiated directly", () => {
  assert.throws(
    () => new ITaskState(TASK_STATUSES.TODO),
    { message: /abstract and cannot be instantiated directly/ }
  );
});

test("ITaskState.canTransitionTo() must be implemented by subclasses", () => {
  class IncompleteState extends ITaskState {
    constructor() {
      super("Incomplete");
    }
  }

  const state = new IncompleteState();

  assert.throws(
    () => state.canTransitionTo(TASK_STATUSES.TODO),
    { message: /must be implemented by subclasses/ }
  );
});

test("TaskStateManager rejects missing or non-object task arguments", () => {
  for (const task of [null, undefined, "not-a-task", 42]) {
    assertStatusError(
      () => TaskStateManager.transition(task, TASK_STATUSES.IN_PROGRESS),
      /A task object is required/,
      400
    );
  }
});

test("TaskStateManager rejects task objects without a status property", () => {
  for (const task of [{}, { title: "Task" }, []]) {
    assertStatusError(
      () => TaskStateManager.transition(task, TASK_STATUSES.IN_PROGRESS),
      /Task must expose a status field/,
      400
    );
  }
});
