import test from "node:test";
import assert from "node:assert/strict";

process.env.APP_VERSION = "abc1234";
const { healthHandler } = await import("../../src/shared/middlewares/dbAvailability.middleware.js");

test("GET /health : sans base, répond 503 et annonce la version déployée", () => {
  const res = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = JSON.parse(JSON.stringify(body)); return this; },
  };
  healthHandler({}, res);
  assert.equal(res.code, 503);
  assert.equal(res.body.db, "down");
  assert.equal(res.body.version, "abc1234");
});
