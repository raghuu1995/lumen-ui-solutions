// Reads the per-branch results, posts a commit status on each graded commit (if STATUS_TOKEN is set)
// and prints a class summary table in Markdown.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const token = process.env.STATUS_TOKEN;
const runUrl = process.env.RUN_URL;
const rows = [];

for (const name of readdirSync(dir)) {
  const file = join(dir, name, 'result.json');
  if (existsSync(file)) rows.push(JSON.parse(readFileSync(file, 'utf8')));
}
rows.sort((a, b) => (a.repo + a.branch).localeCompare(b.repo + b.branch));

for (const r of rows) {
  if (!token) continue;
  const res = await fetch(`https://api.github.com/repos/${r.repo}/statuses/${r.sha}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify({
      state: r.passed ? 'success' : 'failure',
      context: `lumen-grading/${r.exercise}`,
      description: r.passed ? 'Pass criteria met' : 'Pass criteria not met yet. Ask your trainer for the report.',
      target_url: runUrl,
    }),
  });
  if (!res.ok) console.error(`Status for ${r.repo}@${r.sha}: HTTP ${res.status}`);
}

console.log('## Class summary\n');
console.log('| Pair repo | Branch | Exercise | Result |');
console.log('|---|---|---|---|');
for (const r of rows) console.log(`| ${r.repo} | ${r.branch} | ${r.exercise} | ${r.passed ? '✅ pass' : '❌ fail'} |`);
