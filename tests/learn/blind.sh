#!/usr/bin/env bash
# Run after compiling the trained photo.bin and the calibrated salon bank.
# No test image can modify the frozen estimator or operator during this pass.
set -euo pipefail
export JOBS=${JOBS:-4} WORKERS=${WORKERS:-3}
unset REPLACE SAVE PREDICT BASIS
run=blind/run
export LABBASE=.
engine/run tests/learn/holdout.py freeze
for group in plain real stress; do
 case "$group" in
   plain) export CAPTURE=ast-pixels ;;
   stress) export CAPTURE=../v76/aug ;;
   real) export CAPTURE=../v76/real ;;
 esac
 if [[ "$group" != plain ]]; then
   LABBASE=build/portable75 bash tests/learn/photo.sh "$run/$group" "blind/$group-old"
 fi
 bash tests/learn/photo.sh "$run/$group" "blind/$group-new"
 engine/run tests/learn/holdout.py verify
done
# Cross the modality boundary only when all RGB estimates have been written.
engine/run tests/learn/inverse.py test
engine/run tests/learn/holdout.py oracle
bash tests/learn/replay.sh blind/oracle
engine/run tests/learn/score_blind.py
engine/run tests/learn/holdout.py verify
