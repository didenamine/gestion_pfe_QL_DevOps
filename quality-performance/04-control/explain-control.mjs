import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { startIsolatedMongod, MONGO_PORT } from "../01-measure/bench-lib.mjs";

import User from "../../src/modules/Authentication/models/user.models.js";
import Student from "../../src/modules/Authentication/models/student.model.js";
import CompSupervisor from "../../src/modules/Authentication/models/compSupervisor.model.js";
import Project from "../../src/modules/Team_A/models/project.model.js";
import Sprint from "../../src/modules/Team_A/models/sprint.model.js";
import UserStory from "../../src/modules/Team_B/models/UserStory.model.js";
import Report from "../../src/modules/Team_B/models/report.model.js";
import Task from "../../src/modules/Team_C/models/task.model.js";
import Meeting from "../../src/modules/Team_D/models/meeting.model.js";
import Validation from "../../src/modules/Team_D/models/validation.model.js";

function extractPlanStages(plan, out = []) {
  if (!plan || typeof plan !== "object") return out;
  if (plan.stage) {
    out.push({ stage: plan.stage, indexName: plan.indexName || null });
  }
  if (plan.inputStage) extractPlanStages(plan.inputStage, out);
  if (Array.isArray(plan.inputStages)) for (const s of plan.inputStages) extractPlanStages(s, out);
  if (plan.outerStage) extractPlanStages(plan.outerStage, out);
  if (plan.innerStage) extractPlanStages(plan.innerStage, out);
  return out;
}

function summarizeExplain(name, endpoint, exp) {
  const stats = exp.executionStats || exp.stages?.[0]?.$cursor?.executionStats || {};
  const qp = exp.queryPlanner || exp.stages?.[0]?.$cursor?.queryPlanner || {};
  const stages = extractPlanStages(qp.winningPlan);
  const stageNames = stages.map((s) => s.stage);
  const usedIndexes = [...new Set(stages.map((s) => s.indexName).filter(Boolean))];
  const isAgg = Array.isArray(exp.stages);
  return {
    queryName: name,
    endpoint,
    isAggregation: isAgg,
    executionTimeMillis: stats.executionTimeMillis ?? null,
    nReturned: stats.nReturned ?? null,
    totalKeysExamined: stats.totalKeysExamined ?? null,
    totalDocsExamined: stats.totalDocsExamined ?? null,
    planStages: stageNames.join(" -> "),
    hasCollscan: stageNames.includes("COLLSCAN"),
    hasInMemorySort: stageNames.includes("SORT"),
    usedIndexes: usedIndexes.join(", ") || "NONE",
  };
}

async function analyzeDb(profileKey, manifestPath) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const target = manifest.targets[0];
  await mongoose.connect(`mongodb://127.0.0.1:${MONGO_PORT}/${manifest.dbName}?directConnection=true`);
  try {
    const projectOid = new mongoose.Types.ObjectId(target.projectId);
    const sprintOid = new mongoose.Types.ObjectId(target.sprintId);
    const usOid = new mongoose.Types.ObjectId(target.userStoryId);
    const taskOid = new mongoose.Types.ObjectId(target.taskId);
    const compSup = await CompSupervisor.findById(target.compSupervisorId).lean();
    const student = await Student.findById(target.studentId).lean();

    const sprints = await Sprint.find({ projectId: projectOid, deletedAt: null }).select("_id").lean();
    const sprintIds = sprints.map((s) => s._id);
    const usList = await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).select("_id").lean();
    const usIds = usList.map((u) => u._id);
    const doneTasks = await Task.find({ userStoryId: { $in: usIds }, status: "Done" }).select("_id").lean();
    const doneTaskIds = doneTasks.map((t) => t._id);
    const sampleDoneTaskId = doneTaskIds[0] || taskOid;

    const results = [];
    results.push(summarizeExplain("Auth: User.findById", "ALL /api/*", await User.findById(student.userId).select("-password").lean().explain("executionStats")));
    results.push(summarizeExplain("Auth: Student.findOne({ userId })", "Student routes", await Student.findOne({ userId: student.userId }).select("-__v").lean().explain("executionStats")));
    results.push(summarizeExplain("Auth: CompSupervisor.findOne({ userId })", "Supervisor routes", await CompSupervisor.findOne({ userId: compSup.userId }).select("-__v").lean().explain("executionStats")));
    results.push(summarizeExplain("Dashboard: Project.aggregate (getAllProjects)", "GET /api/dashboard/projects", await Project.aggregate([
      { $match: { contributors: { $in: compSup.studentsId }, deletedAt: null } },
      { $lookup: { from: "students", localField: "contributors", foreignField: "_id", as: "contributorDetails" } },
      { $unwind: "$contributorDetails" },
      { $lookup: { from: "users", localField: "contributorDetails.userId", foreignField: "_id", as: "contributorDetails.user" } },
      { $unwind: "$contributorDetails.user" },
      { $match: { "contributorDetails.user.isActive": true, "contributorDetails.user.deletedAt": null } },
      { $group: { _id: "$_id", title: { $first: "$title" }, startDate: { $first: "$startDate" } } },
      { $sort: { startDate: -1 } },
    ]).explain("executionStats")));

    // New getProgress Task.aggregate
    results.push(summarizeExplain("Progress (NEW): Task.aggregate ($match userStoryId $group)", "GET /api/dashboard/:projectId", await Task.aggregate([
      { $match: { userStoryId: { $in: usIds } } },
      { $group: { _id: "$userStoryId", totalTasks: { $sum: 1 }, doneTasks: { $sum: { $cond: [{ $eq: ["$status", "Done"] }, 1, 0] } } } },
    ]).explain("executionStats")));

    // Same queries as baseline for apples-to-apples comparison
    results.push(summarizeExplain("PendingValidations: Sprint.find({ projectId, deletedAt: null })", "GET /api/dashboard/supervisor/validations/:projectId", await Sprint.find({ projectId: projectOid, deletedAt: null }).select("_id").explain("executionStats")));
    results.push(summarizeExplain("PendingValidations: UserStory.find({ sprintId: {$in}, deletedAt: null })", "GET /api/dashboard/supervisor/validations/:projectId", await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).select("_id").explain("executionStats")));
    results.push(summarizeExplain("PendingValidations: Task.find({ userStoryId: {$in}, status: 'Done' })", "GET /api/dashboard/supervisor/validations/:projectId", await Task.find({ userStoryId: { $in: usIds }, status: "Done" }).explain("executionStats")));
    results.push(summarizeExplain("PendingValidations (single item): Validation.find({ taskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1)", "GET /api/dashboard/supervisor/validations/:projectId", await Validation.find({ taskId: sampleDoneTaskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1).explain("executionStats")));
    results.push(summarizeExplain("PendingValidations (NEW batch): Validation.aggregate ($match taskId $in)", "GET /api/dashboard/supervisor/validations/:projectId", await Validation.aggregate([
      { $match: { taskId: { $in: doneTaskIds }, deletedAt: null } },
      { $sort: { taskId: 1, createdAt: -1 } },
      { $group: { _id: "$taskId", lastValidation: { $first: "$$ROOT" } } },
    ]).explain("executionStats")));
    results.push(summarizeExplain("StandbyTasks: Task.find({ userStoryId: {$in}, status: 'Standby' })", "GET /api/dashboard/student/tasks/standby", await Task.find({ userStoryId: { $in: usIds }, status: "Standby" }).explain("executionStats")));
    results.push(summarizeExplain("UserStory: UserStory.find({ sprintId, deletedAt: null }).sort({ createdAt: 1 })", "GET /api/user-story/sprint/:sprintId", await UserStory.find({ sprintId: sprintOid, deletedAt: null }).sort({ createdAt: 1 }).explain("executionStats")));
    results.push(summarizeExplain("UserStoryAll: UserStory.find({ sprintId: {$in}, deletedAt: null }).sort({ startDate: 1 })", "GET /api/user-story", await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).sort({ startDate: 1 }).explain("executionStats")));
    results.push(summarizeExplain("MakeFullReport: Sprint.find({ projectId })", "GET /api/tasks/report/:projectId", await Sprint.find({ projectId: projectOid }).explain("executionStats")));
    results.push(summarizeExplain("MakeFullReport: UserStory.find({ sprintId: {$in} })", "GET /api/tasks/report/:projectId", await UserStory.find({ sprintId: { $in: sprintIds } }).explain("executionStats")));
    results.push(summarizeExplain("MakeFullReport: Task.find({ userStoryId: {$in} })", "GET /api/tasks/report/:projectId", await Task.find({ userStoryId: { $in: usIds } }).explain("executionStats")));
    results.push(summarizeExplain("TasksForUserStory: Task.find({ userStoryId })", "GET /api/tasks/userstory/:userStoryId", await Task.find({ userStoryId: usOid }).explain("executionStats")));
    results.push(summarizeExplain("TaskById: Task.findById(id)", "GET /api/tasks/:id", await Task.findById(taskOid).explain("executionStats")));
    results.push(summarizeExplain("LatestMeetings: Meeting.find({ projectId, deletedAt: null }).sort({ scheduledDate: -1 }).limit(5)", "GET /api/dashboard/supervisor/meetings/:projectId", await Meeting.find({ projectId: projectOid, deletedAt: null }).sort({ scheduledDate: -1 }).limit(5).explain("executionStats")));
    results.push(summarizeExplain("Reports: Report.find({ projectId, deletedAt: null }).sort({ versionLabel: -1 })", "GET /api/report", await Report.find({ projectId: projectOid, deletedAt: null }).sort({ versionLabel: -1 }).explain("executionStats")));

    return { profileKey, dbName: manifest.dbName, explains: results };
  } finally {
    await mongoose.disconnect();
  }
}

function toCsv(arr) {
  const headers = [
    "query_name","endpoint","is_aggregation","execution_time_ms","n_returned",
    "total_keys_examined","total_docs_examined","plan_stages","has_collscan","has_in_memory_sort","used_indexes"
  ];
  return [
    headers.join(","),
    ...arr.map((r) => [
      r.queryName, r.endpoint, r.isAggregation, r.executionTimeMillis, r.nReturned,
      r.totalKeysExamined, r.totalDocsExamined, r.planStages, r.hasCollscan, r.hasInMemorySort, r.usedIndexes
    ].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
  ].join("\n") + "\n";
}

async function main() {
  const outDir = "quality-performance/04-control/final-measurements";
  fs.mkdirSync(outDir, { recursive: true });
  const mongod = await startIsolatedMongod("mongod-control-explain.log");
  try {
    const med = await analyzeDb("medium", "quality-performance/01-measure/datasets/manifest-medium.json");
    const large = await analyzeDb("large", "quality-performance/01-measure/datasets/manifest-large.json");
    fs.writeFileSync(path.join(outDir, "explain-medium-control.json"), JSON.stringify(med, null, 2), "utf8");
    fs.writeFileSync(path.join(outDir, "explain-large-control.json"), JSON.stringify(large, null, 2), "utf8");
    fs.writeFileSync(path.join(outDir, "explain-medium-control.csv"), toCsv(med.explains), "utf8");
    fs.writeFileSync(path.join(outDir, "explain-large-control.csv"), toCsv(large.explains), "utf8");
    console.log("CONTROL explain completed:", med.explains.length, large.explains.length);
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
