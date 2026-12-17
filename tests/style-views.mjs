// New views for a sanity check. No part of this group builds the templates.
const rows=Array.from({length:12},(_,j)=>['probe'+j,{
 base:j<7?2:4,groom:j,angle:j%2?-8:12,pitch:j%3?3:-4,
 zoom:j>=8?.937:1.106,panY:j>=8?-13:4,panX:5,
 v:{lightAngle:42,lightHeight:38,crownVolume:-.14,sideVolume:.22,skullWidth:.21,occiput:.31,chinRound:.25,malarPad:.17,
    exposure:.95},flags:{specs:j%3===0}
}])
process.env.OUT='style-probes'
process.env.CASES=JSON.stringify(rows)
process.env.W='545';process.env.H='644'
await import('./renders.mjs')
