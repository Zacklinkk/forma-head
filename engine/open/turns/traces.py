"""Trace the measured hair perimeter in head coordinates for live comparison.
Run from qa/turns via plates.mjs. There is no image output, only polylines.
"""
import json
import cv2 as cv
import numpy as np
from match import design_frame, mask, cuts, x, y


def trace(cut, angle):
    hair, roi = mask('ideal', cut, angle)
    # Drop the contour here. Cutting a rectangular hole in the mask
    # would instead draw a false border across the bridge and forehead.
    if angle == 0:
        roi[(abs(x) < 50) & (y > -31) & (y < 103)] = False
    if angle == 90:
        roi[(x > 72) & (y > -30) & (y < 102)] = False
    binary = cv.morphologyEx(hair.astype('uint8'), cv.MORPH_CLOSE, np.ones((3, 3), 'uint8'))
    # Exclude the edge of a truncated reference. Drawing a line across
    # the bottom of a long hairstyle would imply a measured cut length.
    visible = cv.erode(roi.astype('uint8'), np.ones((5, 5), 'uint8'),
                       borderType=cv.BORDER_CONSTANT, borderValue=0)
    contours, _ = cv.findContours(binary, cv.RETR_CCOMP, cv.CHAIN_APPROX_NONE)
    curves = []
    for chain in contours:
        if abs(cv.contourArea(chain)) < 410:
            continue
        points = []
        path = np.concatenate([chain, chain[:1]])
        for k, (i, j) in enumerate(path[:, 0]):
            if visible[j, i]:
                points.append((x[j, i], y[j, i]))
            if not visible[j, i] or k == len(path) - 1:
                if len(points) > 6:
                    line = cv.approxPolyDP(np.asarray(points, dtype='f'), .77, False)
                    if len(line) > 1:
                        curves.append(line[:, 0].astype(int).reshape(-1).tolist())
                points = []
    assert curves
    return curves


def alignment(cut):
    # Store fractions so the editor can use a small embedded WebP.
    width = cv.imread('ideal/'+str(cut)+'.png').shape[1]
    frames = []
    for a in (0, 90, 180):
        cx, cy, s, low, high = design_frame(cut, a, width)
        frames.append([cx/width, (cy+1.4*s)/width, s/width, low/width, high/width])
    return frames


if __name__ == '__main__':
    packs = {i: dict(traces=[trace(i, a) for a in (0, 90, 180)], frames=alignment(i)) for i in cuts}
    print(json.dumps(packs, separators=(',', ':')))
