/* global __ENV, open */
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";
import exec from "k6/execution";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:5055/api";
const SCENARIO_MODE = __ENV.SCENARIO || "s1_baseline";
const TARGET_KIND = __ENV.TARGET_KIND || "primary"; // "primary" or "mega"
const MANIFEST_PATH = __ENV.MANIFEST_PATH;

const manifest = JSON.parse(open(MANIFEST_PATH));
const target = manifest.targets.find((t) => t.kind === TARGET_KIND) || manifest.targets[0];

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

const mLat = {};
const mBytes = {};
for (const k of ENDPOINT_KEYS) {
  mLat[k] = new Trend(`lat_${k}`, true);
  mBytes[k] = new Trend(`bytes_${k}`, false);
}

const checkFailureRate = new Rate("check_failure_rate");

const SCENARIOS = {
  s0_smoke: {
    executor: "constant-vus",
    vus: 2,
    duration: "10s",
  },
  s1_baseline: {
    executor: "constant-vus",
    vus: 2,
    duration: "30s",
  },
  s2_normal: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "10s", target: 10 },
      { duration: "40s", target: 10 },
      { duration: "10s", target: 0 },
    ],
  },
  s3_high: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "10s", target: 30 },
      { duration: "40s", target: 30 },
      { duration: "10s", target: 0 },
    ],
  },
  s4_ramp: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "15s", target: 10 },
      { duration: "15s", target: 25 },
      { duration: "15s", target: 40 },
      { duration: "30s", target: 60 },
      { duration: "15s", target: 0 },
    ],
  },
  s5_stress: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "15s", target: 50 },
      { duration: "15s", target: 80 },
      { duration: "20s", target: 100 },
      { duration: "10s", target: 0 },
    ],
  },
  s6_soak: {
    executor: "constant-vus",
    vus: 15,
    duration: "180s",
  },
  s7_concurrency: {
    executor: "constant-vus",
    vus: 40,
    duration: "30s",
  },
  cap_volume: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "5s", target: 10 },
      { duration: "25s", target: 10 },
      { duration: "5s", target: 0 },
    ],
  },
};

export const options = {
  scenarios: {
    main: SCENARIOS[SCENARIO_MODE] || SCENARIOS.s1_baseline,
  },
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)", "count"],
};

export function setup() {
  const login = (email) => {
    const res = http.post(
      `${BASE_URL}/auth/login`,
      JSON.stringify({ email, password: manifest.passwordPlain }),
      { headers: { "Content-Type": "application/json" } }
    );
    const body = res.json();
    if (!body?.data?.accessToken) {
      throw new Error(`Setup login failed for ${email}: status=${res.status} body=${res.body}`);
    }
    return body.data.accessToken;
  };

  return {
    stToken: login(target.studentEmail),
    supToken: login(target.compSupervisorEmail),
  };
}

export default function (data) {
  const endpoints = [
    { key: "e01_dashboard_progress", url: `${BASE_URL}/dashboard/${target.projectId}`, token: data.supToken },
    { key: "e02_dashboard_projects", url: `${BASE_URL}/dashboard/projects`, token: data.supToken },
    { key: "e03_pending_validations", url: `${BASE_URL}/dashboard/supervisor/validations/${target.projectId}`, token: data.supToken },
    { key: "e04_standby_tasks", url: `${BASE_URL}/dashboard/student/tasks/standby`, token: data.stToken },
    { key: "e05_userstory_sprint", url: `${BASE_URL}/user-story/sprint/${target.sprintId}`, token: data.stToken },
    { key: "e06_userstory_all", url: `${BASE_URL}/user-story`, token: data.stToken },
    { key: "e07_task_report_project", url: `${BASE_URL}/tasks/report/${target.projectId}`, token: data.supToken },
    { key: "e08_task_report_sprint", url: `${BASE_URL}/tasks/sprintreport/${target.sprintId}`, token: data.supToken },
    { key: "e09_tasks_compsup", url: `${BASE_URL}/tasks/compsupervisor/${target.compSupervisorId}`, token: data.supToken },
    { key: "e10_tasks_userstory", url: `${BASE_URL}/tasks/userstory/${target.userStoryId}`, token: data.stToken },
    { key: "e11_task_by_id", url: `${BASE_URL}/tasks/${target.taskId}`, token: data.stToken },
  ];

  const iter = exec.scenario.iterationInTest;
  const ep = endpoints[iter % endpoints.length];

  const res = http.get(ep.url, {
    headers: { Authorization: `Bearer ${ep.token}` },
    tags: { endpoint: ep.key },
    timeout: "30s",
  });

  const ok = check(res, {
    "status is 200": (r) => r.status === 200,
  });

  checkFailureRate.add(!ok);
  mLat[ep.key].add(res.timings.duration);
  mBytes[ep.key].add(res.body ? res.body.length : 0);

  if (SCENARIO_MODE !== "s7_concurrency") {
    sleep(0.05);
  }
}
