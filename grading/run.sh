#!/usr/bin/env bash
# Grade one exercise in a lumen-ui checkout.
# Usage: grading/run.sh <exercise> <path-to-lumen-ui-checkout> [results-dir]
#   exercise: t16-ex1 | t16-ex2 | t16-ex3 | t17-ex1 | t17-ex2 | t17-ex3
# Writes <results-dir>/<exercise>.md (summary) and <exercise>.json (raw test results).
# Exit code 0 = pass, 1 = fail, 2 = usage error.
set -uo pipefail

EX="${1:-}"; REPO="${2:-}"; OUT="${3:-$PWD/grading-results}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ -z "$EX" || -z "$REPO" ]] && { echo "Usage: $0 <exercise> <lumen-ui-dir> [results-dir]"; exit 2; }
REPO="$(cd "$REPO" && pwd)"; mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
export NG_CLI_ANALYTICS=false CI=true

case "$EX" in
  t16-ex1) PROJECT=starter;  SPECS=(day16/t16-ex1.spec.ts day16/expected.json); STRETCH=(day16/t16-ex1-stretch.spec.ts); MIN_PASS=all ;;
  t16-ex2) PROJECT=bug-pack; SPECS=(day16/t16-ex2.spec.ts); STRETCH=(); MIN_PASS=8 ;;
  t16-ex3) PROJECT=starter;  SPECS=(day16/t16-ex3.spec.ts); STRETCH=(); MIN_PASS=all ;;
  t17-ex1) PROJECT=capture;  SPECS=(day17/t17-ex1.spec.ts); STRETCH=(); MIN_PASS=all ;;
  t17-ex2) PROJECT=blotter-dup; SPECS=(day17/t17-ex2.spec.ts day17/t17-ex2.helpers.ts); STRETCH=(); MIN_PASS=all
           # The twist (step 5) counts only once released in targets.json, or with RELEASE_TWIST=1
           if [[ "${RELEASE_TWIST:-}" == "1" ]] || node -e "process.exit(require('$HERE/targets.json').releasedTwists?.includes('t17-ex2')?0:1)"; then
             SPECS+=(day17/t17-ex2-twist.spec.ts)
           fi ;;
  t17-ex3) PROJECT=capture;  SPECS=(day17/t17-ex3.spec.ts); STRETCH=(); MIN_PASS=all ;;
  *) echo "Unknown exercise: $EX"; exit 2 ;;
esac

SRC="$REPO/projects/$PROJECT/src"
GRADE_DIR="$SRC/app/__grading__"
REPORT="$OUT/$EX.md"
FAILED=0
line() { echo "$*" >> "$REPORT"; }

echo "# $EX · grading report" > "$REPORT"
line ""
line "| Check | Result |"
line "|---|---|"

cd "$REPO"

# 1. Strict build
if npx ng build "$PROJECT" > "$OUT/$EX-build.log" 2>&1; then
  line "| ng build $PROJECT (strict) | ✅ pass |"
else
  line "| ng build $PROJECT (strict) | ❌ fail (see build log) |"; FAILED=1
fi

# 2. No any
if node tools/check-no-any.mjs "$SRC" > "$OUT/$EX-no-any.log" 2>&1; then
  line "| No \`any\` in $PROJECT/src | ✅ pass |"
else
  line "| No \`any\` in $PROJECT/src | ❌ fail: $(grep -c 'uses `any`' "$OUT/$EX-no-any.log") use(s) |"; FAILED=1
fi

# 3. Exercise-specific checks
if [[ "$EX" == "t16-ex3" ]]; then
  if grep -q "Lazy chunk files" "$OUT/$EX-build.log"; then
    line "| Slice route builds as a lazy chunk | ✅ pass |"
  else
    line "| Slice route builds as a lazy chunk | ❌ fail: no lazy chunk (eager import?) |"; FAILED=1
  fi
  if node "$HERE/tools/check-duplicate-models.mjs" "$SRC" > "$OUT/$EX-models.log" 2>&1; then
    line "| Shared models only, no local copies | ✅ pass |"
  else
    line "| Shared models only, no local copies | ❌ fail: $(head -3 "$OUT/$EX-models.log" | tr '\n' ' ') |"; FAILED=1
  fi
fi

# 4. Hidden tests
rm -rf "$GRADE_DIR"; mkdir -p "$GRADE_DIR"
for f in "${SPECS[@]}" "${STRETCH[@]}"; do [[ -n "$f" ]] && cp "$HERE/$f" "$GRADE_DIR/"; done
npx ng test "$PROJECT" --watch=false --include="**/__grading__/*.spec.ts" \
  --reporters=json --output-file="$OUT/$EX.json" > "$OUT/$EX-test.log" 2>&1
rm -rf "$GRADE_DIR"

node - "$OUT/$EX.json" "$MIN_PASS" "$REPORT" <<'NODE'
const fs = require('fs');
const [file, minPass, report] = process.argv.slice(2);
const out = (s) => fs.appendFileSync(report, s + '\n');
let core = [], stretch = [];
try {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const suite of json.testResults) for (const t of suite.assertionResults) {
    (t.fullName.includes('stretch') ? stretch : core).push(t);
  }
} catch {
  out('| Hidden tests | ❌ did not run (compile error? see test log) |');
  process.exit(1);
}
const passed = core.filter((t) => t.status === 'passed').length;
const needed = minPass === 'all' ? core.length : Number(minPass);
const ok = core.length > 0 && passed >= needed;
out(`| Hidden tests | ${ok ? '✅' : '❌'} ${passed}/${core.length} passed (need ${needed}) |`);
if (stretch.length) out(`| Stretch (not required) | ${stretch.filter((t) => t.status === 'passed').length}/${stretch.length} passed |`);
out('\n### Tests\n');
for (const t of [...core, ...stretch]) {
  const why = t.status === 'passed' ? '' : ` — ${(t.failureMessages[0] || '').split('\n')[0].slice(0, 160)}`;
  out(`- ${t.status === 'passed' ? '✅' : '❌'} ${t.title}${why}`);
}
process.exit(ok ? 0 : 1);
NODE
TESTS_OK=$?
[[ $TESTS_OK -ne 0 ]] && FAILED=1

if [[ $FAILED -eq 0 ]]; then
  sed -i "1a\\\n**Result: PASS**" "$REPORT"
else
  sed -i "1a\\\n**Result: FAIL**" "$REPORT"
fi
cat "$REPORT"
exit $FAILED
