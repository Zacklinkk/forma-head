#!/usr/bin/env node
/** One driver for the salon: the same presets and transforms feed every
 * renderer, diagnostic, template bank, and Blender guide scene.
 * Run from the project directory. This entry does not deploy the site.
 */
import fs from 'node:fs'
import {spawnSync}from 'node:child_process'
import assert from 'node:assert/strict'
import {liftLevels,liftFor}from '../src/lib/groom-levels.js'
import {hairStyles,hairKeys,salonOrder}from '../src/lib/groom-styles.js'
const command=process.argv[2]||'check'
const ids=hairStyles.map((_,i)=>i),V='v76',qa='qa/'+V,build='build/'+V
const site=process.env.SALON_SITE||build+'/salon-web'
const capture=kind=>'../'+V+'/'+kind
const book='Forma-v7.6-发束检查.blend'
const run=(exe,args,env={})=>{
 console.log('›',exe,args.join(' '))
 const options={...process.env,SERIES:V,SITE:site,...env}
 for(let k of ['IDS','PICK','CAPTURE','LIST','LABBASE','VIEWS','OPTS','CHECK'])
   if(!(k in env))delete options[k]
 const r=spawnSync(exe,args,{stdio:'inherit',env:options})
 if(r.error)throw r.error
 if(r.status!==0)throw Error(exe+' '+args[0]+' '+(r.signal||r.status))
}
const node=(args,e)=>run(process.execPath,args,e)
const py=(name,e)=>run('engine/run',[name],e)
const input=i=>'./'+i
const read=f=>JSON.parse(fs.readFileSync(f))
const out=(p,q)=>fs.writeFileSync(p,JSON.stringify(q,null,1)+'\n')
function check(){
 assert.equal(new Set(hairStyles.map(s=>s[0])).size,ids.length)
 assert.equal(new Set(hairKeys).size,hairKeys.length)
 assert.deepEqual([...salonOrder].sort((a,b)=>a-b),ids)
 for(let j of ids){
    const [title,p]=hairStyles[j],kind=p.cutStyle||0
    assert.ok(kind===Math.floor(kind)&&kind>=0&&kind<=5,title+' invalid family')
    for(let [k,v]of Object.entries(p)){
       assert(hairKeys.includes(k),title+' unknown '+k)
       assert(Number.isFinite(v),title+' value '+k)
    }
 }
 const schema=hairStyles.map(([title,settings],index)=>({index,title,kind:settings.cutStyle||0,settings}))
 out(qa+'/salon.json',{id:'forma.groom/1',order:salonOrder,keys:hairKeys,items:schema})
 console.log(ids.length,'styles,',hairKeys.length,'shared controls')
}
function compile(){
 node(['build.mjs','--qa','--artist'],{OUT_DIR:site})
}
function renders(name,options={}){
 node(['tests/learn/styles.mjs'],{IDS:ids.join(' '),OUT:V+'/'+name,...options})
}
function icons(){
 renders('icons',{W:190,H:204,VIEWS:'card'})
 node(['engine/salon-icons.mjs'])
}
function selections(){
 const pick=[...new Set(process.argv.slice(3).map(Number))]
 if(!pick.length)return ids
 if(pick.some(i=>!Number.isInteger(i)||!ids.includes(i)))throw Error('Use integer hairstyle IDs')
 return pick
}
// Targeted rerender after an artist changes an existing cut. If the other
// captures are missing, rebuild those too. Never write the regression bank.
function retouch(){
 const changed=selections()
 const draw=(name,list,W,H,VIEWS,OPTS={})=>{
   const variants=VIEWS.split(' ')
   const want=list.filter(i=>changed.includes(i)||variants.some(a=>
       !fs.existsSync(qa+'/'+name+'/hair'+i+'-'+a+'.webp')))
   if(want.length)renders(name,{IDS:want.join(' '),W,H,VIEWS,OPTS:JSON.stringify(OPTS),FORCE:'1'})
   for(const i of list)for(const a of variants)
     assert(fs.statSync(qa+'/'+name+'/hair'+i+'-'+a+'.webp').size>1700)
 }
 draw('icons',ids,190,204,'card')
 node(['engine/salon-icons.mjs'])
 compile()
 const views='face left side back oblique crown'
 draw('salon',ids,540,604,views)
 const women=ids.filter(i=>hairStyles[i][1].cutStyle>=2)
 for(const {key,bulk} of liftLevels)if(bulk!==0)
   draw('salon-'+key,women,540,604,views,{v:{bulk}})
}
function gallery(){
 renders('salon',{W:540,H:604,VIEWS:'face left side back oblique crown'})
}
function range(){
 const ids=hairStyles.map(([,q],i)=>q.cutStyle>=2?i:-1).filter(i=>i>=0)
 for(const {key:label,bulk} of liftLevels.filter(v=>v.bulk!==0)){
   renders('salon-'+label,{W:540,H:604,IDS:ids.join(' '),VIEWS:'face left side back oblique crown',OPTS:JSON.stringify({v:{bulk}})})
   for(const id of ids)for(const view of ['face','left','side','back','oblique','crown']){
       const f=qa+'/salon-'+label+'/hair'+id+'-'+view+'.webp'
       assert(fs.statSync(f).size>4000,f)
   }
 }
}
function series(set){
 node(['tests/shapes-factorial.mjs'],{SPLIT:set})
 const order=read(build+'/'+set+'-jobs.json')
 for(let item of order)assert(fs.statSync(item.path).size>5000,item.path)
 if(set==='calib')assert.equal(order.length,ids.length*4)
 node(['tests/collect-frames.mjs'],{CAPTURE:capture(set),LIST:build+'/'+set+'-jobs.json',REPLACE:process.env.FORCE?'1':''})
}
function sweep(){node(['tests/learn/lift-sweep.mjs'])}
// Reconstruct the full sequence from the editing code and inspect
// material-space motion as well as signed gaps against the neutral skin.
function trajectory(){
 if(!fs.existsSync('build/native/1.skin'))node(['engine/guides.mjs'])
 node(['tests/learn/support-bind.mjs'],{REPORT:qa+'/support-bind.json'})
 node(['tests/learn/volume-path.mjs'])
 const plan=read(qa+'/volume-path.json')
 assert.equal(plan.result.length,9)
 assert(plan.result.every(row=>row.rows.length===33&&row.maxPins<1e-4&&row.transparentCache))
 const older=process.env.BEFORE_POINTS
 run('engine/run',['tests/learn/volume-clearance.py',...(older?['--before',older]:[])])
}
function recheck(){
 const changed=selections()
 const cache=build+'/inferred/',results=build+'/hold/results.json'
 const inputs=qa+'/hold/plan.json'
 const previous=[results,inputs].every(k=>fs.existsSync(k))
 const ready=previous&&read(inputs).plan.every(([k])=>
    fs.existsSync(cache+k+'.json')&&fs.existsSync(qa+'/hold/'+k+'.png')&&fs.existsSync(build+'/hold/'+k+'.bin'))
 const focus=ready?changed:ids.concat(-1)
 node(['tests/shapes-factorial.mjs'],{SPLIT:'hold',IDS:focus.join(' '),FORCE:'1'})
 const plan=read(inputs).plan
 const wanted=new Set(plan.filter(([k,p])=>focus.includes(p.groom??-1)).map(([k])=>k))
 const list=read(build+'/hold-jobs.json').filter(({id})=>wanted.has(id))
 assert.equal(list.length,6*focus.length)
 const manifest=build+'/hold-selection.json'
 out(manifest,list)
 const e={CAPTURE:capture('hold')}
 node(['tests/collect-frames.mjs'],{...e,LIST:manifest,REPLACE:'1'})
 node(['tests/learn/salon-reverse.mjs'],{...e,PARTIAL:manifest,FORCE:'1'})
 node(['tests/learn/salon-reverse.mjs'],{...e,PARTIAL:'',FORCE:''})
 // Contact-sheet thumbnails must be refreshed along with the RGB inputs.
 // edition76 rebuilds a missing thumbnail and leaves unrelated studies alone.
 for(const {id}of list){
    const file=qa+'/contact/'+id+'.webp'
    if(fs.existsSync(file))fs.renameSync(file,build+'/hold/'+id+'-previous.webp')
 }
}
function bank(){
 const e={CAPTURE:capture('calib')}
 node(['engine/salon-bank.mjs'],e)
 node(['tests/groom-response.mjs'],e)
 for(let k of ['sensitivity','detail','shapes'])assert.equal(read('src/lib/groom-'+k+'.json').length,ids.length)
}
function geometry(){
 const heads={normal:{},wide:{crown:-.24,skullWidth:.48,templeSpan:.21,occiput:.27},
    tall:{crown:.54,skullWidth:-.36,occiput:-.16},low:{bulk:liftFor('low').bulk},high:{bulk:liftFor('high').bulk}}
 node(['tests/learn/groom-geometry.mjs',build+'/volume'],{HEADS:JSON.stringify(heads)})
 const a=read(build+'/volume/summary.json')
 assert.equal(a.length,5*ids.length)
 if(a.some(t=>t.invalid||t.rootMax>.001))throw Error('detached material root')
 out(qa+'/volume.json',a)
}
function curves(){
 fs.mkdirSync('build/gcheck/'+V,{recursive:true})
 const e={CHECK:V+'/curves'}
 node(['tests/guide-quality.mjs'],e)
 py('tests/guide-quality.py',e)
 assert.equal(Object.keys(read(qa+'/curves.json')).length,ids.length)
}
function motion(){
 const e={CHECK:V+'/turn',SERIES:V+'/movement'}
 node(['tests/flow-poses.mjs'],e);py('tests/flow-poses.py',e)
 py('tests/drape.py',{...e,DRAPE:V+'/drape'})
 assert.equal(read(qa+'/turn.json').length,6*ids.length)
}
function native(){
 node(['engine/guides.mjs'])
 fs.mkdirSync('deliver',{recursive:true})
 const blender=process.env.BLENDER||input('blender')
 const opts=['-t',process.env.FORMA_THREADS||'4','--python-exit-code','1','-P']
 run(blender,['-b','--factory-startup',...opts,'engine/guides_library.py'],{BOOK:book})
 run(blender,['-b','deliver/'+book,...opts,'engine/proof_guides.py'],{GUIDES:'',GUIDES_OUT:qa+'/native'})
}
function workshop(){
 const blender=process.env.BLENDER||input('blender')
 const file='deliver/Forma-v7.6-女士发型.blend'
 const opts=['-t',process.env.FORMA_THREADS||'4','--python-exit-code','1','-P']
 if(!fs.existsSync('deliver/'+book)||!fs.existsSync('build/native/data.json')){curves();native()}
 node(['engine/edition/lift-data.mjs'])
 run(blender,['-b','deliver/'+book,...opts,'engine/edition/native_lift.py'],{LIFT_PILOT:''})
 run(blender,['-b',file,...opts,'engine/edition/verify_lift.py'],{LIFT_RENDER:'1'})
 const proof=read(qa+'/native-lift/report.json')
 assert.equal(proof.models.length,9)
 assert.equal(proof.stats.knots.samples,9*proof.knots.length)
}
function reel(){
 node(['engine/edition/reel.mjs'])
 run('engine/voicer',['engine/edition/reel_encode.py'])
}
function reverse(){
 node(['tests/learn/salon-reverse.mjs'],{CAPTURE:capture('hold')})
}
const stages={
 'check':[],chart:[()=>node(['engine/edition/fringe-chart.mjs'])],retouch:[compile,retouch],recheck:[compile,recheck],icons:[compile,icons],gallery:[compile,gallery],range:[compile,range],sweep:[sweep],trajectory:[trajectory],detents:[()=>node(['tests/learn/detents.mjs'])],calibrate:[compile,()=>series('calib'),bank],
 bank:[bank],hold:[compile,()=>series('hold'),reverse],geometry:[geometry],
 curves:[curves],motion:[motion],blender:[curves,native],native:[native],workshop:[workshop],reel:[compile,reel],
 all:[compile,icons,()=>series('calib'),bank,compile,gallery,range,geometry,sweep,curves,motion,native,workshop,trajectory,()=>node(['tests/learn/detents.mjs']),()=>series('hold'),reverse]
}
if(!(command in stages))throw Error('Use one of '+Object.keys(stages).join(', '))
for(let path of [qa,build])fs.mkdirSync(path,{recursive:true})
check()
for(let f of stages[command])f()
