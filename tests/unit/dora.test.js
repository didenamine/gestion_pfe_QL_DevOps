import test from "node:test";
import assert from "node:assert/strict";
import {
  changeFailureRate, deploymentFrequency, inPeriod, isFix, leadTimes, median, parseDeployLog, period, timeToRestore,
} from "../../infra/scripts/dora.mjs";

const run = (conclusion, createdAt, updatedAt = createdAt) => ({ conclusion, createdAt, updatedAt });

test("DORA : la médiane gère les listes paires, impaires et vides", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test("DORA : le délai part du premier commit de la PR jusqu'à sa fusion", () => {
  const prs = [{
    number: 7, title: "chore: x", mergedAt: "2026-03-02T12:00:00Z",
    commits: [{ authoredDate: "2026-03-02T00:00:00Z" }, { authoredDate: "2026-03-01T12:00:00Z" }],
  }];
  assert.equal(leadTimes(prs)[0].hours, 24);
});

test("DORA : le taux d'échec compte les PR dont le titre commence par fix: ou hotfix:", () => {
  const prs = [{ title: "fix(auth): x" }, { title: "chore: y" }, { title: "ci: z" }, { title: "Fix: w" }];
  assert.ok(isFix("hotfix: urgent"));
  assert.ok(!isFix("fixture: x"));
  assert.deepEqual(changeFailureRate(prs), { fixes: 2, total: 4, rate: 0.5 });
  assert.equal(changeFailureRate([]).rate, null);
});

test("DORA : le temps de rétablissement va du premier échec au succès suivant", () => {
  const r = timeToRestore([
    run("success", "2026-03-01T08:00:00Z"),
    run("failure", "2026-03-01T10:00:00Z"),
    run("cancelled", "2026-03-01T10:20:00Z"),
    run("failure", "2026-03-01T10:30:00Z"),
    run("success", "2026-03-01T11:00:00Z", "2026-03-01T12:00:00Z"),
  ]);
  assert.deepEqual(r, { incidents: 1, median_hours: 2, unresolved: 0 });
});

test("DORA : un échec jamais rétabli n'invente pas de durée", () => {
  assert.deepEqual(timeToRestore([run("failure", "2026-03-01T10:00:00Z")]),
    { incidents: 1, median_hours: null, unresolved: 1 });
});

test("DORA : la période inclut toute la journée de fin", () => {
  const range = period("2026-12-04", "2026-12-22");
  assert.ok(inPeriod("2026-12-22T14:19:07Z", range));
  assert.ok(!inPeriod("2026-12-23T00:00:00Z", range));
  assert.ok(!inPeriod("2026-12-03T23:59:59Z", range));
});

test("DORA : la fréquence ne compte que les déploiements réussis de la période", () => {
  const deployments = parseDeployLog([
    "date_utc,commit,duree_s,resultat,detail",
    "2026-03-02T00:00:00Z,aaa,14,succes,test de fumee reussi",
    "2026-03-03T00:00:00Z,bbb,19,echec,retour a aaa reussi",
    "2026-03-09T00:00:00Z,ccc,14,succes,test de fumee reussi",
    "2026-04-09T00:00:00Z,ddd,14,succes,hors periode",
  ].join("\n"));
  assert.deepEqual(deploymentFrequency(deployments, period("2026-03-01", "2026-03-14")),
    { count: 2, per_week: 1, attempts: 3 });
});
