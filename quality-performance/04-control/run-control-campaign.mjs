import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { startIsolatedMongod, startBackendServer } from "../01-measure/bench-lib.mjs";

const K6_EXE = "C:\\Users\\yefer\\AppData\\Local\\Programs\\k6\\k6-v2.4.0-windows-amd64\\k6.exe";
const PORT = 5055;
const OUT_RAW = "quality-performance/04-control/final-measurements/raw";
fs.mkdirSync(OUT_RAW, { recursive: true });

function runK6({ scenario, manifestPath, targetKind = "primary", summaryOut, rawOut }) {
  return new Promise((resolve, reject) => {
    const absScript = path.resolve("quality-performance/01-measure/time-behaviour/k6-suite.js");
    const absManifest = path.resolve(manifestPath);
    const absConfig = path.resolve("quality-performance/01-measure/time-behaviour/k6-config.json");
    const k6AppData = path.resolve("quality-performance/01-measure/raw-results/.k6-appdata");
    fs.mkdirSync(k6AppData, { recursive: true });
    const args = [
      "run",
      "--config", absConfig,
      "--summary-export", summaryOut,
      "-e", `BASE_URL=http://127.0.0.1:${PORT}/api`,
      "-e", `SCENARIO=${scenario}`,
      "-e", `TARGET_KIND=${targetKind}`,
      "-e", `MANIFEST_PATH=${absManifest.replace(/\\/g, "/")}`,
      absScript,
    ];
    const p = spawn(K6_EXE, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, APPDATA: k6AppData, LOCALAPPDATA: k6AppData },
    });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (d) => (stdout += d.toString()));
    p.stderr.on("data", (d) => (stderr += d.toString()));
    p.on("exit", (code) => {
      fs.writeFileSync(rawOut, stdout + "\n--- STDERR ---\n" + stderr, "utf8");
      if (code !== 0) reject(new Error(`k6 exited ${code} for ${scenario}: ${stderr.slice(-400)}`));
      else resolve();
    });
  });
}

async function runOne({ runId, dbName, manifestPath, scenario, targetKind = "primary", cpuProf = false }) {
  console.log(`\n[CTRL] Starting ${runId} (db=${dbName}, scenario=${scenario}, target=${targetKind}, cpuProf=${cpuProf})...`);
  const metricsPath = path.resolve(`${OUT_RAW}/${runId}-node-metrics.ndjson`);
  const serverLogPath = path.resolve(`quality-performance/06-evidence/test-logs/ctrl-${runId}-server.log`);
  const summaryOut = path.resolve(`${OUT_RAW}/${runId}-k6-summary.json`);
  const rawOut = path.resolve(`${OUT_RAW}/${runId}-k6-stdout.log`);
  const cpuProfOut = cpuProf
    ? path.resolve(`quality-performance/04-control/final-measurements/profiling/${runId}/profile.cpuprofile`)
    : null;

  if (fs.existsSync(metricsPath)) fs.unlinkSync(metricsPath);

  const server = await startBackendServer({
    dbName,
    port: PORT,
    metricsLogPath: metricsPath,
    cpuProfOut,
    cpuProfStartMs: 10000,
    cpuProfDurMs: 35000,
    serverLogPath,
  });
  try {
    await new Promise((r) => setTimeout(r, 5000));
    const t0 = Date.now();
    await runK6({ scenario, manifestPath, targetKind, summaryOut, rawOut });
    const elapsedMs = Date.now() - t0;
    await new Promise((r) => setTimeout(r, 2000));
    console.log(`[CTRL] Completed ${runId} in ${(elapsedMs / 1000).toFixed(1)}s`);
  } finally {
    await server.stop();
  }
}

async function main() {
  const mode = process.argv[2] || "part1";
  const medManifest = "quality-performance/01-measure/datasets/manifest-medium.json";
  const medDb = "gestion_pfe_bench_medium";
  const part1 = [
    { runId: "s1_baseline_medium", dbName: medDb, manifestPath: medManifest, scenario: "s1_baseline" },
    { runId: "s2_normal_medium", dbName: medDb, manifestPath: medManifest, scenario: "s2_normal", cpuProf: true },
    { runId: "s3_high_medium", dbName: medDb, manifestPath: medManifest, scenario: "s3_high" },
    { runId: "s4_ramp_medium", dbName: medDb, manifestPath: medManifest, scenario: "s4_ramp" },
    { runId: "s5_stress_medium", dbName: medDb, manifestPath: medManifest, scenario: "s5_stress" },
  ];
  const part2 = [
    { runId: "s6_soak_medium", dbName: medDb, manifestPath: medManifest, scenario: "s6_soak" },
    { runId: "s7_concurrency_medium", dbName: medDb, manifestPath: medManifest, scenario: "s7_concurrency" },
    { runId: "cap_small_primary", dbName: "gestion_pfe_bench_small", manifestPath: "quality-performance/01-measure/datasets/manifest-small.json", scenario: "cap_volume", targetKind: "primary" },
    { runId: "cap_medium_primary", dbName: medDb, manifestPath: medManifest, scenario: "cap_volume", targetKind: "primary" },
    { runId: "cap_large_primary", dbName: "gestion_pfe_bench_large", manifestPath: "quality-performance/01-measure/datasets/manifest-large.json", scenario: "cap_volume", targetKind: "primary" },
    { runId: "cap_large_mega", dbName: "gestion_pfe_bench_large", manifestPath: "quality-performance/01-measure/datasets/manifest-large.json", scenario: "cap_volume", targetKind: "mega" },
  ];
  const runs = mode === "part1" ? part1 : mode === "part2" ? part2 : [...part1, ...part2];

  const mongod = await startIsolatedMongod(`mongod-ctrl-${mode}.log`);
  try {
    for (const r of runs) await runOne(r);
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
