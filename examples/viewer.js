// The build script inlines the mesh and the editor's facial-planes.js above this file.
const $ = id => document.getElementById(id)
const controls = [
  ['malarTurn', '颧部转折', -22], ['cheekTurn', '颊部转折', -49],
  ['jawTurn', '下颌转折', -79], ['ramusWidth', '下颌角外展', -71],
  ['ramusDepth', '下颌角前后', -71], ['jawTaper', '下颌收束', -90]
]
// A single Catmull–Clark pass to round the public, low-poly control mesh.
function refine({rest, faces}) {
  const count = rest.length, facesAt = rest.map(() => []), rings = rest.map(() => [])
  const midpoint = arr => [0,1,2].map(i => arr.reduce((s, p) => s + p[i], 0) / arr.length)
  const centers = faces.map(face => midpoint(face.map(i => rest[i])))
  const edges = new Map(), key = (i,j) => Math.min(i,j) * count + Math.max(i,j)
  const edgeId = (i,j) => edges.get(key(i,j)).id
  faces.forEach((face, k) => face.forEach((i,a) => {
    const j = face[(a+1)%4], id = key(i,j)
    if (!edges.has(id)) {
      edges.set(id, {i, j, near: [], id: count + centers.length + edges.size})
      rings[i].push(j); rings[j].push(i)
    }
    edges.get(id).near.push(centers[k])
    facesAt[i].push(centers[k])
  }))
  const smoothed = rest.map((p,i) => {
    const n = rings[i].length
    if (n !== facesAt[i].length || n < 3) return p
    const F = midpoint(facesAt[i]), N = midpoint(rings[i].map(j => rest[j]))
    return p.map((x,d) => (F[d] + N[d] + (n-2)*x) / n)
  })
  const rows = [...smoothed, ...centers]
  for (const {i, j, near} of edges.values())
    rows.push(midpoint([rest[i], rest[j], ...(near.length===2 ? near : [])]))
  const triangles = [], lines = []
  faces.forEach((q, f) => q.forEach((i,a) => {
    const j = edgeId(i,q[(a+1)%4]), k = count+f, l = edgeId(i,q[(a+3)%4])
    triangles.push(i,j,k, i,k,l)
    lines.push(i,j, j,k, k,l, l,i)
  }))
  return {rest: new Float32Array(rows.flat()), triangles: new Uint32Array(triangles), lines: new Uint32Array(lines)}
}
// Exact planar crop keeps the neck rim level when the head is rotated or exported.
function trim({rest, triangles, lines}, y=-134) {
  const rows=[], corners=[], net=[], index=new Map()
  function at(a,b=a) {
    const key=Math.min(a,b)*rest.length+Math.max(a,b)
    if(index.has(key)) return index.get(key)
    const t=a===b?0:(y-rest[a*3+1])/(rest[b*3+1]-rest[a*3+1])
    const id=rows.length/3
    for(let k=0;k<3;k++) rows.push(rest[3*a+k]*(1-t)+rest[3*b+k]*t)
    index.set(key,id)
    return id
  }
  const inside=i=>rest[i*3+1] > y
  for(let i=0;i<triangles.length;i+=3) {
    const polygon=[]
    for(let j=0;j<3;j++) {
      const a=triangles[i+j], b=triangles[i+(j+1)%3]
      if(inside(a)) polygon.push(at(a))
      if(inside(a)!==inside(b)) polygon.push(at(a,b))
    }
    for(let j=1;j+1<polygon.length;j++) corners.push(polygon[0],polygon[j],polygon[j+1])
  }
  for(let i=0;i<lines.length;i+=2){
    const a=lines[i],b=lines[i+1]
    if(inside(a)||inside(b)) net.push(inside(a)?at(a):at(a,b),inside(b)?at(b):at(a,b))
  }
  return {rest:new Float32Array(rows),triangles:new Uint32Array(corners),lines:new Uint32Array(net)}
}
const {rest, triangles, lines} = trim(refine(model))
const pos = new Float32Array(rest), normals = new Float32Array(rest.length)
const params = {}, inputs = []
let active = 1, yaw = 45, original = false, wire = false
function deform() {
  const frame = {leftPlane: sideAmounts(params,-1), rightPlane: sideAmounts(params,1)}
  pos.set(rest)
  for (let i=0;i<pos.length;i+=3) planes(frame, rest[i], rest[i+1], rest[i+2], pos, i)
}
function surfaceNormals(p) {
  normals.fill(0)
  for(let i=0;i<triangles.length;i+=3) {
    const a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    for(const j of [a,b,c]){
      normals[j]+=y*w-z*v;normals[j+1]+=z*u-x*w;normals[j+2]+=x*v-y*u
    }
  }
}

const canvas = $('view')
const gl = canvas.getContext('webgl2', {alpha:true, antialias:true})
if (!gl) {
  $('err').hidden=false
  $('err').textContent='三维视图需要 WebGL 2，请启用浏览器硬件加速后重试。'
  throw Error('WebGL 2 unavailable')
}
const program=gl.createProgram()
function attach(kind,code) {
  const s=gl.createShader(kind)
  gl.shaderSource(s,code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
}
attach(gl.VERTEX_SHADER,`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
uniform vec2 angle,scale;
out vec3 N,local;
vec3 turn(vec3 p){
  return vec3(angle.x*p.x+angle.y*p.z,p.y,-angle.y*p.x+angle.x*p.z);
}
void main(){
  N=turn(normalize(normal)); local=pos;
  vec3 q=turn(pos+vec3(0.,23.,68.));
  gl_Position=vec4(q.xy*scale,-q.z*.0035,1.);
}`)
attach(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec3 N,local;
uniform float cut;
uniform int net;
out vec4 color;
void main(){
  vec3 n=normalize(N);
  float key=max(0.,dot(n,normalize(vec3(-.54,.67,.51))));
  float rim=pow(1.-abs(n.z),3.);
  float fill=max(0.,dot(n,normalize(vec3(.84,.25,-.31))));
  float scatter=.48+.085*n.y+.35*key+.13*fill;
  vec3 c=vec3(.985,.962,.93)*scatter+vec3(.12,.17,.20)*(.24+rim*.56);
  c=mix(c,vec3(.13,.37,.36),float(net)*.72);
  float h=abs(local.y-cut),w=max(.32,fwidth(local.y));
  c=mix(c,vec3(.016,.49,.45),1.-smoothstep(.52,.52+w,h));
  color=vec4(c,1.);
}`)
gl.linkProgram(program)
if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
gl.useProgram(program)
gl.enable(gl.DEPTH_TEST)
const bind = (data,slot) => {
  const b = gl.createBuffer()
  const type = slot == null ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER
  gl.bindBuffer(type,b); gl.bufferData(type,data,slot==null?gl.STATIC_DRAW:gl.DYNAMIC_DRAW)
  if (slot!=null) {
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot,3,gl.FLOAT,false,0,0)
  }
  return b
}
const points=bind(pos,0),norms=bind(normals,1),faces=bind(triangles),mesh=bind(lines)
const uniform=k=>gl.getUniformLocation(program,k)
function fitCanvas(el){
  const ratio=Math.min(devicePixelRatio||1,2)
  const w=Math.round(el.clientWidth*ratio),h=Math.round(el.clientHeight*ratio)
  if (el.width!==w || el.height!==h) {el.width=w;el.height=h}
  return [w,h]
}
function draw() {
  const [w,h]=fitCanvas(canvas)
  const span = Math.max(h<500 ? 354 : 361, 252*h/w)
  gl.viewport(0,0,w,h)
  gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
  gl.uniform2f(uniform('scale'),2*h/(span*w),2/span)
  const rad=yaw*Math.PI/180
  gl.uniform2f(uniform('angle'),Math.cos(rad),Math.sin(rad))
  gl.uniform1f(uniform('cut'),controls[active][2])
  gl.uniform1i(uniform('net'),0)
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces)
  gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_INT,0)
  gl.disable(gl.POLYGON_OFFSET_FILL)
  if (wire) {
    gl.uniform1i(uniform('net'),1);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh)
    gl.drawElements(gl.LINES,lines.length,gl.UNSIGNED_INT,0)
  }
  $('degrees').textContent=Math.round(yaw)+'°'
  for(const button of document.querySelectorAll('[data-pose]'))
    button.setAttribute('aria-pressed',String(Math.abs(yaw-Number(button.dataset.pose))<.5))
}

// Draw true plane/triangle intersections. Keep the front and sides, omit the back of the skull.
function plot(){
  const el=$('plot'),ctx=el.getContext('2d'),[w,h]=fitCanvas(el),d=w/el.clientWidth
  ctx.setTransform(d,0,0,d,0,0)
  const W=w/d,H=h/d, cut=controls[active][2]
  ctx.clearRect(0,0,W,H)
  const scale=Math.min((W-20)/180,(H-9)/84), top=active<2?40:28
  ctx.lineWidth=1;ctx.strokeStyle='#e0e8e7'
  ctx.beginPath()
  for(let i=-4;i<=4;++i){ctx.moveTo(W/2+20*i*scale,0);ctx.lineTo(W/2+20*i*scale,H)}
  for(let i=0;i<=6;++i){ctx.moveTo(0,i*20*scale);ctx.lineTo(W,i*20*scale)}
  ctx.stroke()
  function trace(p,base){
    ctx.beginPath()
    // Keep the widest connected section. Separate loops can cross the mouth and eyes.
    const byEdge=new Map(), edges=[], walked=new Set()
    for(let i=0;i<triangles.length;i+=3) {
      let prev=null
      for(let k=0;k<3;++k){
        const a=triangles[i+k]*3,b=triangles[i+(k+1)%3]*3
        if((p[a+1]<cut)===(p[b+1]<cut)) continue
        const key=Math.min(a,b)*p.length+Math.max(a,b)
        if(!byEdge.has(key)){
          const u=(cut-p[a+1])/(p[b+1]-p[a+1])
          byEdge.set(key,{x:p[a]+(p[b]-p[a])*u,z:p[a+2]+(p[b+2]-p[a+2])*u,neighbors:[]})
        }
        const here=byEdge.get(key)
        if(prev){prev.neighbors.push(here);here.neighbors.push(prev);edges.push([prev,here])}
        prev=here
      }
    }
    let outer,span=0
    for(const point of byEdge.values()){
      if(walked.has(point)) continue
      const stack=[point],loop=new Set()
      let lo=Infinity,hi=-Infinity
      while(stack.length){
        const v=stack.pop()
        if(walked.has(v))continue
        walked.add(v);loop.add(v)
        lo=Math.min(lo,v.x);hi=Math.max(hi,v.x)
        stack.push(...v.neighbors)
      }
      if(hi-lo>span){span=hi-lo;outer=loop}
    }
    for(const [a,b] of edges) if(outer?.has(a)) {
      ctx.moveTo(W/2+a.x*scale,4+(top-a.z)*scale)
      ctx.lineTo(W/2+b.x*scale,4+(top-b.z)*scale)
    }
    ctx.setLineDash([]);ctx.lineWidth=base?1.8:2.45;ctx.lineCap='round'
    ctx.strokeStyle=base?'#859593':'#087873'
    ctx.stroke()
  }
  trace(rest,true);if(!original)trace(pos,false)
  $('section').textContent=controls[active][1]+' · 俯视'
}
function refresh(){
  deform()
  const p=original?rest:pos
  surfaceNormals(p)
  for (const [buffer,values] of [[points,p],[norms,normals]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,values)
  }
  inputs.forEach(({key,row,slider,value},i)=>{
    row.classList.toggle('current',i===active)
    const n=params[key]||0
    slider.value=Math.round(n*100)
    value.value=(n>0?'+':'')+n.toFixed(2)
  })
  $('compare').setAttribute('aria-pressed',String(original))
  $('compare').textContent=original?'返回调整后':'查看初始'
  $('save').disabled=original
  plot();draw()
}
controls.forEach(([key,name],i)=>{
  const row=document.createElement('label'),slider=document.createElement('input')
  row.className='row'
  slider.type='range';slider.min=-100;slider.max=100;slider.step=1
  slider.setAttribute('aria-label',name)
  const caption=document.createElement('span'), value=document.createElement('output')
  caption.textContent=name;row.append(caption,slider,value)
  slider.oninput=()=>{original=false;active=i;params[key]=Number(slider.value)/100;refresh()}
  slider.onfocus=()=>{active=i;refresh()}
  $('settings').append(row);inputs.push({key,row,slider,value})
})
$('wire').onclick=()=>{wire=!wire;$('wire').setAttribute('aria-pressed',String(wire));draw()}
$('compare').onclick=()=>{original=!original;refresh()}
$('reset').onclick=()=>{
  for (const {key} of inputs) params[key]=0
  active=1;original=false;wire=false;yaw=45
  $('wire').setAttribute('aria-pressed','false');refresh()
}
for (const b of document.querySelectorAll('[data-pose]')) b.onclick=()=>{yaw=Number(b.dataset.pose);draw()}
let origin
canvas.onpointerdown = e=>{
  canvas.setPointerCapture(e.pointerId)
  origin=[yaw,e.clientX]
}
canvas.onpointermove = e=>{
  if(!origin||!canvas.hasPointerCapture(e.pointerId)) return
  yaw=((origin[0]+(e.clientX-origin[1])*.56+540)%360)-180;draw()
}
canvas.onlostpointercapture=()=>{origin=null}
$('save').onclick=()=>{
  const rows=['# Forma | MakeHuman hm08 CC0 | Head study | millimetres','o FaceLab']
  for(let k=0;k<pos.length;k+=3) rows.push('v '+[pos[k],pos[k+1],pos[k+2]].map(c=>c.toFixed(4)).join(' '))
  for(let i=0;i<triangles.length;i+=3) rows.push('f '+[triangles[i]+1,triangles[i+1]+1,triangles[i+2]+1].join(' '))
  const a=document.createElement('a')
  a.download='Forma-Head.obj'
  a.href=URL.createObjectURL(new Blob([rows.join('\n')+'\n'],{type:'text/plain'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
params.cheekTurn=.83
refresh()
new ResizeObserver(()=>{draw();plot()}).observe(canvas)
