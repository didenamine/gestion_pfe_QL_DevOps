import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { startIsolatedMongod, MONGO_PORT } from "../bench-lib.mjs";

import User from "../../../src/modules/Authentication/models/user.models.js";
import Student from "../../../src/modules/Authentication/models/student.model.js";
import CompSupervisor from "../../../src/modules/Authentication/models/compSupervisor.model.js";
import UniSupervisor from "../../../src/modules/Authentication/models/uniSupervisor.model.js";
import Project from "../../../src/modules/Team_A/models/project.model.js";
import Sprint from "../../../src/modules/Team_A/models/sprint.model.js";
import UserStory from "../../../src/modules/Team_B/models/UserStory.model.js";
import Report from "../../../src/modules/Team_B/models/report.model.js";
import Task from "../../../src/modules/Team_C/models/task.model.js";
import TaskHistory from "../../../src/modules/Team_C/models/taskHistory.model.js";
import Meeting from "../../../src/modules/Team_D/models/meeting.model.js";
import Validation from "../../../src/modules/Team_D/models/validation.model.js";

function extractPlanStages(plan, out = []) {
  if (!plan || typeof plan !== "object") return out;
  if (plan.stage) {
    out.push({
      stage: plan.stage,
      indexName: plan.indexName || null,
      direction: plan.direction || null,
    });
  }
  if (plan.inputStage) extractPlanStages(plan.inputStage, out);
  if (Array.isArray(plan.inputStages)) {
    for (const s of plan.inputStages) extractPlanStages(s, out);
  }
  if (plan.outerStage) extractPlanStages(plan.outerStage, out);
  if (plan.innerStage) extractPlanStages(plan.innerStage, out);
  return out;
}

function summarizeExplain(name, endpoint, exp) {
  // Handle both find().explain() and aggregate().explain()
  const stats = exp.executionStats || exp.stages?.[0]?.$cursor?.executionStats || {};
  const qp = exp.queryPlanner || exp.stages?.[0]?.$cursor?.queryPlanner || {};
  const stages = extractPlanStages(qp.winningPlan);
  const stageNames = stages.map((s) => s.stage);
  const usedIndexes = [...new Set(stages.map((s) => s.indexName).filter(Boolean))];
  const isAgg = Array.isArray(exp.stages);

  let aggStagesSummary = null;
  if (isAgg) {
    aggStagesSummary = exp.stages.map((st) => Object.keys(st)[0]).join(" -> ");
  }

  return {
    queryName: name,
    endpoint,
    isAggregation: isAgg,
    aggStagesSummary,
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
  const uri = `mongodb://127.0.0.1:${MONGO_PORT}/${manifest.dbName}?directConnection=true`;
  await mongoose.connect(uri);

  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    const indexInventory = {};
    for (const c of collections) {
      indexInventory[c.name] = await db.collection(c.name).indexes();
    }

    const projectOid = new mongoose.Types.ObjectId(target.projectId);
    const sprintOid = new mongoose.Types.ObjectId(target.sprintId);
    const usOid = new mongoose.Types.ObjectId(target.userStoryId);
    const taskOid = new mongoose.Types.ObjectId(target.taskId);
    const studentOid = new mongoose.Types.ObjectId(target.studentId);
    const compSup = await CompSupervisor.findById(target.compSupervisorId).lean();
    const student = await Student.findById(target.studentId).lean();

    const sprints = await Sprint.find({ projectId: projectOid, deletedAt: null }).select("_id").lean();
    const sprintIds = sprints.map((s) => s._id);
    const usList = await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).select("_id").lean();
    const usIds = usList.map((u) => u._id);
    const doneTasks = await Task.find({ userStoryId: { $in: usIds }, status: "Done" }).select("_id").lean();
    const sampleDoneTaskId = doneTasks[0]?._id || taskOid;

    const results = [];

    // 1. Auth middlewares
    results.push(
      summarizeExplain(
        "Auth: User.findById",
        "ALL /api/* (authenticateToken)",
        await User.findById(student.userId).select("-password").explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "Auth: Student.findOne({ userId })",
        "Student routes (authorizeStudent)",
        await Student.findOne({ userId: student.userId }).select("-__v").explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "Auth: CompSupervisor.findOne({ userId })",
        "Supervisor routes (authorizeSupervisor)",
        await CompSupervisor.findOne({ userId: compSup.userId }).select("-__v").explain("executionStats")
      )
    );

    // 2. Dashboard getAllProjects
    results.push(
      summarizeExplain(
        "Dashboard: Project.aggregate (getAllProjects)",
        "GET /api/dashboard/projects",
        await Project.aggregate([
          { $match: { contributors: { $in: compSup.studentsId }, deletedAt: null } },
          { $lookup: { from: "students", localField: "contributors", foreignField: "_id", as: "contributorDetails" } },
          { $unwind: "$contributorDetails" },
          { $lookup: { from: "users", localField: "contributorDetails.userId", foreignField: "_id", as: "contributorDetails.user" } },
          { $unwind: "$contributorDetails.user" },
          { $match: { "contributorDetails.user.isActive": true, "contributorDetails.user.deletedAt": null } },
          { $group: { _id: "$_id", title: { $first: "$title" }, startDate: { $first: "$startDate" } } },
          { $sort: { startDate: -1 } },
        ]).explain("executionStats")
      )
    );

    // 3. Dashboard getProgress
    results.push(
      summarizeExplain(
        "Dashboard: Project.aggregate (getProgress)",
        "GET /api/dashboard/:projectId",
        await Project.aggregate([
          { $match: { _id: projectOid, deletedAt: null } },
          {
            $lookup: {
              from: "sprints",
              let: { projectId: "$_id" },
              pipeline: [
                { $match: { $expr: { $and: [{ $eq: ["$projectId", "$$projectId"] }, { $eq: ["$deletedAt", null] }] } } },
                { $sort: { orderIndex: 1, startDate: 1 } },
                {
                  $lookup: {
                    from: "userstories",
                    let: { sprintId: "$_id" },
                    pipeline: [
                      { $match: { $expr: { $and: [{ $eq: ["$sprintId", "$$sprintId"] }, { $eq: ["$deletedAt", null] }] } } },
                      {
                        $lookup: {
                          from: "tasks",
                          let: { userStoryId: "$_id" },
                          pipeline: [
                            { $match: { $expr: { $eq: ["$userStoryId", "$$userStoryId"] } } },
                            { $group: { _id: null, totalTasks: { $sum: 1 }, doneTasks: { $sum: { $cond: [{ $eq: ["$status", "Done"] }, 1, 0] } } } },
                          ],
                          as: "taskStats",
                        },
                      },
                    ],
                    as: "userStories",
                  },
                },
              ],
              as: "sprints",
            },
          },
        ]).explain("executionStats")
      )
    );

    // 4. Dashboard getPendingValidations queries
    results.push(
      summarizeExplain(
        "PendingValidations: Sprint.find({ projectId, deletedAt: null })",
        "GET /api/dashboard/supervisor/validations/:projectId",
        await Sprint.find({ projectId: projectOid, deletedAt: null }).select("_id").explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "PendingValidations: UserStory.find({ sprintId: {$in}, deletedAt: null })",
        "GET /api/dashboard/supervisor/validations/:projectId",
        await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).select("_id").explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "PendingValidations: Task.find({ userStoryId: {$in}, status: 'Done' })",
        "GET /api/dashboard/supervisor/validations/:projectId",
        await Task.find({ userStoryId: { $in: usIds }, status: "Done" }).explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "PendingValidations (N+1 item): Validation.find({ taskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1)",
        "GET /api/dashboard/supervisor/validations/:projectId",
        await Validation.find({ taskId: sampleDoneTaskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1).explain("executionStats")
      )
    );

    // 5. Standby tasks
    results.push(
      summarizeExplain(
        "StandbyTasks: Task.find({ userStoryId: {$in}, status: 'Standby' })",
        "GET /api/dashboard/student/tasks/standby",
        await Task.find({ userStoryId: { $in: usIds }, status: "Standby" }).explain("executionStats")
      )
    );

    // 6. UserStory by Sprint
    results.push(
      summarizeExplain(
        "UserStory: UserStory.find({ sprintId, deletedAt: null }).sort({ createdAt: 1 })",
        "GET /api/user-story/sprint/:sprintId",
        await UserStory.find({ sprintId: sprintOid, deletedAt: null }).sort({ createdAt: 1 }).explain("executionStats")
      )
    );

    // 7. UserStory all for project
    results.push(
      summarizeExplain(
        "UserStoryAll: UserStory.find({ sprintId: {$in}, deletedAt: null }).sort({ startDate: 1 })",
        "GET /api/user-story",
        await UserStory.find({ sprintId: { $in: sprintIds }, deletedAt: null }).sort({ startDate: 1 }).explain("executionStats")
      )
    );

    // 8. Task report queries
    results.push(
      summarizeExplain(
        "MakeFullReport: Sprint.find({ projectId })",
        "GET /api/tasks/report/:projectId",
        await Sprint.find({ projectId: projectOid }).explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "MakeFullReport: UserStory.find({ sprintId: {$in} })",
        "GET /api/tasks/report/:projectId",
        await UserStory.find({ sprintId: { $in: sprintIds } }).explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "MakeFullReport: Task.find({ userStoryId: {$in} })",
        "GET /api/tasks/report/:projectId",
        await Task.find({ userStoryId: { $in: usIds } }).explain("executionStats")
      )
    );

    // 9. Tasks for UserStory & single task
    results.push(
      summarizeExplain(
        "TasksForUserStory: Task.find({ userStoryId })",
        "GET /api/tasks/userstory/:userStoryId",
        await Task.find({ userStoryId: usOid }).explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "TaskById: Task.findById(id)",
        "GET /api/tasks/:id",
        await Task.findById(taskOid).explain("executionStats")
      )
    );

    // 10. Meetings & Reports queries
    results.push(
      summarizeExplain(
        "LatestMeetings: Meeting.find({ projectId, deletedAt: null }).sort({ scheduledDate: -1 }).limit(5)",
        "GET /api/dashboard/supervisor/meetings/:projectId",
        await Meeting.find({ projectId: projectOid, deletedAt: null }).sort({ scheduledDate: -1 }).limit(5).explain("executionStats")
      )
    );
    results.push(
      summarizeExplain(
        "Reports: Report.find({ projectId, deletedAt: null }).sort({ versionLabel: -1 })",
        "GET /api/report",
        await Report.find({ projectId: projectOid, deletedAt: null }).sort({ versionLabel: -1 }).explain("executionStats")
      )
    );

    return { profileKey, dbName: manifest.dbName, indexInventory, explains: results };
  } finally {
    await mongoose.disconnect();
  }
}

async function main() {
  const mongod = await startIsolatedMongod("mongod-explain.log");
  try {
    const outDir = "quality-performance/01-measure/mongodb-analysis";
    const med = await analyzeDb("medium", "quality-performance/01-measure/datasets/manifest-medium.json");
    const large = await analyzeDb("large", "quality-performance/01-measure/datasets/manifest-large.json");

    fs.writeFileSync(path.join(outDir, "explain-medium.json"), JSON.stringify(med, null, 2), "utf8");
    fs.writeFileSync(path.join(outDir, "explain-large.json"), JSON.stringify(large, null, 2), "utf8");

    const toCsv = (arr) => {
      const headers = [
        "query_name",
        "endpoint",
        "is_aggregation",
        "execution_time_ms",
        "n_returned",
        "total_keys_examined",
        "total_docs_examined",
        "plan_stages",
        "has_collscan",
        "has_in_memory_sort",
        "used_indexes",
      ];
      return [
        headers.join(","),
        ...arr.map((r) =>
          [
            r.queryName,
            r.endpoint,
            r.isAggregation,
            r.executionTimeMillis,
            r.nReturned,
            r.totalKeysExamined,
            r.totalDocsExamined,
            r.planStages,
            r.hasCollscan,
            r.hasInMemorySort,
            r.usedIndexes,
          ]
            .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
            .join(",")
        ),
      ].join("\n") + "\n";
    };

    fs.writeFileSync(path.join(outDir, "explain-medium.csv"), toCsv(med.explains), "utf8");
    fs.writeFileSync(path.join(outDir, "explain-large.csv"), toCsv(large.explains), "utf8");
    console.log("Explain analysis completed. Medium queries:", med.explains.length, "Large queries:", large.explains.length);
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
