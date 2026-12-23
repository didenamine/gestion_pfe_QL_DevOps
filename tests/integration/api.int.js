import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.NODE_ENV ||= "test";
process.env.JWT_SECRET ||= "secret-de-test-non-sensible";
process.env.BCRYPT_SALT_ROUNDS ||= "4";
process.env.MONGO_URI ||= "mongodb://127.0.0.1:27017/gestion_pfe_test?directConnection=true";

const MONGO_URI = process.env.MONGO_URI;

let server;
let base;

before(async () => {
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const { default: app } = await import("../../src/app.js");
  await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("GET /health : l'application répond 200 quand MongoDB est connecté", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.db, "up");
});

test("GET /docs/ : la documentation Swagger est servie", async () => {
  const res = await fetch(`${base}/docs/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
});

test("POST /api/auth/login avec un corps vide : 400 et détail de validation", async () => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.message, "Validation failed");
});

test("GET /api/project sans jeton : 401 (et non 500)", async () => {
  const res = await fetch(`${base}/api/project`);
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, "Access token is required");
});

test("GET /api/project avec un jeton invalide : 401 (et non 500)", async () => {
  const res = await fetch(`${base}/api/project`, {
    headers: { authorization: "Bearer jeton-invalide" },
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, "Invalid or expired access token");
});
