import fs from "node:fs";
import path from "node:path";

const PARETO_DIR = "quality-performance/02-analyze/pareto";
fs.mkdirSync(PARETO_DIR, { recursive: true });

function parseCsv(filePath) {
  const lines = fs.readFileSync(filePath, "utf8").trim().split(/\r?\n/);
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const vals = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = !inQ;
        }
      } else if (ch === "," && !inQ) {
        vals.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    vals.push(cur);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = vals[i]));
    return obj;
  });
}

function writePareto(outName, items, valueKey, labelKey) {
  const sorted = [...items].sort((a, b) => Number(b[valueKey]) - Number(a[valueKey]));
  const total = sorted.reduce((s, x) => s + Number(x[valueKey]), 0);
  let cum = 0;
  const rows = sorted.map((x, idx) => {
    const v = Number(x[valueKey]);
    const pct = total > 0 ? (v / total) * 100 : 0;
    cum += pct;
    return `${idx + 1},"${String(x[labelKey]).replace(/"/g, '""')}",${v.toFixed(2)},${pct.toFixed(2)},${cum.toFixed(2)}`;
  });
  fs.writeFileSync(
    path.join(PARETO_DIR, outName),
    `rank,item,value,contribution_pct,cumulative_pct\n` + rows.join("\n") + "\n",
    "utf8"
  );
  return { total: Number(total.toFixed(2)), top2Pct: rows.length >= 2 ? Number(rows[1].split(",").pop()) : 100 };
}

// 1. Pareto latency by endpoint (s2_normal_medium: avg_ms * count = total latency time)
const epRows = parseCsv("quality-performance/01-measure/time-behaviour/endpoints-by-scenario.csv");
const s2Rows = epRows.filter((r) => r.run_id === "s2_normal_medium").map((r) => ({
  route: r.route,
  totalWaitMs: Number(r.avg_ms) * Number(r.count),
  avgMs: Number(r.avg_ms),
  avgBytes: Number(r.avg_bytes),
}));
const pLatS2 = writePareto("pareto-latency-s2-normal.csv", s2Rows, "totalWaitMs", "route");
const pBytesS2 = writePareto("pareto-payload-s2-normal.csv", s2Rows, "avgBytes", "route");

// 2. Pareto latency by endpoint (s5_stress_medium)
const s5Rows = epRows.filter((r) => r.run_id === "s5_stress_medium").map((r) => ({
  route: r.route,
  totalWaitMs: Number(r.avg_ms) * Number(r.count),
}));
const pLatS5 = writePareto("pareto-latency-s5-stress.csv", s5Rows, "totalWaitMs", "route");

// 3. Pareto MongoDB docs examined (large)
const expLarge = parseCsv("quality-performance/01-measure/mongodb-analysis/explain-large.csv");
const pDocsLarge = writePareto("pareto-mongodb-docs-large.csv", expLarge, "total_docs_examined", "query_name");

// 4. Pareto CPU self-time (s2_normal_medium_cpuprof)
const cpuProf = JSON.parse(
  fs.readFileSync("quality-performance/01-measure/profiling/s2_normal_medium_cpuprof/cpuprofile-summary.json", "utf8")
);
const pCpu = writePareto("pareto-cpu-selftime.csv", cpuProf.top20AllSelfTime, "selfTimeMs", "functionName");

// 5. Pareto errors (s5_stress_medium: 86 failures, all on e03_pending_validations; s4_ramp_medium: 12 failures, all on e03)
const errItems = [
  { endpoint: "GET /api/dashboard/supervisor/validations/:projectId", failures: 86 + 12 },
  { endpoint: "All 10 other endpoints combined", failures: 0 },
];
const pErr = writePareto("pareto-errors-s4-s5.csv", errItems, "failures", "endpoint");

console.log(JSON.stringify({ pLatS2, pBytesS2, pLatS5, pDocsLarge, pCpu, pErr }, null, 2));
