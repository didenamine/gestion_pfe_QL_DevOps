import fs from "node:fs";
import path from "node:path";
import { startIsolatedMongod, startBackendServer } from "./bench-lib.mjs";

const PORT = 5055;
const BASE_URL = `http://127.0.0.1:${PORT}/api`;

async function req(method, urlPath, token = null, body = null) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const t0 = performance.now();
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const ms = Number((performance.now() - t0).toFixed(2));
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json
  }
  return {
    method,
    path: urlPath,
    status: res.status,
    ms,
    bytes: Buffer.byteLength(text, "utf8"),
    ok: res.status >= 200 && res.status < 300,
    summary: json ? (json.message || (Array.isArray(json.data) ? `array(${json.data.length})` : "ok")) : text.slice(0, 80),
  };
}

async function main() {
  const manifest = JSON.parse(
    fs.readFileSync("quality-performance/01-measure/datasets/manifest-small.json", "utf8")
  );
  const t = manifest.targets[0];

  const mongod = await startIsolatedMongod("mongod-smoke.log");
  const metricsPath = path.resolve("quality-performance/01-measure/raw-results/smoke-metrics.ndjson");
  const serverLogPath = path.resolve("quality-performance/06-evidence/test-logs/smoke-server.log");
  if (fs.existsSync(metricsPath)) fs.unlinkSync(metricsPath);

  let server;
  try {
    server = await startBackendServer({
      dbName: manifest.dbName,
      port: PORT,
      metricsLogPath: metricsPath,
      serverLogPath,
    });

    // Wait 2s for idle probe sample
    await new Promise((r) => setTimeout(r, 2000));

    // Login student & supervisor
    const stLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: t.studentEmail, password: manifest.passwordPlain }),
    });
    const stLogin = await stLoginRes.json();
    const stToken = stLogin?.data?.accessToken;

    const supLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: t.compSupervisorEmail, password: manifest.passwordPlain }),
    });
    const supLogin = await supLoginRes.json();
    const supToken = supLogin?.data?.accessToken;

    if (!stToken || !supToken) {
      throw new Error("Login failed during smoke test: " + JSON.stringify({ stLogin, supLogin }));
    }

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
      results.push(await req(m, p, tok));
    }

    const report = {
      timestamp: new Date().toISOString(),
      dbName: manifest.dbName,
      totalChecked: results.length,
      passed: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
    fs.writeFileSync(
      "quality-performance/01-measure/raw-results/smoke-verify.json",
      JSON.stringify(report, null, 2),
      "utf8"
    );
    console.log(JSON.stringify(report, null, 2));
    if (report.failed > 0) process.exitCode = 1;
  } finally {
    if (server) await server.stop();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
