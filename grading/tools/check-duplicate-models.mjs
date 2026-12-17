// T16-Ex3: the shared models live in src/app/lumen/models.ts only.
// Fails if another file declares Trade, Hedge, Cargo, Vessel, CargoEvent or CargoSnapshot again.
// Usage: node check-duplicate-models.mjs <project-src-folder>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.argv[2];
const NAMES = ['Trade', 'Hedge', 'Cargo', 'Vessel', 'CargoEvent', 'CargoSnapshot'];
const pattern = new RegExp(`\\b(?:interface|type|class)\\s+(${NAMES.join('|')})\\b`, 'g');

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== '__grading__') yield* files(path);
    } else if (name.endsWith('.ts') && !name.endsWith('.spec.ts')) yield path;
  }
}

const hits = [];
for (const file of files(root)) {
  if (file.endsWith(`lumen${sep}models.ts`)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(pattern)) hits.push(`${relative(process.cwd(), file)}: declares ${m[1]} again`);
}
if (hits.length) {
  console.error(hits.join('\n'));
  process.exit(1);
}
console.log('Shared models only: no duplicates found.');
