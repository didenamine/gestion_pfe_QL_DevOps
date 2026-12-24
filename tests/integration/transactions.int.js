// F-04 : atomicité des opérations écrivant dans plusieurs collections.
// Nécessite MongoDB en replica set ; base dédiée, vidée au début.
// Lancement : npm run test:integration
import { test, before, after, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Task from "../../src/modules/Team_C/models/task.model.js";
import TaskHistory from "../../src/modules/Team_C/models/taskHistory.model.js";
import TaskValidator from "../../src/modules/Team_C/models/taskValidator.model.js";
import UserStory from "../../src/modules/Team_B/models/UserStory.model.js";
import Sprint from "../../src/modules/Team_A/models/sprint.model.js";
import Project from "../../src/modules/Team_A/models/project.model.js";
import Student from "../../src/modules/Authentication/models/student.model.js";
import CompSupervisor from "../../src/modules/Authentication/models/compSupervisor.model.js";
import Meeting from "../../src/modules/Team_D/models/meeting.model.js";
import "../../src/validators/validators.registry.js";
import * as taskService from "../../src/modules/Team_C/services/task.service.js";
import * as meetingService from "../../src/modules/Team_D/services/meeting.service.js";

const URI = process.env.ITEST_MONGO_URI
  || "mongodb://localhost:27017/gestion_pfe_itest?replicaSet=rs0";
const oid = () => new mongoose.Types.ObjectId();
const PANNE = "panne simulée";
const failing = async () => { throw new Error(PANNE); };

let ids;

before(async () => {
  assert.match(new URL(URI).pathname, /_itest$/, "la base de test doit finir par _itest (elle est vidée)");
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection()));
});

after(async () => {
  await mongoose.disconnect();
});

beforeEach(async () => {
  ids = { student: oid(), project: oid(), sprint: oid(), story: oid(), supervisor: oid() };
  await Student.collection.insertOne({
    _id: ids.student, userId: oid(), cin: String(ids.student), studentIdCardIMG: "carte.png",
    companyName: "ITEST", degree: "Engineer", degreeType: "INLOG",
    compSupervisorId: ids.supervisor, uniSupervisorId: oid(), meetings: [],
  });
  await Project.collection.insertOne({ _id: ids.project, title: "ITEST", contributors: [ids.student] });
  await Sprint.collection.insertOne({ _id: ids.sprint, projectId: ids.project, title: "ITEST" });
  await UserStory.collection.insertOne({ _id: ids.story, sprintId: ids.sprint, storyName: String(ids.story), tasks: [] });
  await CompSupervisor.collection.insertOne({ _id: ids.supervisor, userId: oid(), studentsId: [ids.student] });
});

afterEach(() => mock.restoreAll());

const newTask = (title = "T") => ({ title, status: "ToDo", userStoryId: ids.story });
const storyTasks = async () => (await UserStory.findById(ids.story).lean()).tasks.map(String);

async function seedValidation(taskStatus = "InProgress") {
  const task = await taskService.createTask(newTask());
  const request = await TaskValidator.create({
    taskId: task._id, taskStatus, validatorId: ids.supervisor, meetingType: "hors reunion",
  });
  return { task, request };
}
const approve = (requestId) => taskService.validateTaskStatus(
  requestId, { validatorStatus: "valid", validatorId: ids.supervisor }, "CompSupervisor");

// ── createTask ──────────────────────────────────────────────────────────────
test("createTask : la tâche est créée et rattachée à la user story", async () => {
  const task = await taskService.createTask(newTask());
  assert.equal(task.title, "T");
  assert.deepEqual(await storyTasks(), [String(task._id)]);
});

test("createTask : aucune tâche ne reste si le rattachement échoue", async () => {
  mock.method(UserStory, "findByIdAndUpdate", failing);
  await assert.rejects(taskService.createTask(newTask()), { message: PANNE });
  assert.equal(await Task.countDocuments({ userStoryId: ids.story }), 0);
});

test("createTask : codes 404 et 409 conservés", async () => {
  await assert.rejects(taskService.createTask({ ...newTask(), userStoryId: oid() }), { status: 404 });
  await taskService.createTask(newTask());
  await assert.rejects(taskService.createTask(newTask()), { status: 409 });
});

test("createTask : 10 créations simultanées sur la même user story réussissent", async () => {
  const tasks = await Promise.all(Array.from({ length: 10 }, (_, i) => taskService.createTask(newTask(`T${i}`))));
  assert.deepEqual((await storyTasks()).sort(), tasks.map((t) => String(t._id)).sort());
});

// ── deleteTask ──────────────────────────────────────────────────────────────
test("deleteTask : supprime la tâche, ses demandes et la référence", async () => {
  const { task } = await seedValidation();
  const res = await taskService.deleteTask(String(task._id));
  assert.equal(res.message, "Task deleted successfully");
  assert.equal(await Task.countDocuments({ _id: task._id }), 0);
  assert.equal(await TaskValidator.countDocuments({ taskId: task._id }), 0);
  assert.deepEqual(await storyTasks(), []);
});

test("deleteTask : rien n'est supprimé si une écriture suivante échoue", async () => {
  const { task } = await seedValidation();
  mock.method(UserStory, "findByIdAndUpdate", failing);
  await assert.rejects(taskService.deleteTask(String(task._id)), { message: PANNE });
  assert.equal(await Task.countDocuments({ _id: task._id }), 1);
  assert.equal(await TaskValidator.countDocuments({ taskId: task._id }), 1);
  assert.deepEqual(await storyTasks(), [String(task._id)]);
});

test("deleteTask : code 404 conservé", async () => {
  await assert.rejects(taskService.deleteTask(String(oid())), { status: 404 });
});

// ── validateTaskStatus ──────────────────────────────────────────────────────
test("validateTaskStatus : statut, historique et demande mis à jour ensemble", async () => {
  const { task, request } = await seedValidation();
  const res = await approve(request._id);
  assert.equal(res.task.status, "InProgress");
  assert.equal((await Task.findById(task._id)).status, "InProgress");
  const [entry] = await TaskHistory.find({ taskId: task._id }).lean();
  assert.deepEqual([entry.oldValue.status, entry.newValue.status], ["ToDo", "InProgress"]);
  assert.equal(await TaskValidator.countDocuments({ _id: request._id }), 0);
});

test("validateTaskStatus : rien n'est modifié si une écriture suivante échoue", async () => {
  const { task, request } = await seedValidation();
  mock.method(TaskValidator, "findByIdAndDelete", failing);
  await assert.rejects(approve(request._id), { message: PANNE });
  assert.equal((await Task.findById(task._id)).status, "ToDo");
  assert.equal(await TaskHistory.countDocuments({ taskId: task._id }), 0);
  assert.equal(await TaskValidator.countDocuments({ _id: request._id }), 1);
});

test("validateTaskStatus : un refus est enregistré sans modifier la tâche", async () => {
  const { task, request } = await seedValidation();
  await taskService.validateTaskStatus(
    request._id, { validatorStatus: "invalid", validatorId: ids.supervisor }, "CompSupervisor");
  assert.equal((await TaskValidator.findById(request._id)).validatorStatus, "invalid");
  assert.equal((await Task.findById(task._id)).status, "ToDo");
});

// ── createMeeting ───────────────────────────────────────────────────────────
const newMeeting = (taskId) => ({
  scheduledDate: new Date(Date.now() + 86400000), agenda: "ITEST", referenceType: "task", referenceId: taskId,
});

test("createMeeting : la réunion est créée et rattachée à l'étudiant", async () => {
  const task = await taskService.createTask(newTask());
  const res = await meetingService.createMeeting(newMeeting(task._id), ids.student);
  assert.equal(res.success, true);
  const student = await Student.findById(ids.student).lean();
  assert.deepEqual(student.meetings.map(String), [String(res.data._id)]);
});

test("createMeeting : aucune réunion ne reste si le rattachement échoue", async () => {
  const task = await taskService.createTask(newTask());
  mock.method(Student.prototype, "save", failing);
  await assert.rejects(meetingService.createMeeting(newMeeting(task._id), ids.student), { message: PANNE });
  assert.equal(await Meeting.countDocuments({ createdBy: ids.student }), 0);
});

test("createMeeting : étudiant inexistant, code 404 et aucune réunion", async () => {
  const task = await taskService.createTask(newTask());
  const unknown = oid();
  const res = await meetingService.createMeeting(newMeeting(task._id), unknown);
  assert.equal(res.code, 404);
  assert.equal(await Meeting.countDocuments({ createdBy: unknown }), 0);
});
