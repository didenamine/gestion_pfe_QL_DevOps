// DS-01 : accès à une tâche d'un autre projet (consultation, historique, suppression, demande de statut)
// Jest + Supertest ; modèles Mongoose et façade simulés (aucune base requise).
import { jest } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

process.env.JWT_SECRET = "test-secret-measure";
process.env.NODE_ENV = "test";
const ROOT = process.cwd();
const q = (doc) => Object.assign(Promise.resolve(doc), { select: () => q(doc), lean: () => Promise.resolve(doc) });

const { default: User } = await import("../../src/modules/Authentication/models/user.models.js");
const { default: Student } = await import("../../src/modules/Authentication/models/student.model.js");
const { default: Comp } = await import("../../src/modules/Authentication/models/compSupervisor.model.js");
const { default: Uni } = await import("../../src/modules/Authentication/models/uniSupervisor.model.js");
const { default: Task } = await import("../../src/modules/Team_C/models/task.model.js");
const { default: UserStory } = await import("../../src/modules/Team_B/models/UserStory.model.js");
const { default: Sprint } = await import("../../src/modules/Team_A/models/sprint.model.js");
const { default: Project } = await import("../../src/modules/Team_A/models/project.model.js");
const { projectFacade } = await import("../../src/modules/facades/index.js");
const { default: errorMiddleware } = await import("../../src/shared/middlewares/error.middleware.js");
const { default: teamC } = await import("../../src/modules/Team_C/index.js");

const H = (n) => n.toString(16).padStart(24, "0");
const ids = { uA: H(1), uB: H(2), uSupA: H(3), uSupX: H(4), sA: H(11), sA2: H(12), sB: H(13), task: H(21), story: H(22), sprint: H(23), project: H(24), none: H(99) };
const users = {
  [ids.uA]: { role: "Student" }, [ids.uB]: { role: "Student" },
  [ids.uSupA]: { role: "CompSupervisor" }, [ids.uSupX]: { role: "CompSupervisor" },
};
for (const [id, u] of Object.entries(users)) Object.assign(u, { _id: id, email: `${id}@t.tn`, fullName: id, isActive: true, isVerified: true });
const studentByUser = { [ids.uA]: ids.sA, [ids.uB]: ids.sB };
const supByUser = { [ids.uSupA]: { studentsId: [ids.sA] }, [ids.uSupX]: { studentsId: [ids.sB] } };
const tok = (uid) => jwt.sign({ userId: uid }, process.env.JWT_SECRET, { expiresIn: "10m" });

const app = express();
app.use(express.json()); app.use(cookieParser());
app.use("/api", teamC);
app.use(errorMiddleware);

beforeAll(() => {
  jest.spyOn(User, "findById").mockImplementation((id) => q(users[String(id)] ?? null));
  jest.spyOn(Student, "findOne").mockImplementation((f) => q(studentByUser[String(f.userId)] ? { _id: studentByUser[String(f.userId)], userId: f.userId } : null));
  jest.spyOn(Comp, "findOne").mockImplementation((f) => q(supByUser[String(f.userId)] ? { _id: "c", userId: f.userId, ...supByUser[String(f.userId)] } : null));
  jest.spyOn(Uni, "findOne").mockImplementation(() => q(null));
  jest.spyOn(Task, "findById").mockImplementation((id) => q(String(id) === ids.task ? { _id: ids.task, userStoryId: ids.story } : null));
  jest.spyOn(UserStory, "findById").mockImplementation(() => q({ sprintId: ids.sprint }));
  jest.spyOn(Sprint, "findById").mockImplementation(() => q({ projectId: ids.project }));
  jest.spyOn(Project, "findById").mockImplementation(() => q({ contributors: [ids.sA, ids.sA2] }));
  jest.spyOn(projectFacade, "getTaskById").mockResolvedValue({ task: { _id: ids.task, title: "T" } });
  jest.spyOn(projectFacade, "getTaskHistory").mockResolvedValue([{ fieldChanged: "status" }]);
  jest.spyOn(projectFacade, "deleteTask").mockResolvedValue({ message: "deleted" });
  jest.spyOn(projectFacade, "validateTask").mockResolvedValue({ message: "status request created" });
});

const ROUTES = [["get", "/api/tasks/" + ids.task, "consultation"], ["get", "/api/tasks/history/" + ids.task, "historique"], ["delete", "/api/tasks/" + ids.task, "suppression"], ["patch", "/api/tasks/status/" + ids.task, "demande de statut"]];
const ACTORS = [
  { nom: "étudiant du projet", uid: ids.uA, routes: [0, 1, 2, 3], allowed: true },
  { nom: "encadrant de l'étudiant du projet", uid: ids.uSupA, routes: [0, 1], allowed: true },
  { nom: "étudiant d'un autre projet", uid: ids.uB, routes: [0, 1, 2, 3], allowed: false },
  { nom: "encadrant d'autres étudiants", uid: ids.uSupX, routes: [0, 1], allowed: false },
];
const report = { cas: [] };
afterAll(() => {
  const non = report.cas.filter((c) => !c.autorise);
  const oui = report.cas.filter((c) => c.autorise);
  report.resume = {
    acces_non_autorises: non.length, acces_non_autorises_obtenus: non.filter((c) => c.status === 200).length,
    acces_legitimes: oui.length, acces_legitimes_refuses: oui.filter((c) => c.status !== 200).length,
  };
  fs.writeFileSync(path.join(ROOT, "tests/security/results_ds01.json"), JSON.stringify(report, null, 2));
});

test("DS-01 : seuls les membres du projet et leurs encadrants accèdent à la tâche", async () => {
  for (const a of ACTORS) for (const i of a.routes) {
    const [method, url, nom] = ROUTES[i];
    const res = await request(app)[method](url).set("Authorization", `Bearer ${tok(a.uid)}`).send({});
    report.cas.push({ acteur: a.nom, route: `${method.toUpperCase()} ${nom}`, autorise: a.allowed, status: res.status });
  }
  const bad = report.cas.filter((c) => (c.autorise ? c.status !== 200 : c.status !== 403));
  expect(bad).toEqual([]);
});

test("DS-01 : une tâche inexistante renvoie 404", async () => {
  const res = await request(app).get("/api/tasks/" + ids.none).set("Authorization", `Bearer ${tok(ids.uA)}`);
  expect(res.status).toBe(404);
});
