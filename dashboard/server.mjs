// LUMEN trainer dashboard. Run from the lumen-ui-solutions folder:  npm run dashboard  → http://localhost:4400
// Grades any GitHub repo + branch, or an uploaded zip, for any exercise in grading/exercises.json (Angular, TypeScript,
// JavaScript, C#, ...), keeps the results, compares a submission with our solution, and lets trainers add exercises.
// Needs: git and Node 20+; .NET 8 SDK only for C# exercises.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync, lstatSync } from 'node:fs';
import { readZip, pickRequired } from './unzip.mjs';
import { ROOT, RUNNERS, branchMap, exercise, registry, requiredFiles, targets } from '../grading/registry.mjs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = join(ROOT, 'dashboard', '.data');
const WORK = join(DATA, 'work');
const RESULTS = join(DATA, 'results');
const CACHE = join(DATA, 'node_modules_cache');
const UPLOADS = join(DATA, 'uploads');
const PORT = Number(process.env.PORT ?? 4400);
for (const d of [WORK, RESULTS, CACHE, UPLOADS]) mkdirSync(d, { recursive: true });

const isExercise = (id) => Boolean(id && exercise(id));
const label = (e) => `${e.day ? `D${e.day} · ` : ''}${e.title}`;

const slug = (repo, branch) => `${repo}@${branch}`.replace(/[^A-Za-z0-9._-]+/g, '_');
const keyOf = (repo, branch, exercise) => `${slug(repo, branch)}__${exercise}`;
const normRepo = (r) => r.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');

// ---------- jobs: one at a time, so npm and the test runner do not fight over the CPU ----------
const queue = [];
const jobs = new Map();
let running = false;

function enqueue(repo, branch, exercise, extra = {}) {
  const key = keyOf(repo, branch, exercise);
  const existing = [...jobs.values()].find((j) => j.key === key && (j.state === 'queued' || j.state === 'running'));
  if (existing) return existing;
  const job = { id: String(Date.now()) + Math.random().toString(36).slice(2, 6), key, repo, branch, exercise, ...extra, state: 'queued', log: [], queuedAt: new Date().toISOString() };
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

// A zip submission is graded on a clean copy of the starter with only the required files taken from the zip.
async function prepareUpload(job) {
  const t = targets();
  const base = await checkout({ ...job, repo: t.starterRepo ?? 'raghuu1995/lumen-ui', branch: t.starterBranch ?? 'main' });
  if (!base) throw new Error('Could not fetch the starter repo to grade the zip on');
  const dir = join(UPLOADS, job.uploadId);
  rmSync(dir, { recursive: true, force: true });
  cpSync(base, dir, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(src.slice(base.length)) });
  let used = 0;
  for (const f of job.zipFiles) {
    if (!f.from) continue;
    const data = readFileSync(join(UPLOADS, `${job.uploadId}.zipfiles`, f.path));
    mkdirSync(dirname(join(dir, f.path)), { recursive: true });
    writeFileSync(join(dir, f.path), data);
    used++;
  }
  job.log.push(`Using ${used} of ${job.zipFiles.length} required files from ${job.branch.replace('zip:', '')}`);
  job.sha = 'zip';
  job.workDir = dir;
  return dir;
}

async function pump() {
  if (running || queue.length === 0) return;
  running = true;
  const job = queue.shift();
  job.state = 'running';
  job.startedAt = new Date().toISOString();
  try {
    const dir = job.upload ? await prepareUpload(job) : await checkout(job);
    if (!dir) throw new Error(`Could not fetch ${job.repo} branch ${job.branch}. Check the name, or sign in to GitHub with git for a private repo.`);
    if (!job.upload) job.sha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    if (exercise(job.exercise)?.runner !== 'dotnet' && !(await installDeps(dir, job))) throw new Error('npm ci failed');
    const out = join(DATA, 'tmp', job.key);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    job.log.push(`Grading ${job.exercise}`);
    const code = await run(process.execPath, [join(ROOT, 'grading', 'run.mjs'), job.exercise, dir, out], { cwd: ROOT }, job);
    saveResult(job, dir, out, code === 0);
    job.state = 'done';
  } catch (e) {
    job.state = 'error';
    job.error = String(e.message ?? e);
    writeFileSync(join(RESULTS, `${job.key}.json`), JSON.stringify({ ...pick(job), passed: false, error: job.error, zipFiles: job.zipFiles, gradedAt: new Date().toISOString() }, null, 2));
  } finally {
    job.finishedAt = new Date().toISOString();
    running = false;
    pump();
  }
}
const pick = ({ key, repo, branch, exercise, sha, workDir, zipFiles }) => ({ key, repo, branch, exercise, sha, workDir, zipFiles });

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
    .filter((l) => /\/(projects|practice|csharp)\//.test(l) && !/node_modules|__grading__/.test(l))
    .map((l) => '    at ' + l.slice(l.search(/(projects|practice|csharp)\//)).replace(/\)$/, ''));
  return [first, ...own.slice(0, 2)].join('\n');
}
const readIf = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

// ---------- side-by-side: every file our solution touches, theirs vs ours ----------
function diffFiles(repo, branch, exerciseId) {
  const ex = exercise(exerciseId);
  const solRoot = ex?.solution ? join(ROOT, ex.solution) : '';
  const r = readdirSync(RESULTS).map((f) => JSON.parse(readFileSync(join(RESULTS, f), 'utf8')))
    .find((x) => x.repo === repo && x.branch === branch && x.exercise === exerciseId && x.workDir);
  const theirs = r?.workDir ?? join(WORK, slug(repo, branch));
  if (!solRoot || !existsSync(solRoot)) return { error: `No reference solution for ${exerciseId}` };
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
  const map = branchMap();
  const found = [];
  for (const repo of t.repos) {
    try {
      const out = execFileSync('git', ['ls-remote', '--heads', `https://github.com/${repo}.git`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 });
      for (const line of out.trim().split('\n').filter(Boolean)) {
        const branch = line.split('\t')[1].replace('refs/heads/', '');
        if (map[branch]) found.push({ repo, branch, exercise: map[branch] });
      }
    } catch { found.push({ repo, error: 'not reachable' }); }
  }
  return found;
}

function state() {
  const results = readdirSync(RESULTS).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(RESULTS, f), 'utf8')));
  const t = targets();
  const reg = registry();
  return {
    tracks: reg.tracks,
    exercises: reg.exercises.map((e) => ({ id: e.id, title: label(e), track: e.track, runner: e.runner, day: e.day, branches: e.branches ?? [] })),
    repos: [...new Set([...t.repos, ...results.map((r) => r.repo), ...[...jobs.values()].map((j) => j.repo)])],
    branches: branchMap(),
    releasedTwists: t.releasedTwists ?? [],
    results: results.map(({ logs, report, ...r }) => r),
    jobs: [...jobs.values()].slice(-40).map(({ log, ...j }) => ({ ...j, lastLog: log.slice(-3) })),
  };
}

// ---------- add an exercise: hidden tests + reference solution from a zip, entry in exercises.json ----------
// The zip holds two folders: tests/ (hidden test files) and solution/ (our solution, laid out as in the starter repo).
async function addExercise(req, url, res) {
  let meta;
  try { meta = JSON.parse(url.searchParams.get('meta') ?? '{}'); } catch { return json(res, 400, { error: 'Bad form data' }); }
  const id = String(meta.id ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) return json(res, 400, { error: 'Exercise ID: lower-case letters, digits and dashes, e.g. ts-p9 or t18-ex1' });
  if (!RUNNERS.includes(meta.runner)) return json(res, 400, { error: `Runner must be one of ${RUNNERS.join(', ')}` });
  const reg = registry();
  if (reg.exercises.some((e) => e.id === id) && url.searchParams.get('overwrite') !== '1') return json(res, 409, { error: `${id} already exists. Tick "Replace" to overwrite it.` });
  const where = meta.runner === 'angular' ? String(meta.project ?? '').trim() : String(meta.dir ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (!where || where.includes('..')) return json(res, 400, { error: meta.runner === 'angular' ? 'Angular project name is required (e.g. capture)' : 'Folder in the starter repo is required (e.g. practice/typescript/hedge)' });
  if (meta.runner === 'dotnet' && !meta.dotnetProject) return json(res, 400, { error: 'C#: the project the tests reference is required (e.g. TradeBook/TradeBook.csproj)' });

  const chunks = [];
  for await (const c of req) chunks.push(c);
  let entries;
  try { entries = readZip(Buffer.concat(chunks)); } catch (e) { return json(res, 400, { error: String(e.message ?? e) }); }
  const split = (p) => {
    const parts = p.split('/');
    const i = parts.findIndex((x) => x === 'tests' || x === 'solution');
    return i < 0 ? null : { kind: parts[i], rel: parts.slice(i + 1).join('/') };
  };
  const files = entries.map((e) => ({ ...split(e.path), data: e.data })).filter((f) => f.kind && f.rel && f.data && !f.rel.includes('..'));
  const tests = files.filter((f) => f.kind === 'tests');
  if (!tests.length) return json(res, 400, { error: 'The zip needs a tests/ folder with at least one test file' });

  const base = join(ROOT, 'exercises', id);
  rmSync(base, { recursive: true, force: true });
  for (const f of files) {
    const target = join(base, f.kind, f.rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, f.data);
  }
  const hasSolution = files.some((f) => f.kind === 'solution');
  const track = String(meta.track ?? '').trim().toLowerCase().replace(/[^a-z0-9#+-]+/g, '-') || 'general';
  if (!reg.tracks.some((t) => t.id === track)) reg.tracks.push({ id: track, title: String(meta.trackTitle || meta.track || track).trim() });
  const entry = {
    id,
    title: String(meta.title || id).trim(),
    ...(Number(meta.day) ? { day: Number(meta.day) } : {}),
    track,
    runner: meta.runner,
    ...(meta.runner === 'angular' ? { project: where } : { dir: where }),
    ...(meta.runner === 'dotnet' ? { dotnet: { project: meta.dotnetProject, ...(meta.dotnetBuild ? { build: meta.dotnetBuild } : {}) } } : {}),
    tests: tests.map((f) => `exercises/${id}/tests/${f.rel}`),
    ...(hasSolution ? { solution: `exercises/${id}/solution` } : {}),
    checks: Array.isArray(meta.checks) ? meta.checks : [],
    minPass: meta.minPass && meta.minPass !== 'all' ? Number(meta.minPass) : 'all',
    branches: String(meta.branches ?? '').split(',').map((b) => b.trim()).filter(Boolean),
  };
  reg.exercises = [...reg.exercises.filter((e) => e.id !== id), entry];
  writeFileSync(join(ROOT, 'grading', 'exercises.json'), JSON.stringify(reg, null, 2) + '\n');
  return json(res, 200, { entry, testFiles: tests.length, solutionFiles: files.length - tests.length });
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
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !b.branch || !isExercise(b.exercise)) return json(res, 400, { error: 'Need repo (owner/name), branch and a known exercise' });
      return json(res, 200, enqueue(repo, b.branch.trim(), b.exercise));
    }
    if (url.pathname === '/api/upload' && req.method === 'POST') {
      const exId = url.searchParams.get('exercise') ?? '';
      const name = (url.searchParams.get('name') || 'submission').trim().replace(/[^\w .-]+/g, '-').slice(0, 60);
      const filename = (url.searchParams.get('filename') || 'upload.zip').replace(/[^\w .-]+/g, '-').slice(0, 80);
      if (!isExercise(exId)) return json(res, 400, { error: 'Pick an exercise' });
      const chunks = [];
      let size = 0;
      for await (const c of req) { size += c.length; if (size > 200 * 1024 * 1024) return json(res, 413, { error: 'Zip is larger than 200 MB: leave out node_modules' }); chunks.push(c); }
      let entries;
      try { entries = readZip(Buffer.concat(chunks)); } catch (e) { return json(res, 400, { error: String(e.message ?? e) }); }
      const picked = pickRequired(entries, requiredFiles(exId));
      const uploadId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const store = join(UPLOADS, `${uploadId}.zipfiles`);
      for (const f of picked) if (f.data) { mkdirSync(dirname(join(store, f.path)), { recursive: true }); writeFileSync(join(store, f.path), f.data); }
      const zipFiles = picked.map(({ path, from }) => ({ path, from }));
      const ignored = entries.length - picked.filter((f) => f.from).length;
      const job = enqueue(`upload/${name}`, `zip:${filename}`, exId, { upload: true, uploadId, zipFiles });
      return json(res, 200, { ...job, found: zipFiles.filter((f) => f.from).length, required: zipFiles.length, ignored });
    }
    if (url.pathname === '/api/exercises' && req.method === 'POST') return addExercise(req, url, res);
    if (url.pathname === '/api/required' && req.method === 'GET') {
      return json(res, 200, { files: requiredFiles(url.searchParams.get('exercise') ?? '') });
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
