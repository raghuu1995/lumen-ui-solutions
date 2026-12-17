#!/usr/bin/env bash
# Kept for older notes: the grader is now grading/run.mjs (works on Windows without bash).
exec node "$(dirname "${BASH_SOURCE[0]}")/run.mjs" "$@"
