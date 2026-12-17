// Archive the actual renders with compact summaries. No individual scans,
// research photographs, per-person shapes or identity embeddings go in this page.
import fs from 'node:fs'
import {chromium}from 'playwright'
import {liftLevels}from '../src/lib/groom-levels.js'
const root='qa/v76/',q='engine/edition/'
const fast=process.argv.includes('--draft')
const read=p=>fs.readFileSync(p,'utf8')
const data=k=>JSON.parse(read(root+k+'.json'))
const payload=path=>'data:image/'+(path.endsWith('.png')?'png':path.endsWith('.jpg')?'jpeg':'webp')+';base64,'+fs.readFileSync(path).toString('base64')
const map=(keys,g)=>Object.fromEntries(keys.map(k=>[k,g(k)]))
const sum=(rows,key)=>rows.reduce((s,r)=>s+(r[key]||0),0)
const gallery=data('salon')
const images={},old={},sections={},heads={},vary={}
const angles=['face','left','side','back','oblique','crown']
for(let id of gallery.order){
 images[id]=map(angles,a=>payload(root+'salon/hair'+id+'-'+a+'.webp'))
 if(gallery.items[id].kind>=2){
    let layers={}
    for(let {key,bulk}of liftLevels)if(bulk!==0){
       const path=a=>root+'salon-'+key+'/hair'+id+'-'+a+'.webp'
       if(angles.every(a=>fs.existsSync(path(a))))layers[key]=map(angles,a=>payload(path(a)))
       else if(!fast)throw Error('Render range first '+id+' '+key)
    }
    if(Object.keys(layers).length===2)vary[id]=layers
 }
 if(id>=7&&id<=11)old[id]=map(angles.slice(0,4),a=>payload(root+'oldSalon/hair'+id+'-'+a+'.webp'))
}
const profiles=[0,-42,-87]
for(const key of ['R1','R2','R3','ear']){
 const ear=key==='ear',k=ear?'R3':key
 sections[key]=(ear?[0,-51,-94,-138]:profiles).map(deg=>[
   payload(root+'plates/'+(ear?'ear':'face')+'-old-'+k+'-'+deg+'.png'),
   payload(root+'plates/'+(ear?'ear':'face')+'-new-'+k+'-'+deg+'.png')])
}
const siteImages=Object.fromEntries(['oblique','drag','profile'].map(key=>[key,payload(root+'foldUI/'+key+'.png')]))
const loads=data('native/report')
const volume=data('volume')
const mass=volume.filter(x=>x.head==='normal')
const original=data('old-volume')
const movement={}
for(const id of Object.keys(vary)){
 const origin=mass.find(r=>r.id===+id)
 movement[id]={}
 for(const {key,bulk}of liftLevels)if(bulk!==0){
   const row=volume.find(r=>r.id===+id&&r.head===key)
   movement[id][key]=['top','side','rear'].map(k=>+(row[k][1]-origin[k][1]).toFixed(1))
 }
}
const flow=data('turn'),rest=Object.values(data('curves')),cloth=Object.values(data('drape'))
const geometry={
  all:sum(loads,'curves'),points:sum(loads,'points'),
  turns:flow.length,angular:sum(rest,'over105'),
  root:Math.max(...loads.map(x=>x.rootPlaneErrorMM)),
  samples:sum(rest,'probes'),inside:sum(rest,'inside05'),moving:sum(flow,'count'),contact:sum(flow,'inside05'),
  shoulder:sum(cloth,'points'),garment:sum(cloth,'inside05') }
if(!fast&&(!(geometry.turns===114&&geometry.all===sum(rest,'count'))||flow.some(x=>!x.count)))throw Error('Incomplete groom replay')
const colors=JSON.parse(read('src/lib/salon-icons.json')).map(s=>'data:image/webp;base64,'+s)
const scores=data('scores'),heat=data('average-field')
for(const c of Object.values(scores)){
 const keep=new Set([c.metric,'relative','sideMM','retreat','inclination','parameters.mae','depthStepMM','depthMAE','sections.n'])
 for(const k of ['brow','zygoma','cheek','jaw','chin'])keep.add('sections.profile.'+k+'.retreat')
 for(const a of Object.values(c.values))for(const k of Object.keys(a))if(!keep.has(k))delete a[k]
 c.peopleScores=c.peopleScores.map(t=>[t.arms.legacy?.[c.metric],t.arms.joint?.[c.metric],t.arms.direct?.[c.metric]])
 for(const k of Object.keys(c.paired))if(k!=='joint-legacy'&&k!=='joint-pred')delete c.paired[k]
}
for(const k of ['plain','real'])for(const a in heat[k].distance)if(!['legacy','joint','direct'].includes(a))delete heat[k].distance[a]
const next=fs.existsSync(root+'cameras-followup.json')?data('cameras-followup').results:null
const ocular=data('eyewear')
const hood=data('earD')
const vault=fs.existsSync(root+'reverse.json')?data('reverse'):null
const back=data('back-profiles')
const missing=back.results.flatMap(x=>['front','left','right','bare','bareLeft','bareRight','profile'].map(view=>({k:x.k+'-'+view,rear:true})))
if(!fast&&(!next||!vault))throw Error('Finish camera & covered-head checks first')
if(vault){
 const target=root+'contact/'
 fs.mkdirSync(target,{recursive:true})
 const rebuild=vault.rows.concat(missing).filter(({k})=>!fs.existsSync(target+k+'.webp')||process.env.FORCE)
 if(rebuild.length){
   let executablePath='runtime/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
   if(!fs.existsSync(executablePath))executablePath=process.env.CHROME
   const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files']})
   try{
    const page=await browser.newPage()
    for(const {k,rear}of rebuild){
     const picture=await page.evaluate(async ([src,rear])=>{
       const image=new Image();image.src=src;await image.decode()
       const c=document.createElement('canvas');c.width=rear?314:232;c.height=rear?353:267
       const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(image,0,0,c.width,c.height)
       return c.toDataURL('image/webp',.87).split(',')[1]
     },[payload((rear?'qa/v75/oracle/':root+'hold/')+k+'.png'),rear])
     fs.writeFileSync(target+k+'.webp',Buffer.from(picture,'base64'))
    }
   }finally{await browser.close()}
 }
 for(const r of vault.rows.concat(missing)){heads[r.k]=payload(target+r.k+'.webp');delete r.ranked}
}
// Individual slider positions on the same female head. Do not infer
// intermediate silhouettes by blending the three raster previews.
const response={}
for(const item of data('detents')){
 if(item.base!=='female')continue
 const list=item.rows,rest=list[100]
 if(list.length!==201||list.some((s,j)=>s.value!==j-100))throw Error('Missing lift settings')
 response[item.id]=list.map(t=>['top','side','rear'].map(k=>+(t[k]-rest[k]).toFixed(5)))
}
if(Object.keys(response).length!==9)throw Error('Check the nine female slider runs')
const report={
 response,
 sweep:data('lift-sweep').results,
 matched:data('matched-control').results,
 liftLevels,vary,movement,profiles:data('sections'),gallery,images,old,colors,sections,siteImages,loads,rest,mass,original,geometry,scores,next,heat,vault,heads,back,
 ears:{n:hood.results.length,faces:hood.faces,fail:hood.results.filter(z=>z.small||z.opposite||z.nan).length},
 pads:Object.values(ocular).map(q=>Math.min(...q.sleeve.flat())),
 noise:sum(data('sensor'),'repeatMAE')/data('sensor').length,
}
const logo=read('src/index.html').match(/<svg viewBox="0 0 40 42"[^]*?<\/svg>/)[0]
const page=read(q+'frame.html').replace('<!-- LOGO -->',()=>logo)
  .replace('/* CSS */',()=>read(q+'edition.css'))
  .replace('/* JS */',()=>read(q+'viewer.js'))
  .replace('<!-- DATA -->',()=>JSON.stringify(report).replaceAll('<','\\u003c'))
fs.mkdirSync('deliver',{recursive:true})
const dest=process.env.REPORT||'deliver/Forma-v7.6-造型与实测.html'
fs.writeFileSync(dest+'.part',page);fs.renameSync(dest+'.part',dest)
console.log(dest,fs.statSync(dest).size,'bytes')

