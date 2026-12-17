// Factorial reverse test. Test rows are absent from the calibration script.
// Each hidden skull code is repeated for every hairstyle at identical pose.
import fs from'node:fs'
import {hairStyles}from'../src/lib/groom-styles.js'
const series=process.env.SERIES||'v76'
const limit=series==='v75'?12:hairStyles.length
const subset=new Set((process.env.IDS||'').trim().split(/ +/).filter(Boolean).map(Number))
const set=process.env.SPLIT??'calib'
const cal={
 cA:{crown: .36, skullWidth: .35, occiput: .35},
 cB:{crown: .36, skullWidth:-.35, occiput:-.35},
 cC:{crown:-.36, skullWidth: .35, occiput:-.35},
 cD:{crown:-.36, skullWidth:-.35, occiput: .35},
}
const hold={
 hA:{crown: .51,skullWidth:-.27,occiput: .08},
 hB:{crown:-.23,skullWidth:-.54,occiput: .53},
 hC:{crown: .12,skullWidth: .48,occiput:-.43},
 hD:{crown:-.49,skullWidth: .17,occiput:-.32},
 hE:{crown: .27,skullWidth: .38,occiput: .39},
 hF:{crown:-.18,skullWidth:-.22,occiput:-.38},
}
const more={
 uA:{crown: .35,skullWidth:-.33,occiput:-.34,earUp:.26,temple:-.23,width:-.24,mandible:.11,zygoma:-.27,chin:.12,foreheadHeight:.32,crownVolume:.32},
 uB:{crown:-.23,skullWidth: .38,occiput:.39,earUp:-.22,temple:.49,width:.29,mandible:-.23,foreheadHeight:-.31,sideVolume:-.28},
 uC:{crown: .27,skullWidth: .22,occiput:-.33,ears:-.35,earTilt:.23,foreheadHeight:.27,spacing:.34,earScale:.24,width:-.31,crownVolume:-.24},
 uD:{crown:-.34,skullWidth:-.28,occiput: .29,earWidth:.36,earScale:-.14,lowerHeight:.31,zygoma:.34,foreheadHeight:-.21,sideVolume:.36},
}
// Eye spacing alone changes, independently of three measured dimensions.
const eyes={eA:{spacing:-.46},eB:{spacing:0},eC:{spacing:.46}}
const groups={eyes,calib:cal,hold,unseen:more,neutral:{zero:{}}}
const variants=groups[set]
const plan=[],root='qa/'+series+'/'+set
fs.mkdirSync(root,{recursive:true})
for(let groom=0;groom<limit;groom++){
 if(set==='eyes'&&![0,2,4,6,7,10].includes(groom))continue
 let i=0
 for(let[name,v]of Object.entries(variants)){
   const varied=set==='unseen'
   const row={angle:varied?[8,-10,13,-7][i]:0,v,base:3,groom,panY:varied?2:-3,zoom:varied?[1.,1.16,1.12,1.08][i]:set==='hold'?1.095:1.13,flags:{hair:true,specs:varied&&i<2}}
   plan.push([name+'g'+groom,row]);i++
 }
}
for(let [name,v]of Object.entries(variants))if(set!=='calib')plan.push([name+'-bare',{angle:0,v,base:3,flags:{hair:false,specs:false},zoom:1.095,panY:-3}])
fs.writeFileSync(root+'/plan.json',JSON.stringify({variants,plan},null,1))
fs.writeFileSync('build/'+series+'/'+set+'-jobs.json',JSON.stringify(plan.map(([id])=>({id,path:root+'/'+id+'.png',mask:true}))))
process.env.SITE=process.env.SITE||'build/refE'
process.env.OUT=series+'/'+set
process.env.W=process.env.W||(set==='hold'?'658':'730')
process.env.H=process.env.H||(set==='hold'?'756':'820')
const chosen=plan.filter(([id,row])=>(!subset.size||subset.has(row.groom??-1))&&(!fs.existsSync(root+'/'+id+'.png')||process.env.FORCE))
if(chosen.length){
 process.env.CASES=JSON.stringify(chosen);await import('./renders.mjs')
}
