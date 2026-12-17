#!/bin/bash
set -euo pipefail
export LABBASE=${LABBASE-build/portable75}
export JOBS=${JOBS:-5}
test -n "${1:-}"
export TAG="$1"
seq 0 $((JOBS-1)) | xargs -P "$JOBS" -n1 bash -c 'JOB="$1" nice -n 7 node tests/learn/replay.mjs "$TAG"' --
