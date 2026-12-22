// Summarize the same twelve saved avatars in all three conditions.
// Never include the underlying photos, landmarks or serialized portraits.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const read=f=>JSON.parse(fs.readFileSync('qa/roundtrip/'+f))
const rows={}
const precision=v=>+v.toFixed(4)
const totals=['face','chin','jaw','brow']
const pick=r=>Object.fromEntries(totals.map(k=>[k,precision(r[k])]))
const groups={all:[],baseline4:[],baseline3:[]}
const files={old:read('old/scores.json'),base:read('base/scores.json'),now:read('now/scores.json')}
const keys=Object.keys(files.old.rows)
assert.equal(keys.length,12)
for(const name of keys){
  const target=read('bench/'+name+'.json')
  const run={basis:target.base}
  for(const [condition,doc] of Object.entries(files)){
    const {base,values,method}=read(condition+'/'+name+'.json')
    if(condition==='base')assert.match(method,/使用基础标点/)
    if(condition==='now')assert.match(method,/个辅助点/)
    if(condition!=='old')assert.equal(values.feminine,target.values.feminine)
    run[condition]={...pick(doc.rows[name]),feminine:values.feminine,photoFeminine:values.photoFeminine,selected:base}
  }
  groups.all.push(name);groups['baseline'+target.base].push(name)
  rows[name]=run
}
const summary={}
for(const [name,subset] of Object.entries(groups)){
  const result=summary[name]={count:subset.length}
  for(const [condition,doc] of Object.entries(files)){
    const v=k=>precision(subset.reduce((s,n)=>s+doc.rows[n][k],0)/subset.length)
    result[condition]=Object.fromEntries(totals.map(k=>[k,v(k)]))
  }
  const wins=(a,b)=>Object.fromEntries(totals.map(k=>[k,subset.filter(n=>files[b].rows[n][k]<files[a].rows[n][k]).length]))
  result.lowerThan78=wins('old','now')
  result.lowerWithAux=wins('base','now')
}
const output={source:'Twelve fixed synthetic examples rendered in v7.8.0, used in development. No scans.',
 methods:{old:'7.8.0 default',base:'7.9.0 with GNM disabled',now:'7.9.0 default'},
 units:'Arithmetic mean of per-head RMSE. Distances in template millimetres. Brow is width at twelve material control stations.',summary,rows}
fs.writeFileSync('qa/roundtrip/summary.json',JSON.stringify(output,null,2)+'\n')
console.log(summary)
