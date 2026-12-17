// Lists exercise branches in the pair repos and prints a GitHub Actions matrix.
// A commit that already has its grading status is skipped, unless FORCE=true.
// Inputs (env): READ_TOKEN, STATUS_TOKEN, ONLY_REPO, ONLY_BRANCH, EXERCISE, FORCE
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { branchMap, exercise } from '../registry.mjs';

const cfg = JSON.parse(readFileSync(new URL('../targets.json', import.meta.url), 'utf8'));
const branches = branchMap();
const { READ_TOKEN = '', STATUS_TOKEN = '', ONLY_REPO = '', ONLY_BRANCH = '', EXERCISE = '', FORCE = '' } = process.env;
const repos = ONLY_REPO ? [ONLY_REPO] : cfg.repos;
const released = new Set(cfg.releasedTwists ?? []);
const context = (ex) => `lumen-grading/${ex}${released.has(ex) ? '+twist' : ''}`;

async function alreadyGraded(repo, sha, ctx) {
  if (FORCE === 'true' || !STATUS_TOKEN) return false;
  const res = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/statuses?per_page=100`, {
    headers: { Authorization: `Bearer ${STATUS_TOKEN}`, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) return false;
  return (await res.json()).some((s) => s.context === ctx && s.state !== 'pending');
}

const matrix = [];
for (const repo of repos) {
  const url = READ_TOKEN ? `https://x-access-token:${READ_TOKEN}@github.com/${repo}.git` : `https://github.com/${repo}.git`;
  let out = '';
  try {
    out = execFileSync('git', ['ls-remote', '--heads', url], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    console.error(`Cannot read ${repo}; skipped`);
    continue;
  }
  for (const line of out.trim().split('\n').filter(Boolean)) {
    const [sha, ref] = line.split('\t');
    const branch = ref.replace('refs/heads/', '');
    if (ONLY_BRANCH && branch !== ONLY_BRANCH) continue;
    const id = (ONLY_BRANCH && EXERCISE) || branches[branch];
    const ex = id && exercise(id);
    if (!ex) continue;
    const ctx = context(id);
    if (await alreadyGraded(repo, sha, ctx)) continue;
    matrix.push({ repo, branch, sha, exercise: id, runner: ex.runner, context: ctx });
  }
}
console.log(`matrix=${JSON.stringify(matrix)}`);
