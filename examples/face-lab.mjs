// Build an offline example from the CC0 MakeHuman hm08 base. Node 22, no packages.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const input = process.argv[2]
if (!input) throw new Error('Usage: node examples/face-lab.mjs ./base.obj (see README)')
const source = readFileSync(input, 'utf8').replaceAll('\r\n', '\n')
const digest = createHash('sha256').update(source).digest('hex')
if (digest !== '8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c')
  throw new Error('Expected the MakeHuman hm08 base.obj linked in the README. Download the raw file, not a webpage.')

const points = [], groups = new Map()
let current
for (const line of source.split('\n')) {
  if (line.startsWith('v ')) points.push(line.slice(2).trim().split(/\s+/).map(x => +x * 100))
  if (line.startsWith('g ')) {
    const key = line.slice(2).trim()
    if (!groups.has(key)) groups.set(key, [])
    current = groups.get(key)
  }
  if (line.startsWith('f ')) current.push(line.slice(2).trim().split(/\s+/).map(x => +x.split('/')[0] - 1))
}
// Match Forma's material frame. The mid-point between the two eye joints is the origin.
const mean = ids => [0, 1, 2].map(i => ids.reduce((s, id) => s + points[id][i], 0) / ids.length)
const origin = mean([...new Set(['joint-l-eye', 'joint-r-eye'].flatMap(g => groups.get(g).flat()))])
const vertices = points.map(p => p.map((x, i) => x - origin[i]))
const head = groups.get('body').filter(face => face.every(i => vertices[i][1] > -163 && Math.abs(vertices[i][0]) < 108))
const index = [...new Set(head.flat())], ids = new Map(index.map((id, i) => [id, i]))
const rest = index.map(id => vertices[id].map(n => +n.toFixed(3)))
const faces = head.map(face => face.map(i => ids.get(i)))
// Include the generic eye proxy surfaces, but exclude all other helper groups.
for (const group of ['helper-l-eye', 'helper-r-eye']) {
  const map = new Map()
  for (const face of groups.get(group)) faces.push(face.map(i => {
    if (!map.has(i)) map.set(i, rest.push(vertices[i].map(n => +n.toFixed(3))) - 1)
    return map.get(i)
  }))
}
if (rest.length < 2000 || faces.some(f => f.length !== 4)) throw new Error('Invalid base mesh')
const here = fileURLToPath(new URL('.', import.meta.url))
const load = file => readFileSync(join(here, file), 'utf8')
const page = load('face-lab.html')
  .replace('/* MESH */', () => 'const model = ' + JSON.stringify({rest, faces}) + ';')
  .replace('/* KERNEL */', () => load('../src/lib/facial-planes.js'))
  .replace('/* VIEW */', () => load('viewer.js'))
mkdirSync('qa', {recursive: true})
writeFileSync('qa/face-lab.html', page)
console.log('qa/face-lab.html ·', rest.length, 'vertices,', faces.length, 'quads')
