import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { startIsolatedMongod, startBackendServer } from "./bench-lib.mjs";

const K6_EXE = "C:\\Users\\yefer\\AppData\\Local\\Programs\\k6\\k6-v2.4.0-windows-amd64\\k6.exe";
const PORT = 5055;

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
    p.stdout.on("data", (d) => {
      const s = d.toString();
      stdout += s;
    });
    p.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    p.on("exit", (code) => {
      fs.writeFileSync(rawOut, stdout + "\n--- STDERR ---\n" + stderr, "utf8");
      if (code !== 0) reject(new Error(`k6 exited ${code} for ${scenario}: ${stderr.slice(-400)}`));
      else resolve({ stdout, stderr });
    });
  });
}

async function runOne({ runId, dbName, manifestPath, scenario, targetKind = "primary", cpuProf = false }) {
  console.log(`\n[RUN] Starting ${runId} (db=${dbName}, scenario=${scenario}, target=${targetKind}, cpuProf=${cpuProf})...`);
  const metricsPath = path.resolve(`quality-performance/01-measure/raw-results/${runId}-node-metrics.ndjson`);
  const serverLogPath = path.resolve(`quality-performance/06-evidence/test-logs/${runId}-server.log`);
  const summaryOut = path.resolve(`quality-performance/01-measure/raw-results/${runId}-k6-summary.json`);
  const rawOut = path.resolve(`quality-performance/01-measure/raw-results/${runId}-k6-stdout.log`);
  const cpuProfOut = cpuProf
    ? path.resolve(`quality-performance/01-measure/profiling/${runId}/profile.cpuprofile`)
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
    // 5 seconds idle baseline
    await new Promise((r) => setTimeout(r, 5000));
    const t0 = Date.now();
    await runK6({ scenario, manifestPath, targetKind, summaryOut, rawOut });
    const elapsedMs = Date.now() - t0;
    await new Promise((r) => setTimeout(r, 2000));
    console.log(`[RUN] Completed ${runId} in ${(elapsedMs / 1000).toFixed(1)}s`);
    return { runId, elapsedMs, summaryOut, metricsPath };
  } finally {
    await server.stop();
  }
}

async function main() {
  const mode = process.argv[2] || "smoke";
  const mongod = await startIsolatedMongod(`mongod-${mode}.log`);
  try {
    if (mode === "smoke") {
      await runOne({
        runId: "s0_smoke_small",
        dbName: "gestion_pfe_bench_small",
        manifestPath: "quality-performance/01-measure/datasets/manifest-small.json",
        scenario: "s0_smoke",
      });
    } else if (mode === "scenarios-part1" || mode === "scenarios-part2" || mode === "all-scenarios") {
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
      ];
      const runs = mode === "scenarios-part1" ? part1 : mode === "scenarios-part2" ? part2 : [...part1, ...part2];
      for (const r of runs) {
        await runOne(r);
      }
    } else if (mode === "cpu-profile") {
      await runOne({
        runId: "s2_normal_medium_cpuprof",
        dbName: "gestion_pfe_bench_medium",
        manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
        scenario: "s2_normal",
        cpuProf: true,
      });
    } else if (mode === "capacity-and-cpuprof") {
      const runs = [
        {
          runId: "cap_small_primary",
          dbName: "gestion_pfe_bench_small",
          manifestPath: "quality-performance/01-measure/datasets/manifest-small.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_medium_primary",
          dbName: "gestion_pfe_bench_medium",
          manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_primary",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_mega",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "mega",
        },
        {
          runId: "s2_normal_medium_cpuprof",
          dbName: "gestion_pfe_bench_medium",
          manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
          scenario: "s2_normal",
          cpuProf: true,
        },
      ];
      for (const r of runs) {
        await runOne(r);
      }
    } else if (mode === "capacity-volumes") {
      const runs = [
        {
          runId: "cap_small_primary",
          dbName: "gestion_pfe_bench_small",
          manifestPath: "quality-performance/01-measure/datasets/manifest-small.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_medium_primary",
          dbName: "gestion_pfe_bench_medium",
          manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_primary",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_mega",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "mega",
        },
      ];
      for (const r of runs) {
        await runOne(r);
      }
    } else if (mode === "cpu-profile") {
      await runOne({
        runId: "s2_normal_medium_cpuprof",
        dbName: "gestion_pfe_bench_medium",
        manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
        scenario: "s2_normal",
        cpuProf: true,
      });
    } else if (mode === "capacity-and-cpuprof") {
      const runs = [
        {
          runId: "cap_small_primary",
          dbName: "gestion_pfe_bench_small",
          manifestPath: "quality-performance/01-measure/datasets/manifest-small.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_medium_primary",
          dbName: "gestion_pfe_bench_medium",
          manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_primary",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "primary",
        },
        {
          runId: "cap_large_mega",
          dbName: "gestion_pfe_bench_large",
          manifestPath: "quality-performance/01-measure/datasets/manifest-large.json",
          scenario: "cap_volume",
          targetKind: "mega",
        },
        {
          runId: "s2_normal_medium_cpuprof",
          dbName: "gestion_pfe_bench_medium",
          manifestPath: "quality-performance/01-measure/datasets/manifest-medium.json",
          scenario: "s2_normal",
          cpuProf: true,
        },
      ];
      for (const r of runs) {
        await runOne(r);
      }
    }
  } finally {
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
