// No production captures, learned weights, npm packages or browser required.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {turnAim} from '../src/lib/look-turn.js'
import {presenter} from '../src/lib/presenter.js'
import {ManualActions} from '../src/lib/manual-actions.js'
import {preserveSurface} from '../src/lib/triangle-care.js'

for (const angle of [-31,31,62]) {
  const at = t => turnAim(t, 0, .91, angle) / angle
  assert.ok(Math.abs(at(-.02)) < 1e-6 && at(0) < .005)
  assert.ok(Math.abs(at(.91)-1) < 1e-6)
  for (let i=0; i<91; i++) assert.ok(at(i/100) <= at((i+1)/100))
}
const cue = t => presenter(t, () => 0)
const first = cue(9.88)
for (const fps of [24, 60, 120]) {
  let previous=0, left=0, right=0
  for (let i=0; i<=15*fps; i++) {
    const {aimYaw,yaw} = cue(i/fps)
    const offset = aimYaw-yaw
    // Bounds on the scripted target relative to head yaw, in degrees.
    assert.ok(Math.abs(offset) < 9)
    assert.ok(Math.abs(previous-offset)*fps < 32)
    previous=offset
    left=Math.min(left,yaw)
    right=Math.max(right,yaw)
  }
  assert.ok(left < -27 && right > 27 && Math.abs(previous) < 1e-6)
}
assert.deepEqual(cue(9.88),first)
const actions = new ManualActions(), pose = {}
actions.play('pulse',50)
actions.sync(51,pose)
assert.ok(51-pose.pulse > 0 && 51-pose.pulse <= .086)
actions.play('pulse',51)
actions.sync(51.01,pose)
assert.ok(51.01-pose.pulse > .09)
actions.cancel('pulse',pose)
assert.ok(!actions.active && pose.pulse === -10)

const rest = new Float64Array([0,0,0, 1,0,0, 0,1,0])
const shape = rest.slice()
const rig = {rest, shape, n:3, conn:new Uint32Array([0,1,2])}
assert.equal(preserveSurface(rig).vertices,0)
assert.deepEqual(shape,rest)
shape[7]=-.1
assert.equal(preserveSurface(rig).vertices,3)
const [x,y,,a,b,,c,d] = shape
assert.ok((a-x)*(d-y)-(b-y)*(c-x)>0)
assert.ok(Math.abs(x+a+c-1)<1e-9 && Math.abs(y+b+d+.1)<1e-9)

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n')
const page = read('examples/Face-Lab-Standalone.html')
const mesh = page.match(/^const model = (\{.*\});$/m)
assert.ok(mesh)
const {rest:vertices, faces} = JSON.parse(mesh[1])
assert.equal(vertices.length,4507)
assert.equal(faces.length,4478)
assert.ok(faces.every(f=>f.length===4 && f.every(i=>Number.isInteger(i) && i>=0 && i<vertices.length)))
assert.equal(page,read('examples/face-lab.html')
  .replace('/* MESH */',()=>mesh[0])
  .replace('/* KERNEL */',()=>read('src/lib/facial-planes.js'))
  .replace('/* VIEW */',()=>read('examples/viewer.js')))
console.log('OK · coordinated turns, action timing, triangle correction, standalone demo')
