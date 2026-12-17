#!/usr/bin/env node
// Grade one exercise in a checkout of the starter repo, for any track.
// Usage: node grading/run.mjs <exercise-id> <path-to-starter-checkout> [results-dir]
// Writes <results>/<id>.md (report), <id>.json (test results, Vitest JSON shape) and <id>-*.log. Exit 0 = pass.
// Runners: angular (ng build + ng test), vitest (plain TypeScript / JavaScript), dotnet (C#, no NuGet needed).
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { ROOT, exercise, targets } from './registry.mjs';

const [id, repoArg, outArg] = process.argv.slice(2);
const ex = id && exercise(id);
if (!ex || !repoArg) {
  console.error('Usage: node grading/run.mjs <exercise-id> <starter-checkout> [results-dir]');
  process.exit(2);
}
const REPO = resolve(repoArg);
const OUT = resolve(outArg ?? 'grading-results');
mkdirSync(OUT, { recursive: true });
const REPORT = join(OUT, `${id}.md`);
const JSON_OUT = join(OUT, `${id}.json`);
rmSync(JSON_OUT, { force: true });
const win = process.platform === 'win32';
const env = { ...process.env, CI: 'true', NG_CLI_ANALYTICS: 'false', DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };

let failed = false;
const rows = [];
const check = (name, ok, detail) => {
  rows.push(`| ${name} | ${ok ? '✅' : '❌'} ${detail ?? (ok ? 'pass' : 'fail')} |`);
  if (!ok) failed = true;
};
function run(cmd, args, log, extra = {}) {
  const r = spawnSync(cmd, args, { cwd: REPO, env: { ...env, ...(extra.env ?? {}) }, encoding: 'utf8', shell: win, maxBuffer: 64 * 1024 * 1024 });
  writeFileSync(join(OUT, `${id}-${log}.log`), `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? String(r.error) : ''}`);
  return r.status === 0;
}
const readLog = (log) => (existsSync(join(OUT, `${id}-${log}.log`)) ? readFileSync(join(OUT, `${id}-${log}.log`), 'utf8') : '');
const twistReleased = () => process.env.RELEASE_TWIST === '1' || (targets().releasedTwists ?? []).includes(id);
const testFiles = () => [...ex.tests, ...(ex.stretch ?? []), ...(ex.twist && twistReleased() ? ex.twist : [])];
function placeTests(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const f of testFiles()) copyFileSync(join(ROOT, f), join(dir, basename(f)));
}
const noAny = (srcDir) => {
  if (!existsSync(join(REPO, 'tools', 'check-no-any.mjs'))) return check(`No \`any\` in ${srcDir}`, false, 'skipped: tools/check-no-any.mjs missing');
  const ok = run('node', ['tools/check-no-any.mjs', srcDir], 'no-any');
  check(`No \`any\` in ${srcDir}`, ok, ok ? 'pass' : `fail: ${(readLog('no-any').match(/uses `any`/g) ?? []).length} use(s)`);
};

// ---------- runners ----------
const runners = {
  angular() {
    const src = `projects/${ex.project}/src`;
    if (ex.checks.includes('build')) {
      const ok = run('npx', ['ng', 'build', ex.project], 'build');
      check(`ng build ${ex.project} (strict)`, ok, ok ? 'pass' : 'fail (see build log)');
    }
    if (ex.checks.includes('noAny')) noAny(src);
    if (ex.checks.includes('lazyChunk')) {
      const ok = readLog('build').includes('Lazy chunk files');
      check('Slice route builds as a lazy chunk', ok, ok ? 'pass' : 'fail: no lazy chunk (eager import?)');
    }
    if (ex.checks.includes('sharedModels')) {
      const ok = run('node', [join(ROOT, 'grading', 'tools', 'check-duplicate-models.mjs'), src], 'models');
      check('Shared models only, no local copies', ok, ok ? 'pass' : `fail: ${readLog('models').split('\n').slice(0, 3).join(' ')}`);
    }
    const dir = join(REPO, src, 'app', '__grading__');
    placeTests(dir);
    run('npx', ['ng', 'test', ex.project, '--watch=false', '--include=**/__grading__/*.spec.ts', '--reporters=json', `--output-file=${JSON_OUT}`], 'test');
    rmSync(dir, { recursive: true, force: true });
  },

  vitest() {
    if (ex.checks.includes('typecheck')) {
      const ok = run('npx', ['tsc', '-p', `${ex.dir}/tsconfig.json`], 'typecheck');
      check(`tsc strict type check of ${ex.dir}`, ok, ok ? 'pass' : 'fail (see typecheck log)');
    }
    if (ex.checks.includes('noAny')) noAny(ex.dir);
    const dir = join(REPO, ex.dir, '__grading__');
    placeTests(dir);
    run('npx', ['vitest', 'run', `${ex.dir}/__grading__`, '--reporter=json', `--outputFile=${JSON_OUT}`], 'test');
    rmSync(dir, { recursive: true, force: true });
  },

  dotnet() {
    const dir = join(REPO, ex.dir);
    if (ex.checks.includes('build')) {
      const ok = run('dotnet', ['build', join(ex.dir, ex.dotnet.build ?? ex.dotnet.project)], 'build');
      check(`dotnet build ${ex.dir}`, ok, ok ? 'pass' : 'fail (see build log)');
    }
    const g = join(dir, '__grading__');
    placeTests(g);
    copyFileSync(join(ROOT, 'grading', 'csharp', 'MiniTest.cs'), join(g, 'MiniTest.cs'));
    const ref = relative(g, join(dir, ex.dotnet.project)).replaceAll('/', '\\');
    writeFileSync(join(g, 'Grading.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${ex.dotnet.framework ?? 'net8.0'}</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <StartupObject>Grading.Runner</StartupObject>
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="${ref}" />
  </ItemGroup>
</Project>
`);
    run('dotnet', ['run', '--project', join(ex.dir, '__grading__', 'Grading.csproj'), '--', JSON_OUT], 'test', { env: { LUMEN_EXERCISE_DIR: dir } });
    rmSync(g, { recursive: true, force: true });
  },
};

if (!runners[ex.runner]) {
  console.error(`Unknown runner "${ex.runner}" for ${id}`);
  process.exit(2);
}
runners[ex.runner]();

// ---------- report ----------
let core = [];
let stretch = [];
let testsRan = false;
try {
  const json = JSON.parse(readFileSync(JSON_OUT, 'utf8'));
  for (const s of json.testResults) for (const t of s.assertionResults) (t.fullName.includes('stretch') ? stretch : core).push(t);
  testsRan = core.length > 0;
} catch {
  /* no results: compile error */
}
const needed = ex.minPass === 'all' ? core.length : Number(ex.minPass);
const passed = core.filter((t) => t.status === 'passed').length;
if (!testsRan) check('Hidden tests', false, 'did not run (compile error? see test log)');
else check('Hidden tests', passed >= needed, `${passed}/${core.length} passed (need ${needed})`);
if (stretch.length) rows.push(`| Stretch (not required) | ${stretch.filter((t) => t.status === 'passed').length}/${stretch.length} passed |`);

const lines = [`# ${id} · ${ex.title} · grading report`, '', `**Result: ${failed ? 'FAIL' : 'PASS'}**`, '', '| Check | Result |', '|---|---|', ...rows];
if (testsRan || stretch.length) {
  lines.push('', '### Tests', '');
  for (const t of [...core, ...stretch]) {
    const why = t.status === 'passed' ? '' : ` — ${(t.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 160)}`;
    lines.push(`- ${t.status === 'passed' ? '✅' : '❌'} ${t.title}${why}`);
  }
}
writeFileSync(REPORT, lines.join('\n') + '\n');
console.log(lines.join('\n'));
process.exit(failed ? 1 : 0);
