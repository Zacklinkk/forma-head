import {estimate} from './estimate.js'
import {clamp, smooth} from '../rig.js'

// Styling prior only. Neither the score nor a face feature establishes identity.
export function estimatePhotoGender(model, im, proposal = null) {
  if (!im || im.synthetic || im.profile || !model?.regression || !im.points || im.points.length < 468) {
    return null
  }
  if (im.appearance?.monochrome && !im.parts) {
    return {isFemale: false, feminineProb: 0.35, targetFeminine: 0, confidence: 0, neutralClay: true}
  }

  const q = proposal || estimate(model.regression, im)
  if (!q?.values) return null
  let boneLogit
  if (Number.isFinite(q.styleMix)) {
    // Regressed from the slider used to render the two synthetic bases.
    boneLogit = .72 + 5.1 * (clamp(q.styleMix) - .50)
  } else {
    const weights = model.styleWeights
    if (!Array.isArray(weights) || !weights.length) return null
    let acc = 0, wSum = 0
    for (const [key, mid, sd, wt] of weights) {
      if (!(sd > 0) || ![mid,sd,wt].every(Number.isFinite)) return null
      acc += wt * clamp(((q.values[key] ?? mid) - mid) / sd, -2.6, 2.6)
      wSum += Math.abs(wt)
    }
    if (!wSum) return null
    boneLogit = (acc / wSum) * 2.95
  }

  let beardLogit = 0
  if (im.plane && im.parts) {
    const {sample, pixel, region, w, h} = im.plane
    const patch = (x0, x1, y0, y1) => {
      const lums = [], rbs = []
      for (let x = x0; x <= x1; x += 2.5) {
        for (let y = y0; y <= y1; y += 2.5) {
          for (const sgn of [-1, 1]) {
            const xx = sgn * x
            const [u, v] = pixel(xx, y)
            if (u < 2 || v < 2 || u > w - 3 || v > h - 3 || region(u, v) !== 3) continue
            const [r, g, b] = sample(xx, y)
            lums.push(0.28 * r + 0.58 * g + 0.14 * b)
            rbs.push((r - b) / Math.max(30, r + g + b))
          }
        }
      }
      if (lums.length < 8) return null
      lums.sort((a, b) => a - b); rbs.sort((a, b) => a - b)
      return {lum: lums[lums.length >> 1], rb: rbs[rbs.length >> 1]}
    }
    const cheek = patch(25, 44, -48, -28)
    const must  = patch(3, 18, -23, -13)
    const chin  = patch(3, 21, -83, -65)
    if (cheek && must) {
      const lumDrop = (cheek.lum - must.lum) / Math.max(45, cheek.lum)
      const rbDrop  = cheek.rb - must.rb
      if (lumDrop > 0.21 && rbDrop > 0.040) {
        beardLogit -= Math.min(2.8, (lumDrop - 0.19) * 5.6 + (rbDrop - 0.036) * 14.5)
      }
    }
    if (cheek && chin) {
      const lumDrop = (cheek.lum - chin.lum) / Math.max(45, cheek.lum)
      const rbDrop  = cheek.rb - chin.rb
      if (lumDrop > 0.23 && rbDrop > 0.045) {
        beardLogit -= Math.min(2.2, (lumDrop - 0.21) * 4.8 + (rbDrop - 0.040) * 12.5)
      }
    }
  }

  let groomLogit = 0
  const app = im.appearance
  if (app) {
    if (app.scalp?.state === 'bare') groomLogit -= 2.6
    const end = app.metrics?.end ?? 0, len = app.metrics?.length ?? 0
    if (Number.isFinite(end) && end < -105 && len > 0.04) {
      groomLogit += 1.35 * smooth(-102, -162, end)
    }
    const cMean = app.brows?.length === 2 ? 0.5 * (app.brows[0].center + app.brows[1].center) : 13
    const dMean = app.brows?.length === 2 ? 0.5 * (app.brows[0].density + app.brows[1].density) : 0.38
    if (cMean < 10.6) groomLogit += 0.35
    else if (cMean > 15.8 && dMean > 0.43) groomLogit -= 0.45
    if (Number.isFinite(end) && end > -38 && len < 0.01 && (app.metrics?.width ?? 100) < 106 && cMean > 12.2) {
      groomLogit -= 0.55
    }
  }

  const logit = (boneLogit - 0.72) + beardLogit + groomLogit
  const feminineProb = +(1 / (1 + Math.exp(-logit))).toFixed(3)
  const isFemale = feminineProb >= 0.50
  const confidence = +clamp(Math.abs(feminineProb - 0.5) * 2, 0, 1).toFixed(3)
  return {
    isFemale,
    feminineProb,
    targetFeminine: isFemale ? 1 : 0,
    confidence,
    cues: {bone: +boneLogit.toFixed(2), beard: +beardLogit.toFixed(2), groom: +groomLogit.toFixed(2)}
  }
}

export function resolveGenderState(mode, detected, fallbackFeminine = 0) {
  if (mode === 'female') return {isFemale: true, targetFeminine: 1, mode: 'female', auto: detected}
  if (mode === 'male') return {isFemale: false, targetFeminine: 0, mode: 'male', auto: detected}
  if (detected && !detected.neutralClay && detected.confidence >= .35) {
    return {isFemale: detected.isFemale, targetFeminine: detected.targetFeminine, mode: 'auto', auto: detected}
  }
  const f = fallbackFeminine >= 0.5
  return {isFemale: f, targetFeminine: f ? 1 : 0, mode: 'auto', auto: detected, fallback:true}
}

const FEMALE_SECONDARY = {
  // Solve and display the SAME skull, jaw and soft-tissue basis. The older
  // photoFeminine channel only changed shading and the neck. Keep that
  // channel readable for previously saved characters, not for new fits.
  feminine: 1,
  photoFeminine: 0,
  browThick: -0.24, browDensity: -0.13, browLight: 0.12, browTailFine: 0.22, browBend: -0.07,
  browK0Y: 0, browK2Y: 0, browK4Up: 0, browK4Down: 0, browK1Tilt: 0, browK2Tilt: 0,
  lashLength: 0.045, lashDensity: 0.17, lashWidth: 0.08, lashLower: -0.12, lashCurl: 0.14,
  neckTension: 0.18, larynx: 0, knit: 0.06, squint: 0.14,
  ears: 0.16, earWidth: 0.05, earForward: 0.14, helixTurn: 0.15, earTopX: 0.12
}

const MALE_SECONDARY = {
  feminine: 0,
  photoFeminine: 0,
  browThick: 0.38, browDensity: 0.20, browLight: 0, browTailFine: -0.06, browBend: -0.09,
  lashLength: -0.28, lashDensity: -0.12, lashWidth: -0.14, lashLower: -0.18, lashCurl: 0,
  neckTension: 0.34, larynx: 0
}

export function genderAdjustedBase(old, genderState, enabled) {
  if (!genderState || genderState.fallback) return {...old}
  const wasFemale = ((old.feminine || 0) >= 0.5) || ((old.photoFeminine || 0) >= 0.5)
  const out = {...old}
  if (genderState.isFemale) {
    Object.assign(out, FEMALE_SECONDARY)
  } else if (wasFemale) {
    Object.assign(out, MALE_SECONDARY)
  } else {
    out.photoFeminine = 0
    out.feminine = 0
  }
  // A locked facial shape must keep the same geometry during camera
  // calibration, fitting, preview and application.
  if (enabled?.[3] === false) for (const key of GENDER_FACE_EXTRAS) out[key] = old[key] ?? 0
  if (enabled?.[0] === false) for (const key of GENDER_EYE_EXTRAS) out[key] = old[key] ?? 0
  return out
}

const GENDER_FACE_EXTRAS = ['feminine', 'photoFeminine', 'neckTension', 'larynx']
const GENDER_EYE_EXTRAS = ['lashLength', 'lashDensity', 'lashWidth', 'lashLower', 'lashCurl']

export function applyGenderExtras(v, old, fitBase, factor, enabled) {
  const t = clamp(factor, 0, 1)
  if (t <= 0 || !fitBase) return v
  const out = {...v}
  if (enabled?.[3] !== false) {
    for (const k of GENDER_FACE_EXTRAS) {
      if (fitBase[k] !== undefined) out[k] = +((old[k] || 0) + t * (fitBase[k] - (old[k] || 0))).toFixed(3)
    }
  }
  if (enabled?.[0] !== false) {
    for (const k of GENDER_EYE_EXTRAS) {
      if (fitBase[k] !== undefined) out[k] = +((old[k] || 0) + t * (fitBase[k] - (old[k] || 0))).toFixed(3)
    }
  }
  return out
}
