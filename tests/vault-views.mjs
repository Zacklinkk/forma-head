// Fixed head shape with changing hair, then changed shape without hair.
import fs from 'node:fs'
const out='qa/headTruth'
fs.mkdirSync(out,{recursive:true})
const rows=[]
const add=(name,v={},angle=0,groom,base=3)=>{
  const hair=groom!=null
  const climb=hair?[3,5].includes([0,1,0,0,0,0,1,2,3,4,3,5][groom])?1.13*552/405:groom===9?1.13*475/405:1.13:1.13
  const shift=hair?([8,10,11].includes(groom)?24:groom===9?38:0):0
  const zoom=climb/(1+shift*Math.cos(angle*Math.PI/180)/1525)
  rows.push([name,{base,angle,groom,v,zoom,panX:shift*Math.sin(angle*Math.PI/180),panY:shift===24?52:shift?-13:-3,flags:{hair,specs:false}}])
}
const plus={skullWidth:.42,crown:.43,foreheadHeight:.26,occiput:.31,earUp:.16}
const minus={skullWidth:-.45,crown:-.43,foreheadHeight:-.21,occiput:-.42,earUp:-.15}
for(const [nm,v]of [['m',{}],['wide',plus],['narrow',minus]])for(const a of [0,46,-53])add(nm+a,v,a)
for(const id of [6,1,0,2,4,3,5,7,8,9,10,11])add('g'+id,{},0,id)
add('wideHair',plus,0,4)
add('narrowHair',minus,0,4)
add('swept',{},44,3)
add('angled',{},-47,6)
add('baldF',{},0,undefined,4)
add('female',{},0,8,4)
add('coverF',{},26,7,4)
add('ponytail',{},-48,9,4)
for(const [j,r]of [[0,0],[1,1],[-1,-1]]){
  for(const [dy,az]of [[-9,-28],[8,12],[5,37],[-7,0]]){
   const c={skullWidth:.36*r,crown:.31*r,occiput:-.29*r,exposure:.89,lightAngle:33,lightHeight:41}
   add('check'+j+'a'+az,c,az,undefined,3)
   Object.assign(rows.at(-1)[1],{pitch:dy,panX:6.3,panY:3,zoom:1.05})
  }
}
for(const id of [0,6]){
  add('crop'+id,{},0,id)
  Object.assign(rows.at(-1)[1],{zoom:1.54,panY:-31})
}
add('cropBald')
Object.assign(rows.at(-1)[1],{zoom:1.64,panY:-32})
add('turned',{},43,undefined)
Object.assign(rows.at(-1)[1],{base:0,zoom:1.08,panY:8,pitch:4})
add('widerTemple',{temple:.47,skullWidth:.5,chin:-.2,width:.25,exposure:.95},4,undefined,0)
fs.writeFileSync(out+'/cases.json',JSON.stringify(rows))
process.env.OUT='headTruth'
process.env.CASES=JSON.stringify(rows.filter(([key])=>process.env.REPLACE||!fs.existsSync(out+'/'+key+'.png')))
process.env.W='730';process.env.H='820'
if(JSON.parse(process.env.CASES).length)await import('./renders.mjs')
