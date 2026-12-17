#!/usr/bin/env bash
# Public AST-Face neutral derived surfaces only. Requires the local Python
# environment and Chromium described in 验证方法.md. No upload or training.
set -euo pipefail
cd "$(dirname "$0")/.."
unset START SET METRIC_BASE LABBASE LOCK_SAMPLE SCORES JOB JOBS LIMIT MODES MAX REPLACE AU EXT
mkdir -p qa/v75 build/v75
if [[ "${1:-}" == --fetch ]]; then
  python3 tests/get-public-shapes.py 98
fi
test -f build/v75/ast/hashes-98.json
engine/run tests/ast_render.py 98
export CAPTURE=ast-pixels
LIST=build/v75/ast-jobs.json node tests/collect-frames.mjs
POSED=1 node tests/ast-fit.mjs
engine/run tests/ast_metric.py --basis
node tests/ast_basis.mjs
engine/run tests/ast_metric.py
engine/run tests/ast_capacity.py 98
node tests/ast-replay.mjs
engine/run tests/ast-direct-score.py
SET=ast-default POSED=1 START=generic node tests/ast-fit.mjs
SET=ast-default LOCK_SAMPLE=1 SCORES=ast-start-score engine/run tests/ast_metric.py
node tests/ast-extra.mjs
engine/run tests/ast-direct-score.py --extra
node tests/ast-depth-start.mjs
engine/run tests/ast-relief-score.py
engine/run tests/ast_depth.py
engine/run tests/ast-report.py --complete
engine/run tests/ast-depth-report.py --complete
engine/run tests/ast-relief-report.py --complete
printf '%s\n' 'Wrote qa/v75/ast-report.json, depth-report.json and relief-report.json'
