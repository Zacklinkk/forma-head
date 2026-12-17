#!/usr/bin/env bash
set -euo pipefail
export JOBS=${JOBS:-4}
mode=${1:-dev}
group='clay photo studio'
if [ "$mode" != dev ];then group='plain real';fi
for tag in $group; do
 case "$tag" in
   clay|plain) export CAPTURE=ast-pixels ;;
   photo) export CAPTURE=../v76/textured ;;
   studio) export CAPTURE=../v76/studio ;;
   real) export CAPTURE=../v76/real ;;
 esac
 seq 0 $((JOBS-1))|xargs -n1 -P "$JOBS" bash -c 'JOB="$3" nice -n 8 node tests/learn/cameras.mjs "$1" "$2"' -- "$tag" "$mode"
done
if [ "$mode" = dev ]; then
 engine/run tests/learn/evaluate_web.py devViews
else
 engine/run tests/learn/camera_check.py "$mode"
fi
