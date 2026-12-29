import test from "node:test";
import assert from "node:assert/strict";

import {
  computeIsSprintChanging,
  assertSprintBelongsToProject,
  assertValidDateRange,
  buildUpdateFields
} from "../src/modules/Team_B/services/userStory.rules.js";

function assertStatusCodeError(fn, message, statusCode) {
  assert.throws(fn, (error) => {
    assert.equal(error.message, message);
    assert.equal(error.statusCode, statusCode);
    return true;
  });
}

const existingUserStory = {
  storyName: "Existing story",
  description: "Existing description",
  priority: "medium",
  storyPointEstimate: 5,
  startDate: new Date("2024-01-01T00:00:00.000Z"),
  dueDate: new Date("2024-01-10T00:00:00.000Z"),
  sprintId: "sprint-1"
};

test("computeIsSprintChanging returns a falsy value when sprintId is undefined", () => {
  const result = computeIsSprintChanging(undefined, "sprint-1");

  assert.equal(result, undefined);
  assert.ok(!result);
});

test("computeIsSprintChanging is false when the same id is represented by strings", () => {
  assert.equal(
    computeIsSprintChanging("64b7f0c2a1b2c3d4e5f6a7b8", "64b7f0c2a1b2c3d4e5f6a7b8"),
    false
  );
});

test("computeIsSprintChanging is true when the ids differ", () => {
  assert.equal(computeIsSprintChanging("sprint-2", "sprint-1"), true);
});

test("computeIsSprintChanging compares ObjectId-like values through String conversion", () => {
  const objectIdLike = { toString: () => "64b7f0c2a1b2c3d4e5f6a7b8" };

  assert.equal(
    computeIsSprintChanging(objectIdLike, "64b7f0c2a1b2c3d4e5f6a7b8"),
    false
  );
  assert.equal(computeIsSprintChanging(objectIdLike, "sprint-1"), true);
});

test("assertSprintBelongsToProject accepts a sprint from the same project", () => {
  assert.doesNotThrow(() => {
    assertSprintBelongsToProject(
      { projectId: "project-1" },
      "project-1",
      "User story does not belong to your project"
    );
  });
});

test("assertSprintBelongsToProject rejects a sprint from another project with 403", () => {
  assertStatusCodeError(
    () => {
      assertSprintBelongsToProject(
        { projectId: "project-2" },
        "project-1",
        "User story does not belong to your project"
      );
    },
    "User story does not belong to your project",
    403
  );
});

test("assertSprintBelongsToProject preserves the caller-supplied message", () => {
  assertStatusCodeError(
    () => {
      assertSprintBelongsToProject(
        { projectId: "project-2" },
        "project-1",
        "New sprint does not belong to your project"
      );
    },
    "New sprint does not belong to your project",
    403
  );
});

test("assertValidDateRange rejects a due date before the start date with 400", () => {
  assertStatusCodeError(
    () => {
      assertValidDateRange(
        new Date("2024-01-10T00:00:00.000Z"),
        new Date("2024-01-01T00:00:00.000Z")
      );
    },
    "Due date must be after start date",
    400
  );
});

test("assertValidDateRange rejects a due date equal to the start date with 400", () => {
  assertStatusCodeError(
    () => {
      assertValidDateRange(
        new Date("2024-01-01T00:00:00.000Z"),
        new Date("2024-01-01T00:00:00.000Z")
      );
    },
    "Due date must be after start date",
    400
  );
});

test("assertValidDateRange accepts a due date after the start date", () => {
  assert.doesNotThrow(() => {
    assertValidDateRange(
      new Date("2024-01-01T00:00:00.000Z"),
      new Date("2024-01-10T00:00:00.000Z")
    );
  });
});

test("buildUpdateFields returns an empty object when every field is undefined", () => {
  assert.deepEqual(buildUpdateFields({}, existingUserStory), {});
});

test("buildUpdateFields updates only the single supplied field", () => {
  assert.deepEqual(
    buildUpdateFields({ storyName: "Renamed story" }, existingUserStory),
    { storyName: "Renamed story" }
  );
});

test("buildUpdateFields updates multiple supplied fields", () => {
  assert.deepEqual(
    buildUpdateFields(
      { storyName: "Renamed story", priority: "high", storyPointEstimate: 8 },
      existingUserStory
    ),
    { storyName: "Renamed story", priority: "high", storyPointEstimate: 8 }
  );
});

test("buildUpdateFields preserves an empty description string", () => {
  assert.deepEqual(
    buildUpdateFields({ description: "" }, existingUserStory),
    { description: "" }
  );
});

test("buildUpdateFields preserves a zero story point estimate", () => {
  assert.deepEqual(
    buildUpdateFields({ storyPointEstimate: 0 }, existingUserStory),
    { storyPointEstimate: 0 }
  );
});

test("buildUpdateFields converts a supplied start date to a Date object", () => {
  const result = buildUpdateFields(
    { startDate: "2024-02-01T00:00:00.000Z" },
    existingUserStory
  );

  assert.ok(result.startDate instanceof Date);
  assert.equal(result.startDate.toISOString(), "2024-02-01T00:00:00.000Z");
});

test("buildUpdateFields converts a supplied due date to a Date object", () => {
  const result = buildUpdateFields(
    { dueDate: "2024-02-05T00:00:00.000Z" },
    existingUserStory
  );

  assert.ok(result.dueDate instanceof Date);
  assert.equal(result.dueDate.toISOString(), "2024-02-05T00:00:00.000Z");
});

test("buildUpdateFields passes sprintId through unchanged", () => {
  assert.deepEqual(
    buildUpdateFields({ sprintId: "sprint-2" }, existingUserStory),
    { sprintId: "sprint-2" }
  );
});

test("buildUpdateFields does not leak existing values for omitted fields", () => {
  const result = buildUpdateFields({ storyName: "Renamed story" }, existingUserStory);

  assert.equal("startDate" in result, false);
  assert.equal("dueDate" in result, false);
  assert.equal("description" in result, false);
  assert.equal("priority" in result, false);
  assert.equal("storyPointEstimate" in result, false);
  assert.equal("sprintId" in result, false);
});
