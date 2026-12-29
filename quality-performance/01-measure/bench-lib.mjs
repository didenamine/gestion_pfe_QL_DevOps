import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";

export const MONGOD_EXE = "C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe";
export const MONGO_PORT = 27019;
export const MONGO_DATA_DIR = "C:\\Users\\yefer\\Desktop\\qualité - project\\.bench-mongo\\data";
export const MONGO_LOG_DIR = "C:\\Users\\yefer\\Desktop\\qualité - project\\.bench-mongo\\logs";

export async function startIsolatedMongod(logName = "mongod-bench.log") {
  fs.mkdirSync(MONGO_DATA_DIR, { recursive: true });
  fs.mkdirSync(MONGO_LOG_DIR, { recursive: true });

  const proc = spawn(
    MONGOD_EXE,
    [
      "--port", String(MONGO_PORT),
      "--dbpath", MONGO_DATA_DIR,
      "--bind_ip", "127.0.0.1",
      "--replSet", "rs0",
      "--wiredTigerCacheSizeGB", "1",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const logStream = fs.createWriteStream(path.join(MONGO_LOG_DIR, logName), { flags: "a" });
  let ready = false;
  let startupErr = "";

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!ready) reject(new Error("Timed out waiting for mongod startup: " + startupErr));
    }, 20000);

    const onData = (chunk) => {
      logStream.write(chunk);
      const text = chunk.toString();
      if (text.includes("Waiting for connections") && !ready) {
        ready = true;
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout.on("data", onData);
    proc.stderr.on("data", (c) => {
      startupErr += c.toString();
      logStream.write(c);
    });
    proc.on("exit", (code) => {
      if (!ready) {
        clearTimeout(timer);
        reject(new Error(`mongod exited prematurely with code ${code}: ${startupErr}`));
      }
    });
  });

  // Ensure replica set rs0 is initiated (idempotent)
  const conn = await mongoose.createConnection(`mongodb://127.0.0.1:${MONGO_PORT}/admin?directConnection=true`).asPromise();
  try {
    const status = await conn.db.admin().command({ replSetGetStatus: 1 }).catch(() => null);
    if (!status) {
      await conn.db.admin().command({
        replSetInitiate: {
          _id: "rs0",
          members: [{ _id: 0, host: `127.0.0.1:${MONGO_PORT}` }],
        },
      });
      // Wait for writable primary
      for (let i = 0; i < 60; i++) {
        const h = await conn.db.admin().command({ hello: 1 }).catch(() => null);
        if (h?.isWritablePrimary) break;
        await new Promise((r) => setTimeout(r, 250));
      }
    } else {
      for (let i = 0; i < 60; i++) {
        const h = await conn.db.admin().command({ hello: 1 }).catch(() => null);
        if (h?.isWritablePrimary) break;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  } finally {
    await conn.close();
  }

  return {
    proc,
    stop: async () => {
      if (!proc.killed) {
        proc.kill("SIGTERM");
        await new Promise((r) => {
          const t = setTimeout(() => {
            proc.kill("SIGKILL");
            r();
          }, 5000);
          proc.once("exit", () => {
            clearTimeout(t);
            r();
          });
        });
      }
      logStream.end();
    },
  };
}

export async function startBackendServer({
  dbName,
  port = 5055,
  metricsLogPath,
  cpuProfOut = null,
  cpuProfStartMs = 8000,
  cpuProfDurMs = 30000,
  serverLogPath,
}) {
  const preloadUrl = pathToFileURL(
    path.resolve("quality-performance/01-measure/resource-utilization/probe-preload.mjs")
  ).href;
  const args = [];
  if (metricsLogPath || cpuProfOut) {
    args.push("--import", preloadUrl);
  }
  args.push("server.js");

  const env = {
    ...process.env,
    NODE_ENV: "development",
    PORT: String(port),
    MONGO_URI: `mongodb://127.0.0.1:${MONGO_PORT}/${dbName}?directConnection=true`,
    BCRYPT_SALT_ROUNDS: "10",
    JWT_SECRET: "bench-only-local-jwt-secret-not-for-prod-2026",
    JWT_ACCESS_EXPIRES_IN: "2h",
    JWT_REFRESH_EXPIRES_IN: "7d",
    CORS_ORIGIN: "http://localhost:5173",
    METRICS_LOG_PATH: metricsLogPath || "",
    CPU_PROFILE_OUT: cpuProfOut || "",
    CPU_PROFILE_START_MS: String(cpuProfStartMs),
    CPU_PROFILE_DURATION_MS: String(cpuProfDurMs),
  };

  const logStream = fs.createWriteStream(serverLogPath, { flags: "w" });
  const proc = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let listening = false;
  let dbConnected = false;
  let errText = "";

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out waiting for server.js startup. Log tail: " + errText.slice(-500)));
    }, 20000);

    const checkReady = () => {
      if (listening && dbConnected) {
        clearTimeout(timer);
        resolve();
      }
    };

    proc.stdout.on("data", (chunk) => {
      logStream.write(chunk);
      const s = chunk.toString();
      if (s.includes(`Server is running on port ${port}`)) listening = true;
      if (s.includes("Connected to DB")) dbConnected = true;
      checkReady();
    });
    proc.stderr.on("data", (chunk) => {
      errText += chunk.toString();
      logStream.write(chunk);
    });
    proc.on("exit", (code) => {
      if (!listening || !dbConnected) {
        clearTimeout(timer);
        reject(new Error(`server.js exited with code ${code}: ${errText}`));
      }
    });
  });

  return {
    proc,
    stop: async () => {
      if (!proc.killed) {
        proc.kill("SIGTERM");
        await new Promise((r) => {
          const t = setTimeout(() => {
            proc.kill("SIGKILL");
            r();
          }, 5000);
          proc.once("exit", () => {
            clearTimeout(t);
            r();
          });
        });
      }
      logStream.end();
    },
  };
}
