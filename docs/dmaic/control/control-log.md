# DMAIC Control Log — Gestion PFE Backend

## 1. Purpose and scope

This document records the **Control** phase of the individual DMAIC contribution for the
Gestion PFE backend.

The Control phase does not add new functionality. It locks in the improvement already
measured and defines how the relevant quality indicators are verified, recorded, and
reacted to if they regress.

Scope of this control record:

- the test suite in `tests/`;
- the `src/states/` module, which is the only module currently exercised by tests;
- the reproducibility of the scoped coverage measurement.

Out of scope:

- a backend-wide coverage target;
- a CI/CD pipeline;
- SonarQube or any other external quality platform;
- automated quality gates;
- production source changes.

> **Important:** no CI/CD pipeline, SonarQube instance, or automated quality gate exists
> in this repository at the time of writing. This control record describes manual,
> reproducible checks, not an automated platform.

## 2. Git baseline and personal branch references

| Element | Value |
|---|---|
| Repository | `C:\Users\yosr\gestion_pfe_QL_DevOps` |
| Personal branch | `dmaic/yosr-analyze-improve-control` |
| Baseline tag | `v0-baseline` (annotated) |
| Baseline tag object | `79a9497990cb81bac1ed4dcbc511f8dfa792f9eb` |
| Baseline target commit | `5372e3d410a0b11da84d08ea04a1ec9ac25836fa` |
| Improve commit | `661510467b65341c50509b88c2bbdddf28e295af` |
| Improve commit message | `test(dmaic): cover state contract guards` |
| Improve commit content | `tests/taskStateContracts.test.js` only (56 lines) |

Git constraints for this contribution:

- stay on `dmaic/yosr-analyze-improve-control`;
- never move, delete, or recreate `v0-baseline`;
- do not fetch, pull, merge, rebase, cherry-pick, or push without explicit approval;
- keep test-only commits separate from production-source changes.

> **Limitation:** the local `origin/main` reference is stale at `5372e3d…`. The real remote
> `main` was previously audited as `c4fa777…`, but it was not fetched during this work.
> Do not rely on `git status` to compare against the real remote.

## 3. Control indicators C1–C8

The baseline column refers to the M-05 measurement before the Improve commit. The current
column refers to the M-07 measurement after the Improve commit.

| ID | Quality indicator | Baseline (M-05) | Current value (M-07) | Target / threshold | Verification method | Frequency | Responsibility | Reaction plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| C1 | Test suite pass rate | 6/6 tests | 10/10 tests | 10/10, 0 failing; any failure blocks a commit | `npm test` (see CMD-1) | Every commit touching `src/states/` or `tests/`; before any push/PR | Author runs; reviewer verifies | Stop, fix or revert; never weaken assertions to obtain a pass | Test output + this log |
| C2 | `src/states/` line coverage | 153/165 = 92.73 % | 165/165 = 100 % | 100 % for `src/states/` only; ratchet, no decrease | `npm run test:coverage` (CMD-2) | Same as C1 | Author | Add a test for the new uncovered line, or document an explicit justification; do not lower the threshold | `coverage/states/coverage-summary.json` |
| C3 | `src/states/` function coverage | 16/17 = 94.12 % | 17/17 = 100 % | 100 % for `src/states/` only | `npm run test:coverage` (CMD-2) | Same as C1 | Author | Same as C2 | `coverage/states/coverage-summary.json` |
| C4 | `src/states/` observed branch coverage | 29/32 = 90.63 % | 38/38 = 100 % of observed entries | 100 % of **observed** branch entries; no fixed denominator; **not a hard gate** | `npm run test:coverage` (CMD-2) | Same as C1 | Author | Investigate any new uncovered branch; if the V8 denominator changes, document and re-baseline; never redefine silently | `coverage/states/coverage-summary.json` + this log |
| C5 | Raw backend coverage trend | 153/11 554 lines = 1.32 %; 16/108 functions = 14.81 %; 29/123 branches = 23.57 % | 165/11 554 lines = 1.42 %; 17/108 functions = 15.74 %; 38/129 branches = 29.45 % | No gate; record and explain changes | Full c8 command (CMD-3) | End of each Improve increment or sprint | Author | Explain any decrease; never compare raw branch percentages across denominator changes | M-05 and M-07 reports |
| C6 | Measurement reproducibility | M-05 hashes recorded | M-07 hashes recorded; deterministic on the same machine | Same counts; identical summary hash on the same workspace and tool versions | Re-run CMD-2 and compare SHA-256 | Before closing any measurement | Author | Check Node.js and c8 versions and workspace path; never overwrite older evidence | SHA-256 manifest (section 6) |
| C7 | Evidence preservation | M-05 artifacts exist only under `%TEMP%` | M-05 and M-07 artifacts exist only under `%TEMP%` | Old artifacts immutable; every run recorded with path and SHA-256 | `Get-FileHash` (CMD-5) | Every measurement | Author | Restore from backup if altered; never regenerate into an old evidence folder | `%TEMP%\opencode\m05`, `%TEMP%\opencode\m07` |
| C8 | Production-diff guard | 0 `src/` change | 0 `src/` change | Test-only commits must show an empty `src/` diff | CMD-4 | Before every commit | Author; reviewer at review | Reject the commit and separate test changes from production changes | Commit review + this log |

### Target justification

- **C1:** the suite is green at 10/10; any failure is a regression by definition.
- **C2–C3:** `src/states/` is a small, pure, dependency-free module (165 lines, 17 functions,
  no I/O). It is the only module with executable tests. A 100 % ratchet is meaningful and
  maintainable **for this scope only**.
- **C4:** V8 materializes branch ranges lazily, so the branch denominator is not stable.
  The target is “no uncovered observed entry”, not a fixed count. Branch coverage is
  therefore monitored, not hard-gated.
- **C5:** 91 files are unloaded and represented by `(empty-report)` placeholders. A
  backend-wide percentage would be misleading, so no backend-wide threshold is applied.
- **C6–C7:** with no CI, reproducibility and evidence preservation are the only way to make
  the measurement auditable.
- **C8:** protects the separation between test-only improvements and production changes.

## 4. Exact commands

### CMD-1 — Test suite

```powershell
npm test
```

Equivalent direct command:

```powershell
node --test
```

### CMD-2 — Scoped coverage (repository-managed)

```powershell
npm run test:coverage
```

This script is defined in `package.json` as:

```json
"test:coverage": "c8 --all --include \"src/states/**/*.js\" --check-coverage --lines 100 --functions 100 --reporter=text --reporter=json-summary --reports-dir coverage/states node --test"
```

Properties:

- scope is strictly `src/states/**/*.js`;
- test runner is `node --test`;
- reports are text (stdout) and JSON summary (`coverage/states/coverage-summary.json`);
- hard thresholds are lines 100 % and functions 100 %;
- branch and statement thresholds are left at the c8 default of 0, so they are not gated;
- the command does not reference `%TEMP%` or any absolute local path;
- it works after a fresh `npm ci` using the repository lockfile.

The generated `coverage/states/` directory is a build artifact. It is recreated by each
run and is **not** committed. Because P1 (evidence exclusion) is postponed, the directory
must be removed after inspection or excluded locally; it is not part of the tracked
repository.

### CMD-3 — Full raw measurement (monitoring only)

This command is **not** part of the repository scripts and is not a gate. It requires c8 to
be available (after P2, it is a devDependency, so `npx c8` works after `npm ci`).

```powershell
npx c8 --all --include "src/**/*.js" --exclude "tests/**" --reporter=text --reporter=json-summary --reporter=json --reports-dir coverage/full node --test
```

The raw totals include 91 `(empty-report)` placeholders and must not be presented as
backend-wide quality.

### CMD-4 — Manual production-diff guard (P3, not automated)

```powershell
git status --short
git diff --name-only v0-baseline -- src
git diff --name-only v0-baseline -- tests
git diff --name-only v0-baseline
```

Expected for a test-only commit:

- `git diff --name-only v0-baseline -- src` is empty;
- `git diff --name-only v0-baseline` lists only the intended test file.

### CMD-5 — Evidence hashes

```powershell
Get-FileHash "$env:TEMP\opencode\m05\report\coverage-summary.json" -Algorithm SHA256
Get-FileHash "$env:TEMP\opencode\m05\report\coverage-final.json" -Algorithm SHA256
Get-FileHash "$env:TEMP\opencode\m07\report\coverage-summary.json" -Algorithm SHA256
Get-FileHash "$env:TEMP\opencode\m07\report\coverage-final.json" -Algorithm SHA256
Get-FileHash "$env:TEMP\opencode\m07\report\coverage-text.txt" -Algorithm SHA256
```

## 5. Tool versions

| Tool | Version | Managed by the repository? |
|---|---|---|
| Node.js | 24.22.3 | No (runtime environment) |
| npm | 11.19.1 | No (runtime environment) |
| c8 | 12.0.0 | **Yes**, after P2 (`devDependencies`) |
| ESLint | 9.36.0 | Declared in `devDependencies`; not installed in the baseline workspace |
| eslint-plugin-sonarjs | 4.2.3 | No — external M-03 install only |
| jscpd | 5.4.3 | No — external M-04 install only |
| Madge | 8.0.0 | No — external M-01/M-02 install only |

> **Limitation:** the M-03 SonarJS configuration is not stored in the repository.
> `eslint.config.js` uses only `@eslint/js` recommended rules. M-03 is therefore not
> reproducible from the repository configuration alone.

## 6. Evidence paths and SHA-256 hashes

All measurement evidence currently exists **only under `%TEMP%\opencode`** and is not
versioned in the repository.

### M-05 — Baseline coverage (before Improve)

| Artifact | Path | SHA-256 |
|---|---|---|
| Coverage summary | `%TEMP%\opencode\m05\report\coverage-summary.json` | `02403B0748043906F3C6786B78C4D43F20931861D9AEF30B96C6A57BDE21983A` |
| Raw coverage | `%TEMP%\opencode\m05\report\coverage-final.json` | `128E53873F729681CBA654426A1388361348E4F856CCFD511B8EABEF8603E620` |

### M-07 — Coverage after Improve

| Artifact | Path | SHA-256 |
|---|---|---|
| Coverage summary | `%TEMP%\opencode\m07\report\coverage-summary.json` | `C9FC33507238797F4ACC37333C1815E403B8808F50F6CB1F85890C2B242ACBDE` |
| Raw coverage | `%TEMP%\opencode\m07\report\coverage-final.json` | `4005060C6A40C9C3AC4749C1211FE0BC1BAA163E5603F5AB93BF6276C83F7467` |
| Text report | `%TEMP%\opencode\m07\report\coverage-text.txt` | `DEA221F227B07BDB6EA789EE9626B6105456C023E38A73339B6DB6DED264BB68` |

### Other measurement evidence (paths only)

| Measurement | Path | Note |
|---|---|---|
| M-01 circular dependencies | no dedicated `m01` directory | The Madge JSON under `m02` has no warnings; the 12 unresolved-package warnings were not persisted |
| M-02 dependency graph | `%TEMP%\opencode\m02\madge-src.json` | 98 files, 196 edges, `circular: []` |
| M-03 cognitive complexity | `%TEMP%\opencode\m03\eslint-cognitive.json` | External SonarJS config |
| M-04 duplication | `%TEMP%\opencode\m04\report\jscpd-report.json` | 86 files / 11 435 lines analyzed |

## 7. V8 branch-entry denominator change (32 → 38)

Between M-05 and M-07, the observed branch denominator in `src/states/` changed from
**32 to 38** entries.

This is not a measurement error and not a production change. c8/V8 only materializes branch
entries for code ranges that are actually observed during execution. Exercising previously
dead code created new entries:

| File | M-05 entries | M-07 entries | New entries |
|---|---:|---:|---|
| `src/states/ITaskState.js` | 6 | 8 | line 6 path (`new.target !== ITaskState`) and line 13 (`canTransitionTo` throw body) |
| `src/states/TaskStateManager.js` | 13 | 17 | both arms of the guards at lines 25 and 31 are now observed |

Consequences:

- the current result is **38/38 observed entries = 100 %**;
- the raw branch percentage change from 23.57 % to 29.45 % is **not** a pure like-for-like
  gain, because the denominator grew from 123 to 129;
- “38” must not be hard-coded as a permanent universe;
- branch coverage is monitored, not hard-gated.

## 8. Warning: raw backend coverage is not representative

The raw c8 totals after Improve are:

```text
lines     : 165 / 11 554 = 1.42 %
functions :  17 / 108    = 15.74 %
branches  :  38 / 129    = 29.45 %
```

These percentages include **91 `(empty-report)` placeholders** for files that were never
loaded by the test suite. They describe the c8 reporting perimeter, not the quality of the
whole backend.

Therefore:

- do not present these values as backend-wide coverage;
- do not apply a backend-wide 100 % target;
- do not compare raw branch percentages without accounting for denominator changes.

## 9. Limitations of the current control setup

1. **No CI/CD.** There is no `.github/` directory and no pipeline file. All checks are manual.
2. **No SonarQube or external quality platform.** None is configured.
3. **No automated quality gate.** Coverage and tests are not enforced automatically.
4. **No pre-commit hook.** Nothing blocks a failing or dirty commit.
5. **Coverage is not correctness.** The tests assert messages and `status = 400`, but they
   enforce an implementation contract, not a business outcome.
6. **Abstract-contract tests are design-coupled.** If the abstraction or error messages
   change, the tests must be updated intentionally.
7. **The invalid-task guards are defensive.** Production call sites normally pass valid
   Mongoose documents after a null check.
8. **Only `src/states/` is measured.** The rest of the backend remains unloaded.
9. **c8 branch entries are V8 ranges, not traditional `if/else` paths.**
10. **Absolute paths in `coverage-final.json`.** Counts are portable; file hashes are not
    guaranteed to be identical on a different workspace path.
11. **Evidence is outside the repository.** All M-01 to M-07 artifacts live under
    `%TEMP%\opencode` and are not versioned.
12. **`.gitignore` does not ignore `coverage/` or `reports/`.** P1 (evidence exclusion) is
    postponed. Generated reports must not be committed; remove them or exclude them locally.
13. **Lint is not runnable from a fresh clone without `npm ci`.** `node_modules/` is absent.
14. **The local `origin/main` reference is stale.** It points to `5372e3d…`, not the real
    remote `main`.

## 10. Manual Git verification procedure (P3, documented only)

This procedure is manual. It is **not** automated.

```powershell
# 1. Confirm the branch and the working tree.
git branch --show-current
git status --short

# 2. Confirm HEAD and the baseline target.
git rev-parse HEAD
git rev-list -n 1 v0-baseline
git cat-file -t v0-baseline

# 3. Confirm that no production source changed.
git diff --name-only v0-baseline -- src

# 4. Confirm the test-only change.
git diff --name-only v0-baseline -- tests

# 5. Confirm the complete change set against the baseline.
git diff --name-only v0-baseline

# 6. Inspect the actual staged or committed diff before approving.
git diff --cached
git show --stat HEAD
```

Expected result for a test-only contribution:

```text
git diff --name-only v0-baseline -- src   -> empty
git diff --name-only v0-baseline -- tests -> tests/taskStateContracts.test.js
```

If the `src/` diff is not empty, stop and separate the production change from the test
change before committing.

## 11. Maintenance rules

- Update this log after every measurement, with the date, tool versions, command, result,
  and SHA-256 hashes.
- Never overwrite an existing evidence directory; create a new one (for example `m08`).
- If a threshold is missed, record the cause and the reaction taken.
- If a denominator changes, record the old and new values and explain why.
- Keep `src/states/` coverage scoped; do not convert it into a backend-wide gate.
