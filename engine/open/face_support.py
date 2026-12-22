"""Build a compact face-depth reference from public GNM v4 and synthetic renders.

The editor keeps its own topology. A band of the exterior of the neutral
reference supports point-to-plane surface comparisons in the browser.
Coordinates and per-mode deltas are in model millimetres.
"""
import base64
import hashlib
import numpy as np


def encode(array):
    return base64.b64encode(array.tobytes()).decode('ascii')


def population(features):
    # Calibration uses only synthetic examples from the training fold.
    head = []
    for i in range(1536):
        f = features / f'{i}.dat'
        if not f.is_file():
            continue
        row = np.fromfile(f, '<f4')
        if row.size != 3038 or not np.isfinite(row).all():
            raise ValueError('Unexpected feature record')
        if row[0] > .45:
            head.append(row[238:286])
    if len(head) < 1100:
        raise ValueError('Generate the synthetic training features first')
    x = np.asarray(head, dtype=np.float64)
    center = x.mean(axis=0)
    cov = np.cov(x.T) + .04 * np.eye(x.shape[1])
    whitening = np.linalg.inv(np.linalg.cholesky(cov))
    dist = np.linalg.norm((x - center) @ whitening.T, axis=1)
    low, high, upper = np.quantile(dist, [.25, .75, .975])
    print('Reference distribution', len(x), float(upper), float(high-low))
    return dict(rows=len(x), center=center.round(7).tolist(),
                inverse=whitening.round(7).reshape(-1).tolist(),
                extent=round(float(upper), 7), band=round(float(high-low)*1.25, 7))


def reference(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != '89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44':
        raise ValueError('Expected the public GNM v4.0 head')
    with np.load(source, allow_pickle=False) as src:
        group = list(src['vertex_group_names']).index('skin_exterior')
        skin = src['vertex_groups'][group] > .5
        origin = src['template_joint_positions'][2:4].mean(0)
        P = (src['template_vertex_positions'] - origin)*1000.
        T = src['triangles']
        bounds = skin & (np.abs(P[:, 0]) < 77) & (P[:, 1] > -132) & (P[:, 1] < 78) & (P[:, 2] > -41)
        triangles = T[bounds[T].all(axis=1)]
        ids, loc = np.unique(triangles.flatten(), return_inverse=True)
        m = src['vertex_identity_basis'][:48, ids, :] * 1000.
    scale = np.maximum(1.e-10, np.max(np.abs(m),axis=(1,2))/126.)
    quantized = np.rint(m / scale[:,None,None]).astype('i1')
    assert 700 < len(ids) < 16384
    print('Exterior',len(ids),'vertices',len(triangles),'triangles')
    return dict(format=1, xyz=encode(np.rint(P[ids]*100.).astype('<i2')),
                surface=encode(loc.astype('<u2')), delta=encode(quantized), step=scale.tolist())


def compile_depth(gnm, features):
    data = reference(gnm)
    data['population'] = population(features)
    return data
