#!/usr/bin/env node
// Calcule les 4 indicateurs DORA depuis GitHub (PR, déploiements, exécutions du pipeline) via « gh ».
// Aucune valeur n'est inventée : sans donnée, l'indicateur vaut null. Méthode : docs/mesures/dora-methode.md
// Usage : node infra/scripts/dora.mjs --repo OWNER/REPO --since AAAA-MM-JJ --until AAAA-MM-JJ --out dossier
//         [--deploiements deploiements/staging.csv]   journal du staging local écrit par scripts/deploy.sh
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const hoursBetween = (a, b) => (new Date(b) - new Date(a)) / 36e5;
export const isFix = (title) => /^(fix|hotfix)(\(.+\))?!?:/i.test(title);

// Bornes en UTC, jour de fin INCLUS.
export function period(since, until) {
  const start = new Date(`${since}T00:00:00Z`);
  const end = new Date(`${until}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  if (!(start < end)) throw new Error(`Période invalide : ${since} -> ${until}`);
  return { start, end };
}
export const inPeriod = (date, { start, end }) => new Date(date) >= start && new Date(date) < end;

// authoredDate et non committedDate : un rebase réécrit la seconde et raccourcirait le délai.
export function leadTimes(prs) {
  return prs
    .filter((p) => p.mergedAt && p.commits?.length)
    .map((p) => {
      const first = p.commits.map((c) => c.authoredDate).sort()[0];
      return { number: p.number, title: p.title, hours: hoursBetween(first, p.mergedAt) };
    });
}

export function changeFailureRate(prs) {
  const fixes = prs.filter((p) => isFix(p.title)).length;
  return { fixes, total: prs.length, rate: prs.length ? fixes / prs.length : null };
}

// Du premier échec du pipeline sur main jusqu'au premier succès qui suit.
export function timeToRestore(runs) {
  const durations = [];
  let failedSince = null;
  for (const run of [...runs].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) {
    if (run.conclusion === "failure") failedSince ??= run.createdAt;
    else if (run.conclusion === "success" && failedSince) {
      durations.push(hoursBetween(failedSince, run.updatedAt));
      failedSince = null;
    }
  }
  const unresolved = failedSince ? 1 : 0;
  return { incidents: durations.length + unresolved, median_hours: median(durations), unresolved };
}

// Seuls les déploiements réussis comptent dans la fréquence.
export function deploymentFrequency(deployments, range) {
  const all = deployments.filter((d) => inPeriod(d.created_at, range));
  const count = all.filter((d) => d.success).length;
  const weeks = (range.end - range.start) / (7 * 864e5);
  return { count, per_week: count / weeks, attempts: all.length };
}

// Journal de scripts/deploy.sh : date_utc,commit,duree_s,resultat,detail
export function parseDeployLog(csv) {
  return csv.trim().split("\n").slice(1).map((line) => {
    const [date, , , result] = line.split(",");
    return { created_at: date, success: result === "succes" };
  });
}

const gh = (...args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

function readPullRequests(repo, range) {
  return ["develop", "main"]
    .flatMap((base) => gh("pr", "list", "-R", repo, "--state", "merged", "--base", base, "--limit", "500",
      "--json", "number,title,mergedAt,headRefName"))
    // Une PR de livraison develop -> main regroupe des PR déjà comptées.
    .filter((p) => p.headRefName !== "develop" && inPeriod(p.mergedAt, range))
    .sort((a, b) => a.number - b.number)
    // Une requête par PR : demander les commits de toute la liste dépasse la limite de l'API GitHub.
    .map((p) => ({ ...p, ...gh("pr", "view", String(p.number), "-R", repo, "--json", "commits") }));
}

function readGithubDeployments(repo) {
  return gh("api", "--paginate", "--slurp", `repos/${repo}/deployments?environment=staging&per_page=100`)
    .flat()
    .map((d) => ({
      created_at: d.created_at,
      success: gh("api", `repos/${repo}/deployments/${d.id}/statuses`).some((s) => s.state === "success"),
    }));
}

// ci.yml se déclenchait seul avant l'arrivée de pipeline.yml : les deux historiques se complètent.
function readRuns(repo, range) {
  const known = gh("api", `repos/${repo}/actions/workflows?per_page=100`).workflows.map((w) => path.basename(w.path));
  const workflows = ["pipeline.yml", "ci.yml"].filter((name) => known.includes(name));
  const runs = workflows.flatMap((name) => gh("run", "list", "-R", repo, "--workflow", name, "--branch", "main",
    "--event", "push", "--limit", "300", "--json", "conclusion,createdAt,updatedAt"))
    .filter((r) => inPeriod(r.createdAt, range));
  return { workflows, runs };
}

function main() {
  const { values: o } = parseArgs({
    options: Object.fromEntries(["repo", "since", "until", "out", "deploiements"].map((n) => [n, { type: "string" }])),
  });
  if (![o.repo, o.since, o.until, o.out].every(Boolean)) {
    console.error("Usage : dora.mjs --repo OWNER/REPO --since AAAA-MM-JJ --until AAAA-MM-JJ --out dossier [--deploiements fichier.csv]");
    process.exit(2);
  }
  const range = period(o.since, o.until);
  const prs = readPullRequests(o.repo, range);
  const localDeployments = o.deploiements ? parseDeployLog(readFileSync(o.deploiements, "utf8")) : [];
  const { workflows, runs } = readRuns(o.repo, range);
  const lt = leadTimes(prs);
  const hours = lt.map((x) => x.hours);

  const result = {
    periode: { since: o.since, until: o.until, jour_de_fin: "inclus (UTC)" },
    sources: {
      depot: o.repo,
      pull_requests: prs.map((p) => p.number),
      deploiements: ["GitHub (environnement staging)", ...(o.deploiements ? ["journal du staging local"] : [])],
      pipeline: { workflows, executions_sur_main: runs.length },
    },
    deployment_frequency: deploymentFrequency([...readGithubDeployments(o.repo), ...localDeployments], range),
    lead_time_for_changes_hours: {
      median: median(hours), max: hours.length ? Math.max(...hours) : null, pr_count: lt.length,
      definition: "premier commit de la PR -> fusion dans develop ou main (proxy, comme en v0)",
    },
    change_failure_rate: changeFailureRate(prs),
    time_to_restore: timeToRestore(runs),
    limites: "Proxys : voir docs/mesures/dora-methode.md avant d'interpréter ces valeurs.",
  };

  mkdirSync(o.out, { recursive: true });
  writeFileSync(path.join(o.out, "dora.json"), `${JSON.stringify(result, null, 2)}\n`);
  writeFileSync(path.join(o.out, "lead_time_heures.tsv"),
    `pr\tlead_time_h\ttitre\n${lt.map((x) => `${x.number}\t${x.hours.toFixed(2)}\t${x.title}\n`).join("")}`);
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
