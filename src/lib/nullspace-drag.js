import {Vector3} from 'three'
import {solveBoxedSPD} from './mesh-guard.js'
import {safeShape} from '../limits.js'
import {pointerWindow} from '../tuning.js'
import {clamp} from '../rig.js'

const poolKeys = [
  'nasal', 'alar', 'bridge', 'tip', 'noseLength', 'rotation', 'tipWidth', 'wingZ', 'columella',
  'maxilla', 'mandible', 'chin', 'chinOut', 'chinWidth', 'jawArc', 'jawDrop', 'width',
  'cheekFill', 'malar', 'malarTurn', 'cheekTurn', 'jawTurn', 'malarSweep', 'ramusDepth',
  'lipDepth', 'lipSupport', 'mentalPad', 'oralSupport'
]

const basisCache = new WeakMap()

function getNullspaceBasis(s, baseValues, brushes, character) {
  const skin = s.meshes.skin.userData.rig
  let entry = basisCache.get(skin)
  const sig = JSON.stringify([baseValues,brushes,character])
  if (entry && entry.sig === sig) return entry

  const savedShape = skin.shape.slice()
  const evalShape = (vals) => {
    const cfg = safeShape(character?{...vals,character}:vals)
    s.supportKey = null
    s.field.solve(cfg)
    skin.bind(s.field, cfg, brushes)
    return Float32Array.from(skin.shape)
  }

  try {
    const P0 = evalShape(baseValues)
    const nV = P0.length / 3
    const buckets = new Map()
    for (let i = 0; i < nV; i++) {
      const x = P0[3 * i], y = P0[3 * i + 1], z = P0[3 * i + 2]
      if (Math.abs(x) > 68 || y < -112 || y > 72 || z < -25) continue
      const key = Math.round(x / 6.5) * 1000 + Math.round(y / 6.5)
      const prev = buckets.get(key)
      if (prev === undefined || z > P0[3 * prev + 2]) buckets.set(key, i)
    }
    const frontIds = Uint32Array.from(buckets.values())
    const K = poolKeys.length, M = frontIds.length
    const h = 0.05, D = 880
    const dP = new Array(K)
    // Pre-accumulate frontal Jacobian Gram matrix GtG = J_front^T * J_front in pixel-equivalent units
    const GtG = new Float64Array(K * K)
    const jfx = new Float64Array(K), jfy = new Float64Array(K)

    for (let c = 0; c < K; c++) {
      const k = poolKeys[c]
      const Pk = evalShape({...baseValues, [k]: (baseValues[k] || 0) + h})
      const diff = new Float32Array(P0.length)
      for (let i = 0; i < P0.length; i++) diff[i] = (Pk[i] - P0[i]) / h
      dP[c] = diff
    }

    for (let m = 0; m < M; m++) {
      const idx = 3 * frontIds[m]
      const x0 = P0[idx], y0 = P0[idx + 1] + 12, z0 = P0[idx + 2] + 48
      const denom = Math.max(64, D - z0)
      const f0 = 2.25 * (D - 63.7) / denom
      const dfdz = f0 / denom
      for (let c = 0; c < K; c++) {
        const col = dP[c]
        jfx[c] = f0 * col[idx] + x0 * dfdz * col[idx + 2]
        jfy[c] = -f0 * col[idx + 1] - y0 * dfdz * col[idx + 2]
      }
      const w = 1.0 / M
      for (let a = 0; a < K; a++) {
        for (let b = 0; b <= a; b++) {
          GtG[a * K + b] += w * (jfx[a] * jfx[b] + jfy[a] * jfy[b])
        }
      }
    }
    for (let a = 0; a < K; a++) for (let b = 0; b < a; b++) GtG[b * K + a] = GtG[a * K + b]

    entry = {sig, P0, dP, GtG, frontCount: M}
    basisCache.set(skin, entry)
    return entry
  } finally {
    skin.shape.set(savedShape)
    s.supportKey = null
  }
}

export function nullspaceDrag(s, h, state, ui, app, labels, val) {
  const skin = s.meshes?.skin?.userData?.rig
  if (!skin || !s.field || h.id === undefined) return null
  const vid3 = h.id // already 3 * vertexIndex in interaction.js!
  const basis = getNullspaceBasis(s, state.values, state.brushes || [], state.character)
  const {dP, GtG} = basis
  const K = poolKeys.length

  const startPos = new Vector3().fromArray(skin.pos, vid3)
  const toScreen = p => p.applyMatrix4(s.group.matrixWorld).project(s.camera)
  const pre = toScreen(startPos.clone())

  const jx = new Float64Array(K), jy = new Float64Array(K)
  let energy = 0
  for (let c = 0; c < K; c++) {
    const col = dP[c]
    const delta = new Vector3(col[vid3], col[vid3 + 1], col[vid3 + 2])
    const pr = toScreen(startPos.clone().add(delta))
    jx[c] = (pr.x - pre.x) * s.width * 0.5
    jy[c] = (pre.y - pr.y) * s.height * 0.5
    energy += jx[c] * jx[c] + jy[c] * jy[c]
  }
  if (energy < 2.0) return null

  const muFront = 14000.0, regLambda = 0.22, wSide = 36.0
  const H = new Float64Array(K * K)
  for (let a = 0; a < K; a++) {
    for (let b = 0; b <= a; b++) {
      const v = muFront * GtG[a * K + b] + wSide * (jx[a] * jx[b] + jy[a] * jy[b]) + (a === b ? regLambda : 0)
      H[a * K + b] = H[b * K + a] = v
    }
  }

  const initial = Float64Array.from(poolKeys, k => state.values[k] || 0)
  const bounds = poolKeys.map((k, idx) => {
    const [lo, hi] = pointerWindow(k, initial[idx], ui)
    return {a: lo, b: hi}
  })

  return (dx, dy) => {
    const rhs = new Float64Array(K)
    for (let c = 0; c < K; c++) rhs[c] = wSide * (jx[c] * dx + jy[c] * dy)
    const d = solveBoxedSPD(H, rhs, initial, bounds, K, 40)
    let topKey = h.profile || h.key, topDelta = 0
    for (let c = 0; c < K; c++) {
      const k = poolKeys[c]
      const next = +clamp(initial[c] + d[c], bounds[c].a, bounds[c].b).toFixed(3)
      if (Math.abs(next - initial[c]) > Math.abs(topDelta)) {
        topDelta = next - initial[c]
        topKey = k
      }
      if (Math.abs(next - (app.get().values[k] || 0)) > 0.0005) {
        app.param(k, next, false)
      }
    }
    app.dirty()
    const shown = app.get().values[topKey] || 0
    app.pin('保持正面 · ' + (labels[topKey] || topKey) + ' ' + val(topKey, shown))
  }
}
