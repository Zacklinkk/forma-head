"""Compile an Apache-2.0 GNM v4.0 observation basis for the browser.
Use pinned upstream files. Omit original textures, tongue, UVs, joint
regressors and high-frequency modes. See docs/gnm.md for scope and credits.
"""
from pathlib import Path
import base64
import gzip
import hashlib
import json
import sys
import numpy as np

def checked(root, name, digest):
    p = root / name
    if hashlib.sha256(p.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected SHA256 for {p}")
    return p

def encode(x):
    return base64.b64encode(x.tobytes()).decode('ascii')

def pack(models, out, features=None):
    source = checked(models, 'gnm-v4/v4_0/gnm_head.npz',
                     '89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44')
    glr = models / 'glr-v4/v4_0/tflite/glr_head_small'
    meta = checked(glr, 'metadata.json', '6e3426d4e9d84eeef0fc6fd29b00ed01ce7ea57d7da85e729a00c16bf41102b2')
    weights = checked(glr, 'model.tflite', '3bc19356b095dd4973e9781c771eb0838787f7dc5c3e1544b56c7670d01cb174')
    metadata = json.loads(meta.read_text())['signatures'][0]['tasks'][0]['landmarks']
    ids = np.asarray(metadata['landmark_indices'][:663], dtype=np.int64)
    edges = [[e['first'], e['second']] for e in metadata['connectivity']
             if max(e['first'], e['second']) < len(ids)]
    q = np.load(source, allow_pickle=False)
    origin = q['template_joint_positions'][2:4].mean(0)
    template = q['template_vertex_positions']
    V = (template[ids] - origin) * 1000.
    count = 48
    shape = q['vertex_identity_basis'][:count, ids, :]
    expressions = []
    for prefix, n in [('lower_face_region_', 16), ('left_eye_region_', 6), ('right_eye_region_', 6)]:
        expressions.extend([j for j, name in enumerate(q['expression_names']) if str(name).startswith(prefix)][:n])
    assert len(expressions) == 28
    motion = q['expression_basis'][expressions][:, ids]
    basis = 1000. * np.concatenate((shape, motion))
    scales = np.maximum(1e-10, np.max(np.abs(basis), axis=(1, 2)) / 30000.)
    encoded = np.round(basis / scales[:, None, None]).astype('<i2')
    data = dict(format=1, shape=count, expression=len(expressions),
                p=encode(np.round(V * 100).astype('<i2')), B=encode(encoded),
                units=scales.tolist(), edges=edges, indices=ids.tolist())
    # A two-pass build can start without the synthetic training images.
    if features is not None:
        from face_support import compile_depth
        data['depth'] = compile_depth(source, features)
    out.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, separators=(',', ':')).encode()
    for name, content in [('gnm.bin', raw), ('glr.bin', weights.read_bytes())]:
        with (out / name).open('wb') as f:
            with gzip.GzipFile(filename='', mode='wb', fileobj=f, mtime=0, compresslevel=9) as z:
                z.write(content)
    print(len(ids), 'observations', count, 'identity modes', len(expressions), 'expression modes', len(edges), 'edges')

if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        raise SystemExit('python engine/open/gnm.py <source models folder> <output assets folder> [synthetic features folder]')
    pack(*map(Path, sys.argv[1:]))
