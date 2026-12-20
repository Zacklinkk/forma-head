import {solveSPD} from '../photo/solver.js'
import {safeShape} from '../limits.js'
import {Motion} from '../motion.js'
import {clamp} from '../rig.js'

const {abs, max, min, hypot, sqrt} = Math

// Warm-started Cholesky + Projected Gauss-Seidel for box-constrained normal equations H * d = rhs.
export function solveBoxedSPD(H, rhs, x, bounds, n, sweeps = 48) {
  const d = solveSPD(H.slice(), rhs, n)
  let hitBound = false
  for (let i = 0; i < n; i++) {
    const lo = bounds[i].a - x[i], hi = bounds[i].b - x[i]
    if (d[i] < lo || d[i] > hi) {
      d[i] = clamp(d[i], lo, hi)
      hitBound = true
    }
  }
  if (!hitBound) return d

  for (let sweep = 0; sweep < sweeps; sweep++) {
    let maxDiff = 0
    for (let i = 0; i < n; i++) {
      const hii = H[i * n + i]
      if (hii <= 1e-12) continue
      let dot = 0
      const row = i * n
      for (let j = 0; j < n; j++) dot += H[row + j] * d[j]
      const lo = bounds[i].a - x[i], hi = bounds[i].b - x[i]
      const next = clamp(d[i] + (rhs[i] - dot) / hii, lo, hi)
      const diff = abs(next - d[i])
      if (diff > maxDiff) maxDiff = diff
      d[i] = next
    }
    if (maxDiff < 1e-6) break
  }
  return d
}

// Count triangles whose deformed normal flips or collapses relative to Vref (cos(theta) < minCos).
export function countFoldedTriangles(conn, Vref, Vdef, minCos = 0.05) {
  let count = 0
  for (let i = 0; i < conn.length; i += 3) {
    const a = 3 * conn[i], b = 3 * conn[i + 1], c = 3 * conn[i + 2]
    const y = Vref[a + 1]
    if (y < -148 || y > 135) continue
    const x1 = Vref[b] - Vref[a], y1 = Vref[b + 1] - y, z1 = Vref[b + 2] - Vref[a + 2]
    const x2 = Vref[c] - Vref[a], y2 = Vref[c + 1] - y, z2 = Vref[c + 2] - Vref[a + 2]
    const nx0 = y1 * z2 - z1 * y2, ny0 = z1 * x2 - x1 * z2, nz0 = x1 * y2 - y1 * x2
    const area2 = nx0 * nx0 + ny0 * ny0 + nz0 * nz0
    if (area2 < 1e-12) continue

    const u1 = Vdef[b] - Vdef[a], v1 = Vdef[b + 1] - Vdef[a + 1], w1 = Vdef[b + 2] - Vdef[a + 2]
    const u2 = Vdef[c] - Vdef[a], v2 = Vdef[c + 1] - Vdef[a + 1], w2 = Vdef[c + 2] - Vdef[a + 2]
    const nx1 = v1 * w2 - w1 * v2, ny1 = w1 * u2 - u1 * w2, nz1 = u1 * v2 - v1 * u2
    const areaDef2 = nx1 * nx1 + ny1 * ny1 + nz1 * nz1
    if (areaDef2 < 1e-14 || (nx0 * nx1 + ny0 * ny1 + nz0 * nz1) < minCos * sqrt(area2 * areaDef2)) {
      count++
    }
  }
  return count
}

// Z-Anatomy cranial bone support thickness pairs along the true rest outward tissue normal u0 = (s_rest - b_rest)/d_rest.
// At rest, projected thickness is identically d_rest (zero false positives on curved lateral zygoma/mandible!).
const bonePairCache = new WeakMap()
function getBoneSupportPairs(skinRig, atlasRig) {
  let pairs = bonePairCache.get(atlasRig)
  if (pairs) return pairs
  const ID = atlasRig.data.ID, B = atlasRig.rest, S = skinRig.rest
  const boneIds = new Set([0, 9, 10, 11, 12, 15, 16, 21])
  const boneCells = new Map()
  const hash=(i,j,k)=>i*65536+j*256+k
  const cell=x=>Math.floor(x/14)
  for (let i = 0; i < ID.length; i += 3) {
    if (!boneIds.has(ID[i])) continue
    const x = B[3 * i], y = B[3 * i + 1], z = B[3 * i + 2]
    if (abs(x) > 58 || y < -108 || y > 68 || z < -20) continue
    const key=hash(cell(x),cell(y),cell(z))
    if(!boneCells.has(key))boneCells.set(key,[])
    boneCells.get(key).push(i)
  }
  pairs = []
  for (let s = 0; s < skinRig.n; s += 8) {
    const sx = S[3 * s], sy = S[3 * s + 1], sz = S[3 * s + 2]
    if (abs(sx) > 56 || sy < -106 || sy > 66 || sz < -10) continue
    let bestB = -1, bestD2 = 196
    const ix=cell(sx),iy=cell(sy),iz=cell(sz)
    for(let x=ix-1;x<=ix+1;x++)for(let y=iy-1;y<=iy+1;y++)for(let z=iz-1;z<=iz+1;z++){
      const ids=boneCells.get(hash(x,y,z))
      if(!ids)continue
      for(const bi of ids){
        const d2=(sx-B[3*bi])**2+(sy-B[3*bi+1])**2+(sz-B[3*bi+2])**2
        if(d2<bestD2||(bestB>=0&&d2===bestD2&&bi<bestB)){bestD2=d2;bestB=bi}
      }
    }
    if (bestB >= 0 && bestD2 > 4.0) {
      const d0 = sqrt(bestD2)
      const ux = (sx - B[3 * bestB]) / d0
      const uy = (sy - B[3 * bestB + 1]) / d0
      const uz = (sz - B[3 * bestB + 2]) / d0
      // Ensure u0 points outward (consistent with anterior/lateral exterior direction)
      if (ux * sx + uz * (sz + 40) > 0) {
        pairs.push({s, b: bestB, ux, uy, uz, minThick: max(0.9, 0.35 * d0)})
      }
    }
  }
  bonePairCache.set(atlasRig, pairs)
  return pairs
}

function countBonePenetrations(skinRig, atlasRig) {
  if (!atlasRig) return 0
  const pairs = getBoneSupportPairs(skinRig, atlasRig)
  const S = skinRig.shape, B = atlasRig.shape
  let bad = 0,thin=0,minimum=Infinity
  for (const {s, b, ux, uy, uz, minThick} of pairs) {
    const thick = (S[3 * s] - B[3 * b]) * ux + (S[3 * s + 1] - B[3 * b + 1]) * uy + (S[3 * s + 2] - B[3 * b + 2]) * uz
    minimum=min(minimum,thick)
    if(thick<minThick)thin++
    if(thick<0)bad++
  }
  return {bad,thin,minimum,total:pairs.length}
}

export function guardSolution(stage, baseValues, targetValues, targetWarp, brushes = []) {
  const skin = stage?.meshes?.skin?.userData?.rig
  if (!skin || !stage?.field) return {values: targetValues, warp: targetWarp, warpScale: 1, ctrlScale: 1}
  const atlas = stage.meshes.atlas?.userData?.rig || null
  const savedShape = skin.shape.slice()
  const savedPos = skin.pos.slice()
  const motion = new Motion()
  const exprTests = [{blinkL: 0.90, blinkR: 0.90}, {jaw: 0.36, smile: 0.42}]

  // Measure baseline counts at baseValues so validAt(0, 0) is guaranteed true by identity
  const baseCfg = safeShape(baseValues)
  stage.supportKey = null
  stage.field.solve(baseCfg)
  skin.bind(stage.field, baseCfg, brushes)
  if (atlas) atlas.bind(stage.field, baseCfg, brushes)
  const baseStaticFolds = countFoldedTriangles(skin.conn, skin.rest, skin.shape, 0.05)
  const baseBoneBad = atlas ? countBonePenetrations(skin, atlas) : 0
  const baseNeutral = skin.shape.slice()
  const tests=[], posed=[]
  const baseExprFolds = exprTests.map(expr => {
    const a = motion.evaluate(0, {...baseValues, ...expr, nod: 0, roll: 0, yaw: 0, gazeX: 0, gazeY: 0}, null, 0, false)
    skin.pose(a, null, null, true)
    posed.push(skin.pos.slice())
    return countFoldedTriangles(skin.conn, baseNeutral, skin.pos, -0.15)
  })

  const scaleWarp = (w, f) => {
    if (!w || f >= 0.999) return w
    if (f <= 1e-4) return null
    return {nodes: w.nodes, radius: w.radius, coeff: w.coeff.map(c => [c[0] * f, c[1] * f, c[2] * f])}
  }
  // A blink failure should not move the ears, jaw or nose.
  const browControl=/^(?:brow(?:Bone|Span|Height|Body|Inner|Arch|Tail|Length|Turn|Pad)|squint|knit|raise|eyeOpen)(?:Bias)?$/
  const lidControl=/^(?:eyeLevel|eyeSize|spacing|orbit|eyeDepth|innerEyeX|innerEyeY|outerEyeX|upperLid|lowerLid|slant|upperArc|lowerArc|innerFold|underEye)(?:Bias)?$/
  const scaleCtrls = (f,lid=1,withLids=false) => {
    if (f === 1 && lid === 1) return targetValues
    const out = {...targetValues}
    for (const k of Object.keys(targetValues)) {
      if (typeof targetValues[k] === 'number' && typeof (baseValues[k] ?? 0) === 'number') {
        const s = (browControl.test(k)||(withLids&&lidControl.test(k))) ? f*lid : f
        if(s===1)continue
        out[k] = +((baseValues[k] || 0) + s * (targetValues[k] - (baseValues[k] || 0))).toFixed(4)
      }
    }
    return out
  }

  function validAt(cScale, wScale, lid=1,withLids=false) {
    const vals = scaleCtrls(cScale,lid,withLids)
    const warp = scaleWarp(targetWarp, wScale)
    const cfg = safeShape(warp ? {...vals, character: warp} : vals)
    stage.supportKey = null
    stage.field.solve(cfg)
    skin.bind(stage.field, cfg, brushes)
    if (atlas) atlas.bind(stage.field, cfg, brushes)

    const stat=countFoldedTriangles(skin.conn,skin.rest,skin.shape,0.05)
    const bones=atlas?countBonePenetrations(skin,atlas):null
    const probe={cScale,wScale,lid,withLids,repair:skin.repair,staticFolds:stat,baseStaticFolds,bones,baseBones:atlas?baseBoneBad:null,poses:[]}
    tests.push(probe)
    if(stat>baseStaticFolds)return false
    // The rest nearest neighbour is a directional probe, not the deformed
    // surface. A thin positive projection alone does not imply collision.
    if(bones&&(bones.bad>baseBoneBad.bad+2||bones.minimum<Math.min(-.35,baseBoneBad.minimum-.1)||
       bones.thin>baseBoneBad.thin+Math.max(2,.015*bones.total)))return false
    const neutralShape = skin.shape.slice()
    for (let idx=0;idx<exprTests.length;idx++){
      const a=motion.evaluate(0,{...vals,...exprTests[idx],nod:0,roll:0,yaw:0,gazeX:0,gazeY:0},null,0,false)
      skin.pose(a,null,null,true)
      const now=countFoldedTriangles(skin.conn,neutralShape,skin.pos,-.15)
      const reference=baseExprFolds[idx]
      // Compare like expressions. At contact a blink can turn several hundred
      // triangles into the eye socket even in the untouched reference rig.
      const cross=countFoldedTriangles(skin.conn,posed[idx],skin.pos,-.15)
      probe.poses.push({reference,now,cross})
      if(now>reference+Math.max(12,Math.ceil(.12*reference))&&cross>12)return false
    }
    return true
  }

  const result = (c,w,l=1,withLids=false) => ({
    values:scaleCtrls(c,l,withLids),warp:scaleWarp(targetWarp,w),warpScale:w,ctrlScale:c,lidScale:l,
    checks:typeof __FORMA_TEST__!=='undefined'&&__FORMA_TEST__?tests:undefined
  })
  try {
    if(validAt(1,1))return result(1,1)
    // Start with a smaller residual field for skin clearance. Keep a positive
    // field during the search: removing it also disables local surface repair.
    for(const w of targetWarp?[1,.85,.60,.30]:[1]){
      if(w<1 && validAt(1,w))return result(1,w)
      const last=tests[tests.length-1]
      if(last.poses.length===1){
        // Blink and brow compression interact. Preserve the fitted canthi
        // first. Only reduce lid controls if brow-only changes fail.
        for(const [l,withLids] of [[.72,false],[.48,false],[.48,true],[.24,true],[0,true]]){
          if(validAt(1,w,l,withLids))return result(1,w,l,withLids)
        }
        // Repeating the same series for each residual has diminishing returns.
        if(w<=.85)break
      }
    }
    if(targetWarp&&validAt(1,0))return result(1,0)
    // General fallback contracts the rig and its residual field together.
    let lo=0,hi=1
    for(let i=0;i<6;i++){
      const mid=(lo+hi)*.5
      if(validAt(mid,targetWarp?mid:0))lo=mid
      else hi=mid
    }
    return result(lo,targetWarp?lo:0)
  } finally {
    skin.shape.set(savedShape)
    skin.pos.set(savedPos)
    stage.supportKey = null
  }
}
