// Diagnostic view of the live centre lines. Use the same scalp fit, spring
// texture and garment contacts as the beauty pass, without exporting overlays.
import * as T from 'three'
import {seeded}from '../rig.js'
import {fiberVS}from './fibers.js'
import {custom}from '../shaders.js'
const pigment=`
 varying vec2 tc;
 uniform float drift,hairBoundary,aspectPX;
 void main(){
  if(gl_FragCoord.x<=hairBoundary*aspectPX)discard;
  float t=tc.y;
  vec3 base=mix(vec3(.006,.29,.39),vec3(.011,.58,.55),smoothstep(.03,.48,t));
  base=mix(base,vec3(.93,.41,.054),smoothstep(.51,.95,t));
  // The moving mark always runs from the follicle toward the free end.
  float f=1.-smoothstep(.018,.078,abs(t-drift));
  vec3 mark=mix(base,vec3(.993,.873,.383),.93*f);
  gl_FragColor=vec4(mark,1.);
 }`
export function inspectGuides(packed,source,uniforms,density=1){
 const {cap,kind=0,guides}=packed.head,random=seeded(508745),meta=packed.style
 const g=new T.BufferGeometry(),bins=[[],[],[],[],[]]
 const budget=[565,1420,545,433,493,493][kind]*[.41,1,3.65][density]
 let shown=0
 let a=cap
 for(let j=0;j<guides;j++){
   const n=meta[j*7],root=a*3,z=packed.points[root+2]*.01,
     y=packed.points[root+1]*.01,x=Math.abs(packed.points[root]*.01)
   let region=z<-120?3:x>49&&y<64?2:1
   // Group long locks by the point where they leave the skull, not only
   // the root. A centre part can supply both temples and the entire back.
   if((kind===2||kind===3)&&packed.zones[j]){
     let k=(a+Math.floor(.52*n))*3
     region=packed.points[k+2]<-12700?3:Math.abs(packed.points[k])>5700?2:1
   }
   // Keep complete paths when viewing all regions. Split a tied
   // strand at the elastic for regional inspection only. The same
   // selection bit on each side prevents disjoint tails.
   const start=cap+(a-cap)*2,pick=random()<budget/guides
   if(pick)shown++
   if(packed.zones?.[j]===3){
     const split=Math.round(packed.joins[j]*(n-1)/65535)
     bins[region].push({start,n:split+1,pick})
     bins[4].push({start:start+2*split,n:n-split,pick})
   }else bins[region].push({start,n,pick})
   a+=n
 }
 const index=[],ids=[],part=[]
 for(let j=1;j<=4;j++){
   let start=index.length
   const subset=bins[j].filter(o=>o.pick)
   for(const {start:p,n}of subset){
     for(let k=0;k<n;k++){
       const o=ids.length*2
       ids.push(p+k*2)
       if(k)index.push(o-2,o-1,o,o,o-1,o+1)
     }
   }
   part.push({start,count:index.length-start,total:bins[j].length,sampled:subset.length})
 }
 g.setIndex(index)
 const attrs=source.attributes
 const columns=['position','direction','normal','uv','strand','zone','dynamics','follicle']
 for(const key of columns)g.setAttribute(key,new T.BufferAttribute(new Float32Array(ids.length*2*attrs[key].itemSize),attrs[key].itemSize))
 function transfer(set){
  for(let key of set){
   const s=attrs[key],w=s.itemSize,d=g.attributes[key],p=s.array
   for(let j=0;j<ids.length;j++){
    const i=ids[j]*w
    for(let k=0;k<w;k++){
      const f=key==='normal'||key==='position'?.5*(p[i+k]+p[i+k+w]):p[i+k]
      d.array[2*w*j+k]=key==='uv'&&k===0?-1:f
      d.array[2*w*j+k+w]=key==='uv'&&k===0?1:f
    }
   }
   d.needsUpdate=true
  }
 }
 transfer(columns)
 const shader=custom({...uniforms,drift:{value:0},pathRadius:{value:[1.16,1,.64][density]}},fiberVS,pigment,{side:T.DoubleSide,defines:{GUIDE:'1'}})
 const item=new T.Mesh(g,shader)
 item.userData.guideSources=ids
 item.name='Guide paths';item.frustumCulled=false;item.userData.noExport=true
 let time=0
 return {item,part,density,shown,total:guides,
   update(which,dt,live){
     item.visible=!!which
     if(!which)return
     const focus=part[which-2]
     g.setDrawRange(focus?.start??0,focus?.count??index.length)
     if(live)time=(time+Math.min(.115,dt||0)*.46)%1
     shader.uniforms.drift.value=live?time:-1
   },
   sync(){transfer(['position','normal','direction'])},
   dispose(){item.removeFromParent();g.dispose();shader.dispose()}}
}
