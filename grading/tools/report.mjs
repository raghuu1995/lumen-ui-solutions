// Reads the per-branch results, then (if STATUS_TOKEN is set) posts on each graded commit:
//   - a commit status  lumen-grading/<exercise>  (pass/fail tick)
//   - a commit comment with the full report: every check and test, with the failure message
// Prints a class summary table in Markdown.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const { STATUS_TOKEN: token, RUN_URL: runUrl } = process.env;
const api = (path, body) =>
  fetch(`https://api.github.com${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify(body),
  });

const rows = [];
for (const name of readdirSync(dir)) {
  const file = join(dir, name, 'result.json');
  if (!existsSync(file)) continue;
  const r = JSON.parse(readFileSync(file, 'utf8'));
  const md = join(dir, name, `${r.exercise}.md`);
  r.report = existsSync(md) ? readFileSync(md, 'utf8') : '_No report: the grading job stopped early. Ask your trainer._';
  rows.push(r);
}
rows.sort((a, b) => (a.repo + a.branch).localeCompare(b.repo + b.branch));

for (const r of rows) {
  if (!token) continue;
  const status = await api(`/repos/${r.repo}/statuses/${r.sha}`, {
    state: r.passed ? 'success' : 'failure',
    context: r.context ?? `lumen-grading/${r.exercise}`,
    description: r.passed ? 'Pass criteria met' : 'Not passing yet: see the comment on this commit',
  });
  if (!status.ok) console.error(`Status for ${r.repo}@${r.sha}: HTTP ${status.status}`);
  const comment = await api(`/repos/${r.repo}/commits/${r.sha}/comments`, {
    body: `${r.report}\n\n<sub>Graded by lumen-grading on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</sub>`,
  });
  if (!comment.ok) console.error(`Comment for ${r.repo}@${r.sha}: HTTP ${comment.status}`);
}

console.log('## Class summary\n');
console.log('| Pair repo | Branch | Exercise | Result |');
console.log('|---|---|---|---|');
for (const r of rows) console.log(`| ${r.repo} | ${r.branch} | ${r.exercise} | ${r.passed ? '✅ pass' : '❌ fail'} |`);
if (runUrl) console.log(`\n[Run details](${runUrl})`);
