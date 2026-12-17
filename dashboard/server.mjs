// LUMEN trainer dashboard. Run from the lumen-ui-solutions folder:  npm run dashboard  → http://localhost:4400
// Grades any GitHub repo + branch with grading/run.sh, keeps the results, and compares a submission with our solution.
// Needs: git, Node 20+, bash (on Windows it uses Git Bash from "C:\Program Files\Git\bin\bash.exe").
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync, lstatSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'dashboard', '.data');
const WORK = join(DATA, 'work');
const RESULTS = join(DATA, 'results');
const CACHE = join(DATA, 'node_modules_cache');
const PORT = Number(process.env.PORT ?? 4400);
for (const d of [WORK, RESULTS, CACHE]) mkdirSync(d, { recursive: true });

const EXERCISES = ['t16-ex1', 't16-ex2', 't16-ex3', 't17-ex1', 't17-ex2', 't17-ex3'];
const TITLES = {
  't16-ex1': 'D16 · TS models & signals', 't16-ex2': 'D16 · Find the bug', 't16-ex3': 'D16 · Mega case: UI shell',
  't17-ex1': 'D17 · Forms, RxJS, HTTP', 't17-ex2': 'D17 · Duplicate trades', 't17-ex3': 'D17 · Mega case: capture & blotter',
};
const targets = () => JSON.parse(readFileSync(join(ROOT, 'grading', 'targets.json'), 'utf8'));
const BASH = process.platform === 'win32'
  ? ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe'].find(existsSync) ?? 'bash'
  : 'bash';

const slug = (repo, branch) => `${repo}@${branch}`.replace(/[^A-Za-z0-9._-]+/g, '_');
const keyOf = (repo, branch, exercise) => `${slug(repo, branch)}__${exercise}`;
const normRepo = (r) => r.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');

// ---------- jobs: one at a time, so npm and the test runner do not fight over the CPU ----------
const queue = [];
const jobs = new Map();
let running = false;

function enqueue(repo, branch, exercise) {
  const key = keyOf(repo, branch, exercise);
  const existing = [...jobs.values()].find((j) => j.key === key && (j.state === 'queued' || j.state === 'running'));
  if (existing) return existing;
  const job = { id: String(Date.now()) + Math.random().toString(36).slice(2, 6), key, repo, branch, exercise, state: 'queued', log: [], queuedAt: new Date().toISOString() };
  jobs.set(job.id, job);
  queue.push(job);
  pump();
  return job;
}

function run(cmd, args, opts, job) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { ...opts, shell: false, env: { ...process.env, CI: 'true', NG_CLI_ANALYTICS: 'false' } });
    const add = (b) => job.log.push(...b.toString().split('\n').filter(Boolean).slice(-50));
    p.stdout.on('data', add);
    p.stderr.on('data', add);
    p.on('close', (code) => resolve(code ?? 1));
    p.on('error', (e) => { job.log.push(String(e)); resolve(1); });
  });
}

async function checkout(job) {
  const dir = join(WORK, slug(job.repo, job.branch));
  const url = `https://github.com/${job.repo}.git`;
  if (existsSync(join(dir, '.git'))) {
    job.log.push(`Updating ${job.repo} ${job.branch}`);
    if (await run('git', ['-C', dir, 'fetch', '--depth', '1', 'origin', job.branch], {}, job)) return null;
    if (await run('git', ['-C', dir, 'reset', '--hard', 'FETCH_HEAD'], {}, job)) return null;
    await run('git', ['-C', dir, 'clean', '-fdx', '-e', 'node_modules'], {}, job);
  } else {
    job.log.push(`Cloning ${job.repo} ${job.branch}`);
    if (await run('git', ['clone', '--depth', '1', '--branch', job.branch, url, dir], {}, job)) return null;
  }
  return dir;
}

// node_modules are shared between checkouts with the same package-lock.json, so only the first install is slow.
async function installDeps(dir, job) {
  const lock = join(dir, 'package-lock.json');
  if (!existsSync(lock)) { job.log.push('No package-lock.json'); return false; }
  const hash = createHash('sha1').update(readFileSync(lock)).digest('hex').slice(0, 12);
  // Keep the folder name node_modules in the cached path: Node resolves packages by walking up to a "node_modules" folder.
  const cached = join(CACHE, hash, 'node_modules');
  const nm = join(dir, 'node_modules');
  if (!existsSync(cached)) {
    mkdirSync(dirname(cached), { recursive: true });
    job.log.push('Installing dependencies (first time for this lockfile, ~1-2 min)');
    if (existsSync(nm) && !lstatSync(nm).isSymbolicLink()) rmSync(nm, { recursive: true, force: true });
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    if (await run(npm, ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, shell: process.platform === 'win32' }, job)) return false;
    renameSync(nm, cached);
  }
  if (existsSync(nm) || isBrokenLink(nm)) rmSync(nm, { recursive: true, force: true });
  symlinkSync(cached, nm, process.platform === 'win32' ? 'junction' : 'dir');
  return true;
}
const isBrokenLink = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };

async function pump() {
  if (running || queue.length === 0) return;
  running = true;
  const job = queue.shift();
  job.state = 'running';
  job.startedAt = new Date().toISOString();
  try {
    const dir = await checkout(job);
    if (!dir) throw new Error(`Could not fetch ${job.repo} branch ${job.branch}. Check the name, or sign in to GitHub with git for a private repo.`);
    job.sha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    if (!(await installDeps(dir, job))) throw new Error('npm ci failed');
    const out = join(DATA, 'tmp', job.key);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    job.log.push(`Grading ${job.exercise}`);
    const runSh = join(ROOT, 'grading', 'run.sh').split(sep).join('/');
    const code = await run(BASH, [runSh, job.exercise, dir.split(sep).join('/'), out.split(sep).join('/')], { cwd: ROOT }, job);
    saveResult(job, dir, out, code === 0);
    job.state = 'done';
  } catch (e) {
    job.state = 'error';
    job.error = String(e.message ?? e);
    writeFileSync(join(RESULTS, `${job.key}.json`), JSON.stringify({ ...pick(job), passed: false, error: job.error, gradedAt: new Date().toISOString() }, null, 2));
  } finally {
    job.finishedAt = new Date().toISOString();
    running = false;
    pump();
  }
}
const pick = ({ key, repo, branch, exercise, sha }) => ({ key, repo, branch, exercise, sha });

function saveResult(job, dir, out, passed) {
  const md = readIf(join(out, `${job.exercise}.md`));
  const checks = [...md.matchAll(/^\| (.+?) \| (✅|❌) ?(.*?) \|$/gm)].map((m) => ({ name: m[1], ok: m[2] === '✅', detail: m[3] }));
  let tests = [];
  try {
    const json = JSON.parse(readFileSync(join(out, `${job.exercise}.json`), 'utf8'));
    tests = json.testResults.flatMap((s) => s.assertionResults.map((t) => ({
      title: t.title, ok: t.status === 'passed', stretch: t.fullName.includes('stretch'),
      message: t.status === 'passed' ? '' : tidy(t.failureMessages[0] ?? ''),
    })));
  } catch { /* tests did not run */ }
  const logs = {};
  for (const f of readdirSync(out)) if (f.endsWith('.log')) logs[f.replace(`${job.exercise}-`, '').replace('.log', '')] = readIf(join(out, f)).slice(-6000);
  writeFileSync(join(RESULTS, `${job.key}.json`), JSON.stringify({ ...pick(job), passed, checks, tests, logs, report: md, gradedAt: new Date().toISOString() }, null, 2));
}
// Keep the error and the lines that point into the trainee's own code; drop framework stack frames.
function tidy(msg) {
  const [first, ...rest] = msg.split('\n');
  const own = rest
    .filter((l) => /\/projects\//.test(l) && !/node_modules|__grading__/.test(l))
    .map((l) => '    at ' + l.slice(l.indexOf('projects/')).replace(/\)$/, ''));
  return [first, ...own.slice(0, 2)].join('\n');
}
const readIf = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

// ---------- side-by-side: every file our solution touches, theirs vs ours ----------
function diffFiles(repo, branch, exercise) {
  const day = `day${exercise.slice(1, 3)}`;
  const solRoot = join(ROOT, day, exercise);
  const theirs = join(WORK, slug(repo, branch));
  if (!existsSync(solRoot)) return { error: `No reference solution folder ${day}/${exercise}` };
  if (!existsSync(theirs)) return { error: 'Grade this branch first, so the dashboard has a copy of it.' };
  const files = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const rel = relative(solRoot, p).split(sep).join('/');
        files.push({ path: rel, ours: readFileSync(p, 'utf8'), theirs: readIf(join(theirs, rel)) || null });
      }
    }
  };
  walk(solRoot);
  return { files };
}

// ---------- discovery: branches in the pair repos that map to an exercise ----------
function discover() {
  const t = targets();
  const found = [];
  for (const repo of t.repos) {
    try {
      const out = execFileSync('git', ['ls-remote', '--heads', `https://github.com/${repo}.git`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 });
      for (const line of out.trim().split('\n').filter(Boolean)) {
        const branch = line.split('\t')[1].replace('refs/heads/', '');
        if (t.branches[branch]) found.push({ repo, branch, exercise: t.branches[branch] });
      }
    } catch { found.push({ repo, error: 'not reachable' }); }
  }
  return found;
}

function state() {
  const results = readdirSync(RESULTS).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(RESULTS, f), 'utf8')));
  const t = targets();
  return {
    exercises: EXERCISES.map((id) => ({ id, title: TITLES[id] })),
    repos: [...new Set([...t.repos, ...results.map((r) => r.repo)])],
    branches: t.branches,
    releasedTwists: t.releasedTwists ?? [],
    results: results.map(({ logs, report, ...r }) => r),
    jobs: [...jobs.values()].slice(-40).map(({ log, ...j }) => ({ ...j, lastLog: log.slice(-3) })),
  };
}

// ---------- http ----------
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
const body = (req) => new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d ? JSON.parse(d) : {})); });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(ROOT, 'dashboard', 'index.html')));
    }
    if (url.pathname === '/api/state') return json(res, 200, state());
    if (url.pathname === '/api/result') {
      const f = join(RESULTS, `${url.searchParams.get('key')}.json`);
      return existsSync(f) ? json(res, 200, JSON.parse(readFileSync(f, 'utf8'))) : json(res, 404, { error: 'No result yet' });
    }
    if (url.pathname === '/api/job') {
      const j = jobs.get(url.searchParams.get('id') ?? '');
      return j ? json(res, 200, j) : json(res, 404, { error: 'No such job' });
    }
    if (url.pathname === '/api/diff') {
      return json(res, 200, diffFiles(url.searchParams.get('repo'), url.searchParams.get('branch'), url.searchParams.get('exercise')));
    }
    if (url.pathname === '/api/grade' && req.method === 'POST') {
      const b = await body(req);
      const repo = normRepo(b.repo ?? '');
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !b.branch || !EXERCISES.includes(b.exercise)) return json(res, 400, { error: 'Need repo (owner/name), branch and a known exercise' });
      return json(res, 200, enqueue(repo, b.branch.trim(), b.exercise));
    }
    if (url.pathname === '/api/grade-all' && req.method === 'POST') {
      const found = discover();
      const queued = found.filter((f) => !f.error).map((f) => enqueue(f.repo, f.branch, f.exercise).id);
      return json(res, 200, { queued: queued.length, unreachable: found.filter((f) => f.error).map((f) => f.repo) });
    }
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    json(res, 500, { error: String(e.message ?? e) });
  }
}).listen(PORT, () => console.log(`LUMEN trainer dashboard on http://localhost:${PORT}`));
