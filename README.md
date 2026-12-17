# lumen-ui-solutions · TRAINERS ONLY

Keep this repo **private**. It holds the reference solutions and the hidden grading tests for the Technology Core exercises that run on `raghuu1995/lumen-ui`.

## What is here

| Path | What it is |
|---|---|
| `day16/t16-ex1/` … `day17/t17-ex3/` | Reference solutions. Each folder mirrors the lumen-ui layout, so copying it over a checkout applies it. |
| `grading/day16/`, `grading/day17/` | Hidden tests. Day 16: one test per planted bug (B01–B10) or part. Day 17: one test per TODO step (`Step n · …`). |
| `grading/day16/expected.json` | Expected laytime and P&L values for T16-Ex1. |
| `dashboard/` | Trainer dashboard (`npm run dashboard`): grade any repo/branch, see every step, compare with our solution side by side. |
| `grading/run.sh` | Grades one exercise in a lumen-ui checkout and writes a Markdown report. |
| `grading/targets.json` | The pair repos and which branch maps to which exercise. |
| `.github/workflows/grade.yml` | Grades every new commit on every exercise branch of every pair repo (every 30 min on weekdays 09:00–18:30 IST), or on demand for any repo and branch. Posts a tick and a full report comment on the trainee's commit. |

## Trainer dashboard

```bash
npm run dashboard        # in this folder → http://localhost:4400
```

- **Pairs × exercises grid**: latest result per pair repo and exercise (pass/fail, tests passed).
- **Grade a branch**: any GitHub repo (owner/name or URL) and branch, graded as any exercise. **Grade all pair branches** finds every exercise branch in `grading/targets.json` and queues them.
- **Steps and tests**: every check and test, with the failure message and the line in the trainee's code.
- **Their code vs our solution**: every file our solution changes, theirs on the left, ours on the right, differences highlighted.
- Links like `http://localhost:4400/#raghuu1995/lumen-ui-pair-a|t17-ex2|diff` open a result directly (handy in the huddle).

Needs git, Node 20+ and bash (Git Bash on Windows). The first grade for a lockfile installs dependencies once (~1–2 min); later grades take about 30 s. Results stay in `dashboard/.data/` (ignored by git).

## Releasing the Day 17 twist

At 13:00 on Day 17 (45 min into T17-Ex2), announce the twist, then add `"t17-ex2"` to `releasedTwists` in `grading/targets.json` and push. From then on step 5 is graded, and every T17-Ex2 branch is graded again.

## Run the grading locally

```bash
git clone https://github.com/raghuu1995/lumen-ui.git && (cd lumen-ui && npm install)
grading/run.sh t16-ex2 ./lumen-ui            # untouched starter: FAIL, 0/10
cp -r day16/t16-ex2/. lumen-ui/
grading/run.sh t16-ex2 ./lumen-ui            # with the solution: PASS, 10/10
```

Dry run on 17 Dec 2026 (Angular 21.2, Node 22):

| Exercise | Untouched starter | With solution |
|---|---|---|
| t16-ex1 | FAIL · 2/11 hidden tests | PASS · 11/11, stretch 1/1 |
| t16-ex2 | FAIL · 0/10, `any` found | PASS · 10/10 |
| t16-ex3 | FAIL · no lazy chunk, 0/2 | PASS · 2/2 (apply t16-ex1 first: the slice uses its models) |
| t17-ex1 | FAIL · 0/7 | PASS · 7/7 |
| t17-ex2 | FAIL · 0/5 (with twist) | PASS · 5/5 (with twist) |
| t17-ex3 | FAIL · 0/5 | PASS · 5/5 |

## Set up on GitHub

1. `raghuu1995/lumen-ui` is public (tick Settings → Template repository); this repo is private. To move both to a CMART organisation later, use Settings → Transfer ownership and update `grading/targets.json`.
2. Make one repo per pair from the template (`lumen-ui-pair-a` … `-f`) and list them in `grading/targets.json`.
3. In this repo's Actions secrets, add:
   - `READ_TOKEN`: fine-grained token, **Contents: read** on the pair repos (only if they are private).
   - `STATUS_TOKEN`: fine-grained token on the pair repos with **Commit statuses: read and write** and **Contents: read and write** (optional). It posts the pass/fail tick and the full report comment on the trainee's commit, and lets the workflow skip commits it has already graded. Without it, results appear only in this repo's Actions tab, and every scheduled run grades everything again.
4. Run **Actions → Grade exercises → Run workflow** once before Day 12 to check it end to end.

## Security notes

- The grading job runs trainee code with **no secrets** and read-only permissions; only the separate `report` job holds `STATUS_TOKEN`.
- Trainee code does run on the same machine as the hidden tests, so a determined trainee could print them into the run log. Run logs of this private repo are visible only to its members, so do not add trainees to this repo.

## Bug key (T16-Ex2)

| ID | File | Bug | Fix |
|---|---|---|---|
| B01 | `blotter/blotter.html` | `{{ tradeCount }}` not invoked (NG8109) | `{{ tradeCount() }}` |
| B02 | `blotter/blotter.ts` | `lastViewed.set()` inside `computed` → NG0600, empty table | derive only; move the write to `effect()` |
| B03 | `shared/selection.service.ts`, both components | `SelectionService` in each component's `providers` → selection lost | `providedIn: 'root'`, remove component providers |
| B04 | `shared/mmbtu.pipe.ts` | `pure: false` → runs on every change detection | remove `pure: false` |
| B05 | `blotter/blotter.html` | `track $index` → notes stay on the wrong rows after reverse | `track t.id` |
| B06 | `blotter/blotter.ts` | `reduce` starts with `''` and uses `any` → string concatenation | start with `0`, remove `any` |
| B07 | `cargo-detail/cargo-detail.ts` | `cargo()!` before data loads → TypeError | `cargo()?.vessel.name ?? 'Loading…'` |
| B08 | `cargo-detail/cargo-detail.html` | `@if`/`@else` inverted → "No events" | `@if (hasEvents())` |
| B09 | `blotter/blotter.ts` | `interval()` never unsubscribed → polls multiply | `takeUntilDestroyed(destroyRef)` |
| B10 | `shared/dates.ts` | divides by an hour → 480 instead of 20 | divide by a day |

B01 and B05 also fail while B02 is unfixed (the blotter cannot render); B08 also fails while B07 is unfixed.

## Open items

- **Case values:** T16-Ex1 prices (USD/bbl) in `shared/data/met-26-031.json` and `expected.json` are placeholders. The LUMEN case prices LNG in USD/MMBtu (purchase 6.18, sale 9.70). Update both files once the bbl vs MMBtu question is settled (tracker open question 13).
- **Bug list:** built from the Day 16 answer-key doc. The v10 plan's trainer key lists a slightly different set (tracker open question 11).
- **Day 17 stretch** (NgRx store in AG Grid) is not graded: `@ngrx/store` and `ag-grid-angular` are not installed in lumen-ui.
