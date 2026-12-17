// Lists exercise branches in the pair repos and prints a GitHub Actions matrix.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../targets.json', import.meta.url), 'utf8'));
const token = process.env.READ_TOKEN || '';
const onlyRepo = process.env.ONLY_REPO || '';
const onlyBranch = process.env.ONLY_BRANCH || '';
const repos = onlyRepo ? [onlyRepo] : cfg.repos;

const matrix = [];
for (const repo of repos) {
  const url = token ? `https://x-access-token:${token}@github.com/${repo}.git` : `https://github.com/${repo}.git`;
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
    const exercise = cfg.branches[branch];
    if (!exercise || (onlyBranch && branch !== onlyBranch)) continue;
    matrix.push({ repo, branch, sha, exercise });
  }
}
console.log(`matrix=${JSON.stringify(matrix)}`);
