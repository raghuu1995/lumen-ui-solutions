// Reads grading/exercises.json and grading/targets.json. Shared by the runner, the workflow tools and the dashboard.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RUNNERS = ['angular', 'vitest', 'dotnet'];

export function registry() {
  return JSON.parse(readFileSync(join(ROOT, 'grading', 'exercises.json'), 'utf8'));
}
export function targets() {
  return JSON.parse(readFileSync(join(ROOT, 'grading', 'targets.json'), 'utf8'));
}
export function exercise(id) {
  return registry().exercises.find((e) => e.id === id);
}
/** branch name → exercise id, from exercises.json (and the older map in targets.json). */
export function branchMap() {
  const map = { ...(targets().branches ?? {}) };
  for (const e of registry().exercises) for (const b of e.branches ?? []) map[b] = e.id;
  return map;
}
function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}
/** Files our solution touches, as paths in the starter repo. These are the files taken from a zip. */
export function solutionFiles(id) {
  const e = exercise(id);
  return e?.solution ? listFiles(join(ROOT, e.solution)) : [];
}
export function requiredFiles(id) {
  const e = exercise(id);
  return [...new Set([...(e?.dependsOn ?? []), id].flatMap(solutionFiles))];
}
