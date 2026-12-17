#!/usr/bin/env bash
# Rebuild supplied-box vs automatic results and the final point intervention.
# This reads a locally licensed copy. It never redistributes the data.
set -euo pipefail
cd "$(dirname "$0")/.."
unset SET CAPTURE LIST JOB JOBS LABBASE MODES REPLACE LIMIT RESUME
mkdir -p qa/v75 build/v75
test -f build/v75/d300.zip
engine/run tests/get-face-validation.py
engine/run tests/prepare-portraits.py
engine/run tests/scenes_300.py
for b in wild-main auto subject reduced; do
  tag="$b"
  if [[ "$b" == wild-main ]];then tag=wild;fi
  CAPTURE="$b" LIST="build/v75/$tag-jobs.json" node tests/collect-frames.mjs
done
engine/run tests/wild_error.py wild-main auto subject reduced
export CAPTURE=subject
SET=sharedFinal node tests/field-compare.mjs
engine/run tests/wild_ablation.py sharedFinal
engine/run tests/diagnostic-regions.py sharedFinal
SET=finalDensity node tests/pin-density.mjs
engine/run tests/wild_ablation.py finalDensity
engine/run tests/post-density.py
node tests/check-sampling.mjs
SET=assumeRest node tests/no-expression.mjs
engine/run tests/wild_ablation.py assumeRest
engine/run tests/pose-report.py

