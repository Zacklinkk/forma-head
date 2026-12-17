import {gunzipSync} from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire}from'node:module'
const require=createRequire(import.meta.url)
const {PNG}=require('../node_modules/playwright-core/lib/utilsBundle.js')
const sub=process.env.LABBASE||'.'
const moduleAt=name=>import(path.resolve(sub,'src',name+'.js'))
export const [rigAPI,models,head,projection,solver,artist,limits,photoView,sensors,renderTest]=await Promise.all(['rig','photo/model','photo/head-fit','photo/head-surface','photo/solver','lib/artist','limits','photo/head-view','photo/head-scan','photo/refine'].map(moduleAt))
export const read=k=>JSON.parse(fs.readFileSync(k))
const open=k=>rigAPI.decodeData(new Uint8Array(gunzipSync(fs.readFileSync(sub+'/build/'+k+'.bin'))).buffer)
export const model=models.hydrate(JSON.parse(gunzipSync(fs.readFileSync(sub+'/build/photo.bin'))))
export const rig=new rigAPI.Rig(open('face')),vol=new rigAPI.Volume(open('fields')),shell=projection.surface(rig,vol)
export const baseline={...artist.second.values,...artist.revision,oralSupport:.91}
export function getVertices(q=baseline,scl=[]){
 const c=limits.safeShape(q);vol.solve(c);rig.bind(vol,c,scl)
 return rig.shape.slice()
}
const look=await moduleAt('photo/read')
export const labDir='build/v75/'+(process.env.CAPTURE||'data')
const db=fs.existsSync(labDir+'/results.json')?read(labDir+'/results.json'):{}
export function getPhoto(key,usePixels=true,synthetic=false){
 const z=db[key]
 if(!z?.obs)return null
 const p={...z.obs,synthetic,id:key}
 if(z.part)p.parts={...z.part,classes:fs.readFileSync(labDir+'/'+key+'.bin')}
 if(usePixels){
   const file=z.keep?labDir+'/'+key+'.png':z.path
   const {width,height,data}=PNG.sync.read(fs.readFileSync(file))
   if(width===p.w&&height===p.h)p.rgba=data
 }
 p.pose=models.headPose(model,p)
 if(p.rgba&&p.parts&&Math.abs(p.pose.yaw)<24&&!synthetic){
   p.image={getContext:()=>({getImageData:()=>({data:p.rgba})})}
   p.plane=look.imagePlane(p,p.parts)
   p.appearance=look.readAppearance(p.plane)
 }
 return p
}
const fixed=x=>+x.toFixed(4)
export function recover(images,start=baseline,options={}){
 const enabled=options.enabled??[true,true,true,true,false,true]
 const q=solver.fit(model,images,start,{start:'current',asymmetry:options.asymmetry??false,regions:[...enabled.slice(0,4),true]})
 const h=head.solveHead(model,shell,q,images,start,{enabled:enabled[5],asymmetry:options.asymmetry??false,rest:options.rest??shell.base,prior:options.prior,hairPrior:options.hairPrior})
 const settings=solver.mixFit(start,q,1,enabled)
 const regions=solver.inspect(model,q,settings)
 const views=h.views.map((v,i)=>({id:images[i].id,synthetic:v.synthetic,yaw:fixed(v.L.yaw),pitch:fixed(v.L.pitch),mag:fixed(v.L.mag),tags:v.tags,
    forehead:v.L.forehead?.filter(Boolean)?.length,top:v.obs.filter(a=>a.kind==='skin'&&a.zone==='top').length,
    pose:q.post[i],origin:q.views[i].origin,scale:q.views[i].mag,
    facialPx:regions[i].averages.map(r=>r==null?null:fixed(r*regions[i].mag)),outlinePx:h.after[i].pixels}))
 return {q,h,settings,views}
}
export function distances(a,b,i){
 return Math.hypot(a[3*i]-b[3*i],a[3*i+1]-b[3*i+1],a[3*i+2]-b[3*i+2])
}
export function areas(P,F=rig.conn){
 const W=new Float64Array(P.length/3)
 for(let j=0;j<F.length;j+=3){
  const a=3*F[j],b=3*F[j+1],c=3*F[j+2]
  const x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2],u=P[c]-P[a],v=P[c+1]-P[a+1],w=P[c+2]-P[a+2]
  const area=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/6
  W[a/3]+=area;W[b/3]+=area;W[c/3]+=area
 }
 return W
}
export function score(pred,truth,ref,W){
 let output={}
 const zones={cap:(x,y,z)=>y>49,behind:(x,y,z)=>y> -49&&y<=49&&z< -116,upper:(x,y,z)=>y>18||y> -49&&z< -116,ear:(x,y,z)=>x>63&&z<-50&&z> -114&&y<15&&y>-48,
 face:(x,y,z)=>y<=45&&y>-112&&z>-29,overall:(x,y,z)=>y>=-102}
 for(let [region,select] of Object.entries(zones)){
   let area=0,d=0,d2=0,peak=0
   for(let j=0;j<W.length;j++){
     const i=j*3
     if(!select(Math.abs(ref[i]),ref[i+1],ref[i+2]))continue
     const r=distances(pred,truth,j)
     area+=W[j];d+=r*W[j];d2+=r*r*W[j];peak=Math.max(peak,r)
   }
   output[region]={mean:fixed(d/area),rms:fixed(Math.sqrt(d2/area)),max:fixed(peak)}
 }
 return output
}
export function dimensions(P){
 let top=0,span=0,z0=0,z1=0
 for(let i=0;i<P.length;i+=3){
  const y=P[i+1]
  if(y>22){span=Math.max(span,Math.abs(P[i]));top=Math.max(top,y)}
  if(y>-35&&y<60){z0=Math.min(z0,P[i+2]);z1=Math.max(z1,P[i+2])}
 }
 return {top:fixed(top),breadth:fixed(span*2),back:fixed(-z0),length:fixed(z1-z0)}
}
