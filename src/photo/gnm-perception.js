// Pure-frontend perception & camera priors adapted from Google GNM Prediction v4.0 (Apache-2.0):
// 1. OutOfFrameBehavior.ZERO crop-border landmark zeroing + tempered uncertainty weighting (power=0.25)
// 2. PnP / camera_to_image working-distance focal prior estimation from 4x4 metric transformation matrix
// 3. Sticky-lips resting mouth-fissure deadzone against spurious jaw/part nuisance drift
// 4. Optional offline GLR-v4 / GMR-v4 JSON sidecar adapter (camera_to_image 3x3 & per-point sigmas)
import {clamp, smooth, rad} from '../rig.js'

const {abs, max, min, pow, hypot, cos, sin} = Math

// Estimate physical camera working distance D (mm) when user leaves distance at default (0 -> Auto)
export function estimateGNMWorkingDistance(image, defaultD = 880) {
  if (image?.distance) return image.distance
  // Support explicit GLR/GMR 3x3 camera_to_image intrinsics sidecar if supplied
  if (image?.gnmIntrinsics) {
    const fx = image.gnmIntrinsics[0]?.[0] || image.gnmIntrinsics[0]
    if (Number.isFinite(fx) && fx > 80 && image.points?.length >= 474) {
      const ipdPx = hypot(image.points[468][0] - image.points[473][0], image.points[468][1] - image.points[473][1])
      if (ipdPx > 16) return roundD(clamp(0.25 * defaultD + 0.75 * (fx * 63.2 / ipdPx + 63.7), 380, 2400))
    }
  }
  const mat = image?.mat
  if (!mat || mat.length < 16 || image?.profile) return defaultD
  // MediaPipe FaceLandmarker 4x4 column-major matrix stores metric camera-space Z translation in cm at mat[14]
  // under a canonical 48-deg vertical virtual camera on the input image!
  const tzCm = abs(mat[14])
  if (!Number.isFinite(tzCm) || tzCm < 12 || tzCm > 350) return defaultD
  const cropRatio = (image.roi && image.ih && image.roi[3] > 0) ? (image.ih / image.roi[3]) : 1.0
  const rawD = tzCm * 10.0 * cropRatio
  // Only activate perspective working-distance correction smoothly when clearly close-up (<620mm selfie) or telephoto (>1280mm)
  const dev = rawD < 640 ? smooth(640, 420, rawD) : rawD > 1250 ? smooth(1250, 1800, rawD) : 0
  return roundD(clamp(defaultD + 0.42 * dev * (rawD - defaultD), 410, 2200))
}
function roundD(d) { return Math.round(d) }

// GNM OutOfFrameBehavior.ZERO + Tempered Uncertainty Normalization (power = 0.25 -> 1/sqrt(sigma))
export function applyGNMLandmarkWeights(model, view, opts = {}) {
  const im = view?.image
  if (!im || view.profile || !im.points || im.points.length < 468) return
  const {w, h, points, edits = {}, gnmSigmas} = im
  const marginX = max(2.0, w * 0.012), marginY = max(2.0, h * 0.012)

  // Compute 3D template vertex outward Z-normal proxy for grazing foreshortening uncertainty
  const yaw = (view.yaw || 0) * rad
  const cy = cos(yaw), sy = sin(yaw)

  const relUncert = new Float64Array(478).fill(1.0)
  const validVals = []

  for (let i = 0; i < 478; i++) {
    if (edits[i]) continue
    const w0 = view.importance[2 * i]
    if (w0 <= 0) continue
    const [px, py] = points[i]

    // 1. Strict GNM OutOfFrameBehavior.ZERO: zero out-of-frame & crop-clamped hallucinated landmarks!
    if (px <= 1.0 || px >= w - 1.0 || py <= 1.0 || py >= h - 1.0) {
      view.importance[2 * i] = view.importance[2 * i + 1] = 0
      continue
    }
    const edgeGuard = smooth(1.0, marginX, min(px, w - px)) * smooth(1.0, marginY, min(py, h - py))
    if (edgeGuard < 1.0) {
      view.importance[2 * i] *= edgeGuard
      view.importance[2 * i + 1] *= edgeGuard
    }

    // 2. Per-point spatial variance proxy (either external GLR sigmas or geometric foreshortening variance)
    let invVar = 1.0
    if (gnmSigmas && Number.isFinite(gnmSigmas[i]) && gnmSigmas[i] > 0) {
      invVar = 1.0 / max(0.04, gnmSigmas[i] * gnmSigmas[i])
    } else if (opts.temperForeshortening !== false) {
      const x3 = model.P[3 * i], z3 = model.P[3 * i + 2] + 35
      const len = hypot(x3, z3) || 1
      const cosTheta = clamp((x3 * sy + z3 * cy) / len, 0.08, 1.0)
      invVar = cosTheta * cosTheta
    }
    relUncert[i] = invVar
    validVals.push(invVar)
  }

  if (validVals.length >= 24 && opts.temperPower !== 0) {
    validVals.sort((a, b) => a - b)
    const med = max(1e-6, validVals[validVals.length >> 1])
    const power = opts.temperPower ?? 0.12 // gentle tempered modulation on top of Forma's base regional weights
    for (let i = 0; i < 478; i++) {
      if (edits[i] || view.importance[2 * i] <= 0) continue
      const factor = clamp(pow(relUncert[i] / med, power), 0.72, 1.24)
      view.importance[2 * i] *= factor
      view.importance[2 * i + 1] *= factor
    }
  }
}

// GNM Sticky-Lips resting mouth fissure deadzone: suppresses micro false jaw/part openings (<2.4% eye span)
export function applyGNMStickyLipsPrior(openRatio, exprPrior) {
  if (!exprPrior) return exprPrior
  if (openRatio < 0.032) {
    const keep = smooth(0.014, 0.032, openRatio)
    return {
      ...exprPrior,
      jaw: (exprPrior.jaw || 0) * keep,
      part: (exprPrior.part || 0) * keep
    }
  }
  return exprPrior
}
