import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { startIsolatedMongod, MONGO_PORT, startBackendServer } from "../01-measure/bench-lib.mjs";

import Task from "../../src/modules/Team_C/models/task.model.js";
import UserStory from "../../src/modules/Team_B/models/UserStory.model.js";
import Validation from "../../src/modules/Team_D/models/validation.model.js";
import Sprint from "../../src/modules/Team_A/models/sprint.model.js";
import Meeting from "../../src/modules/Team_D/models/meeting.model.js";

const INDEX_MODELS = [Task, UserStory, Validation, Sprint, Meeting];
const DBS = [
  "gestion_pfe_bench_small",
  "gestion_pfe_bench_medium",
  "gestion_pfe_bench_large",
];

async function syncIndexes() {
  const report = {};
  for (const dbName of DBS) {
    const uri = `mongodb://127.0.0.1:${MONGO_PORT}/${dbName}?directConnection=true`;
    await mongoose.connect(uri);
    try {
      const t0 = Date.now();
      for (const m of INDEX_MODELS) {
        await m.createIndexes();
      }
      const stats = await mongoose.connection.db.stats();
      const idxSummary = {};
      for (const m of INDEX_MODELS) {
        const colName = m.collection.name;
        const idxs = await mongoose.connection.db.collection(colName).indexes();
        idxSummary[colName] = idxs.map((i) => ({ name: i.name, key: i.key }));
      }
      report[dbName] = {
        durationMs: Date.now() - t0,
        objects: stats.objects,
        indexesCount: stats.indexes,
        indexSizeBytes: stats.indexSize,
        collections: idxSummary,
      };
      console.log(`[INDEX] ${dbName}: ${stats.indexes} indexes (${(stats.indexSize / 1048576).toFixed(2)} MB) in ${Date.now() - t0} ms`);
    } finally {
      await mongoose.disconnect();
    }
  }
  fs.mkdirSync("quality-performance/03-improve/test-results", { recursive: true });
  fs.writeFileSync(
    "quality-performance/03-improve/test-results/indexes-synced.json",
    JSON.stringify(report, null, 2),
    "utf8"
  );
}

async function verifyEndpointsAndContracts() {
  const manifest = JSON.parse(
    fs.readFileSync("quality-performance/01-measure/datasets/manifest-small.json", "utf8")
  );
  const t = manifest.targets[0];
  const baselineSmoke = JSON.parse(
    fs.readFileSync("quality-performance/01-measure/raw-results/smoke-verify.json", "utf8")
  );
  const baseByPath = new Map(baselineSmoke.results.map((r) => [r.path, r]));

  const PORT = 5055;
  const BASE_URL = `http://127.0.0.1:${PORT}/api`;
  const server = await startBackendServer({
    dbName: manifest.dbName,
    port: PORT,
    metricsLogPath: null,
    serverLogPath: path.resolve("quality-performance/06-evidence/test-logs/control-smoke-server.log"),
  });

  try {
    const login = async (email) => {
      const res = await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: manifest.passwordPlain }),
      });
      const json = await res.json();
      return json?.data?.accessToken;
    };
    const stToken = await login(t.studentEmail);
    const supToken = await login(t.compSupervisorEmail);

    const checks = [
      ["GET", "/project", stToken],
      ["GET", "/dashboard/projects", supToken],
      ["GET", `/dashboard/${t.projectId}`, supToken],
      ["GET", "/dashboard/student/timeline?month=12&year=2026", stToken],
      ["GET", "/dashboard/supervisor/timeline?month=12&year=2026", supToken],
      ["GET", "/dashboard/student/tasks/standby", stToken],
      ["GET", `/dashboard/supervisor/validations/${t.projectId}`, supToken],
      ["GET", `/dashboard/supervisor/meetings/${t.projectId}`, supToken],
      ["GET", "/user-story", stToken],
      ["GET", `/user-story/sprint/${t.sprintId}`, stToken],
      ["GET", `/tasks/${t.taskId}`, stToken],
      ["GET", `/tasks/userstory/${t.userStoryId}`, stToken],
      ["GET", `/tasks/compsupervisor/${t.compSupervisorId}`, supToken],
      ["GET", `/tasks/report/${t.projectId}`, supToken],
      ["GET", `/tasks/sprintreport/${t.sprintId}`, supToken],
      ["GET", "/meetings", stToken],
      ["GET", `/meetings/project/${t.projectId}`, supToken],
      ["GET", "/report", stToken],
      ["GET", `/report/companysup/${t.projectId}`, supToken],
    ];

    const results = [];
    for (const [m, p, tok] of checks) {
      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}${p}`, {
        method: m,
        headers: { Authorization: `Bearer ${tok}` },
      });
      const text = await res.text();
      const bytes = Buffer.byteLength(text, "utf8");
      const ms = Number((performance.now() - t0).toFixed(2));
      const base = baseByPath.get(p);
      results.push({
        method: m,
        path: p,
        status: res.status,
        baseStatus: base?.status ?? null,
        bytes,
        baseBytes: base?.bytes ?? null,
        exactBytesMatch: base ? bytes === base.bytes : null,
        statusMatch: base ? res.status === base.status : null,
        ms,
      });
    }

    // Also test Medium payload byte equality for e01, e03, e07, e08, e09
    fs.writeFileSync(
      "quality-performance/04-control/regression-tests/smoke-regression-small.json",
      JSON.stringify({
        timestamp: new Date().toISOString(),
        totalChecked: results.length,
        passed200: results.filter((r) => r.status === 200).length,
        statusMatches: results.filter((r) => r.statusMatch).length,
        exactBytesMatches: results.filter((r) => r.exactBytesMatch).length,
        results,
      }, null, 2),
      "utf8"
    );
    console.log(JSON.stringify({
      passed200: results.filter((r) => r.status === 200).length,
      statusMatches: results.filter((r) => r.statusMatch).length,
      exactBytesMatches: results.filter((r) => r.exactBytesMatch).length,
      mismatches: results.filter((r) => !r.exactBytesMatch || !r.statusMatch),
    }, null, 2));
  } finally {
    await server.stop();
  }
}

async function main() {
  const mongod = await startIsolatedMongod("mongod-improve-sync.log");
  try {
    await syncIndexes();
    await verifyEndpointsAndContracts();
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
