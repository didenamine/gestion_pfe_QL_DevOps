import fs from "node:fs";
import path from "node:path";

const BASE_RAW = "quality-performance/01-measure/raw-results";
const CTRL_RAW = "quality-performance/04-control/final-measurements/raw";
const CTRL_OUT = "quality-performance/04-control";
const CTRL_FINAL = "quality-performance/04-control/final-measurements";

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

const r2 = (n) => (typeof n === "number" && Number.isFinite(n) ? Number(n.toFixed(2)) : null);

function summarizeResourceFile(ndjsonPath) {
  if (!fs.existsSync(ndjsonPath)) return null;
  const lines = fs.readFileSync(ndjsonPath, "utf8").trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  if (!lines.length) return null;
  const idle = lines.slice(0, Math.min(5, lines.length));
  const active = lines.length > 5 ? lines.slice(5) : lines;
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const max = (a) => Math.max(...a);
  const ml = lines.filter((l) => l.mongo);
  const fM = ml[0]?.mongo;
  const lM = ml[ml.length - 1]?.mongo;
  return {
    idleCpuPct: r2(avg(idle.map((x) => x.cpuPctSingleCore))),
    loadAvgCpuPct: r2(avg(active.map((x) => x.cpuPctSingleCore))),
    loadMaxCpuPct: r2(max(active.map((x) => x.cpuPctSingleCore))),
    idleRssMB: r2(avg(idle.map((x) => x.rssMB))),
    loadEndRssMB: r2(active[active.length - 1]?.rssMB),
    loadPeakRssMB: r2(max(active.map((x) => x.rssMB))),
    loadAvgHeapUsedMB: r2(avg(active.map((x) => x.heapUsedMB))),
    loadPeakHeapUsedMB: r2(max(active.map((x) => x.heapUsedMB))),
    elP50AvgMs: r2(avg(active.map((x) => x.elP50Ms))),
    elP50MaxMs: r2(max(active.map((x) => x.elP50Ms))),
    elP99MaxMs: r2(max(active.map((x) => x.elP99Ms))),
    elMaxPeakMs: r2(max(active.map((x) => x.elMaxMs))),
    mongoConnMin: ml.length ? Math.min(...ml.map((x) => x.mongo.connCurrent || 0)) : null,
    mongoConnPeak: ml.length ? max(ml.map((x) => x.mongo.connCurrent || 0)) : null,
    mongoMemPeakMB: ml.length ? max(ml.map((x) => x.mongo.memResidentMB || 0)) : null,
    mongoQueriesDelta: fM && lM ? (lM.opcounters?.query || 0) - (fM.opcounters?.query || 0) : null,
  };
}

function summarizeRun(rawDir, runId) {
  const k6Path = path.join(rawDir, `${runId}-k6-summary.json`);
  const resPath = path.join(rawDir, `${runId}-node-metrics.ndjson`);
  if (!fs.existsSync(k6Path)) return null;
  const k6 = JSON.parse(fs.readFileSync(k6Path, "utf8"));
  const m = k6.metrics;
  const reqs = m.http_reqs?.count || 0;
  const failed = m.http_req_failed?.passes || 0;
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
    successfulRequests: reqs - failed,
    failedRequests: failed,
    errorRatePct: reqs > 0 ? r2((failed / reqs) * 100) : 0,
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
    resources: summarizeResourceFile(resPath),
    perEndpoint,
  };
}

function pctImprovement(before, after, lowerIsBetter) {
  if (before === null || after === null || before === 0) return null;
  if (lowerIsBetter) return r2(((before - after) / before) * 100);
  return r2(((after - before) / before) * 100);
}

const SCENARIO_RUNS = [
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
const ALL_RUNS = [...SCENARIO_RUNS, ...CAP_RUNS];

const ctrlScen = SCENARIO_RUNS.map((r) => summarizeRun(CTRL_RAW, r)).filter(Boolean);
const ctrlCap = CAP_RUNS.map((r) => summarizeRun(CTRL_RAW, r)).filter(Boolean);
const allCtrl = [...ctrlScen, ...ctrlCap];

// Write CONTROL CSVs
const scenHeaders = [
  "run_id","vus_max","total_reqs","success_reqs","failed_reqs","error_rate_pct",
  "rps","avg_ms","med_ms","min_ms","max_ms","p90_ms","p95_ms","p99_ms","data_received_mb","data_rate_kbps"
];
const toScenCsv = (arr) => [
  scenHeaders.join(","),
  ...arr.map((s) => [
    s.runId, s.vusMax, s.totalRequests, s.successfulRequests, s.failedRequests, s.errorRatePct,
    s.rps, s.avgMs, s.medMs, s.minMs, s.maxMs, s.p90Ms, s.p95Ms, s.p99Ms, s.dataReceivedMB, s.dataRateKBps
  ].join(","))
].join("\n") + "\n";

fs.writeFileSync(path.join(CTRL_FINAL, "scenarios-summary-control.csv"), toScenCsv(ctrlScen), "utf8");
fs.writeFileSync(path.join(CTRL_FINAL, "capacity-volumes-control.csv"), toScenCsv(ctrlCap), "utf8");

const epRows = [];
for (const s of allCtrl) {
  for (const ek of ENDPOINT_KEYS) {
    const e = s.perEndpoint[ek];
    if (!e) continue;
    epRows.push([s.runId, ek, `"${e.route}"`, e.count, e.avgMs, e.medMs, e.minMs, e.maxMs, e.p90Ms, e.p95Ms, e.p99Ms, e.avgBytes].join(","));
  }
}
fs.writeFileSync(
  path.join(CTRL_FINAL, "endpoints-by-scenario-control.csv"),
  "run_id,endpoint_key,route,count,avg_ms,med_ms,min_ms,max_ms,p90_ms,p95_ms,p99_ms,avg_bytes\n" + epRows.join("\n") + "\n",
  "utf8"
);

const resHeaders = [
  "run_id","idle_cpu_pct","load_avg_cpu_pct","load_max_cpu_pct",
  "idle_rss_mb","load_end_rss_mb","load_peak_rss_mb","load_avg_heap_used_mb","load_peak_heap_used_mb",
  "el_p50_avg_ms","el_p50_max_ms","el_p99_max_ms","el_max_peak_ms",
  "mongo_conn_min","mongo_conn_peak","mongo_mem_peak_mb","mongo_queries_delta"
];
fs.writeFileSync(
  path.join(CTRL_FINAL, "resources-summary-control.csv"),
  [
    resHeaders.join(","),
    ...allCtrl.filter((s) => s.resources).map((s) => {
      const r = s.resources;
      return [
        s.runId, r.idleCpuPct, r.loadAvgCpuPct, r.loadMaxCpuPct,
        r.idleRssMB, r.loadEndRssMB, r.loadPeakRssMB, r.loadAvgHeapUsedMB, r.loadPeakHeapUsedMB,
        r.elP50AvgMs, r.elP50MaxMs, r.elP99MaxMs, r.elMaxPeakMs,
        r.mongoConnMin ?? "", r.mongoConnPeak ?? "", r.mongoMemPeakMB ?? "", r.mongoQueriesDelta ?? ""
      ].join(",");
    }),
  ].join("\n") + "\n",
  "utf8"
);

// Build before-after-comparison.csv
const compRows = [];
for (const runId of ALL_RUNS) {
  const b = summarizeRun(BASE_RAW, runId);
  const a = summarizeRun(CTRL_RAW, runId);
  if (!b || !a) continue;
  const metrics = [
    ["rps", "req/s", b.rps, a.rps, false],
    ["avg_ms", "ms", b.avgMs, a.avgMs, true],
    ["med_ms", "ms", b.medMs, a.medMs, true],
    ["p90_ms", "ms", b.p90Ms, a.p90Ms, true],
    ["p95_ms", "ms", b.p95Ms, a.p95Ms, true],
    ["p99_ms", "ms", b.p99Ms, a.p99Ms, true],
    ["error_rate_pct", "%", b.errorRatePct, a.errorRatePct, true],
    ["failed_reqs", "count", b.failedRequests, a.failedRequests, true],
    ["load_avg_cpu_pct", "%", b.resources?.loadAvgCpuPct ?? null, a.resources?.loadAvgCpuPct ?? null, true],
    ["load_peak_rss_mb", "MB", b.resources?.loadPeakRssMB ?? null, a.resources?.loadPeakRssMB ?? null, true],
    ["load_peak_heap_used_mb", "MB", b.resources?.loadPeakHeapUsedMB ?? null, a.resources?.loadPeakHeapUsedMB ?? null, true],
    ["el_p50_avg_ms", "ms", b.resources?.elP50AvgMs ?? null, a.resources?.elP50AvgMs ?? null, true],
    ["el_max_peak_ms", "ms", b.resources?.elMaxPeakMs ?? null, a.resources?.elMaxPeakMs ?? null, true],
    ["mongo_conn_peak", "count", b.resources?.mongoConnPeak ?? null, a.resources?.mongoConnPeak ?? null, true],
    ["mongo_queries_delta", "count", b.resources?.mongoQueriesDelta ?? null, a.resources?.mongoQueriesDelta ?? null, true],
  ];
  for (const [mName, unit, bv, av, lowerBetter] of metrics) {
    if (bv === null || av === null) continue;
    const absDiff = r2(av - bv);
    const imp = pctImprovement(bv, av, lowerBetter);
    compRows.push([runId, "global", mName, unit, bv, av, absDiff, imp ?? "N/A", lowerBetter ? "lower_is_better" : "higher_is_better"].join(","));
  }
  for (const ek of ENDPOINT_KEYS) {
    const be = b.perEndpoint[ek];
    const ae = a.perEndpoint[ek];
    if (!be || !ae) continue;
    for (const [mName, bv, av] of [
      ["ep_avg_ms", be.avgMs, ae.avgMs],
      ["ep_p95_ms", be.p95Ms, ae.p95Ms],
    ]) {
      compRows.push([runId, ek, mName, "ms", bv, av, r2(av - bv), pctImprovement(bv, av, true) ?? "N/A", "lower_is_better"].join(","));
    }
  }
}

fs.writeFileSync(
  path.join(CTRL_OUT, "before-after-comparison.csv"),
  "run_id,scope,metric,unit,before_value,after_value,abs_diff,improvement_pct,direction\n" + compRows.join("\n") + "\n",
  "utf8"
);

// Print soak memory stats for control
const soakPath = path.join(CTRL_RAW, "s6_soak_medium-node-metrics.ndjson");
if (fs.existsSync(soakPath)) {
  const rows = fs.readFileSync(soakPath, "utf8").trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
  fs.writeFileSync(
    path.join(CTRL_FINAL, "soak-memory-series-control.csv"),
    "uptime_sec,rss_mb,heap_total_mb,heap_used_mb,external_mb,cpu_pct_single_core,el_p50_ms,el_max_ms\n" +
      rows.map((x) => `${x.uptimeSec},${x.rssMB},${x.heapTotalMB},${x.heapUsedMB},${x.externalMB},${x.cpuPctSingleCore},${x.elP50Ms},${x.elMaxMs}`).join("\n") + "\n",
    "utf8"
  );
}

console.log(`Generated CONTROL summaries (${ctrlScen.length} scenarios, ${ctrlCap.length} capacity runs, ${compRows.length} comparison rows)`);
