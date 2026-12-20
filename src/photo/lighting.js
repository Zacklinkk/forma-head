// Order-1 Spherical Harmonics (4-band Lambertian irradiance) estimator on posed 3D skin normals.
// Separates photograph directional lighting & colour cast from intrinsic skin/lip/hair albedo,
// and optionally maps the estimated studio key light to Forma's viewport shader controls.
import {solveSPD} from './solver.js'
import {clamp, smooth, rad} from '../rig.js'

const {abs, max, min, sqrt, atan2, hypot, pow, cos, sin, round} = Math

const toLin = c => pow(clamp(c / 255, 0, 1), 2.2)
const toSrgb = l => clamp(pow(max(0, l), 1 / 2.2) * 255, 0, 255)
const median = (arr, q = 0.5) => {
  if (!arr.length) return 0
  const s = arr.slice().sort((a, b) => a - b)
  return s[Math.floor(q * (s.length - 1))]
}

function cameraRotation(cam) {
  const roll = cam?.[3] || 0, yaw = cam?.[4] || 0, pitch = cam?.[5] || 0
  const c = cos(yaw), s = sin(yaw), u = cos(pitch), v = sin(pitch)
  const a = cos(roll), b = sin(roll)
  return [
    a * c + b * v * s, b * u,  a * s - b * v * c,
    b * c - a * v * s, -a * u, b * s + a * v * c,
    -s * u,            v,      c * u
  ]
}

// Point-in-polygon helper for clean MediaPipe lip vermilion & iris sampling
function inPoly(x, y, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1]
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi)) inside = !inside
  }
  return inside
}

const outerLipIds = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
const innerLipIds = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]

export function sampleLipPigment(im, shFn = null) {
  const pts = im?.points, plane = im?.plane
  if (!pts || pts.length < 468 || !plane?.rgb) return null
  const outer = outerLipIds.map(i => pts[i])
  const inner = innerLipIds.map(i => pts[i])
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const [x, y] of outer) {
    if (x < x0) x0 = x; if (x > x1) x1 = x
    if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  const {w, h, rgb, region} = plane
  const ix0 = max(1, x0 | 0), ix1 = min(w - 2, ceil(x1)), iy0 = max(1, y0 | 0), iy1 = min(h - 2, ceil(y1))
  function ceil(v) { return Math.ceil(v) }
  const rs = [], gs = [], bs = [], lumas = []
  const midY = 0.5 * (pts[13][1] + pts[14][1])
  const spanY = max(4, abs(pts[17][1] - pts[0][1]) * 0.5)

  for (let y = iy0; y <= iy1; y++) {
    for (let x = ix0; x <= ix1; x++) {
      if (region(x, y) === 1 || region(x, y) === 5 || region(x, y) === 6) continue
      if (!inPoly(x, y, outer) || inPoly(x, y, inner)) continue
      // Avoid dark oral fissure seam within 1.5px of contact line
      if (abs(y - midY) < max(1.4, spanY * 0.14)) continue
      const k = 4 * (y * w + x)
      const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2]
      const l = 0.28 * r + 0.55 * g + 0.17 * b
      if (l < 24 || l > 242) continue
      // Approximate normal on upper vs lower lip cushion
      const ny = clamp((midY - y) / spanY, -0.75, 0.75) * 0.65
      const nz = sqrt(max(0.2, 1 - ny * ny))
      const mult = shFn ? shFn(0, ny, nz) : [1, 1, 1]
      rs.push(clamp(r / mult[0], 10, 250))
      gs.push(clamp(g / mult[1], 8, 245))
      bs.push(clamp(b / mult[2], 8, 245))
      lumas.push(l)
    }
  }
  if (rs.length < 18) return null
  return {
    rgb: [median(rs, 0.54), median(gs, 0.52), median(bs, 0.52)],
    count: rs.length
  }
}

export function estimatePhotoLighting(im, skin, sampleChart, clearFn, cam = null, feminine = 0) {
  const plane = im?.plane
  if (!plane?.rgb || !skin?.rest) return null
  const {w, h, rgb, region} = plane
  const S = skin.shape || skin.rest
  const R0 = skin.rest

  // Screen normals from the last animated frame include old blinks and gaze.
  // Compute smooth normals on the current fitted neutral instead.
  const normArr=new Float32Array(S.length)
  {
    const conn = skin.conn
    for (let i = 0; i < conn.length; i += 3) {
      const a = 3 * conn[i], b = 3 * conn[i + 1], c = 3 * conn[i + 2]
      const x1 = S[b] - S[a], y1 = S[b + 1] - S[a + 1], z1 = S[b + 2] - S[a + 2]
      const x2 = S[c] - S[a], y2 = S[c + 1] - S[a + 1], z2 = S[c + 2] - S[a + 2]
      const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2
      normArr[a] += nx; normArr[a + 1] += ny; normArr[a + 2] += nz
      normArr[b] += nx; normArr[b + 1] += ny; normArr[b + 2] += nz
      normArr[c] += nx; normArr[c + 1] += ny; normArr[c + 2] += nz
    }
    for (let i = 0; i < normArr.length; i += 3) {
      const len = hypot(normArr[i], normArr[i + 1], normArr[i + 2]) || 1
      normArr[i] /= len; normArr[i + 1] /= len; normArr[i + 2] /= len
    }
  }

  const rot = cameraRotation(cam || [0, 0, 0, 0, (im.pose?.yaw || 0) * rad, (im.pose?.pitch || 0) * rad])
  const samples = []
  const uv = [0, 0]
  const cheekExcess = [], neutralExcess = [], highlightLuma = []

  for (let j = 0; j < R0.length; j += 9) {
    const x = R0[j], y = R0[j + 1], z = R0[j + 2], ax = abs(x)
    if (y < -108 || y > 64 || z < -6 || ax > 60) continue
    // Exclude eye sockets, brows, nostrils, and lips from pure skin irradiance regression
    if (ax > 11 && ax < 56 && y > -14 && y < 34) continue
    if (ax < 22 && y > -54 && y < -16) continue
    if (ax < 33 && y > -86 && y < -50) continue

    sampleChart(x, y, uv)
    const u = uv[0], v = uv[1]
    if (u < 2 || v < 2 || u >= w - 2 || v >= h - 2 || region(u, v) !== 3) continue
    if (clearFn && clearFn(u, v) < 0.65) continue

    const nx0 = normArr[j], ny0 = normArr[j + 1], nz0 = normArr[j + 2]
    const nx = rot[0] * nx0 + rot[1] * ny0 + rot[2] * nz0
    const ny = -(rot[3] * nx0 + rot[4] * ny0 + rot[5] * nz0) // +Y upward in 3D studio space
    const nz = rot[6] * nx0 + rot[7] * ny0 + rot[8] * nz0
    if (nz < 0.28) continue

    const idx = 4 * ((v | 0) * w + (u | 0))
    const r = rgb[idx], g = rgb[idx + 1], b = rgb[idx + 2]
    const lum = 0.28 * r + 0.55 * g + 0.17 * b
    if (lum < 26 || lum > 246) continue

    if ((ax < 16 && y > -26 && y < 12) || (ax > 24 && ax < 46 && y > -32 && y < -6)) {
      highlightLuma.push(lum)
    }
    samples.push({x, y, ax, nx, ny, nz, rl: toLin(r), gl: toLin(g), bl: toLin(b), r, g, b, lum})
  }

  if (samples.length < 48) return null

  // 2-pass Huber IRLS fit of Order-1 Spherical Harmonics per channel: I_c(n) = h0 + hx*nx + hy*ny + hz*(nz - 0.82)
  const coeffs = [0, 1, 2].map(ch => {
    const key = ch === 0 ? 'rl' : ch === 1 ? 'gl' : 'bl'
    const medVal = median(samples.map(s => s[key]), 0.55)
    let h = Float64Array.from([medVal, 0, 0, 0])
    const reg = [1e-4, 0.035, 0.035, 0.045]

    for (let pass = 0; pass < 2; pass++) {
      const A = new Float64Array(16), rhs = new Float64Array(4)
      for (const s of samples) {
        const basis = [1, s.nx, s.ny, s.nz - 0.82]
        const pred = h[0] * basis[0] + h[1] * basis[1] + h[2] * basis[2] + h[3] * basis[3]
        const err = s[key] - pred
        const huber = pass === 0 ? 1.0 : min(1.0, (0.14 * max(0.08, medVal)) / max(1e-5, abs(err)))
        for (let a = 0; a < 4; a++) {
          rhs[a] += huber * basis[a] * s[key]
          for (let b = 0; b <= a; b++) A[4 * a + b] += huber * basis[a] * basis[b]
        }
      }
      for (let a = 0; a < 4; a++) {
        A[4 * a + a] += samples.length * reg[a]
        if (a === 0) rhs[0] += samples.length * reg[0] * medVal
        for (let b = 0; b < a; b++) A[4 * b + a] = A[4 * a + b]
      }
      h = solveSPD(A, rhs, 4)
    }
    return h
  })

  const evalLin = (nx, ny, nz) => {
    const dz = nz - 0.82
    return [0, 1, 2].map(c => max(0.015, coeffs[c][0] + coeffs[c][1] * nx + coeffs[c][2] * ny + coeffs[c][3] * dz))
  }

  // Canonical frontal reference irradiance at n_ref = (0, 0.14, 0.99)
  const frontLin = evalLin(0, 0.14, 0.99)
  const frontLumLin = 0.28 * frontLin[0] + 0.55 * frontLin[1] + 0.17 * frontLin[2]

  // Measure R^2 / directional strength to gate de-lighting conservatively on flat/noisy photos
  let varTot = 0, varRes = 0
  const meanLum = samples.reduce((a, s) => a + (0.28 * s.rl + 0.55 * s.gl + 0.17 * s.bl), 0) / samples.length
  for (const s of samples) {
    const obsL = 0.28 * s.rl + 0.55 * s.gl + 0.17 * s.bl
    const p = evalLin(s.nx, s.ny, s.nz)
    const predL = 0.28 * p[0] + 0.55 * p[1] + 0.17 * p[2]
    varTot += (obsL - meanLum) ** 2
    varRes += (obsL - predL) ** 2
  }
  const r2 = varTot > 1e-6 ? clamp(1 - varRes / varTot, 0, 1) : 0
  const delightStrength = 0.78 * smooth(0.04, 0.26, r2) * smooth(48, 160, samples.length)

  // De-lighting sRGB multiplier function for any camera-space normal (nx, ny, nz)
  function shadingMultiplier(nx, ny, nz) {
    if (delightStrength < 0.01) return [1, 1, 1]
    const p = evalLin(nx, ny, max(0.18, nz))
    const lumRatio = clamp((0.28 * p[0] + 0.55 * p[1] + 0.17 * p[2]) / max(0.03, frontLumLin), 0.52, 1.48)
    // Remove 100% of directional luminance gradient + 35% of directional chromaticity gradient
    return [0, 1, 2].map(c => {
      const chRatio = clamp(p[c] / max(0.02, frontLin[c]), 0.50, 1.52)
      const linMult = lumRatio * 0.65 + chRatio * 0.35
      return 1 + delightStrength * (pow(linMult, 1 / 2.2) - 1)
    })
  }

  // Re-compute de-lit intrinsic skin RGB & regional flush/gloss
  const delitR = [], delitG = [], delitB = []
  for (const s of samples) {
    const m = shadingMultiplier(s.nx, s.ny, s.nz)
    const dr = clamp(s.r / m[0], 12, 250)
    const dg = clamp(s.g / m[1], 10, 248)
    const db = clamp(s.b / m[2], 10, 248)
    delitR.push(dr); delitG.push(dg); delitB.push(db)
    const redness = (dr - dg) / max(35, 0.28 * dr + 0.55 * dg + 0.17 * db)
    if (s.ax > 24 && s.ax < 48 && s.y > -46 && s.y < -18) cheekExcess.push(redness)
    else if ((s.ax < 22 && s.y > 28) || (s.ax > 16 && s.y < -72)) neutralExcess.push(redness)
  }

  // Regularize extreme room exposure / illuminant color cast gently toward canonical human gamut
  const rawSkin = [median(delitR, 0.56), median(delitG, 0.56), median(delitB, 0.56)]
  const rawLum = 0.28 * rawSkin[0] + 0.55 * rawSkin[1] + 0.17 * rawSkin[2]
  // Gentle exposure auto-leveling only when photo is severely under-lit (<115) or blown (>225)
  const targetLum = rawLum < 118 ? rawLum + 0.42 * (118 - rawLum) : rawLum > 222 ? rawLum - 0.38 * (rawLum - 222) : rawLum
  const expGain = clamp(targetLum / max(25, rawLum), 0.80, 1.34)

  // Estimate scene warmth from skin/highlight chromatic excess relative to canonical human skin locus
  const baseSkin = [226 - 8 * feminine, 181 - 9 * feminine, 163 - 9 * feminine]
  const rbObs = rawSkin[0] / max(18, rawSkin[2])
  const rbRef = baseSkin[0] / baseSkin[2] // ~1.386
  const estWarmth = +clamp(Math.log(rbObs / rbRef) * 1.15, -0.58, 0.58).toFixed(3)
  // Strip 32% of extreme ambient color-temperature cast from albedo so skin doesn't turn tungsten-orange or shade-blue
  const wbCorr = [1 - 0.045 * estWarmth, 1, 1 + 0.055 * estWarmth]
  const intrinsicSkin = rawSkin.map((v, k) => +clamp(v * expGain * wbCorr[k], 28, 246).toFixed(2))

  // Dominant key-light vector in luminance SH: L_vec = (hx, hy, hz)
  const hx = 0.28 * coeffs[0][1] + 0.55 * coeffs[1][1] + 0.17 * coeffs[2][1]
  const hy = 0.28 * coeffs[0][2] + 0.55 * coeffs[1][2] + 0.17 * coeffs[2][2]
  const hz = max(0.06, 0.28 * coeffs[0][3] + 0.55 * coeffs[1][3] + 0.17 * coeffs[2][3] + 0.32 * frontLumLin)
  const dirMag = hypot(hx, hy, max(0, hz - 0.24 * frontLumLin)) / max(0.04, frontLumLin)

  const conf = smooth(0.03, 0.18, r2)
  const lightAngle = round(clamp((-25 * (1 - conf)) + conf * (atan2(hx, hz) / rad), -96, 96))
  const lightHeight = round(clamp((29 * (1 - conf)) + conf * (atan2(hy, hypot(hx, hz)) / rad), -28, 72))
  const gain = +clamp(0.84 + 0.62 * dirMag, 0.68, 1.52).toFixed(2)
  // Intrinsic skin already carries the measured luminance. Compensate only
  // for the new key direction and a small fraction of extreme exposure.
  const exposure=+clamp(1.005-.052*(gain-1)-.00065*max(0,rawLum-187)+.0004*max(0,115-rawLum),.94,1.045).toFixed(3)

  // Vascular cheek flush & specular micro-sheen gloss
  const flushDiff = cheekExcess.length >= 6 && neutralExcess.length >= 6
    ? median(cheekExcess, 0.55) - median(neutralExcess, 0.50)
    : 0
  const flush = +clamp(0.56 + flushDiff * 4.2, 0.22, 1.38).toFixed(2)

  const glossSpread = highlightLuma.length >= 10
    ? (median(highlightLuma, 0.94) - median(highlightLuma, 0.55)) / max(45, rawLum)
    : 0.14
  const gloss = +clamp(0.64 + glossSpread * 1.75, 0.46, 1.42).toFixed(2)

  const lip = sampleLipPigment(im, shadingMultiplier)

  return {
    intrinsicSkin,
    rawSkin,
    lip,
    rot,
    normArr,
    r2: +r2.toFixed(3),
    delightStrength: +delightStrength.toFixed(3),
    shadingMultiplier,
    vertexMultiplier(vIdx3) {
      const nx0 = normArr[vIdx3], ny0 = normArr[vIdx3 + 1], nz0 = normArr[vIdx3 + 2]
      const nx = rot[0] * nx0 + rot[1] * ny0 + rot[2] * nz0
      const ny = -(rot[3] * nx0 + rot[4] * ny0 + rot[5] * nz0)
      const nz = rot[6] * nx0 + rot[7] * ny0 + rot[8] * nz0
      return shadingMultiplier(nx, ny, nz)
    },
    studio: {lightAngle, lightHeight, gain, warmth: estWarmth, exposure, flush, gloss}
  }
}
