#!/bin/bash
set -euo pipefail
export JOBS=${JOBS:-4}
export DIR="$1" PLAN="$2"
seq 0 $((JOBS-1))|xargs -n1 -P "$JOBS" bash -c 'JOB="$1" nice -n 8 node tests/learn/webfit.mjs "$DIR" "$PLAN"' --
