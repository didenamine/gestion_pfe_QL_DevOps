import test from "node:test";
import assert from "node:assert/strict";
import Joi from "joi";
import { validate } from "../../src/shared/middlewares/validate.js";

const schema = Joi.object({
  email: Joi.string().email().required(),
});

function fakeResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test("validate : un corps invalide renvoie 400 avec le détail et n'appelle pas next", () => {
  const res = fakeResponse();
  let nextCalled = false;

  validate(schema)({ body: {} }, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Validation failed");
  assert.ok(res.body.details.length >= 1);
  assert.equal(nextCalled, false);
});

test("validate : un corps valide appelle next et retire les champs inconnus", () => {
  const req = { body: { email: "etudiant@example.com", champInconnu: "à retirer" } };
  let nextCalled = 0;

  validate(schema)(req, fakeResponse(), () => { nextCalled += 1; });

  assert.equal(nextCalled, 1);
  assert.deepEqual(req.validatedBody, { email: "etudiant@example.com" });
});
