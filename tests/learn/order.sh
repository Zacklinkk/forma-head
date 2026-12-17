#!/bin/bash
# Run after the pilot images of the ten textured development scans are available.
set -euo pipefail
umask 077
export CAPTURE=../v76/scan-align LIST=build/v76/pilot.json
engine/run -c "import sys;sys.path.insert(0,'tests/learn');from paired import *; (root/'pilot.json').write_text(json.dumps(sum((json.loads((folder/f'{k}-tasks.json').read_bytes()) for k in poses),[])))"
nice -n 7 node tests/collect-frames.mjs
keys=$(engine/run -c "import sys;sys.path.insert(0,'tests/learn');from paired import *; print(' '.join(poses))")
nice -n 7 engine/run tests/learn/scene.py $keys
export LIST=build/v76/texture-jobs.json CAPTURE=../v76/textured
nice -n 7 node tests/collect-frames.mjs

