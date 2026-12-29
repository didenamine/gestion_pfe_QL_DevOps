import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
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
import TaskValidator from "../../../src/modules/Team_C/models/taskValidator.model.js";
import Meeting from "../../../src/modules/Team_D/models/meeting.model.js";
import Validation from "../../../src/modules/Team_D/models/validation.model.js";

const MODELS = [
  User,
  Student,
  CompSupervisor,
  UniSupervisor,
  Project,
  Sprint,
  UserStory,
  Report,
  Task,
  TaskHistory,
  TaskValidator,
  Meeting,
  Validation,
];

const PROFILES = {
  small: {
    dbName: "gestion_pfe_bench_small",
    supervisorsPerRole: 1,
    projectsCount: 2,
    studentsPerProject: 2,
    sprintsPerProject: 4,
    usPerSprint: 5,
    tasksPerUs: 5,
    reportsPerProject: 3,
    meetingsPerProject: 5,
    megaProject: null,
  },
  medium: {
    dbName: "gestion_pfe_bench_medium",
    supervisorsPerRole: 10,
    projectsCount: 30,
    studentsPerProject: 2,
    sprintsPerProject: 6,
    usPerSprint: 10,
    tasksPerUs: 10,
    reportsPerProject: 10,
    meetingsPerProject: 20,
    megaProject: null,
  },
  large: {
    dbName: "gestion_pfe_bench_large",
    supervisorsPerRole: 25,
    projectsCount: 100,
    studentsPerProject: 2,
    sprintsPerProject: 8,
    usPerSprint: 12,
    tasksPerUs: 12,
    reportsPerProject: 10,
    meetingsPerProject: 20,
    // One extra mega-project (index 100) to test single-project scale capacity
    megaProject: {
      sprintsCount: 10,
      usPerSprint: 20,
      tasksPerUs: 20, // 4,000 tasks in one project
      reportsCount: 25,
      meetingsCount: 60,
    },
  },
};

const FIB_POINTS = [1, 2, 3, 5, 8, 13];
const US_PRIORITIES = ["highest", "high", "medium", "low", "lowest"];
const TASK_PRIORITIES = ["Low", "Medium", "High"];
// 40% Done, 20% Standby, 20% InProgress, 20% ToDo
const TASK_STATUS_DIST = ["Done", "Done", "Standby", "InProgress", "ToDo"];

async function insertInBatches(Model, docs, batchSize = 5000) {
  for (let i = 0; i < docs.length; i += batchSize) {
    const chunk = docs.slice(i, i + batchSize);
    await Model.collection.insertMany(chunk, { ordered: false });
  }
}

async function seedProfile(key, cfg, hashedPassword) {
  const t0 = Date.now();
  const uri = `mongodb://127.0.0.1:${MONGO_PORT}/${cfg.dbName}?directConnection=true`;
  await mongoose.connect(uri);

  try {
    await mongoose.connection.dropDatabase();
    // Create all schema indexes defined in v0-baseline models
    await Promise.all(MODELS.map((m) => m.createIndexes()));

    const users = [];
    const compSups = [];
    const uniSups = [];
    const students = [];
    const projects = [];
    const sprints = [];
    const userStories = [];
    const tasks = [];
    const reports = [];
    const meetings = [];
    const validations = [];
    const taskHistories = [];

    const supBase = key === "small" ? 100 : key === "medium" ? 200 : 300;
    const compSupEntries = [];
    const uniSupEntries = [];

    for (let i = 0; i < cfg.supervisorsPerRole; i++) {
      const compUserId = new mongoose.Types.ObjectId();
      const compSupId = new mongoose.Types.ObjectId();
      const companyName = `TechCorp_${(i % 5) + 1}`;
      users.push({
        _id: compUserId,
        fullName: `Comp Supervisor ${i + 1}`,
        phoneNumber: `+21690${supBase}${String(i).padStart(4, "0")}`,
        email: `comp.sup.${key}.${i + 1}@bench.example.com`,
        password: hashedPassword,
        role: "CompSupervisor",
        isVerified: true,
        isActive: true,
        deletedAt: null,
        createdAt: new Date("2026-10-01T08:00:00Z"),
        updatedAt: new Date("2026-10-01T08:00:00Z"),
      });
      const compDoc = {
        _id: compSupId,
        companyName,
        badgeIMG: `badge_comp_${i + 1}.png`,
        userId: compUserId,
        studentsId: [],
        createdAt: new Date("2026-10-01T08:00:00Z"),
        updatedAt: new Date("2026-10-01T08:00:00Z"),
      };
      compSups.push(compDoc);
      compSupEntries.push({ doc: compDoc, userId: compUserId, email: `comp.sup.${key}.${i + 1}@bench.example.com` });

      const uniUserId = new mongoose.Types.ObjectId();
      const uniSupId = new mongoose.Types.ObjectId();
      users.push({
        _id: uniUserId,
        fullName: `Uni Supervisor ${i + 1}`,
        phoneNumber: `+21691${supBase}${String(i).padStart(4, "0")}`,
        email: `uni.sup.${key}.${i + 1}@bench.example.com`,
        password: hashedPassword,
        role: "UniSupervisor",
        isVerified: true,
        isActive: true,
        deletedAt: null,
        createdAt: new Date("2026-10-01T08:00:00Z"),
        updatedAt: new Date("2026-10-01T08:00:00Z"),
      });
      const uniDoc = {
        _id: uniSupId,
        badgeIMG: `badge_uni_${i + 1}.png`,
        userId: uniUserId,
        studentsId: [],
        createdAt: new Date("2026-10-01T08:00:00Z"),
        updatedAt: new Date("2026-10-01T08:00:00Z"),
      };
      uniSups.push(uniDoc);
      uniSupEntries.push({ doc: uniDoc, userId: uniUserId, email: `uni.sup.${key}.${i + 1}@bench.example.com` });
    }

    const totalProjects = cfg.projectsCount + (cfg.megaProject ? 1 : 0);
    let studentCounter = 0;
    const projectTargets = [];

    for (let p = 0; p < totalProjects; p++) {
      const isMega = cfg.megaProject && p === totalProjects - 1;
      const projectId = new mongoose.Types.ObjectId();
      const compEntry = compSupEntries[p % compSupEntries.length];
      const uniEntry = uniSupEntries[p % uniSupEntries.length];
      const projectStart = new Date("2026-10-01T00:00:00Z");
      const projectEnd = new Date("2027-06-30T23:59:59Z");

      const contributorIds = [];
      const projectStudentUsers = [];
      for (let s = 0; s < cfg.studentsPerProject; s++) {
        studentCounter += 1;
        const stUserId = new mongoose.Types.ObjectId();
        const stId = new mongoose.Types.ObjectId();
        const stEmail = `student.${key}.${studentCounter}@bench.example.com`;
        users.push({
          _id: stUserId,
          fullName: `Student ${studentCounter}`,
          phoneNumber: `+21650${supBase}${String(studentCounter).padStart(4, "0")}`,
          email: stEmail,
          password: hashedPassword,
          role: "Student",
          isVerified: true,
          isActive: true,
          deletedAt: null,
          createdAt: new Date("2026-10-01T08:00:00Z"),
          updatedAt: new Date("2026-10-01T08:00:00Z"),
        });
        students.push({
          _id: stId,
          cin: `${supBase}${String(studentCounter).padStart(5, "0")}`,
          studentIdCardIMG: `card_${studentCounter}.png`,
          companyName: compEntry.doc.companyName,
          degree: "Engineer",
          degreeType: "INLOG",
          userId: stUserId,
          compSupervisorId: compEntry.userId,
          uniSupervisorId: uniEntry.userId,
          project: projectId,
          meetings: [],
          createdAt: new Date("2026-10-01T08:00:00Z"),
          updatedAt: new Date("2026-10-01T08:00:00Z"),
        });
        contributorIds.push(stId);
        compEntry.doc.studentsId.push(stId);
        uniEntry.doc.studentsId.push(stId);
        projectStudentUsers.push({ studentId: stId, userId: stUserId, email: stEmail });
      }

      const numSprints = isMega ? cfg.megaProject.sprintsCount : cfg.sprintsPerProject;
      const numUs = isMega ? cfg.megaProject.usPerSprint : cfg.usPerSprint;
      const numTasks = isMega ? cfg.megaProject.tasksPerUs : cfg.tasksPerUs;
      const numReports = isMega ? cfg.megaProject.reportsCount : cfg.reportsPerProject;
      const numMeetings = isMega ? cfg.megaProject.meetingsCount : cfg.meetingsPerProject;

      const projectSprintIds = [];
      const projectReportIds = [];
      let firstSprintId = null;
      let firstUserStoryId = null;
      let firstTaskId = null;

      for (let sp = 0; sp < numSprints; sp++) {
        const sprintId = new mongoose.Types.ObjectId();
        if (!firstSprintId) firstSprintId = sprintId;
        projectSprintIds.push(sprintId);

        const spStart = new Date(projectStart.getTime() + sp * 20 * 86400000);
        const spEnd = new Date(spStart.getTime() + 18 * 86400000);
        const sprintUsIds = [];

        for (let u = 0; u < numUs; u++) {
          const usId = new mongoose.Types.ObjectId();
          if (!firstUserStoryId) firstUserStoryId = usId;
          sprintUsIds.push(usId);

          const usStart = new Date(spStart.getTime() + 86400000);
          const usDue = new Date(spEnd.getTime() - 86400000);
          const usTaskIds = [];

          for (let t = 0; t < numTasks; t++) {
            const taskId = new mongoose.Types.ObjectId();
            if (!firstTaskId) firstTaskId = taskId;
            usTaskIds.push(taskId);

            const status = TASK_STATUS_DIST[(p + sp + u + t) % TASK_STATUS_DIST.length];
            const assignedUser = projectStudentUsers[(t + u) % projectStudentUsers.length].userId;
            tasks.push({
              _id: taskId,
              title: `P${p + 1}-S${sp + 1}-US${u + 1}-T${t + 1}`,
              description: `Benchmark task ${t + 1} for user story ${u + 1} in sprint ${sp + 1}`,
              status,
              priority: TASK_PRIORITIES[(u + t) % TASK_PRIORITIES.length],
              userStoryId: usId,
              assignedTo: assignedUser,
              createdAt: new Date("2026-12-05T10:00:00Z"),
              updatedAt: new Date("2026-12-10T10:00:00Z"),
            });

            // TaskHistory for 50% of tasks in Dec 2026
            if ((t + u) % 2 === 0) {
              taskHistories.push({
                _id: new mongoose.Types.ObjectId(),
                taskId,
                modifiedBy: assignedUser,
                oldValue: { status: "InProgress" },
                newValue: { status },
                modifiedAt: new Date(`2026-12-${String(((t + u) % 20) + 1).padStart(2, "0")}T11:00:00Z`),
                fieldChanged: "status",
              });
            }

            // Validations on 75% of Done tasks (leaving 25% Done tasks pending validation!)
            if (status === "Done" && (t + u + sp) % 4 !== 0) {
              validations.push({
                _id: new mongoose.Types.ObjectId(),
                taskId,
                status: (t + u) % 7 === 0 ? "invalid" : "valid",
                validatorId: compEntry.doc._id,
                meetingType: "hors_reunion",
                meetingReference: null,
                comment: "Benchmark validation record",
                deletedAt: null,
                createdAt: new Date(`2026-12-${String(((t + sp) % 20) + 1).padStart(2, "0")}T14:00:00Z`),
                updatedAt: new Date("2026-12-15T14:00:00Z"),
              });
            }
          }

          userStories.push({
            _id: usId,
            storyName: `P${p + 1} S${sp + 1} Story ${u + 1}`,
            description: `Description for story ${u + 1} in sprint ${sp + 1}`,
            priority: US_PRIORITIES[(u + sp) % US_PRIORITIES.length],
            storyPointEstimate: FIB_POINTS[(u + sp) % FIB_POINTS.length],
            startDate: usStart,
            dueDate: usDue,
            tasks: usTaskIds,
            sprintId,
            deletedAt: null,
            createdAt: new Date("2026-12-01T09:00:00Z"),
            updatedAt: new Date("2026-12-01T09:00:00Z"),
          });
        }

        sprints.push({
          _id: sprintId,
          title: `Sprint ${sp + 1} - ${isMega ? "Mega" : `P${p + 1}`}`,
          goal: `Deliver milestone ${sp + 1}`,
          startDate: spStart,
          endDate: spEnd,
          orderIndex: sp + 1,
          projectId,
          userStories: sprintUsIds,
          deletedAt: null,
          createdAt: new Date("2026-11-01T08:00:00Z"),
          updatedAt: new Date("2026-11-01T08:00:00Z"),
        });
      }

      for (let r = 0; r < numReports; r++) {
        const repId = new mongoose.Types.ObjectId();
        projectReportIds.push(repId);
        reports.push({
          _id: repId,
          versionLabel: r + 1,
          notes: `Report version ${r + 1} for project ${p + 1}`,
          filePath: `/uploads/reports/bench_p${p + 1}_v${r + 1}.pdf`,
          projectId,
          deletedAt: null,
          createdAt: new Date(`2026-12-${String((r % 20) + 1).padStart(2, "0")}T16:00:00Z`),
          updatedAt: new Date("2026-12-10T16:00:00Z"),
        });
      }

      for (let m = 0; m < numMeetings; m++) {
        const mtId = new mongoose.Types.ObjectId();
        const creator = projectStudentUsers[m % projectStudentUsers.length].studentId;
        meetings.push({
          _id: mtId,
          scheduledDate: new Date(`2026-12-${String((m % 25) + 1).padStart(2, "0")}T09:30:00Z`),
          agenda: `Sprint sync #${m + 1}`,
          actualMinutes: m % 2 === 0 ? "30 min review completed" : "",
          referenceType: "task",
          referenceId: firstTaskId,
          createdBy: creator,
          validationStatus: m % 3 === 0 ? "valid" : "pending",
          validatorId: m % 3 === 0 ? uniEntry.doc._id : null,
          projectId,
          deletedAt: null,
          createdAt: new Date("2026-12-01T09:00:00Z"),
          updatedAt: new Date("2026-12-01T09:00:00Z"),
        });
        students[students.length - 1].meetings.push(mtId);
      }

      projects.push({
        _id: projectId,
        title: isMega ? `Mega PFE Project (${key})` : `PFE Project ${p + 1} (${key})`,
        description: `Benchmark PFE project #${p + 1}`,
        startDate: projectStart,
        endDate: projectEnd,
        contributors: contributorIds,
        sprints: projectSprintIds,
        reports: projectReportIds,
        deletedAt: null,
        createdAt: new Date("2026-10-01T08:00:00Z"),
        updatedAt: new Date("2026-10-01T08:00:00Z"),
      });

      if (p === 0 || isMega) {
        projectTargets.push({
          kind: isMega ? "mega" : "primary",
          projectId: projectId.toString(),
          sprintId: firstSprintId.toString(),
          userStoryId: firstUserStoryId.toString(),
          taskId: firstTaskId.toString(),
          studentEmail: projectStudentUsers[0].email,
          studentId: projectStudentUsers[0].studentId.toString(),
          compSupervisorEmail: compEntry.email,
          compSupervisorId: compEntry.doc._id.toString(),
          uniSupervisorEmail: uniEntry.email,
          uniSupervisorId: uniEntry.doc._id.toString(),
        });
      }
    }

    await insertInBatches(User, users);
    await insertInBatches(CompSupervisor, compSups);
    await insertInBatches(UniSupervisor, uniSups);
    await insertInBatches(Student, students);
    await insertInBatches(Project, projects);
    await insertInBatches(Sprint, sprints);
    await insertInBatches(UserStory, userStories);
    await insertInBatches(Report, reports);
    await insertInBatches(Task, tasks);
    await insertInBatches(TaskHistory, taskHistories);
    await insertInBatches(Meeting, meetings);
    await insertInBatches(Validation, validations);

    const dbStats = await mongoose.connection.db.stats();
    const counts = {
      users: users.length,
      compSupervisors: compSups.length,
      uniSupervisors: uniSups.length,
      students: students.length,
      projects: projects.length,
      sprints: sprints.length,
      userStories: userStories.length,
      tasks: tasks.length,
      reports: reports.length,
      meetings: meetings.length,
      validations: validations.length,
      taskHistories: taskHistories.length,
    };
    counts.totalDocuments = Object.values(counts).reduce((a, b) => a + b, 0);

    const manifest = {
      profile: key,
      dbName: cfg.dbName,
      seedDurationMs: Date.now() - t0,
      passwordPlain: "BenchPass#2026",
      counts,
      dbStats: {
        collections: dbStats.collections,
        objects: dbStats.objects,
        dataSizeBytes: dbStats.dataSize,
        storageSizeBytes: dbStats.storageSize,
        indexSizeBytes: dbStats.indexSize,
        indexes: dbStats.indexes,
      },
      targets: projectTargets,
    };

    fs.writeFileSync(
      path.join("quality-performance", "01-measure", "datasets", `manifest-${key}.json`),
      JSON.stringify(manifest, null, 2),
      "utf8"
    );
    return manifest;
  } finally {
    await mongoose.disconnect();
  }
}

async function main() {
  const hashedPassword = await bcrypt.hash("BenchPass#2026", 10);
  const mongod = await startIsolatedMongod("mongod-seed.log");
  try {
    const results = {};
    for (const [key, cfg] of Object.entries(PROFILES)) {
      console.log(`[SEED] Seeding ${key} (${cfg.dbName})...`);
      results[key] = await seedProfile(key, cfg, hashedPassword);
      console.log(`[SEED] Done ${key}: ${results[key].counts.totalDocuments} docs in ${results[key].seedDurationMs} ms`);
    }
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
