// F-05 : une erreur du client reçoit un code 4xx, sans détail interne.
// Sans base de données : un identifiant mal formé est refusé par Mongoose
// avant tout accès au réseau.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";

import errorMiddleware from "../src/shared/middlewares/error.middleware.js";
import { uploadReportFile } from "../src/modules/Team_B/middlewares/UploadReport.middleware.js";
import * as taskController from "../src/modules/Team_C/controllers/task.controller.js";
import { getHistoryByTask } from "../src/modules/Team_C/controllers/taskHistory.controller.js";
import { projectFacade } from "../src/modules/facades/index.js";

const INTERNAL = /Cast to|ObjectId|Mongo|node_modules|at \S+ \(/;
let server;
let base;

const raise = (props) => (req, res, next) => next(Object.assign(new Error("message métier"), props));

before(async () => {
  const app = express();
  app.use(express.json());
  app.get("/status", raise({ status: 401 }));
  app.get("/status-code", raise({ statusCode: 409 }));
  app.get("/unknown", raise({}));
  app.post("/report", uploadReportFile, (req, res) => res.status(201).json({ size: req.file.size }));
  app.get("/tasks/:id", taskController.getTaskById);
  app.get("/tasks/comp/:compSupervisorId", taskController.getAllTasksForCompSupervisor);
  app.get("/tasks/univ/:univSupervisorId", taskController.getAllTasksForUnivSupervisor);
  app.get("/tasks/userstory/:userStoryId", taskController.getAllTasksForUserStory);
  app.get("/tasks/report/:projectId", taskController.makeFullReport);
  app.get("/tasks/sprintreport/:sprintId", taskController.getSprintReport);
  app.get("/tasks/history/:task_id", getHistoryByTask);
  app.patch("/tasks/status/:id", (req, res, next) => { req.user = { id: "x" }; next(); }, taskController.updateTaskStatus);
  app.patch("/tasks/validate/:id", (req, res, next) => { req.user = { role: "CompSupervisor" }; next(); }, taskController.validateTaskStatus);
  app.use(errorMiddleware);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://localhost:${server.address().port}`;
});

after(() => server.close());

const upload = (name, size) => {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(size)]), name);
  return fetch(`${base}/report`, { method: "POST", body: form });
};

test("le middleware d'erreur respecte err.status et err.statusCode, sinon 500", async () => {
  assert.equal((await fetch(`${base}/status`)).status, 401);
  assert.equal((await fetch(`${base}/status-code`)).status, 409);
  assert.equal((await fetch(`${base}/unknown`)).status, 500);
});

const malformed = [
  ["GET", "/tasks/identifiant-invalide"],
  ["GET", "/tasks/comp/identifiant-invalide"],
  ["GET", "/tasks/univ/identifiant-invalide"],
  ["GET", "/tasks/userstory/identifiant-invalide"],
  ["GET", "/tasks/report/identifiant-invalide"],
  ["GET", "/tasks/sprintreport/identifiant-invalide"],
  ["GET", "/tasks/history/identifiant-invalide"],
  ["PATCH", "/tasks/status/identifiant-invalide"],
  ["PATCH", "/tasks/validate/identifiant-invalide"],
];
for (const [method, url] of malformed) {
  test(`identifiant mal formé : ${method} ${url} renvoie 404 sans détail interne`, async () => {
    const res = await fetch(base + url, { method });
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), INTERNAL);
  });
}

test("une erreur métier des tâches garde son code et son format", async (t) => {
  t.mock.method(projectFacade, "getTaskById", async () => {
    throw Object.assign(new Error("Task not found."), { status: 404 });
  });
  const res = await fetch(`${base}/tasks/1`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { message: "Task not found." });
});

test("rapport : un type de fichier refusé renvoie 415", async () => {
  const res = await upload("rapport.txt", 10);
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error, "Only PDF/DOC files are allowed");
});

test("rapport : un fichier de plus de 10 Mo renvoie 400", async () => {
  assert.equal((await upload("rapport.pdf", 10 * 1024 * 1024 + 1)).status, 400);
});

test("rapport : un PDF valide est accepté", async () => {
  assert.equal((await upload("rapport.pdf", 10)).status, 201);
});
