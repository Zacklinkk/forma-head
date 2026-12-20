import {solveBoxedSPD} from "./mesh-guard.js"
import {safeShape} from "../limits.js"
import {headPose} from "../photo/model.js"
import {suggestProfile} from "../photo/profile.js"
import {bound} from "../photo/learned.js"
import {clamp, rad} from "../rig.js"

const {abs, max, min, exp, cos, sin, round, floor, ceil} = Math

const skinBasisMap = new WeakMap()
export function stageVertexEvaluator(stage, brushes = []) {
  const skin = stage?.meshes?.skin?.userData?.rig
  if (!skin || !stage?.field) return null
  return (cfg) => {
    const saved = skin.shape.slice()
    const t = safeShape(cfg)
    stage.supportKey = null
    stage.field.solve(t)
    skin.bind(stage.field, t, brushes)
    const out = Float64Array.from(skin.shape)
    skin.shape.set(saved)
    stage.supportKey = null
    return out
  }
}
export function getAnteriorSkinBasis(getVertices, baseline, model, warpNodes, warpRadius, cacheKey = model) {
  if (cacheKey && skinBasisMap.has(cacheKey)) return skinBasisMap.get(cacheKey)
  const P0 = getVertices(baseline)
  const nVerts = P0.length / 3
  // Bucket (x, y) at 2.0mm resolution and pick front-most outer skin vertex in each cell
  const buckets = new Map()
  for (let i = 0; i < nVerts; i++) {
    const x = P0[3 * i], y = P0[3 * i + 1], z = P0[3 * i + 2]
    if (abs(x) > 60 || y < -108 || y > 72 || z < -22) continue
    const bx = round(x / 2.0), by = round(y / 2.0)
    const key = bx * 1000 + by
    const prev = buckets.get(key)
    if (prev === undefined || z > P0[3 * prev + 2]) buckets.set(key, i)
  }
  const indices = Uint32Array.from([...buckets.values()].sort((a, b) => a - b))
  const M = indices.length

  // Locate pronasale (nose tip) and radix on anterior skin for initial translation seeding only
  let tipSubIdx = 0, maxZ = -1e9
  let radixSubIdx = 0, bestRadD = 1e9
  const rx0 = model.P[3 * 168], ry0 = model.P[3 * 168 + 1], rz0 = model.P[3 * 168 + 2]
  for (let j = 0; j < M; j++) {
    const idx = 3 * indices[j]
    const x = P0[idx], y = P0[idx + 1], z = P0[idx + 2]
    if (abs(x) < 3.5 && y > -36 && y < -18 && z > maxZ) { maxZ = z; tipSubIdx = j }
    const dr = (x - rx0) ** 2 + (y - ry0) ** 2 + (z - rz0) ** 2
    if (dr < bestRadD) { bestRadD = dr; radixSubIdx = j }
  }

  // Strictly PURE Z-depth & lateral plane-turn controls (Ez > 0.85; ZERO Y-length controls!)
  const depthKeys = [
    "bridge", "tip", "browBone",
    "maxilla", "lipDepth", "upperDepth", "lowerDepth", "lipSupport", "oralSupport",
    "chinOut", "mentalPad"
  ]

  const h = 0.08
  const cols = {}
  for (const k of depthKeys) {
    const Pk = getVertices({...baseline, [k]: (baseline[k] || 0) + h})
    const dP = new Float64Array(3 * M)
    for (let j = 0; j < M; j++) {
      const idx = 3 * indices[j]
      // Pure orthogonal Z-subspace projection on anterior relief (plus lateral X on cheek turns)
      const isTurn = /Turn|malarSweep/.test(k)
      dP[3 * j]     = isTurn ? (Pk[idx] - P0[idx]) / h : 0
      dP[3 * j + 1] = 0
      dP[3 * j + 2] = (Pk[idx + 2] - P0[idx + 2]) / h
    }
    cols[k] = dP
  }

  const activeWarpIds = []
  const warpWeights = []
  if (warpNodes && warpRadius) {
    for (let w = 0; w < warpNodes.length; w++) {
      const [nx, ny, nz] = warpNodes[w], r = warpRadius[w]
      if (abs(nx) > 19 || ny < -106 || ny > 66 || nz < -10) continue
      const inv2s = -0.5 / (r * r)
      const gw = new Float64Array(M)
      let maxW = 0
      for (let j = 0; j < M; j++) {
        const idx = 3 * indices[j]
        const dx = P0[idx] - nx, dy = P0[idx + 1] - ny, dz = P0[idx + 2] - nz
        const e = (dx * dx + dy * dy + dz * dz) * inv2s
        const val = e > -10 ? exp(e) : 0
        gw[j] = val
        if (val > maxW) maxW = val
      }
      if (maxW > 0.18) {
        activeWarpIds.push(w)
        warpWeights.push(gw)
      }
    }
  }

  const built = {indices, M, tipSubIdx, radixSubIdx, depthKeys, cols, activeWarpIds, warpWeights}
  if (cacheKey) skinBasisMap.set(cacheKey, built)
  return built
}

// Extract clean dense 1D anterior occluding silhouette scanlines {(x, y, w)} without biased lip-index guessing
export function extractProfileSilhouette(img, model = null, lockedMagHint = null) {
  const {w, h, rgba, parts} = img
  if (!rgba) return null

  let workParts = parts
  const bgMask = new Uint8Array(w * h)
  const fg = new Uint8Array(w * h)

  if (parts?.classes) {
    const mw = parts.w, mh = parts.h, cls = parts.classes
    for (let y = 0; y < h; y++) {
      const my = min(mh - 1, floor(y * mh / h))
      for (let x = 0; x < w; x++) {
        const mx = min(mw - 1, floor(x * mw / w))
        const c = cls[my * mw + mx]
        if (c === 2 || c === 3) fg[y * w + x] = 1
        else if (c === 0) bgMask[y * w + x] = 1
      }
    }
  } else {
    const corners = [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]
    let br = 0, bgc = 0, bb = 0
    for (const [cx, cy] of corners) {
      const i = 4 * (cy * w + cx)
      br += rgba[i]; bgc += rgba[i + 1]; bb += rgba[i + 2]
    }
    br /= 4; bgc /= 4; bb /= 4
    const classes = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const diff = max(abs(rgba[4 * i] - br), abs(rgba[4 * i + 1] - bgc), abs(rgba[4 * i + 2] - bb))
      if (diff > 4) { fg[i] = 1; classes[i] = 3 }
      else bgMask[i] = 1
    }
    workParts = {w, h, classes}
  }

  const labels = new Int32Array(w * h), queue = new Int32Array(w * h)
  let bestId = 0, bestCount = 0, curId = 0
  for (let i = 0; i < w * h; i++) {
    if (!fg[i] || labels[i]) continue
    curId++; labels[i] = curId; queue[0] = i
    let head = 0, tail = 1
    while (head < tail) {
      const u = queue[head++], ux = u % w
      if (ux > 0 && fg[u - 1] && !labels[u - 1]) { labels[u - 1] = curId; queue[tail++] = u - 1 }
      if (ux + 1 < w && fg[u + 1] && !labels[u + 1]) { labels[u + 1] = curId; queue[tail++] = u + 1 }
      if (u >= w && fg[u - w] && !labels[u - w]) { labels[u - w] = curId; queue[tail++] = u - w }
      if (u + w < w * h && fg[u + w] && !labels[u + w]) { labels[u + w] = curId; queue[tail++] = u + w }
    }
    if (tail > bestCount) { bestCount = tail; bestId = curId }
  }
  if (bestCount < max(450, w * h * 0.01)) return null

  const leftEdge = new Int32Array(h).fill(w), rightEdge = new Int32Array(h).fill(-1)
  let top = h, bottom = -1
  for (let i = 0; i < w * h; i++) {
    if (labels[i] !== bestId) continue
    const x = i % w, y = (i / w) | 0
    if (x < leftEdge[y]) leftEdge[y] = x
    if (x > rightEdge[y]) rightEdge[y] = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }

  // Locate nose tip & facing direction reliably (nose tip is the sharpest unambiguous geometric prominence!)
  let dir = 1, tipX = 0, tipY = 0, radixY = null, initYaw = 75, initPitch = 0
  const sp = suggestProfile({w, h, rgba, parts: workParts})
  if (sp && !sp.ambiguous && sp.points?.length >= 2) {
    dir = sp.points[1][0] > sp.points[8][0] ? 1 : -1
    tipX = sp.points[1][0]; tipY = sp.points[1][1]
    radixY = sp.points[0][1]
    if (img.points && img.mat && model) {
      const p = headPose(model, img)
      initYaw = dir * max(abs(p.yaw) * 1.15, 56)
      initPitch = clamp(p.pitch, -22, 22)
    } else {
      initYaw = dir * (parts?.classes ? 65 : 90)
    }
  } else if (img.points?.length >= 468 && img.mat && model) {
    const p = headPose(model, img)
    if (abs(p.yaw) < 35) return null
    dir = p.yaw > 0 ? 1 : -1
    initYaw = clamp(p.yaw * 1.15, -86, 86)
    initPitch = clamp(p.pitch, -22, 22)
    tipX = img.points[4][0]; tipY = img.points[4][1]
    radixY = img.points[168][1]
  } else {
    return null
  }

  // Physical scale unit in pixels/mm (from shared-intrinsics frontal lock if available, else radix->tip distance / 33mm)
  const mmPx = lockedMagHint || max(0.8, (tipY - (radixY ?? (tipY - 50))) / 33.0)

  // Safe anatomical vertical band around nose tip in physical millimeters:
  // Above tip: up to +44 mm (radix + glabella/brow ridge, safely below hairline & AST upper cut!)
  // Below tip: down to -58 mm (subnasale + upper/lower lips + mentolabial sulcus + anterior chin pogonion, safely above AST lower cut at -50..-80mm!)
  const upMM = parts?.classes ? 42.0 : 45.0
  const dnMM = parts?.classes ? 60.0 : 54.0
  const yStart = max(top + 10, round(tipY - upMM * mmPx))
  const yEnd   = min(bottom - 14, round(tipY + dnMM * mmPx))
  if (yEnd - yStart < 28) return null

  const numSamples = 46
  const stepY = (yEnd - yStart) / (numSamples - 1)
  const samples = []

  for (let s = 0; s < numSamples; s++) {
    const y = round(yStart + s * stepY)
    const rawEdge = dir > 0 ? rightEdge[y] : leftEdge[y]
    if (rawEdge < 3 || rawEdge >= w - 3) continue
    let cleanBg = true
    for (const d of [3, 6]) {
      const ox = rawEdge + dir * d
      if (ox < 0 || ox >= w || !bgMask[y * w + ox]) { cleanBg = false; break }
    }
    if (!cleanBg) continue

    let bestGrad = -1, subX = rawEdge
    for (let dx = -3.0; dx <= 3.0; dx += 0.25) {
      const x = rawEdge + dx
      const x0 = clamp(round(x - dir * 1.0), 0, w - 1)
      const x1 = clamp(round(x + dir * 1.0), 0, w - 1)
      let g = 0
      for (const dy of [-1, 0, 1]) {
        const yy = clamp(y + dy, 0, h - 1)
        const i0 = 4 * (yy * w + x0), i1 = 4 * (yy * w + x1)
        g += abs(rgba[i0] - rgba[i1]) + abs(rgba[i0 + 1] - rgba[i1 + 1]) + abs(rgba[i0 + 2] - rgba[i1 + 2])
      }
      const score = g / (1 + 0.15 * dx * dx)
      if (score > bestGrad) { bestGrad = score; subX = x }
    }
    samples.push({x: subX, y, w: 1.0})
  }

  if (samples.length < 18) return null
  return {dir, tipX, tipY, radixY, mmPx, initYaw, initPitch, samples, w, h}
}

function projectEnvelope(Psub, M, tipSubIdx, cam, mag, cx0, cy0, D, samples, dir, hy, beta) {
  const [tx, ty, dScale, roll, yaw, pitch] = cam
  const effMag = mag * exp(dScale)
  const c = cos(yaw), s = sin(yaw), u = cos(pitch), v = sin(pitch)
  const a = cos(roll), b = sin(roll)
  const r0 = a*c + b*v*s, r1 = b*u,  r2 = a*s - b*v*c
  const r3 = b*c - a*v*s, r4 = -a*u, r5 = b*s + a*v*c
  const r6 = -s*u,        r7 = v,    r8 = c*u
  const focal = (D - 63.7) * effMag
  const cx = cx0 + mag * tx, cy = cy0 + mag * ty

  const px = new Float64Array(M), py = new Float64Array(M)
  let minY = 1e9, maxY = -1e9
  for (let j = 0; j < M; j++) {
    const x = Psub[3 * j], y = Psub[3 * j + 1] + 12, z = Psub[3 * j + 2] + 48
    const f = focal / max(64, D - (r6 * x + r7 * y + r8 * z))
    const uX = cx + f * (r0 * x + r1 * y + r2 * z)
    const uY = cy + f * (r3 * x + r4 * y + r5 * z)
    px[j] = uX; py[j] = uY
    if (uY < minY) minY = uY
    if (uY > maxY) maxY = uY
  }

  // Locate smooth nose-tip vertical coordinate on projected mesh envelope (for unambiguous vertical ty anchor!)
  const tipPredY = py[tipSubIdx]

  const inv2hy = -0.5 / (hy * hy)
  const out = new Float64Array(samples.length)
  const valid = new Uint8Array(samples.length)

  for (let sIdx = 0; sIdx < samples.length; sIdx++) {
    const ys = samples[sIdx].y
    if (ys < minY + 2 || ys > maxY - 2) continue
    let maxScore = -1e9
    for (let j = 0; j < M; j++) {
      const dy = py[j] - ys
      if (abs(dy) > hy * 3.5) continue
      const score = dy * dy * inv2hy + beta * dir * px[j]
      if (score > maxScore) maxScore = score
    }
    if (maxScore < -1e8) continue
    let sumW = 0, sumWX = 0
    for (let j = 0; j < M; j++) {
      const dy = py[j] - ys
      if (abs(dy) > hy * 3.5) continue
      const e = dy * dy * inv2hy + beta * dir * px[j] - maxScore
      if (e < -12) continue
      const w = exp(e)
      sumW += w; sumWX += w * px[j]
    }
    if (sumW > 1e-6) {
      out[sIdx] = sumWX / sumW
      valid[sIdx] = 1
    }
  }
  return {out, valid, tipPredY}
}

export function refineWithLateralSilhouette(model, getVertices, baseline, currentControls, currentWarp, frontView, frontCam, profImg, cfg = {}) {
  const frontIm = frontView.image
  const crop0 = frontIm.roi && frontIm.roi[2] > 0 ? frontIm.w / frontIm.roi[2] : 1.0
  const cropP = profImg.roi && profImg.roi[2] > 0 ? profImg.w / profImg.roi[2] : 1.0
  const sameCamera=!!profImg.capture&&profImg.capture===frontIm.capture
  const D0 = frontView.distance || model.D;
  const sensorMag0 = ((frontView.mag * exp(frontCam[2])) / crop0) * (D0 / (D0 - 45.0))
  const lockedMagHint = sameCamera ? (sensorMag0 * cropP) : null

  const sil = extractProfileSilhouette(profImg, model, lockedMagHint)
  if (!sil) return null
  const lockedMag = lockedMagHint || sil.mmPx

  const warpNodes = currentWarp?.nodes || model.regression?.nodes
  const warpRadius = currentWarp?.radius || model.regression?.radius
  const basis = getAnteriorSkinBasis(getVertices, baseline, model, warpNodes, warpRadius)
  const {indices, M, tipSubIdx, depthKeys, cols, activeWarpIds, warpWeights} = basis

  const Pfull0 = getVertices({...currentControls, character: currentWarp})
  const Pbase = new Float64Array(3 * M)
  for (let j = 0; j < M; j++) {
    const idx = 3 * indices[j]
    Pbase[3 * j]     = Pfull0[idx]
    Pbase[3 * j + 1] = Pfull0[idx + 1]
    Pbase[3 * j + 2] = Pfull0[idx + 2]
  }

  const D = cfg.renderD || frontView.distance || model.D
  const cx0 = profImg.w * 0.5, cy0 = profImg.h * 0.5
  const initYawRad = (cfg.knownYawDeg !== undefined ? cfg.knownYawDeg : sil.initYaw) * rad
  const initPitchRad = (cfg.knownPitchDeg !== undefined ? cfg.knownPitchDeg : sil.initPitch) * rad

  let cam = [0, 0, 0, 0, initYawRad, initPitchRad]
  {
    const c = cos(cam[4]), s = sin(cam[4]), u = cos(cam[5]), v = sin(cam[5])
    const x = Pbase[3 * tipSubIdx], y = Pbase[3 * tipSubIdx + 1] + 12, z = Pbase[3 * tipSubIdx + 2] + 48
    const f = ((D - 63.7) * lockedMag) / max(64, D - (-s*u*x + v*y + c*u*z))
    const predTipX = cx0 + f * (c * x + s * z)
    const predTipY = cy0 + f * (-u * y + v * c * z - v * s * x)
    cam[0] = (sil.tipX - predTipX) / lockedMag
    cam[1] = (sil.tipY - predTipY) / lockedMag
  }

  const K = depthKeys.length
  const W = cfg.enableWarpZ !== false ? activeWarpIds.length : 0
  const N = 6 + K + W
  let state = new Float64Array(N)
  for (let i = 0; i < 6; i++) state[i] = cam[i]

  const camPriorMean = Float64Array.from(cam)
  const scaleSigma = cfg.scaleLock === false ? 0.18 : (sameCamera ? (cfg.scaleSigma ?? 0.035) : 0.07)
  const yawSigma = cfg.knownYawDeg !== undefined ? (1.5 * rad) : (14.0 * rad)
  // Notice: nose-tip vertical coordinate + curve matching tightly constrains ty (within +/- 4mm) and pitch!
  const camPriorSD = [35.0, 5.5, scaleSigma, 6.0 * rad, yawSigma, 6.5 * rad]
  const ctrlSD = cfg.ctrlSD ?? 0.16
  const warpZSD = cfg.warpZSD ?? 0.42

  function buildP(x) {
    const P = Float64Array.from(Pbase)
    for (let k = 0; k < K; k++) {
      const dk = x[6 + k]
      if (abs(dk) < 1e-7) continue
      const col = cols[depthKeys[k]]
      for (let i = 0; i < P.length; i++) P[i] += dk * col[i]
    }
    for (let w = 0; w < W; w++) {
      const dz = x[6 + K + w]
      if (abs(dz) < 1e-7) continue
      const gw = warpWeights[w]
      for (let j = 0; j < M; j++) P[3 * j + 2] += dz * gw[j]
    }
    return P
  }

  const S = sil.samples.length
  const R_LEN = S + 1 // S pure horizontal tangent scanlines + 1 gentle nose-tip vertical anchor!
  const hy = max(1.3, 0.85 * lockedMag)
  const beta = 2.4 / max(0.8, lockedMag * 0.4)
  const invMag2 = 1.0 / (lockedMag * lockedMag)

  function evalResidual(x, camOnly) {
    const P = camOnly ? Pbase : buildP(x)
    const localCam = x.subarray(0, 6)
    const {out, valid, tipPredY} = projectEnvelope(P, M, tipSubIdx, localCam, lockedMag, cx0, cy0, D, sil.samples, sil.dir, hy, beta)
    const r = new Float64Array(R_LEN)
    const mask = new Uint8Array(R_LEN)
    for (let s = 0; s < S; s++) {
      if (valid[s]) { r[s] = out[s] - sil.samples[s].x; mask[s] = 1 }
    }
    r[S] = tipPredY - sil.tipY
    mask[S] = 1
    return {r, mask, out, valid}
  }

  const huberCapPx = max(2.8, 2.8 * lockedMag)

  function evalLoss(x, camOnly) {
    const {r, mask} = evalResidual(x, camOnly)
    let cost = 0
    for (let s = 0; s < S; s++) {
      if (!mask[s]) continue
      const a = abs(r[s])
      cost += invMag2 * (a > huberCapPx ? (2 * huberCapPx * a - huberCapPx * huberCapPx) : (a * a))
    }
    cost += (2.5 * invMag2) * (r[S] * r[S]) // nose-tip vertical anchor
    const n = camOnly ? 6 : N
    for (let i = 0; i < 6; i++) cost += ((x[i] - camPriorMean[i]) / camPriorSD[i]) ** 2
    for (let k = 0; k < K && 6 + k < n; k++) cost += (x[6 + k] / ctrlSD) ** 2
    for (let w = 0; w < W && 6 + K + w < n; w++) cost += (x[6 + K + w] / warpZSD) ** 2
    return cost
  }

  function optimizeStage(camOnly, iters) {
    const n = camOnly ? 6 : N
    let lambda = 0.04
    for (let it = 0; it < iters; it++) {
      const {r, mask} = evalResidual(state, camOnly)
      const oldLoss = evalLoss(state, camOnly)
      const J = []
      for (let j = 0; j < n; j++) {
        const step = j < 2 ? 0.02 : j < 6 ? 0.0005 : j < 6 + K ? 0.004 : 0.02
        const orig = state[j]; state[j] = orig + step
        const {r: r1} = evalResidual(state, camOnly)
        state[j] = orig
        const col = new Float64Array(R_LEN)
        for (let i = 0; i < R_LEN; i++) col[i] = mask[i] ? (r1[i] - r[i]) / step : 0
        J.push(col)
      }
      const H = new Float64Array(n * n), rhs = new Float64Array(n)
      for (let i = 0; i < R_LEN; i++) {
        if (!mask[i]) continue
        const w = (i === S ? 2.5 * invMag2 : invMag2) * min(1, huberCapPx / max(1e-3, abs(r[i])))
        for (let a = 0; a < n; a++) {
          const ja = J[a][i]
          if (ja === 0) continue
          const jaw = ja * w
          rhs[a] -= jaw * r[i]
          for (let b = 0; b <= a; b++) H[n * a + b] += jaw * J[b][i]
        }
      }
      for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) H[n * b + a] = H[n * a + b]
      for (let i = 0; i < 6; i++) {
        const pen = 1 / (camPriorSD[i] ** 2)
        H[n * i + i] += pen; rhs[i] -= pen * (state[i] - camPriorMean[i])
      }
      for (let k = 0; k < K && 6 + k < n; k++) {
        const idx = 6 + k, pen = 1 / (ctrlSD * ctrlSD)
        H[n * idx + idx] += pen; rhs[idx] -= pen * state[idx]
      }
      for (let w = 0; w < W && 6 + K + w < n; w++) {
        const idx = 6 + K + w, pen = 1 / (warpZSD * warpZSD)
        H[n * idx + idx] += pen; rhs[idx] -= pen * state[idx]
      }
      const A = H.slice()
      for (let j = 0; j < n; j++) A[n * j + j] *= (1 + lambda)
      const bounds = Array.from({length: n}, (_, j) => {
        if (j < 6) return {a: state[j] - 40, b: state[j] + 40}
        if (j < 6 + K) {
          const baseVal = currentControls[depthKeys[j - 6]] || 0
          return {a: -0.96 - baseVal, b: 0.96 - baseVal}
        }
        return {a: -4.2, b: 4.2}
      })
      const dx = solveBoxedSPD(A, rhs, state, bounds, n, 40)

      let improved = false
      for (const alpha of [1.0, 0.5, 0.25, 0.1]) {
        const cand = Float64Array.from(state)
        for (let j = 0; j < n; j++) cand[j] += alpha * dx[j]
        for (let k = 0; k < K && 6 + k < n; k++) {
          const key = depthKeys[k], baseVal = currentControls[key] || 0
          cand[6 + k] = clamp(baseVal + cand[6 + k], -0.96, 0.96) - baseVal
        }
        for (let w = 0; w < W && 6 + K + w < n; w++) cand[6 + K + w] = clamp(cand[6 + K + w], -4.2, 4.2)
        const candLoss = evalLoss(cand, camOnly)
        if (candLoss < oldLoss - 1e-5) {
          state = cand; lambda = max(0.004, lambda * 0.6); improved = true
          if (oldLoss - candLoss < 1e-4 * max(1, oldLoss)) return
          break
        }
      }
      if (!improved) { lambda *= 3.5; if (lambda > 50) break }
    }
  }

  // Stage 1: Pure 1D curve rigid pose alignment (tx, ty, roll, yaw, pitch, locked scale)
  optimizeStage(true, 14)
  // Stage 2: Lock pose around aligned curve & solve orthogonal Z-depth subspace!
  for (let i = 0; i < 6; i++) camPriorMean[i] = state[i]
  camPriorSD[0] = 6.0
  camPriorSD[1] = 1.8
  camPriorSD[2] = min(camPriorSD[2], 0.012)
  camPriorSD[3] = 1.5 * rad
  camPriorSD[4] = min(camPriorSD[4], 2.5 * rad)
  camPriorSD[5] = 1.5 * rad
  optimizeStage(false, 16)

  const beforeFit = evalResidual(Float64Array.from(state, (v, i) => i < 6 ? camPriorMean[i] : 0), true)
  const afterFit = evalResidual(state, false)
  let errBefore = 0, errAfter = 0, cnt = 0
  for (let sIdx = 0; sIdx < S; sIdx++) {
    if (afterFit.valid[sIdx]) {
      errBefore += abs(beforeFit.r[sIdx]) / lockedMag
      errAfter += abs(afterFit.r[sIdx]) / lockedMag
      cnt++
    }
  }
  const beforeMM = cnt ? errBefore / cnt : 0
  const afterMM  = cnt ? errAfter / cnt : 0
  const relDrop = beforeMM > 1e-4 ? clamp((beforeMM - afterMM) / beforeMM, 0, 1) : 0
  const snrGain = (cfg.snrGain ?? 0.62) * clamp((beforeMM - 1.15) / 1.10, 0.08, 1.0) * clamp(relDrop * 2.5, 0, 1)

  const newControls = {...currentControls}
  for (let k = 0; k < K; k++) {
    const key = depthKeys[k]
    newControls[key] = +clamp((currentControls[key] || 0) + snrGain * state[6 + k], -0.96, 0.96).toFixed(4)
  }

  let newWarp = currentWarp
  if (W > 0 && currentWarp && snrGain > 0.01) {
    const coeff = currentWarp.coeff.map(c => [...c])
    const nodePos = currentWarp.nodes
    const deltaZ = new Float64Array(nodePos.length)
    for (let w = 0; w < W; w++) deltaZ[activeWarpIds[w]] = snrGain * state[6 + K + w]
    for (let i = 0; i < nodePos.length; i++) {
      if (nodePos[i][0] > 0 && i + 1 < nodePos.length && abs(nodePos[i + 1][0] + nodePos[i][0]) < 1e-3) {
        const avg = 0.5 * (deltaZ[i] + deltaZ[i + 1])
        coeff[i][2] += avg; coeff[i + 1][2] += avg
      } else if (nodePos[i][0] === 0) {
        coeff[i][2] += deltaZ[i]
      }
    }
    newWarp = bound({nodes: currentWarp.nodes, radius: currentWarp.radius, coeff}, [])
  }

  return {
    controls: newControls,
    warp: newWarp,
    sil,
    cam: [...state.subarray(0, 6)],
    lockedMag,
    profileBeforeMM: cnt ? +(errBefore / cnt).toFixed(3) : null,
    profileAfterMM: cnt ? +(errAfter / cnt).toFixed(3) : null,
    envelopeBefore: [...beforeFit.out],
    envelopeAfter: [...afterFit.out],
    validMask: [...afterFit.valid]
  }
}
