import fs from "node:fs";
import path from "node:path";
import { parse, VisitorKeys } from "espree";

const ROOT = process.cwd();
const OUT_OO = path.join(ROOT, "quality-performance", "04-control", "oo-metrics");
fs.mkdirSync(OUT_OO, { recursive: true });

// Re-run the exact same static analyzer, redirecting output into 04-control/oo-metrics
const srcScript = fs.readFileSync(
  path.join(ROOT, "quality-performance", "01-measure", "oo-metrics", "analyze-static.mjs"),
  "utf8"
);
const ctrlScript = srcScript
  .replace(
    'const OUT_OO = path.join(ROOT, "quality-performance", "01-measure", "oo-metrics");',
    'const OUT_OO = path.join(ROOT, "quality-performance", "04-control", "oo-metrics");'
  )
  .replace(
    'const OUT_SCOPE = path.join(ROOT, "quality-performance", "00-scope");',
    'const OUT_SCOPE = path.join(ROOT, "quality-performance", "04-control", "oo-metrics");'
  );

const tmpPath = path.join(OUT_OO, "_run-analyze-control.mjs");
fs.writeFileSync(tmpPath, ctrlScript, "utf8");
import("node:child_process").then(({ execFileSync }) => {
  const out = execFileSync(process.execPath, [tmpPath], { encoding: "utf8" });
  console.log(out);
  fs.unlinkSync(tmpPath);
});
