// Geometry-only fixtures. They test view gating and routing, not accuracy on people.
import assert from 'node:assert/strict'
import {profileHair,refineHairWithSideViews} from '../src/photo/match-hair.js'

function profile(style,side=1,u=54){
 const w=4*u,h=3*u,nose=side>0?3.58*u:.42*u,eye=1.18*u
 const points=Array.from({length:10},()=>[nose,eye])
 points[6][1]=eye+u
 points[8][0]=nose-1.6*side*u
 const classes=new Uint8Array(w*h)
 for(let y=0;y<h;y++){
   const v=(y+.5-eye)/u
   for(let x=0;x<w;x++){
     const z=side*(nose-x-.5)/u
     let inside=z>=1.08&&z<1.86
     if(style==='high'){
       inside=(v<.46&&inside)||(z>=2.14&&z<2.63)
     }else if(style==='low'){
       if(v>.29)inside=z>1.64&&z<2.16
     }else if(style==='bob'){
       if(v>.52)inside=false
     }else if(style==='loose'){
       inside=z>1.03&&z<2.31
     }
     if(inside)classes[y*w+x]=1
   }
   // Isolated classification noise at the far edge is not a ponytail.
   classes[y*w+(side>0?u>>1:w-1-(u>>1))]=1
 }
 return {profile:true,points,parts:{w,h,classes},w,h}
}
const front=(hair,bang=65)=>({hair,ranked:[9,11,17].map(id=>({id,score:.71})),metrics:{width:81,bang,length:.23}})
const route=(hair,views,bang)=>refineHairWithSideViews(front(hair,bang),[{},...views],true).hair
for(const mirror of [-1,1])for(const span of [36,54,99]){
 const top=profile('high',mirror,span),low=profile('low',mirror,span)
 assert(profileHair(top).arch>.5)
 assert.equal(profileHair(low).arch,0)
 assert.equal(route(11,[top]),9)
 assert.equal(route(11,[top],30),17)
 assert.equal(route(9,[low]),11)
 assert.equal(route(9,[top,low]),9)
 assert.equal(route(11,[{...top,synthetic:true}]),11)
 assert.equal(route(9,[{...low,pose:{pitch:33}}]),9)
 assert.equal(route(9,[profile('bob',mirror,span)]),9)
 assert.equal(route(10,[profile('loose',mirror,span)]),10)
 assert.equal(profileHair({...top,points:top.points.slice(0,5)}),null)
}
assert.equal(profileHair(profile('low',1,19)),null)
assert.equal(profileHair({...profile('low'),points:Array.from({length:10},()=>[0,1])}),null)
assert.equal(route(11,[{...profile('high'),profile:false,pose:{yaw:25}}]),11)
console.log('Hair profile masks: mirrored, sampled, cropped, sparse, conflicting and synthetic views checked')
