import fs from "node:fs";
import path from "node:path";

const profDir = process.argv[2] || "quality-performance/01-measure/profiling/s2_normal_medium";
const files = fs.readdirSync(profDir).filter((f) => f.endsWith(".cpuprofile"));
if (files.length === 0) {
  console.error("No .cpuprofile found in", profDir);
  process.exit(1);
}

const profPath = path.join(profDir, files[0]);
const prof = JSON.parse(fs.readFileSync(profPath, "utf8"));

const nodesById = new Map();
for (const n of prof.nodes || []) {
  nodesById.set(n.id, { ...n, selfTimeUs: 0, totalTimeUs: 0 });
}

// Compute selfTimeUs from samples + timeDeltas (V8 cpuprofile format)
const samples = prof.samples || [];
const timeDeltas = prof.timeDeltas || [];
let totalActiveUs = 0;
let idleUs = 0;
let gcUs = 0;

for (let i = 0; i < samples.length; i++) {
  const dt = timeDeltas[i] || 0;
  const node = nodesById.get(samples[i]);
  if (!node) continue;
  const fn = node.callFrame?.functionName || "(anonymous)";
  if (fn === "(idle)") {
    idleUs += dt;
  } else {
    totalActiveUs += dt;
    if (fn === "(garbage collector)") gcUs += dt;
  }
  node.selfTimeUs += dt;
}

// Aggregate by function + url + lineNumber (excluding idle)
const agg = new Map();
for (const n of nodesById.values()) {
  const cf = n.callFrame || {};
  const fn = cf.functionName || "(anonymous)";
  if (fn === "(idle)" || fn === "(program)") continue;
  const url = (cf.url || "(native)").replace(/^file:\/\/\//, "");
  const key = `${fn}|${url}|${cf.lineNumber ?? -1}`;
  const cur = agg.get(key) || {
    functionName: fn,
    url,
    line: (cf.lineNumber ?? -1) + 1,
    selfTimeMs: 0,
    hitCount: 0,
  };
  cur.selfTimeMs += n.selfTimeUs / 1000;
  cur.hitCount += n.hitCount || 0;
  agg.set(key, cur);
}

const allEntries = [...agg.values()].sort((a, b) => b.selfTimeMs - a.selfTimeMs);
const appEntries = allEntries.filter(
  (e) =>
    !e.url.includes("node_modules") &&
    (e.url.includes("/src/") || e.url.includes("\\src\\") || e.url.endsWith("/server.js") || e.url.endsWith("\\server.js"))
);
const depsEntries = allEntries.filter(
  (e) => e.url.includes("node_modules")
);

const totalTimeMs = (totalActiveUs + idleUs) / 1000;
const activeTimeMs = totalActiveUs / 1000;

const result = {
  profileFile: profPath.replace(/\\/g, "/"),
  sampleCount: samples.length,
  totalDurationMs: Number(totalTimeMs.toFixed(2)),
  activeCpuTimeMs: Number(activeTimeMs.toFixed(2)),
  idleTimeMs: Number((idleUs / 1000).toFixed(2)),
  gcTimeMs: Number((gcUs / 1000).toFixed(2)),
  gcPctOfActive: activeTimeMs > 0 ? Number(((gcUs / 1000 / activeTimeMs) * 100).toFixed(2)) : 0,
  top20AllSelfTime: allEntries.slice(0, 20).map((e) => ({
    ...e,
    selfTimeMs: Number(e.selfTimeMs.toFixed(2)),
    pctActiveCpu: activeTimeMs > 0 ? Number(((e.selfTimeMs / activeTimeMs) * 100).toFixed(2)) : 0,
  })),
  top20AppSrcSelfTime: appEntries.slice(0, 20).map((e) => ({
    ...e,
    selfTimeMs: Number(e.selfTimeMs.toFixed(2)),
    pctActiveCpu: activeTimeMs > 0 ? Number(((e.selfTimeMs / activeTimeMs) * 100).toFixed(2)) : 0,
  })),
  top15DepsSelfTime: depsEntries.slice(0, 15).map((e) => ({
    ...e,
    selfTimeMs: Number(e.selfTimeMs.toFixed(2)),
    pctActiveCpu: activeTimeMs > 0 ? Number(((e.selfTimeMs / activeTimeMs) * 100).toFixed(2)) : 0,
  })),
};

const outPath = path.join(profDir, "cpuprofile-summary.json");
fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf8");
console.log(JSON.stringify({
  totalDurationMs: result.totalDurationMs,
  activeCpuTimeMs: result.activeCpuTimeMs,
  gcTimeMs: result.gcTimeMs,
  gcPctOfActive: result.gcPctOfActive,
  top5All: result.top20AllSelfTime.slice(0, 5),
  top5App: result.top20AppSrcSelfTime.slice(0, 5),
}, null, 2));
