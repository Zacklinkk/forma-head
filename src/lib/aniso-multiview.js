import {estimate} from "../photo/estimate.js"
import {getRegion, prepare, project, report, oval} from "../photo/model.js"
import {variables, evaluate, inspect, solveSPD} from "../photo/solver.js"
import {balance, refineFrontalJawObs} from "../photo/lower-envelope.js"
import {solveBoxedSPD} from "./mesh-guard.js"
import {applyGNMLandmarkWeights} from "../photo/gnm-perception.js"
import {compensate} from "../photo/response.js"
import {useSides} from "../photo/turn.js"
import {projectedVolume} from "./registration.js"
import {bound, conditioned} from "../photo/learned.js"
import {alignVolume} from "../photo/field.js"
import {at} from "../photo/head-scan.js"
import {clamp, smooth, rad} from "../rig.js"

const {abs, max, min, hypot, cos, log, sqrt} = Math

const JAW_WIDTH_KEYS = new Set([
  "lowerFace", "chinWidth", "jawArc", "mandible", "jowl", "buccalPad", "chinRound", "jawRound", "width"
])

// 1. Exact 3D Jacobian directional energy (Ex, Ey, Ez) from model.columns
const energyCache = new WeakMap()
export function columnEnergy(model) {
  let map = energyCache.get(model)
  if (map) return map
  map = {}
  for (const [name, col] of Object.entries(model.columns)) {
    let ex = 0, ey = 0, ez = 0
    for (let i = 0; i < col.length; i += 3) {
      ex += col[i] * col[i]
      ey += col[i + 1] * col[i + 1]
      ez += col[i + 2] * col[i + 2]
    }
    const tot = ex + ey + ez + 1e-12
    map[name] = {ex: ex / tot, ey: ey / tot, ez: ez / tot, norm: sqrt(tot)}
  }
  energyCache.set(model, map)
  return map
}

// 2. Module A: Anisotropic Visibility-Subspace Precision Fusion (with yaw-shading reliability gate)
export function anisotropicProposal(model, images, external = null, cfg = {}) {
  const m = model.regression
  if (!m || !images?.length) return null
  const entries = images.map((image, i) => {
    const yaw = image.pose?.yaw || 0, ayaw = abs(yaw)
    if (image.profile || image.synthetic || image.excluded?.strokes?.length || ayaw > 48) return null
    const r = external?.[i] || estimate(m, image)
    if (!r) return null
    return {result: r, i, yaw, ayaw}
  }).filter(Boolean)
  if (!entries.length || entries[0].i !== 0) return null
  if (entries.length === 1) return entries[0].result

  const E = columnEnergy(model)
  const base = entries[0].result
  const {keys, lo, hi} = m
  const {nodes, radius} = base.warp

  const zSideGain = cfg.zSideGain ?? 0.48
  const xySideGain = cfg.xySideGain ?? 0.03
  const warpZGain = cfg.warpZGain ?? 0.45
  const warpXYGain = cfg.warpXYGain ?? 0.03

  const viewQual = entries.map(({result: p, ayaw, i}) => {
    if (i === 0) return 1.0
    let rms = 0
    for (let j = 0; j < keys.length; j++) {
      const k = keys[j]
      rms += ((p.values[k] - base.values[k]) / (hi[j] - lo[j])) ** 2
    }
    rms = sqrt(rms / keys.length)
    const angleGate = (0.30 + 0.70 * smooth(5, 18, ayaw)) * (1.0 - 0.88 * smooth(25, 38, ayaw))
    const good = (1.0 - 0.90 * smooth(0.10, 0.23, rms)) * (1.0 - 0.70 * smooth(0.022, 0.11, p.overflow || 0))
    return angleGate * good
  })

  const values = {}
  for (const k of keys) {
    const plain = k.replace(/Bias$/, "")
    const e = E[plain] || {ex: 0.33, ey: 0.33, ez: 0.34}
    let num = 0, den = 0
    for (let idx = 0; idx < entries.length; idx++) {
      const {result: p, ayaw, i} = entries[idx]
      let w
      if (i === 0) {
        w = 1.0
      } else {
        const c = cos(ayaw * rad)
        w = viewQual[idx] * (e.ex * xySideGain * (c ** 4) + e.ey * (xySideGain * 1.5) * (c ** 2) + e.ez * zSideGain)
      }
      num += w * (p.values[k] || 0)
      den += w
    }
    values[k] = den > 0 ? num / den : (base.values[k] || 0)
  }

  const coeff = nodes.map((node, j) => {
    return [0, 1, 2].map(axis => {
      let num = 0, den = 0
      for (let idx = 0; idx < entries.length; idx++) {
        const {result: p, ayaw, i} = entries[idx]
        let w
        if (i === 0) {
          w = 1.0
        } else {
          const c = cos(ayaw * rad)
          if (axis === 2) w = viewQual[idx] * warpZGain * (abs(node[0]) > 28 ? 1.15 : 1.0)
          else if (axis === 0) w = viewQual[idx] * (abs(node[0]) > 38 ? 0.20 : warpXYGain * (c ** 3))
          else w = viewQual[idx] * warpXYGain * (c ** 2)
        }
        num += w * (p.warp.coeff[j]?.[axis] || 0)
        den += w
      }
      return den > 0 ? num / den : (base.warp.coeff[j]?.[axis] || 0)
    })
  })

  const overflow = entries.reduce((s, e, idx) => s + viewQual[idx] * (e.result.overflow || 0), 0) /
                   entries.reduce((s, _, idx) => s + viewQual[idx], 0)
  return {values, warp: bound({nodes, radius, coeff}), overflow, weights: viewQual}
}

const midlineChain = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 164, 0, 11, 12, 13, 14, 15, 16, 17, 18, 200, 199, 175, 152]

function buildContourNormals(view) {
  const normals = new Map()
  const addChain = (chain, boost) => {
    for (let idx = 0; idx < chain.length; idx++) {
      const id = chain[idx]
      const prev = chain[max(0, idx - 1)], next = chain[min(chain.length - 1, idx + 1)]
      const tx = view.obs[2 * next] - view.obs[2 * prev]
      const ty = view.obs[2 * next + 1] - view.obs[2 * prev + 1]
      const len = hypot(tx, ty)
      if (len > 1e-4) {
        normals.set(id, {nx: -ty / len, ny: tx / len, tx: tx / len, ty: ty / len, boost})
      }
    }
  }
  addChain(oval, 1.30)
  addChain(midlineChain, 1.15)
  return normals
}

function refineSilhouetteObs(view, normals) {
  const im = view.image
  const parts = im.parts || im.plane?.map
  const rgb = im.rgba || im.plane?.rgb
  if (!parts || !rgb || view.profile) return 0
  const side = Math.sign(view.yaw)
  let refinedCount = 0
  for (const id of oval) {
    const x3 = view.modelP ? view.modelP[3 * id] : 0
    if (side * x3 < 18) continue
    const info = normals.get(id)
    if (!info || view.importance[2 * id] <= 0.05) continue
    const [px, py] = im.points[id]
    let hasHairOrOcc = false, hasSkin = false, hasBg = false
    let nx = info.nx, ny = info.ny
    if (nx * (px - view.origin[0]) + ny * (py - view.origin[1]) < 0) { nx = -nx; ny = -ny }
    for (let d = -5; d <= 5; d += 1.25) {
      const c = at(im, px + nx * d, py + ny * d)
      if (c === 1 || c === 4 || c === 5 || c === 6) hasHairOrOcc = true
      if (c === 2 || c === 3) hasSkin = true
      if (c === 0) hasBg = true
    }
    if (hasHairOrOcc || !hasSkin || !hasBg) continue
    let bestGrad = 0, bestD = 0
    const pad = 1.2
    for (let d = -3.5; d <= 3.5; d += 0.5) {
      const cIn = at(im, px + nx * (d - 1.2), py + ny * (d - 1.2))
      const cOut = at(im, px + nx * (d + 1.2), py + ny * (d + 1.2))
      if (!((cIn === 2 || cIn === 3) && cOut === 0)) continue
      let g = 0, ok = true
      for (const t of [-1, 0, 1]) {
        const ax = Math.round(px + nx * (d - pad) - ny * t), ay = Math.round(py + ny * (d - pad) + nx * t)
        const bx = Math.round(px + nx * (d + pad) - ny * t), by = Math.round(py + ny * (d + pad) + nx * t)
        if (ax < 0 || ax >= im.w || ay < 0 || ay >= im.h || bx < 0 || bx >= im.w || by < 0 || by >= im.h) { ok = false; break }
        const ia = 4 * (ay * im.w + ax), ib = 4 * (by * im.w + bx)
        g += abs(rgb[ia] - rgb[ib]) + abs(rgb[ia + 1] - rgb[ib + 1]) + abs(rgb[ia + 2] - rgb[ib + 2])
      }
      if (ok) {
        const score = g / (1 + 0.1 * d * d)
        if (score > bestGrad) { bestGrad = score; bestD = d }
      }
    }
    if (bestGrad > 75) {
      const shift = clamp(bestD, -2.5, 2.5) * 0.55
      view.obs[2 * id] += (nx * shift) / view.mag
      view.obs[2 * id + 1] += (ny * shift) / view.mag
      refinedCount++
    }
  }
  return refinedCount
}

function refineOrthogonalProfile(view) {
  const im = view.image
  if (!view.profile || !im.parts || !im.rgba) return
  for (let idx = 0; idx < 7; idx++) {
    const id = 478 + idx
    view.importance[2 * id] *= 1.45
    view.importance[2 * id + 1] *= 0.85
  }
}

// 3. Combined Solver: Anisotropic Proposal + Shared-Intrinsics Scale Lock + Silhouette Normal-Tangent + Frontal Jaw Envelope
export function fitAnisotropicSet(model, images, initial = {}, opts = {}, cfg = {}) {
  const realCount = images.filter(i => !i.synthetic).length
  const hasProfile = images.some(i => i.profile && !i.synthetic)
  const E = columnEnergy(model)

  const proposal = (cfg.subspaceFusion !== false && realCount > 1)
    ? anisotropicProposal(model, images, opts.externalProposals || null, cfg)
    : (opts.proposal || null)

  const learned = conditioned(model, images, initial, {...opts, proposal})
  const start = learned ? {...learned.values} : {...initial}

  const views = images.map(im => {
    const v = prepare(model, im, !!im.profile)
    v.modelP = model.P
    return v
  })
  views.forEach((v, idx) => {
    if (cfg.gnmWeights !== false) applyGNMLandmarkWeights(model, v, {temperPower: 0.10})
    if (cfg.viewHook) cfg.viewHook(model, v)
    compensate(v, start, opts.response ?? 1)
    useSides(model, v, opts.spatial ?? 1)
    if (idx === 0 && cfg.frontalJawSkin !== false) refineFrontalJawObs(v)
    if (v.profile && cfg.profileTangent !== false) refineOrthogonalProfile(v)
  })

  const useTangent = cfg.silhouetteTangent !== false
  const useScaleLock = cfg.scaleLock !== false
  const viewNormals = views.map((v, j) => {
    if (j === 0 || v.profile || !useTangent) return null
    const norms = buildContourNormals(v)
    if (cfg.refineMaskEdge !== false) refineSilhouetteObs(v, norms)
    return norms
  })

  const hasCleanFront = !views[0]?.profile && !views[0]?.image?.synthetic && abs(views[0]?.image?.pose?.yaw ?? views[0]?.yaw ?? 0) <= 18
  const vars = variables(model, views, start, {...opts, spatial: opts.spatial ?? 1})
  if (learned) {
    for (const q of vars) {
      if (q.view !== undefined || q.group === 4) continue
      const plain = q.k.replace(/Bias$/, "")
      const e = E[plain] || {ex: 0.33, ey: 0.33, ez: 0.34}
      const isTurn = /Turn|malarSweep|jawTaper|jawSlope|ramusDepth|earHollow|templeSpan/.test(plain)
      let mult = isTurn ? 0.78 : (0.14 * (1 - e.ez) + (hasProfile ? 0.75 : 0.46) * e.ez)
      if (cfg.mobility!==undefined) mult=cfg.mobility
      if (q.k.endsWith("Bias")) mult *= 0.65
      q.sd *= clamp(mult, 0.024, 1.05)
    }
  }

  const cams = vars.filter(q => q.view !== undefined).length, N = vars.length
  let state = Float64Array.from(vars, q => q.x)

  const scaleVarIdx = new Map()
  vars.forEach((q, idx) => {
    if (q.view !== undefined && q.component === 2) scaleVarIdx.set(q.view, idx)
  })

  const sensorBaseMag = views.map(v => {
    const im = v.image
    const cropScale = im.roi && im.roi[2] > 0 ? im.w / im.roi[2] : 1.0
    return v.mag / cropScale
  })
  // Matching dimensions say nothing about focal length or subject distance.
  const sameSensor=views.map((v,j)=>j>0&&!v.image.synthetic&&
    !!v.image.capture&&v.image.capture===views[0].image.capture)


  const lengths = views.map(v => v.ids.length * 2), M = lengths.reduce((a, b) => a + b, 0)
  const impCam = new Float64Array(M)
  const impShape = new Float64Array(M)
  let ptr = 0
  views.forEach((v, j) => {
    const viewScale = j === 0 ? 1.0 : v.image.synthetic ? 0.08 : v.profile ? (v.image.suggested ? 0.75 : 1.35) : (cfg.sideObsWeight ?? 0.71)
    for (const id of v.ids) {
      const wx = v.importance[2 * id] * viewScale
      const wy = v.importance[2 * id + 1] * viewScale
      impCam[ptr] = wx; impCam[ptr + 1] = wy
      if (j === 0 || v.profile || !useTangent) {
        impShape[ptr] = wx; impShape[ptr + 1] = wy
      } else {
        const info = viewNormals[j]?.get(id)
        if (info) {
          const baseW = 0.5 * (wx + wy) * info.boost
          impShape[ptr] = baseW
          impShape[ptr + 1] = baseW * (cfg.tangentDecay ?? 0.16)
        } else {
          const intDecay = cfg.interiorDecay ?? 0.22
          impShape[ptr] = wx * intDecay
          impShape[ptr + 1] = wy * intDecay
        }
      }
      ptr += 2
    }
  })

  const displacement = learned?.warp ? projectedVolume(new Float64Array(model.P.length), model.P, learned.warp) : null
  const evaluatePose = c => {
    const P = evaluate(model, c)
    if (displacement) for (let j = 0; j < P.length; j++) P[j] += displacement[j]
    return P
  }
  const fixedGeometry = evaluatePose(start)

  const pack = (x, base) => {
    const c = {...base}, localCams = views.map(v => [...v.cam])
    for (let i = 0; i < N; i++) {
      const q = vars[i]
      if (q.view !== undefined) localCams[q.view][q.component] = x[i]
      else c[q.k] = x[i]
    }
    return {c, cams: localCams}
  }

  function residual(x, camOnly = false) {
    const {c, cams: local} = pack(x, start)
    const P = camOnly ? fixedGeometry : evaluatePose(c)
    const y = new Float64Array(M)
    let k = 0
    for (let j = 0; j < views.length; j++) {
      const v = views[j]
      const pts = project(model, P, local[j], v)
      const norms = (!camOnly && viewNormals[j]) ? viewNormals[j] : null
      for (const i of v.ids) {
        const rx = pts[2 * i] - v.obs[2 * i]
        const ry = pts[2 * i + 1] - v.obs[2 * i + 1]
        const info = norms?.get(i)
        if (info) {
          y[k++] = rx * info.nx + ry * info.ny
          y[k++] = rx * info.tx + ry * info.ty
        } else {
          y[k++] = rx; y[k++] = ry
        }
      }
    }
    return y
  }

  const scaleLockSigma = cfg.scaleLockSigma ?? 0.018
  const scaleLockPenalty = 1.0 / (scaleLockSigma * scaleLockSigma)

  function loss(r, x, n, camOnly) {
    const imp = camOnly ? impCam : impShape
    let cost = 0
    for (let i = 0; i < M; i++) {
      const a = abs(r[i])
      cost += imp[i] * (a > 2.5 ? 5.0 * a - 6.25 : a * a)
    }
    for (let i = 0; i < n; i++) {
      const d = (x[i] - vars[i].mean) / vars[i].sd
      cost += d * d
    }
    if (useScaleLock && scaleVarIdx.has(0)) {
      const i0 = scaleVarIdx.get(0)
      for (let j = 1; j < views.length; j++) {
        if (!sameSensor[j] || !scaleVarIdx.has(j)) continue
        const ij = scaleVarIdx.get(j)
        const logRatio = (x[ij] - x[i0]) + log(sensorBaseMag[j] / sensorBaseMag[0])
        cost += scaleLockPenalty * logRatio * logRatio
      }
    }
    return cost
  }

  const baseW = new Float64Array(M)
  function step(camOnly, iters) {
    const n = camOnly ? cams : N
    const imp = camOnly ? impCam : impShape
    let lambda = 0.035
    for (let it = 0; it < iters; it++) {
      const r = residual(state, camOnly), oldLoss = loss(r, state, n, camOnly)
      for (let i = 0; i < M; i++) baseW[i] = imp[i] * min(1, 2.5 / max(1e-4, abs(r[i])))
      const cols = []
      for (let j = 0; j < n; j++) {
        const h = j < cams ? 0.00012 : 0.0023
        const q = state[j]; state[j] = q + h
        const v = residual(state, camOnly)
        state[j] = q
        for (let i = 0; i < M; i++) v[i] = (v[i] - r[i]) / h
        cols.push(v)
      }
      const H = new Float64Array(n * n), rhs = new Float64Array(n), v = new Float64Array(M)
      const nonzero = new Uint32Array(M)
      for (let j = 0; j < n; j++) {
        const col = cols[j]
        let b = 0, m = 0
        for (let i = 0; i < M; i++) {
          const s = col[i] * baseW[i]; b += s * r[i]; v[i] = s
          if (s !== 0) nonzero[m++] = i
        }
        for (let z = 0; z <= j; z++) {
          let t = 0, p = cols[z]
          if (m < M * 0.65) {
            for (let a = 0; a < m; a++) { const i = nonzero[a]; t += p[i] * v[i] }
          } else {
            for (let i = 0; i < M; i++) t += p[i] * v[i]
          }
          H[n * j + z] = H[n * z + j] = t
        }
        const rng = vars[j], pen = 1 / (rng.sd * rng.sd)
        rhs[j] = -b - (state[j] - rng.mean) * pen
        H[n * j + j] += pen
      }

      if (useScaleLock && scaleVarIdx.has(0)) {
        const i0 = scaleVarIdx.get(0)
        for (let j = 1; j < views.length; j++) {
          if (!sameSensor[j] || !scaleVarIdx.has(j)) continue
          const ij = scaleVarIdx.get(j)
          if (ij >= n || i0 >= n) continue
          const diff = (state[ij] - state[i0]) + log(sensorBaseMag[j] / sensorBaseMag[0])
          const w = scaleLockPenalty
          H[n * ij + ij] += w; H[n * i0 + i0] += w
          H[n * ij + i0] -= w; H[n * i0 + ij] -= w
          rhs[ij] -= w * diff; rhs[i0] += w * diff
        }
      }

      const A = H.slice()
      for (let j = 0; j < n; j++) A[j * n + j] *= 1 + lambda
      const solved = solveBoxedSPD(A, rhs, state, vars, n, 48)
      let ok = false
      for (const s of [1, 0.5, 0.25, 0.1]) {
        const cand = Float64Array.from(state, (val, j) => j < n ? clamp(val + s * solved[j], vars[j].a, vars[j].b) : val)
        const candLoss = loss(residual(cand, camOnly), cand, n, camOnly)
        if (candLoss < oldLoss - 1e-5) {
          const done = (oldLoss - candLoss) < 1e-4 * max(1, oldLoss)
          state = cand; lambda = max(0.003, lambda * 0.6); ok = true
          if (done) return
          break
        }
      }
      if (!ok) { lambda *= 3.5; if (lambda > 40) break }
    }
  }

  step(true, 8)
  const orig = pack(state, start).cams
  const ref = learned ? evaluate(model, initial) : fixedGeometry
  const before = views.map((v, j) => report(model, ref, v, orig[j]))
  const observations = views.map((v, i) => v.image.synthetic ? null : before[i]).filter(Boolean)
  if (observations.length && opts.noise !== false) {
    for (let j = cams; j < N; j++) {
      const q = vars[j], g = q.group
      const d = max(...observations.map(t => (t.averages[4] || 0) * 0.62 + (t.averages[g] ?? t.averages[4] ?? 0) * 0.38))
      const h = clamp((d - 0.34) / 1.31, 0, 1), alpha = h * h * (3 - 2 * h)
      if (g === 4) {
        const x = start[q.k] || 0
        q.mean = clamp(x + (q.mean - x) * alpha, q.a, q.b)
        state[j] = q.mean
      }
      q.sd *= 0.082 + 0.918 * alpha
    }
  }
  step(false, 14)

  const {c: solution, cams: post} = pack(state, start)
  const varNames = vars.filter(q => q.view === undefined).map(q => q.k)

  // 3-Tier Subspace Step Control + Frontal Jaw Width Unshackling
  const hasEdits = images.some(p => Object.keys(p.edits || {}).length)
  if (learned && images.length > 1 && !hasEdits) {
    const wXY   = hasProfile ? (cfg.profXY ?? 0.06) : (cfg.wXY ?? 0.02)
    const wZ    = hasProfile ? (cfg.profZ  ?? 0.72) : (cfg.wZ  ?? 0.09)
    const wTurn = hasProfile ? (cfg.profTurn ?? 0.78) : (cfg.wTurn ?? 0.24)
    const wJaw  = cfg.wJawXY ?? 0.52
    for (const k of varNames) {
      const g = getRegion(k)
      if (g < 0 || g >= 4 || !(k in learned.values)) continue
      const plain = k.replace(/Bias$/, "")
      const init = learned.values[k] || 0
      const e = E[plain] || {ex: 0.33, ey: 0.33, ez: 0.34}
      const isTurn = /Turn|malarSweep|jawTaper|jawSlope|ramusDepth|earHollow|templeSpan/.test(plain)
      let a = isTurn ? wTurn : (wXY * (1 - e.ez) + wZ * e.ez)
      if (k.endsWith("Bias")) a *= 0.60
      solution[k] = +(init + a * (solution[k] - init)).toFixed(4)
    }
  }

  // Fit 3D convex lower-jaw & chin width envelope directly to frontal view (without touching Z-depth!)
  const lower = (learned && !learned.raw && !hasEdits && hasCleanFront && (opts.spatial ?? 1) && cfg.lowerEnvelope !== false)
    ? balance(model, views[0], post[0], solution, evaluatePose, solveSPD, {...opts, multiView: true})
    : null

  for (const k of Object.keys(solution)) {
    if (k.endsWith("Bias")) {
      const r = max(0, 1 - abs(solution[k.slice(0, -4)] || 0))
      solution[k] = clamp(solution[k], -r, r)
    }
    if (typeof solution[k] === "number") solution[k] = +solution[k].toFixed(4)
  }

  const changed = Object.keys(solution).filter(k => getRegion(k) >= 0 && abs((initial[k] || 0) - solution[k]) > 0.001)
  const qOut = {
    learned, lower, spatial: opts.spatial ?? 1, before, after: null,
    vars: varNames, start: {...initial}, solution, changed, views, orig, post,
    merged: {n: realCount, hasProfile, weights: proposal?.weights}
  }
  qOut.after = inspect(model, qOut, solution, 1, learned?.warp)
  return qOut
}

// Anisotropic 3D displacement field update: protect upper/interior X/Y while updating Z depth, lateral cheek retreat & lower-jaw contour width
export function anisotropicMergedVolume(model, fit, enabled, asymmetry = false, cfg = {}) {
  const initial = fit.learned?.warp
  const delta = alignVolume(model, fit, enabled, asymmetry)
  if (!delta) return initial || null
  if (!initial) return delta
  const hasProfile = fit.merged?.hasProfile
  const zG   = hasProfile ? (cfg.profFieldZ ?? 0.48) : (cfg.zFieldGain ?? 0.08)
  const latG = hasProfile ? (cfg.profFieldLat ?? 0.35) : (cfg.latFieldGain ?? 0.11)
  const jawG = cfg.jawFieldXY ?? 0.26
  const xyG  = cfg.xyFieldGain ?? 0.015
  const {nodes, radius} = delta
  const coeff = delta.coeff.map((d, j) => {
    const p = initial.coeff[j] || [0, 0, 0]
    const isJawRim = nodes[j][1] < -42 && abs(nodes[j][0]) > 14
    const lx = abs(nodes[j][0]) > 36 ? max(latG, isJawRim ? jawG : 0) : (isJawRim ? jawG : xyG)
    return [
      p[0] + lx * d[0],
      p[1] + (isJawRim ? 0.08 : xyG) * d[1],
      p[2] + zG * d[2]
    ]
  })
  return bound({nodes, radius, coeff}, [])
}
