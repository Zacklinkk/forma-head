import fs from 'node:fs'
const root='qa/v75/oracle'
fs.mkdirSync(root,{recursive:true})
const variants={
 Q7:{skullWidth:.42,crown:.43,foreheadHeight:.26,occiput:.31,earUp:.16},
 P4:{skullWidth:-.45,crown:-.43,foreheadHeight:-.21,occiput:-.42,earUp:-.15},
 T8:{},
 D6:{skullWidth:.45,crown:-.4,foreheadHeight:-.18,occiput:-.29,earUp:0},
 J3:{skullWidth:-.41,crown:.46,foreheadHeight:.25,occiput:.32,earUp:0},
}
const plan=Object.entries(variants).flatMap(([name,v])=>{
 const labels=['front','left','right','bare','bareLeft','bareRight','profile']
 return [0,-44,44,0,-44,44,90].map((angle,j)=>[name+'-'+labels[j],{angle,v,base:3,groom:4,panY:-3,zoom:1.13,flags:{hair:j<3,specs:false}}])
})
fs.writeFileSync(root+'/plan.json',JSON.stringify({variants,plan},null,2))
process.env.SITE=process.env.SITE||'build/refE'
process.env.OUT='v75/oracle';process.env.W='730';process.env.H='820'
const priorities=['D6-front','J3-front','T8-front','P4-front','Q7-front']
process.env.CASES=JSON.stringify([...priorities.map(n=>plan.find(o=>o[0]===n)),...plan.filter(o=>!priorities.includes(o[0]))].filter(([n])=>!fs.existsSync(root+'/'+n+'.png')))
if(JSON.parse(process.env.CASES).length)await import('./renders.mjs')
