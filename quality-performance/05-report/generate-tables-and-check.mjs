import fs from "node:fs";
import path from "node:path";

const OUT_TAB = "quality-performance/05-report/tables";
fs.mkdirSync(OUT_TAB, { recursive: true });

function parseCsv(fp) {
  const lines = fs.readFileSync(fp, "utf8").trim().split(/\r?\n/);
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const vals = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === "," && !inQ) { vals.push(cur); cur = ""; }
      else cur += ch;
    }
    vals.push(cur);
    const o = {};
    headers.forEach((h, i) => (o[h] = vals[i]));
    return o;
  });
}

const esc = (s) => String(s ?? "")
  .replace(/\\/g, "\\textbackslash{}")
  .replace(/_/g, "\\_")
  .replace(/%/g, "\\%")
  .replace(/\$/g, "\\$")
  .replace(/&/g, "\\&")
  .replace(/#/g, "\\#");

const fmt = (n, d = 2) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return esc(n);
  return v.toFixed(d).replace(".", ",");
};

// 1. CK Metrics table
const ck = parseCsv("quality-performance/01-measure/oo-metrics/ck-metrics-classes.csv");
let texCk = `\\begin{tabular}{l l c r r r r r r r r r}\n\\hline\n`;
texCk += `\\textbf{Classe} & \\textbf{Parent} & \\textbf{Stat.} & \\textbf{WMC$_1$} & \\textbf{CC} & \\textbf{Cog.} & \\textbf{DIT} & \\textbf{NOC} & \\textbf{CBO$_m$} & \\textbf{RFC} & \\textbf{LCOM1} & \\textbf{LCOM4} \\\\\n\\hline\n`;
for (const r of ck) {
  texCk += `${esc(r.class_name)} & ${r.super_class ? esc(r.super_class) : "--"} & ${r.is_stateless === "true" ? "Oui" : "Non"} & ${r.wmc_methods_total} & ${r.wmc_cc} & ${r.cognitive_complexity_sum} & ${r.dit} & ${r.noc} & ${r.cbo_internal_modules} & ${r.rfc} & ${esc(r.lcom1)} & ${esc(r.lcom4)} \\\\\n`;
}
texCk += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-ck-classes.tex"), texCk, "utf8");

// 2. Scenarios Before vs After
const scBase = parseCsv("quality-performance/01-measure/time-behaviour/scenarios-summary.csv");
const scCtrl = parseCsv("quality-performance/04-control/final-measurements/scenarios-summary-control.csv");
const scCtrlMap = new Map(scCtrl.map((r) => [r.run_id, r]));

let texSc = `\\begin{tabular}{l r r r r r r r r}\n\\hline\n`;
texSc += `\\textbf{Scénario} & \\textbf{VUs} & \\textbf{Req/s Av.} & \\textbf{Req/s Ap.} & \\textbf{Moy Av.} & \\textbf{Moy Ap.} & \\textbf{P95 Av.} & \\textbf{P95 Ap.} & \\textbf{Err. Av./Ap.} \\\\\n\\hline\n`;
for (const b of scBase) {
  if (b.run_id === "s0_smoke_small") continue;
  const a = scCtrlMap.get(b.run_id);
  if (!a) continue;
  const label = esc(b.run_id.replace("_medium", ""));
  texSc += `${label} & ${b.vus_max} & ${fmt(b.rps)} & ${fmt(a.rps)} & ${fmt(b.avg_ms)} & ${fmt(a.avg_ms)} & ${fmt(b.p95_ms)} & ${fmt(a.p95_ms)} & ${fmt(b.error_rate_pct)}\\%/${fmt(a.error_rate_pct)}\\% \\\\\n`;
}
texSc += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-scenarios-compare.tex"), texSc, "utf8");

// 3. Capacity Multi-Volumes Before vs After
const capBase = parseCsv("quality-performance/01-measure/capacity/capacity-volumes.csv");
const capCtrl = parseCsv("quality-performance/04-control/final-measurements/capacity-volumes-control.csv");
const capCtrlMap = new Map(capCtrl.map((r) => [r.run_id, r]));

let texCap = `\\begin{tabular}{l r r r r r r r}\n\\hline\n`;
texCap += `\\textbf{Volume (10 VUs)} & \\textbf{RPS Av.} & \\textbf{RPS Ap.} & \\textbf{Moy Av.} & \\textbf{Moy Ap.} & \\textbf{P95 Av.} & \\textbf{P95 Ap.} & \\textbf{Err. Av./Ap.} \\\\\n\\hline\n`;
for (const b of capBase) {
  const a = capCtrlMap.get(b.run_id);
  if (!a) continue;
  texCap += `${esc(b.run_id)} & ${fmt(b.rps)} & ${fmt(a.rps)} & ${fmt(b.avg_ms)} & ${fmt(a.avg_ms)} & ${fmt(b.p95_ms)} & ${fmt(a.p95_ms)} & ${fmt(b.error_rate_pct)}\\%/${fmt(a.error_rate_pct)}\\% \\\\\n`;
}
texCap += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-capacity-compare.tex"), texCap, "utf8");

// 4. Per-endpoint s2_normal_medium Before vs After
const epBase = parseCsv("quality-performance/01-measure/time-behaviour/endpoints-by-scenario.csv").filter((r) => r.run_id === "s2_normal_medium");
const epCtrl = parseCsv("quality-performance/04-control/final-measurements/endpoints-by-scenario-control.csv").filter((r) => r.run_id === "s2_normal_medium");
const epCtrlMap = new Map(epCtrl.map((r) => [r.endpoint_key, r]));

let texEp = `\\begin{tabular}{l r r r r r r}\n\\hline\n`;
texEp += `\\textbf{Endpoint} & \\textbf{Moy Av.} & \\textbf{Moy Ap.} & \\textbf{Gain} & \\textbf{P95 Av.} & \\textbf{P95 Ap.} & \\textbf{Taille (o)} \\\\\n\\hline\n`;
for (const b of epBase) {
  const a = epCtrlMap.get(b.endpoint_key);
  if (!a) continue;
  const gain = ((Number(b.avg_ms) - Number(a.avg_ms)) / Number(b.avg_ms)) * 100;
  texEp += `${esc(b.route)} & ${fmt(b.avg_ms)} & ${fmt(a.avg_ms)} & $-$${fmt(gain)}\\% & ${fmt(b.p95_ms)} & ${fmt(a.p95_ms)} & ${b.avg_bytes} \\\\\n`;
}
texEp += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-endpoints-s2.tex"), texEp, "utf8");

// 5. Explain Large Before vs After
const exBase = parseCsv("quality-performance/01-measure/mongodb-analysis/explain-large.csv");
const exCtrl = parseCsv("quality-performance/04-control/final-measurements/explain-large-control.csv");
const exCtrlMap = new Map(exCtrl.map((r) => [r.query_name, r]));

let texEx = `\\begin{tabular}{l r r r r c c}\n\\hline\n`;
texEx += `\\textbf{Requête (Large)} & \\textbf{ms Av.} & \\textbf{ms Ap.} & \\textbf{Docs Av.} & \\textbf{Docs Ap.} & \\textbf{COLL.} & \\textbf{SORT} \\\\\n\\hline\n`;
const shortNames = {
  "Dashboard: Project.aggregate (getProgress)": "getProgress (agg. 3 niv. vs plate)",
  "PendingValidations: Task.find({ userStoryId: {$in}, status: 'Done' })": "PendingVal: Task.find (Done)",
  "PendingValidations (N+1 item): Validation.find({ taskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1)": "PendingVal: Validation (1 item/batch)",
  "StandbyTasks: Task.find({ userStoryId: {$in}, status: 'Standby' })": "StandbyTasks: Task.find",
  "UserStory: UserStory.find({ sprintId, deletedAt: null }).sort({ createdAt: 1 })": "UserStory (by sprintId)",
  "UserStoryAll: UserStory.find({ sprintId: {$in}, deletedAt: null }).sort({ startDate: 1 })": "UserStoryAll (by sprintIds)",
  "MakeFullReport: Sprint.find({ projectId })": "MakeFullReport: Sprint.find",
  "MakeFullReport: UserStory.find({ sprintId: {$in} })": "MakeFullReport: UserStory.find",
  "MakeFullReport: Task.find({ userStoryId: {$in} })": "MakeFullReport: Task.find",
  "TasksForUserStory: Task.find({ userStoryId })": "TasksForUserStory: Task.find",
  "LatestMeetings: Meeting.find({ projectId, deletedAt: null }).sort({ scheduledDate: -1 }).limit(5)": "LatestMeetings (top 5)",
};
for (const b of exBase) {
  const sn = shortNames[b.query_name];
  if (!sn) continue;
  let a = exCtrlMap.get(b.query_name);
  if (b.query_name.startsWith("Dashboard: Project.aggregate (getProgress)")) {
    a = exCtrlMap.get("Progress (NEW): Task.aggregate ($match userStoryId $group)");
  } else if (b.query_name.startsWith("PendingValidations (N+1 item)")) {
    a = exCtrlMap.get("PendingValidations (NEW batch): Validation.aggregate ($match taskId $in)");
  }
  if (!a) continue;
  const coll = `${b.has_collscan === "true" ? "Oui" : "Non"}/${a.has_collscan === "true" ? "Oui" : "Non"}`;
  const srt = `${b.has_in_memory_sort === "true" ? "Oui" : "Non"}/${a.has_in_memory_sort === "true" ? "Oui" : "Non"}`;
  texEx += `${esc(sn)} & ${b.execution_time_ms} & ${a.execution_time_ms} & ${b.total_docs_examined} & ${a.total_docs_examined} & ${coll} & ${srt} \\\\\n`;
}
texEx += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-explain-large.tex"), texEx, "utf8");

// 6. Resources Before vs After
const resBase = parseCsv("quality-performance/01-measure/resource-utilization/resources-summary.csv");
const resCtrl = parseCsv("quality-performance/04-control/final-measurements/resources-summary-control.csv");
const resCtrlMap = new Map(resCtrl.map((r) => [r.run_id, r]));

let texRes = `\\begin{tabular}{l r r r r r r r r}\n\\hline\n`;
texRes += `\\textbf{Scénario} & \\textbf{CPU Av.} & \\textbf{CPU Ap.} & \\textbf{RSS Av.} & \\textbf{RSS Ap.} & \\textbf{EL P50 Av.} & \\textbf{EL P50 Ap.} & \\textbf{Conn. Av.} & \\textbf{Conn. Ap.} \\\\\n\\hline\n`;
for (const b of resBase) {
  if (b.run_id === "s0_smoke_small" || b.run_id.startsWith("cap_")) continue;
  const a = resCtrlMap.get(b.run_id);
  if (!a) continue;
  texRes += `${esc(b.run_id.replace("_medium", ""))} & ${fmt(b.load_avg_cpu_pct,1)}\\% & ${fmt(a.load_avg_cpu_pct,1)}\\% & ${fmt(b.load_peak_rss_mb,0)} & ${fmt(a.load_peak_rss_mb,0)} & ${fmt(b.el_p50_avg_ms,1)} & ${fmt(a.el_p50_avg_ms,1)} & ${b.mongo_conn_peak} & ${a.mongo_conn_peak} \\\\\n`;
}
texRes += `\\hline\n\\end{tabular}\n`;
fs.writeFileSync(path.join(OUT_TAB, "table-resources-compare.tex"), texRes, "utf8");

console.log("Generated 6 LaTeX tables in", OUT_TAB);
