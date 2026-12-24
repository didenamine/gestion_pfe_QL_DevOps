import fs from "node:fs";
import path from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import inspector from "node:inspector";
import mongoose from "mongoose";

const cpuProfOut = process.env.CPU_PROFILE_OUT;
const cpuProfStartMs = Number(process.env.CPU_PROFILE_START_MS || 8000);
const cpuProfDurMs = Number(process.env.CPU_PROFILE_DURATION_MS || 30000);

if (cpuProfOut) {
  fs.mkdirSync(path.dirname(cpuProfOut), { recursive: true });
  const session = new inspector.Session();
  session.connect();
  setTimeout(() => {
    session.post("Profiler.enable", () => {
      session.post("Profiler.setSamplingInterval", { interval: 1000 }, () => {
        session.post("Profiler.start", () => {
          console.log(`[Probe] CPU profiler started for ${cpuProfDurMs}ms`);
          setTimeout(() => {
            session.post("Profiler.stop", (err, { profile }) => {
              if (!err && profile) {
                fs.writeFileSync(cpuProfOut, JSON.stringify(profile), "utf8");
                console.log(`[Probe] CPU profile saved to ${cpuProfOut}`);
              }
              session.disconnect();
            });
          }, cpuProfDurMs).unref();
        });
      });
    });
  }, cpuProfStartMs).unref();
}

const logPath = process.env.METRICS_LOG_PATH;
if (logPath) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const h = monitorEventLoopDelay({ resolution: 10 });
  h.enable();

  let lastCpu = process.cpuUsage();
  let lastHr = process.hrtime.bigint();
  let tick = 0;

  const sample = async () => {
    tick += 1;
    const nowHr = process.hrtime.bigint();
    const elapsedUs = Number(nowHr - lastHr) / 1000;
    const cpuDiff = process.cpuUsage(lastCpu);
    lastCpu = process.cpuUsage();
    lastHr = nowHr;

    const mem = process.memoryUsage();
    const totalCpuUs = cpuDiff.user + cpuDiff.system;
    const cpuPctSingleCore = elapsedUs > 0 ? Number(((totalCpuUs / elapsedUs) * 100).toFixed(2)) : 0;

    const record = {
      ts: new Date().toISOString(),
      uptimeSec: Number(process.uptime().toFixed(2)),
      rssMB: Number((mem.rss / 1048576).toFixed(2)),
      heapTotalMB: Number((mem.heapTotal / 1048576).toFixed(2)),
      heapUsedMB: Number((mem.heapUsed / 1048576).toFixed(2)),
      externalMB: Number((mem.external / 1048576).toFixed(2)),
      cpuUserMs: Number((cpuDiff.user / 1000).toFixed(2)),
      cpuSystemMs: Number((cpuDiff.system / 1000).toFixed(2)),
      cpuPctSingleCore,
      elP50Ms: Number((h.percentile(50) / 1e6).toFixed(3)),
      elP95Ms: Number((h.percentile(95) / 1e6).toFixed(3)),
      elP99Ms: Number((h.percentile(99) / 1e6).toFixed(3)),
      elMaxMs: Number((h.max / 1e6).toFixed(3)),
    };
    h.reset();

    if (tick % 2 === 0 && mongoose.connection.readyState === 1 && mongoose.connection.db) {
      try {
        const ss = await mongoose.connection.db.admin().command({ serverStatus: 1 });
        record.mongo = {
          connCurrent: ss.connections?.current,
          connAvailable: ss.connections?.available,
          opcounters: ss.opcounters,
          memResidentMB: ss.mem?.resident,
          memVirtualMB: ss.mem?.virtual,
        };
      } catch {
        // ignore transient serverStatus error during shutdown
      }
    }

    fs.appendFileSync(logPath, JSON.stringify(record) + "\n", "utf8");
  };

  const timer = setInterval(sample, 1000);
  timer.unref();
}
