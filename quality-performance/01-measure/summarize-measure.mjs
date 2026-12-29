import fs from "node:fs";
import path from "node:path";

const RAW_DIR = "quality-performance/01-measure/raw-results";
const OUT_TIME = "quality-performance/01-measure/time-behaviour";
const OUT_RES = "quality-performance/01-measure/resource-utilization";
const OUT_CAP = "quality-performance/01-measure/capacity";

const ENDPOINT_KEYS = [
  "e01_dashboard_progress",
  "e02_dashboard_projects",
  "e03_pending_validations",
  "e04_standby_tasks",
  "e05_userstory_sprint",
  "e06_userstory_all",
  "e07_task_report_project",
  "e08_task_report_sprint",
  "e09_tasks_compsup",
  "e10_tasks_userstory",
  "e11_task_by_id",
];

const ENDPOINT_LABELS = {
  e01_dashboard_progress: "GET /api/dashboard/:projectId",
  e02_dashboard_projects: "GET /api/dashboard/projects",
  e03_pending_validations: "GET /api/dashboard/supervisor/validations/:projectId",
  e04_standby_tasks: "GET /api/dashboard/student/tasks/standby",
  e05_userstory_sprint: "GET /api/user-story/sprint/:sprintId",
  e06_userstory_all: "GET /api/user-story",
  e07_task_report_project: "GET /api/tasks/report/:projectId",
  e08_task_report_sprint: "GET /api/tasks/sprintreport/:sprintId",
  e09_tasks_compsup: "GET /api/tasks/compsupervisor/:compSupervisorId",
  e10_tasks_userstory: "GET /api/tasks/userstory/:userStoryId",
  e11_task_by_id: "GET /api/tasks/:id",
};

function r2(n) {
  return typeof n === "number" && Number.isFinite(n) ? Number(n.toFixed(2)) : "";
}

function summarizeResourceFile(ndjsonPath) {
  if (!fs.existsSync(ndjsonPath)) return null;
  const lines = fs
    .readFileSync(ndjsonPath, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  if (lines.length === 0) return null;

  const idle = lines.slice(0, Math.min(5, lines.length));
  const load = lines.slice(5);
  const active = load.length > 0 ? load : lines;

  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const max = (arr) => Math.max(...arr);

  const mongoLines = lines.filter((l) => l.mongo);
  const firstMongo = mongoLines[0]?.mongo;
  const lastMongo = mongoLines[mongoLines.length - 1]?.mongo;
  const mongoQueriesDelta =
    firstMongo && lastMongo
      ? (lastMongo.opcounters?.query || 0) - (firstMongo.opcounters?.query || 0)
      : null;

  return {
    samplesCount: lines.length,
    idleCpuPct: r2(avg(idle.map((x) => x.cpuPctSingleCore))),
    idleRssMB: r2(avg(idle.map((x) => x.rssMB))),
    idleHeapUsedMB: r2(avg(idle.map((x) => x.heapUsedMB))),
    loadAvgCpuPct: r2(avg(active.map((x) => x.cpuPctSingleCore))),
    loadMaxCpuPct: r2(max(active.map((x) => x.cpuPctSingleCore))),
    loadStartRssMB: r2(active[0]?.rssMB),
    loadEndRssMB: r2(active[active.length - 1]?.rssMB),
    loadPeakRssMB: r2(max(active.map((x) => x.rssMB))),
    loadPeakHeapTotalMB: r2(max(active.map((x) => x.heapTotalMB))),
    loadAvgHeapUsedMB: r2(avg(active.map((x) => x.heapUsedMB))),
    loadPeakHeapUsedMB: r2(max(active.map((x) => x.heapUsedMB))),
    elP50AvgMs: r2(avg(active.map((x) => x.elP50Ms))),
    elP50MaxMs: r2(max(active.map((x) => x.elP50Ms))),
    elP99MaxMs: r2(max(active.map((x) => x.elP99Ms))),
    elMaxPeakMs: r2(max(active.map((x) => x.elMaxMs))),
    mongoConnMin: mongoLines.length ? Math.min(...mongoLines.map((x) => x.mongo.connCurrent || 0)) : null,
    mongoConnPeak: mongoLines.length ? max(mongoLines.map((x) => x.mongo.connCurrent || 0)) : null,
    mongoMemPeakMB: mongoLines.length ? max(mongoLines.map((x) => x.mongo.memResidentMB || 0)) : null,
    mongoQueriesDelta,
  };
}

function summarizeRun(runId) {
  const k6Path = path.join(RAW_DIR, `${runId}-k6-summary.json`);
  const resPath = path.join(RAW_DIR, `${runId}-node-metrics.ndjson`);
  if (!fs.existsSync(k6Path)) return null;
  const k6 = JSON.parse(fs.readFileSync(k6Path, "utf8"));
  const m = k6.metrics;
  const res = summarizeResourceFile(resPath);

  const reqs = m.http_reqs?.count || 0;
  const failed = m.http_req_failed?.passes || 0;
  const okReqs = reqs - failed;
  const errPct = reqs > 0 ? r2((failed / reqs) * 100) : 0;

  const perEndpoint = {};
  for (const ek of ENDPOINT_KEYS) {
    const lm = m[`lat_${ek}`];
    const bm = m[`bytes_${ek}`];
    if (lm) {
      perEndpoint[ek] = {
        route: ENDPOINT_LABELS[ek],
        count: lm.count,
        avgMs: r2(lm.avg),
        medMs: r2(lm.med),
        minMs: r2(lm.min),
        maxMs: r2(lm.max),
        p90Ms: r2(lm["p(90)"]),
        p95Ms: r2(lm["p(95)"]),
        p99Ms: r2(lm["p(99)"]),
        avgBytes: bm ? Math.round(bm.avg) : 0,
      };
    }
  }

  return {
    runId,
    vusMax: m.vus_max?.max || 0,
    totalRequests: reqs,
    successfulRequests: okReqs,
    failedRequests: failed,
    errorRatePct: errPct,
    rps: r2(m.http_reqs?.rate),
    dataReceivedMB: r2((m.data_received?.count || 0) / 1048576),
    dataRateKBps: r2((m.data_received?.rate || 0) / 1024),
    avgMs: r2(m.http_req_duration?.avg),
    medMs: r2(m.http_req_duration?.med),
    minMs: r2(m.http_req_duration?.min),
    maxMs: r2(m.http_req_duration?.max),
    p90Ms: r2(m.http_req_duration?.["p(90)"]),
    p95Ms: r2(m.http_req_duration?.["p(95)"]),
    p99Ms: r2(m.http_req_duration?.["p(99)"]),
    resources: res,
    perEndpoint,
  };
}

const SCENARIO_RUNS = [
  "s0_smoke_small",
  "s1_baseline_medium",
  "s2_normal_medium",
  "s3_high_medium",
  "s4_ramp_medium",
  "s5_stress_medium",
  "s6_soak_medium",
  "s7_concurrency_medium",
];

const CAP_RUNS = [
  "cap_small_primary",
  "cap_medium_primary",
  "cap_large_primary",
  "cap_large_mega",
];

const scenarioSummaries = SCENARIO_RUNS.map(summarizeRun).filter(Boolean);
const capSummaries = CAP_RUNS.map(summarizeRun).filter(Boolean);

// Write scenario summary CSV
const scenHeaders = [
  "run_id", "vus_max", "total_reqs", "success_reqs", "failed_reqs", "error_rate_pct",
  "rps", "avg_ms", "med_ms", "min_ms", "max_ms", "p90_ms", "p95_ms", "p99_ms",
  "data_received_mb", "data_rate_kbps"
];
fs.writeFileSync(
  path.join(OUT_TIME, "scenarios-summary.csv"),
  [
    scenHeaders.join(","),
    ...scenarioSummaries.map((s) =>
      [
        s.runId, s.vusMax, s.totalRequests, s.successfulRequests, s.failedRequests, s.errorRatePct,
        s.rps, s.avgMs, s.medMs, s.minMs, s.maxMs, s.p90Ms, s.p95Ms, s.p99Ms,
        s.dataReceivedMB, s.dataRateKBps,
      ].join(",")
    ),
  ].join("\n") + "\n",
  "utf8"
);

// Write per-endpoint breakdown across all scenarios
const epRows = [];
for (const s of [...scenarioSummaries, ...capSummaries]) {
  for (const ek of ENDPOINT_KEYS) {
    const e = s.perEndpoint[ek];
    if (!e) continue;
    epRows.push([
      s.runId, ek, `"${e.route}"`, e.count,
      e.avgMs, e.medMs, e.minMs, e.maxMs, e.p90Ms, e.p95Ms, e.p99Ms, e.avgBytes,
    ].join(","));
  }
}
fs.writeFileSync(
  path.join(OUT_TIME, "endpoints-by-scenario.csv"),
  "run_id,endpoint_key,route,count,avg_ms,med_ms,min_ms,max_ms,p90_ms,p95_ms,p99_ms,avg_bytes\n" +
    epRows.join("\n") + "\n",
  "utf8"
);

// Write resource utilization CSV
const resHeaders = [
  "run_id", "idle_cpu_pct", "load_avg_cpu_pct", "load_max_cpu_pct",
  "idle_rss_mb", "load_start_rss_mb", "load_end_rss_mb", "load_peak_rss_mb",
  "load_avg_heap_used_mb", "load_peak_heap_used_mb", "load_peak_heap_total_mb",
  "el_p50_avg_ms", "el_p50_max_ms", "el_p99_max_ms", "el_max_peak_ms",
  "mongo_conn_min", "mongo_conn_peak", "mongo_mem_peak_mb", "mongo_queries_delta"
];
fs.writeFileSync(
  path.join(OUT_RES, "resources-summary.csv"),
  [
    resHeaders.join(","),
    ...[...scenarioSummaries, ...capSummaries]
      .filter((s) => s.resources)
      .map((s) => {
        const r = s.resources;
        return [
          s.runId, r.idleCpuPct, r.loadAvgCpuPct, r.loadMaxCpuPct,
          r.idleRssMB, r.loadStartRssMB, r.loadEndRssMB, r.loadPeakRssMB,
          r.loadAvgHeapUsedMB, r.loadPeakHeapUsedMB, r.loadPeakHeapTotalMB,
          r.elP50AvgMs, r.elP50MaxMs, r.elP99MaxMs, r.elMaxPeakMs,
          r.mongoConnMin ?? "", r.mongoConnPeak ?? "", r.mongoMemPeakMB ?? "", r.mongoQueriesDelta ?? "",
        ].join(",");
      }),
  ].join("\n") + "\n",
  "utf8"
);

// Write soak memory time series CSV
const soakNdjson = path.join(RAW_DIR, "s6_soak_medium-node-metrics.ndjson");
if (fs.existsSync(soakNdjson)) {
  const soakRows = fs
    .readFileSync(soakNdjson, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  fs.writeFileSync(
    path.join(OUT_RES, "soak-memory-series.csv"),
    "uptime_sec,rss_mb,heap_total_mb,heap_used_mb,external_mb,cpu_pct_single_core,el_p50_ms,el_max_ms\n" +
      soakRows.map((x) => `${x.uptimeSec},${x.rssMB},${x.heapTotalMB},${x.heapUsedMB},${x.externalMB},${x.cpuPctSingleCore},${x.elP50Ms},${x.elMaxMs}`).join("\n") + "\n",
    "utf8"
  );
}

// Write capacity volume comparison CSV
fs.writeFileSync(
  path.join(OUT_CAP, "capacity-volumes.csv"),
  [
    scenHeaders.join(","),
    ...capSummaries.map((s) =>
      [
        s.runId, s.vusMax, s.totalRequests, s.successfulRequests, s.failedRequests, s.errorRatePct,
        s.rps, s.avgMs, s.medMs, s.minMs, s.maxMs, s.p90Ms, s.p95Ms, s.p99Ms,
        s.dataReceivedMB, s.dataRateKBps,
      ].join(",")
    ),
  ].join("\n") + "\n",
  "utf8"
);

console.log("Summarized scenarios:", scenarioSummaries.length, "capacity runs:", capSummaries.length);
