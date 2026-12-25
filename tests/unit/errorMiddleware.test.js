import test from "node:test";
import assert from "node:assert/strict";
import errorMiddleware from "../../src/shared/middlewares/error.middleware.js";

function fakeResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

function runErrorMiddleware(error) {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const res = fakeResponse();
    let nextCalled = false;
    errorMiddleware(error, {}, res, () => { nextCalled = true; });
    return { res, nextCalled };
  } finally {
    console.error = originalConsoleError;
  }
}

test("errorMiddleware : lit error.status (401) et non un 500 générique", () => {
  const error = new Error("Access token is required");
  error.status = 401;

  const { res, nextCalled } = runErrorMiddleware(error);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error, "Access token is required");
  assert.equal(nextCalled, false);
});

test("errorMiddleware : lit error.statusCode (404)", () => {
  const error = new Error("Resource not found");
  error.statusCode = 404;

  const { res } = runErrorMiddleware(error);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error, "Resource not found");
});

test("errorMiddleware : sans statut porté par l'erreur, renvoie 500", () => {
  const { res } = runErrorMiddleware(new Error());

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error, "Server Error");
});
