// Un étudiant sans projet recevait 200 avec « res is not defined ».
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";

import errorMiddleware from "../src/shared/middlewares/error.middleware.js";
import { getUserStories } from "../src/modules/Team_B/controllers/UserStory.controller.js";

test("liste des user stories : un étudiant sans projet reçoit 404", async (t) => {
  const app = express();
  app.get("/", (req, res, next) => { req.student = {}; next(); }, getUserStories);
  app.use(errorMiddleware);
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  t.after(() => server.close());

  const res = await fetch(`http://localhost:${server.address().port}/`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { success: false, error: "No project assigned to your account" });
});
