# Trainer setup · LUMEN grading and dashboard

For trainers only: this repo holds the answers and hidden tests. Do not share it with trainees.

## 1. Install the tools

Node.js 22 LTS, Git and VS Code; the .NET 8 SDK if you grade C# exercises. See `SETUP.md` in lumen-ui for the links.

## 2. Clone both repos side by side

```bash
cd C:/training
git clone https://github.com/raghuu1995/lumen-ui.git
git clone https://github.com/raghuu1995/lumen-ui-solutions.git
cd lumen-ui
npm install
npm run doctor
cd ..
```

You get:

```
C:/training/
  lumen-ui/             starter: what trainees get (apps, exercises, mock API)
  lumen-ui-solutions/   answers, hidden tests, grading, dashboard (this repo)
```

## 3. Run the trainer dashboard

```bash
cd C:/training/lumen-ui-solutions
npm run dashboard
```

Open http://localhost:4400 and keep the terminal open. The first grade installs dependencies once (1–2 min); later grades take about 30 s.

- **Grade a branch**: repo `raghuu1995/lumen-ui-pair-a`, branch `ex/T16-ex1`, then Grade.
- **Grade a zip**: pick the exercise and upload the pair's zip.
- **Grade all pair branches**: grades every exercise branch in the pair repos listed in `grading/targets.json`.
- Click a result, then **Their code vs our solution** for the side-by-side view.

## 4. Grade from the command line (no dashboard)

```bash
cd C:/training/lumen-ui-solutions
node grading/run.mjs t16-ex2 ../lumen-ui        # untouched starter: FAIL
```

To see a solution pass, copy it over the starter, grade, then undo:

```bash
cp -r day16/t16-ex2/. ../lumen-ui/
node grading/run.mjs t16-ex2 ../lumen-ui        # PASS
cd ../lumen-ui && git checkout -- . && cd ../lumen-ui-solutions
```

Exercise IDs are in `grading/exercises.json` (t13-ex1, t16-ex1 … t17-ex3, ts-p7, js-p8, plus any you add).

## 5. Before the cohort starts

1. In lumen-ui: Settings → General → tick **Template repository**. Create `lumen-ui-pair-a` … `-f` with **Use this template**, and add each pair as collaborators on their repo.
2. In this repo: Settings → Secrets and variables → Actions → add `STATUS_TOKEN` (see README). Trainees then get a ✔/✘ and a report comment on each commit.
3. Make this repo **private** (Settings → Danger Zone → Change visibility).
4. Day 17, 13:00: add `"t17-ex2"` to `releasedTwists` in `grading/targets.json` and push.

## 6. Add a topic or exercise

Dashboard → **Add a topic or exercise**, or see "Adding a topic or exercise" in README.md. Commit and push afterwards so the other trainers and the GitHub grading get it.
