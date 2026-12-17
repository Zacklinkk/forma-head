import fs from 'node:fs'
const matched=JSON.parse(fs.readFileSync(process.env.PORTRAIT||'qa/photo74g/model.json')).settings.values
const sc={rest:[0,{}],artist:[3,{}],matched:[3,matched],wide:[3,{skullWidth:.52,crown:-.3}],narrow:[3,{skullWidth:-.46,crown:.5}],tall:[3,{earUp:.55,earTop:.19,earScale:.35}],female:[4,{}]}
const list=[]
for(const tag of process.env.PARTS.split(',')){
 const [base,v]=sc[tag]
 for(const angle of (process.env.VIEWS||'0,45,90').split(',').map(Number)){
   list.push([tag+angle,{base,v,angle,flags:{hair:false,specs:false},panY:-3,zoom:1.49}])
 }
}
process.env.W=process.env.W||'760';process.env.H=process.env.H||'866';process.env.CASES=JSON.stringify(list);await import('./renders.mjs')
