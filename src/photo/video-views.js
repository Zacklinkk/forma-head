import {portrait} from './locate.js'
import {headPose} from './model.js'
import {profileImage} from './views.js'

// Laplacian edge variance on central ROI to reject motion-blurred video frames during head turns.
function sharpnessScore(canvas) {
  const w = canvas.width, h = canvas.height
  const x0 = (w * 0.22) | 0, y0 = (h * 0.16) | 0
  const rw = Math.max(32, (w * 0.56) | 0), rh = Math.max(32, (h * 0.68) | 0)
  const data = canvas.getContext('2d', {willReadFrequently: true}).getImageData(x0, y0, rw, rh).data
  const gray = new Float32Array(rw * rh)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
  }
  let sum = 0, sum2 = 0, cnt = 0
  for (let y = 1; y < rh - 1; y += 2) {
    for (let x = 1; x < rw - 1; x += 2) {
      const k = y * rw + x
      const lap = 4 * gray[k] - gray[k - 1] - gray[k + 1] - gray[k - rw] - gray[k + rw]
      sum += lap; sum2 += lap * lap; cnt++
    }
  }
  if (!cnt) return 0
  const mean = sum / cnt
  return Math.max(0, sum2 / cnt - mean * mean)
}

function seekVideo(video, timeSec) {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      if (video.readyState < 2 || video.seeking || Math.abs(video.currentTime-timeSec)>.1) return
      cleanup(); resolve()
    }
    const onError = () => { cleanup(); reject(new Error('视频帧解码失败')) }
    const timer=setTimeout(()=>{cleanup();reject(new Error('视频定位超时，请换一段可逐帧读取的视频。'))},4500)
    function cleanup() {
      clearTimeout(timer)
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
      video.removeEventListener('loadeddata', onSeeked)
    }
    video.addEventListener('seeked', onSeeked)
    video.addEventListener('loadeddata', onSeeked)
    video.addEventListener('error', onError, {once: true})
    video.currentTime = timeSec
  })
}

export async function extractVideoViews(model, file, {hasFront = false, status = () => {}, closed = () => false, maxFrames = 18} = {}) {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const capture=Object.freeze({})
  const remember=(frame,sharp)=>{
    profileCandidates.push({frame,sharp})
    profileCandidates.sort((a,b)=>b.sharp-a.sharp)
    if(profileCandidates.length>3)profileCandidates.pop().frame.width=0
  }

  const items = [null, null, null, null]
  const scores = [Infinity, Infinity, Infinity, Infinity]
  const profileCandidates = []
  const dispose=()=>{
    for (const it of items)if(it?.image)it.image.width=0
    for (const it of profileCandidates)it.frame.width=0
  }

  try {
    await new Promise((resolve, reject) => {
      const fail=()=>{finish();reject(new Error('浏览器无法解码这段视频，请试试 H.264 编码的 MP4 或 WebM。'))}
      const timer=setTimeout(fail,10000)
      function finish(){clearTimeout(timer);video.onloadedmetadata=video.onerror=null}
      video.onloadedmetadata=()=>{finish();resolve()}
      video.onerror=fail
      video.src=url
    })
    if(!Number.isFinite(video.duration)||video.duration<.25)throw Error('视频太短或没有可读的时长，请选择一段完整的转头视频。')
    const duration=Math.min(18,video.duration)
    const vw = video.videoWidth, vh = video.videoHeight
    if (!vw || !vh) throw Error('视频画面尺寸无效。')
    const scale = Math.min(1, 1440 / Math.max(vw, vh))
    const cw = Math.round(vw * scale), ch = Math.round(vh * scale)
    const count = Math.max(8, Math.min(maxFrames, Math.round(duration * 4.5)))

    for (let k = 0; k < count; k++) {
      if (closed()) { dispose(); return null }
      status(k + 1, count)
      const t = duration * (0.04 + 0.92 * (k / Math.max(1, count - 1)))
      await seekVideo(video, t)
      await new Promise(r => setTimeout(r, 0))
      const frame = document.createElement('canvas')
      frame.width = cw; frame.height = ch
      frame.getContext('2d', {willReadFrequently: true}).drawImage(video, 0, 0, cw, ch)
      const sharp = sharpnessScore(frame)
      const blurPenalty = sharp < 35 ? 16 : sharp < 85 ? 5.5 : -Math.min(4.5, Math.log1p(sharp) * 0.65)

      let d = null
      try {
        d = await portrait(frame, null, false)
        if (d.image && d.image !== frame) frame.width = 0
      } catch {
        // Extreme ~80-90 deg head turn often occludes the far eye; save sharpest frames for profile silhouette fallback
        remember(frame,sharp)
        continue
      }

      if(d.candidates>1){(d.image||frame).width=0;continue}
      const canvas = d.image || frame
      const pose = headPose(model, d), yaw = Math.abs(pose.yaw)
      const eye = Math.hypot(d.points[468][0] - d.points[473][0], d.points[468][1] - d.points[473][1])
      const e = d.expression || {}
      const exprPen = 14 * (e.jawOpen || 0) + 5 * ((e.eyeBlinkLeft || 0) + (e.eyeBlinkRight || 0))
      const slot = yaw <= 16 ? 0 : (yaw >= 19 && Math.abs(pose.rough) <= 76) ? (pose.yaw < 0 ? 1 : 2) : -1
      if (slot < 0) {
        if (Math.abs(pose.rough) > 68) remember(canvas,sharp)
        else canvas.width = 0
        continue
      }
      const targetYaw = slot === 0 ? 0 : 40
      const score = Math.abs(yaw - targetYaw) + 0.55 * Math.abs(pose.pitch) + exprPen + blurPenalty + Math.min(10, 210 / Math.max(1, eye))
      if (score >= scores[slot]) { canvas.width = 0; continue }
      if (items[slot]) items[slot].image.width = 0
      items[slot] = {
        ...d, image: canvas, file, pose, synthetic: false,
        capture, fromVideo: true, iw: cw, ih: ch,
        original: structuredClone(d.points)
      }
      scores[slot] = score
    }

    // Evaluate top 3 sharpest extreme-turn candidate frames for true 90-deg lateral profile!
    profileCandidates.sort((a, b) => b.sharp - a.sharp)
    for (let idx = 0; idx < profileCandidates.length; idx++) {
      const {frame} = profileCandidates[idx]
      if (!items[3] && idx < 3 && !closed()) {
        try {
          const prof = await profileImage(frame, false)
          if (prof) {
            items[3] = {...prof, file, capture, fromVideo: true, iw: cw, ih: ch}
            continue
          }
        } catch {}
      }
      frame.width = 0
    }

    if(closed()){dispose();return null}
    if (!items[0] && !hasFront) throw Error('视频中未检出清晰的正面帧，请从正脸开始缓慢左右转头拍摄 3~5 秒。')
    if (!items.slice(0, 4).some(Boolean)) throw Error('视频中未检出有效的转头多视角帧。')
    return {
      front: items[0],
      sides: items.slice(1, 3).filter(Boolean),
      profile: items[3],
      aux: null,
      total: count,
      fromVideo: true,
      dispose
    }
  } catch (e) {
    for (const c of profileCandidates) c.frame.width = 0
    dispose()
    throw e
  } finally {
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
