"""Encode the exact scored regions for the interactive front / side / back plot."""
import argparse
import json
from pathlib import Path
import re

import numpy as np

from match import paired, cuts, x


def encode(directory, cut, angle, expected):
    observed, design, valid = paired(directory, cut, angle)
    # The four colors represent intersection, proposal-only, design-only
    # and areas ignored by the metric. Empty background stays transparent.
    labels = np.zeros_like(valid, dtype=np.uint8)
    labels[observed & design] = 1
    labels[observed & ~design] = 2
    labels[~observed & design] = 3
    labels[~valid & (observed | design)] = 4
    ids = labels.ravel().astype(np.int32)
    boundaries = np.r_[0, np.flatnonzero(np.diff(ids)) + 1, len(ids)]
    lengths = np.diff(boundaries)
    values = ids[boundaries[:-1]]
    counts = np.bincount(values, weights=lengths, minlength=5)
    score = counts[1] / max(1, counts[1:4].sum())
    if abs(score - expected) > 5.01e-5:
        raise ValueError(f'Wrong masks for {directory} / {cut} / {angle}')
    return (lengths * 8 + values).tolist()


def run(current, previous):
    versions = [previous, current]
    if any(not re.fullmatch(r'[A-Za-z0-9_-]+', k) for k in versions):
        raise ValueError('Invalid proof directory')
    root = Path('analysis')
    charts = {k: [] for k in cuts}
    for folder in versions:
        scores = json.loads((root / (folder+'-scores.json')).read_text())
        for cut in cuts:
            charts[cut].append([encode(folder, cut, angle, scores[str(cut)][i]['iou'])
                                for i, angle in enumerate((0, 90, 180))])
    document = {'size': list(x.shape[::-1]), 'versions': versions, 'charts': charts}
    dest = root / (current + '-outlines.json')
    dest.write_text(json.dumps(document, separators=(',', ':')))
    print(dest, dest.stat().st_size, 'bytes, 54 IoU values rechecked')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('current', nargs='?', default='head-79')
    parser.add_argument('previous', nargs='?', default='head-78')
    args = parser.parse_args()
    run(args.current, args.previous)
