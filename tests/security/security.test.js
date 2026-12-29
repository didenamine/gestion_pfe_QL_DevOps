// Mesures de sécurité S-01, S-03, S-04, S-06 — Gestion PFE (v0-baseline)
// Outils : Jest + Supertest. Les modèles Mongoose sont simulés (aucune base requise).
import { jest } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcrypt";

process.env.JWT_SECRET = "test-secret-measure";
process.env.BCRYPT_SALT_ROUNDS = "4";
process.env.NODE_ENV = "test";

const ROOT = process.cwd();
const OID = "507f1f77bcf86cd799439011";
const q = (doc) => Object.assign(Promise.resolve(doc), { select: () => q(doc), lean: () => Promise.resolve(doc) });

const { default: User } = await import("../../src/modules/Authentication/models/user.models.js");
const { default: Student } = await import("../../src/modules/Authentication/models/student.model.js");
const { default: Comp } = await import("../../src/modules/Authentication/models/compSupervisor.model.js");
const { default: Uni } = await import("../../src/modules/Authentication/models/uniSupervisor.model.js");
const { default: errorMiddleware } = await import("../../src/shared/middlewares/error.middleware.js");
const routers = {
  auth: (await import("../../src/modules/Authentication/index.js")).default,
  a: (await import("../../src/modules/Team_A/index.js")).default,
  b: (await import("../../src/modules/Team_B/index.js")).default,
  c: (await import("../../src/modules/Team_C/index.js")).default,
  d: (await import("../../src/modules/Team_D/index.js")).default,
};

const ids = { Student: "507f1f77bcf86cd7994390a1", CompSupervisor: "507f1f77bcf86cd7994390a2", UniSupervisor: "507f1f77bcf86cd7994390a3" };
const users = {};
for (const [role, id] of Object.entries(ids)) {
  users[id] = { _id: id, email: `${role.toLowerCase()}@test.tn`, role, fullName: role, phoneNumber: "20000000",
    isActive: true, isVerified: true, password: "HASH-SECRET", verificationToken: "vt", passwordResetToken: "rt" };
}
const tok = (role, opts = { expiresIn: "10m" }) => jwt.sign({ userId: ids[role], role }, process.env.JWT_SECRET, opts);

function buildApp() {
  const app = express();
  app.set("trust proxy", 1); // une adresse IP simulée par mesure : chaque test a son propre compteur du limiteur
  app.use(express.json()); app.use(express.urlencoded({ extended: true })); app.use(cookieParser());
  for (const r of Object.values(routers)) app.use("/api", r);
  app.use(errorMiddleware);
  return app;
}

// --- Inventaire des routes (même découpage que server.js) ---
const MOUNTS = [
  ["Authentication/routes/auth.routes.js", "/api/auth"], ["Authentication/routes/user.routes.js", "/api"],
  ["Team_A/routes/project.routes.js", "/api/project"], ["Team_A/routes/sprint.routes.js", "/api/project/sprints"],
  ["Team_A/routes/dashboard.routes.js", "/api/dashboard"], ["Team_B/routes/UserStory.routes.js", "/api/user-story"],
  ["Team_B/routes/Report.routes.js", "/api/report"], ["Team_C/routes/task.routes.js", "/api/tasks"],
  ["Team_C/routes/taskHistory.routes.js", "/api/tasks/history"], ["Team_D/routes/meeting.routes.js", "/api/meetings"],
  ["Team_D/routes/validation.routes.js", "/api/validations"],
];
const ALLOWED = { authorizeStudent: ["Student"], authorizeSupervisor: ["CompSupervisor", "UniSupervisor"], authorizeUniversitySupervisor: ["UniSupervisor"] };
const routes = [];
for (const [file, prefix] of MOUNTS) {
  const s = fs.readFileSync(path.join(ROOT, "src/modules", file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const useAll = /router\.use\(\s*authenticateToken/.test(s);
  for (const m of s.matchAll(/router\.(get|post|put|patch|delete)\(\s*["']([^"']+)["']([\s\S]*?)(?=\brouter\.|\bexport\b|$)/g)) {
    const authz = [...m[3].matchAll(/authorize(?:Student|Supervisor|UniversitySupervisor)\b/g)].map((x) => x[0]);
    routes.push({ file, method: m[1], url: (prefix + (m[2] === "/" ? "" : m[2])).replace(/:\w+/g, OID),
      authn: useAll || m[3].includes("authenticateToken"), authz });
  }
}
const report = { routes_total: routes.length, S01: {}, S03: {}, S04: {}, S06: {} };

beforeAll(() => {
  jest.spyOn(User, "findById").mockImplementation((id) => q(users[String(id)] ?? null));
  jest.spyOn(Student, "findOne").mockImplementation(() => q({ _id: "s", userId: ids.Student }));
  jest.spyOn(Comp, "findOne").mockImplementation(() => q({ _id: "c", userId: ids.CompSupervisor, studentsId: [] }));
  jest.spyOn(Uni, "findOne").mockImplementation(() => q({ _id: "u", userId: ids.UniSupervisor, studentsId: [] }));
});
afterAll(() => fs.writeFileSync(path.join(ROOT, "tests/security/results.json"), JSON.stringify(report, null, 2)));

const DENIED = /Access denied|Access token is required|Invalid or expired|Authentication required|not found|deactivated|verify your email/i;
const guardDenied = (res) => DENIED.test(String(res.body?.error ?? res.body?.message ?? ""));
const call = (app, r, token) => {
  let req = request(app)[r.method](r.url);
  if (token) req = req.set("Authorization", `Bearer ${token}`);
  return req.send({});
};

test("S-04 : requêtes sans jeton / jeton invalide / jeton expiré rejetées (401) sur routes protégées", async () => {
  const app = buildApp();
  const protectedRoutes = routes.filter((r) => r.authn);
  const cases = { sans_jeton: null, jeton_invalide: "abc.def.ghi", jeton_expire: tok("Student", { expiresIn: -60 }) };
  let total = 0, rejected = 0, blocked = 0; const failures = [], codes = {};
  for (const r of protectedRoutes) for (const [name, t] of Object.entries(cases)) {
    const res = await call(app, r, t); total++;
    codes[res.status] = (codes[res.status] || 0) + 1;
    if (guardDenied(res) && res.status >= 400) blocked++; else failures.push(`${r.method.toUpperCase()} ${r.url} [${name}] -> ${res.status}`);
    if (res.status === 401) rejected++;
  }
  report.S04 = { routes_protegees: protectedRoutes.length, requetes: total, repartition_codes_http: codes,
    acces_bloque_par_le_garde: blocked, pourcentage_acces_bloque: +(100 * blocked / total).toFixed(2),
    rejetees_avec_code_401: rejected, pourcentage_401: +(100 * rejected / total).toFixed(2), acces_non_bloques: failures };
  expect(report.S04.pourcentage_401).toBe(100);
}, 120000);

test("S-01 : routes sensibles refusant un rôle non autorisé (403)", async () => {
  const app = buildApp();
  const withAuthz = routes.filter((r) => r.authz.length);
  let total = 0, accessible = 0, ok403 = 0; const failures = [], codes = {};
  for (const r of withAuthz) {
    const allowed = ALLOWED[r.authz[0]] ?? [];
    for (const role of Object.keys(ids).filter((x) => !allowed.includes(x))) {
      const res = await call(app, r, tok(role)); total++;
      codes[res.status] = (codes[res.status] || 0) + 1;
      if (!(guardDenied(res) && res.status >= 400)) { accessible++; failures.push(`${r.method.toUpperCase()} ${r.url} rôle=${role} -> ${res.status} ${JSON.stringify(res.body).slice(0,90)}`); }
      if (res.status === 403) ok403++;
    }
  }
  const authnOnly = routes.filter((r) => r.authn && !r.authz.length).map((r) => `${r.method.toUpperCase()} ${r.url}`);
  report.S01 = { routes_avec_controle_de_role: withAuthz.length, tests_role_interdit: total, repartition_codes_http: codes, refus_avec_code_403: ok403,
    routes_accessibles_a_tort: accessible, echecs: failures, routes_authentifiees_sans_controle_de_role: authnOnly.length, liste_sans_controle_de_role: authnOnly };
  expect(accessible).toBe(0);
}, 120000);

test("S-06 : nombre de tentatives de connexion échouées avant blocage (429)", async () => {
  const app = buildApp();
  jest.spyOn(User, "findOne").mockImplementation(() => q(null));
  let blocked = null;
  for (let i = 1; i <= 600; i++) {
    const res = await request(app).post("/api/auth/login").set("X-Forwarded-For", "10.0.0.6").send({ email: "x@test.tn", password: "wrongPass1" });
    if (res.status === 429) { blocked = i; break; }
  }
  report.S06 = { seuil_objectif: 10, tentatives_avant_blocage: blocked === null ? "aucun blocage en 600 tentatives" : blocked - 1, premier_429_a_la_tentative: blocked };
  expect(blocked !== null && blocked - 1 <= 10).toBe(true);
}, 120000);

test("S-03 : réponses de l'API exposant un champ sensible", async () => {
  const app = buildApp();
  const password = randomUUID();
  const hash = await bcrypt.hash(password, 4);
  const doc = { ...users[ids.Student], password: hash, _id: ids.Student };
  jest.spyOn(User, "findOne").mockImplementation(() => q(doc));
  const SENS = [hash, "HASH-SECRET", "verificationToken", "passwordResetToken", "\"password\""];
  const findings = [];
  const check = (name, res) => { const body = JSON.stringify(res.body) + JSON.stringify(res.headers["set-cookie"] ?? "");
    const leaked = SENS.filter((x) => body.includes(x));
    findings.push({ endpoint: name, status: res.status, champs_sensibles: leaked.filter((x) => x !== hash && x !== "HASH-SECRET").concat(leaked.includes(hash) || leaked.includes("HASH-SECRET") ? ["mot de passe haché"] : []) }); };
  check("POST /api/auth/login", await request(app).post("/api/auth/login").set("X-Forwarded-For", "10.0.0.3").send({ email: "student@test.tn", password }));
  check("GET /api/profile", await request(app).get("/api/profile").set("Authorization", `Bearer ${tok("Student")}`));
  jest.spyOn(Comp, "aggregate").mockImplementation(() => ({ exec: async () => [{ _id: "x", fullName: "A" }] }));
  jest.spyOn(Uni, "aggregate").mockImplementation(() => ({ exec: async () => [{ _id: "x", fullName: "A" }] }));
  check("GET /api/supervisors/company", await request(app).get("/api/supervisors/company"));
  check("GET /api/supervisors/university", await request(app).get("/api/supervisors/university"));
  const leaking = findings.filter((f) => f.champs_sensibles.length);
  report.S03 = { endpoints_testes: findings.length, reponses_exposant_un_champ_sensible: leaking.length, detail: findings };
  expect(findings.every((f) => f.status === 200)).toBe(true); // garde-fou : chaque endpoint a bien répondu 200
  expect(leaking.length).toBe(0);
}, 60000);