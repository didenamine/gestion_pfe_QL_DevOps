import test from "node:test";
import assert from "node:assert/strict";
import { ProjectFactory } from "../../src/factories/ProjectFactory.js";
import { TaskFactory } from "../../src/factories/TaskFactory.js";
import ValidatorFactory from "../../src/validators/ValidatorFactory.js";

const ID_A = "507f1f77bcf86cd799439011";
const ID_B = "507f1f77bcf86cd799439012";

test("ProjectFactory.create : refuse une date de fin qui n'est pas strictement postérieure au début", () => {
  assert.throws(
    () => ProjectFactory.create({ title: "PFE", startDate: "2026-03-01", endDate: "2026-03-01" }),
    (err) => err.status === 400 && /strictly after/.test(err.message),
  );
});

test("ProjectFactory.create : nettoie le titre et dédoublonne les contributeurs", () => {
  const project = ProjectFactory.create({
    title: " Mon PFE ",
    startDate: "2026-02-01",
    endDate: "2026-06-30",
    contributors: [ID_A, ID_A, ID_B],
  });

  assert.equal(project.title, "Mon PFE");
  assert.equal(project.contributors.length, 2);
});

test("ProjectFactory.createSprint : applique la contrainte OCL (sprint dans la période du projet)", () => {
  const project = { _id: ID_A, startDate: "2026-02-01", endDate: "2026-06-30", sprints: [] };

  assert.throws(
    () => ProjectFactory.createSprint({
      title: "Sprint 1", goal: "Cadrer", startDate: "2026-01-15", endDate: "2026-02-15", project,
    }),
    (err) => err.status === 400 && /OCL violation/.test(err.message),
  );
});

test("TaskFactory.create : refuse un statut hors du workflow", () => {
  assert.throws(
    () => TaskFactory.create({ title: "Tâche", status: "Blocked", userStoryId: ID_A }),
    (err) => err.status === 400 && /Task status must be one of/.test(err.message),
  );
});

test("TaskFactory.createUserStory : refuse une échéance antérieure ou égale au début", () => {
  assert.throws(
    () => TaskFactory.createUserStory({
      storyName: "US", priority: "high", storyPointEstimate: 3,
      startDate: "2026-03-10", dueDate: "2026-03-01", sprintId: ID_A,
    }),
    (err) => err.status === 400 && /strictly after/.test(err.message),
  );
});

test("ValidatorFactory.get : rejette un rôle de superviseur non enregistré", () => {
  assert.throws(() => ValidatorFactory.get("Inconnu", ID_A), /Unsupported validator role/);
});
