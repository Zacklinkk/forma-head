import {smooth} from '../rig.js'

// Match the vertex shader in fibers.js. Input q is in world millimetres.
// Drape toward the stationary shoulders while the collar follows the neck.
export function onShoulder(q,x,y,z,restY,zone,cloth){
 const w=smooth(82,245,-restY)*(zone<2.5?.88:.58)
 q.x+=(x-q.x)*w;q.y+=(y-q.y)*w;q.z+=(z-q.z)*w
 const t=-q.y
 if(t<=85)return q
 const sign=zone<1.5?1:-1
 const push=cloth.depth(q.x,t,zone>=1.5)+5.35-sign*(q.z+94.)
 q.z+=sign*smooth(85,129,t)*.5*(push+Math.sqrt(push*push+48.))
 return q
}
