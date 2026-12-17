// Calibrate head pose from the interior face. Do not include a hairline
// or a silhouette landmark in the list used for this second camera.
import fs from 'node:fs'
const poses=[]
const set=process.env.CLEAR?'headPlain':'headCameras',dir='qa/'+set
fs.mkdirSync(dir,{recursive:true})
for(let base of [3,4,0]){
 for(let angle of [-61,-46,-30,-15,0,15,30,46,61]){
   for(let pitch of [0,...(Math.abs(angle)===46||!angle?[-10,10]:[])]){
     const name='c'+base+'_'+angle+'_'+pitch
     poses.push([name,{base,angle,pitch,zoom:1.13,panY:-3,groom:6,flags:{hair:!process.env.CLEAR,specs:false},
       v:{lightAngle:-37,lightHeight:23,exposure:1.02}}])
   }
 }
}
process.env.OUT=set
process.env.W='648';process.env.H='738'
process.env.CASES=JSON.stringify(poses.filter(([name])=>process.env.REPLACE||!fs.existsSync(dir+'/'+name+'.png')))
fs.writeFileSync(dir+'/cases.json',JSON.stringify(poses))
if(JSON.parse(process.env.CASES).length)await import('./renders.mjs')
