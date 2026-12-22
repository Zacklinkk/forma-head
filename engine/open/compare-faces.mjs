import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Rig,Volume,decodeData} from '../../src/rig.js'
import {safeShape} from '../../src/limits.js'
import {controls} from '../../src/lib/brow-curve.js'
const asset=n=>{const a=gunzipSync(fs.readFileSync('qa/train/input/'+n+'.bin'));return decodeData(a.buffer.slice(a.byteOffset,a.byteOffset+a.length))}
const rig=new Rig(asset('face')),vol=new Volume(asset('fields'))
const get=(values,warp)=>{const c=safeShape({...values,character:warp});vol.solve(c);rig.bind(vol,c,[]);return rig.shape.slice()}
const mean=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length)
const rms=a=>Math.sqrt(mean(a.map(x=>x*x)))
const ref=rig.rest
const rd=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const names=['example','studio','round','long','boy','broad','slim','soft','thin','strong','angular','smile']
for(let dir of process.argv.slice(2)){
 if(!/^[\w-]+$/.test(dir))throw Error('Invalid batch')
 const all=[]
 for(let name of names){
  const file='qa/roundtrip/'+dir+'/'+name+'.json'
  if(!fs.existsSync(file))throw Error('Missing '+file)
  const target=rd('qa/roundtrip/bench/'+name+'.json'),trial=rd(file)
  const T=get(target.values),A=get(trial.values,trial.character)
  const diff={face:[],chin:[],jaw:[],CX:[],CY:[],CZ:[],brow:[],ink:[]}
  for(let i=0;i<T.length;i+=3){
    const x=Math.abs(ref[i]),y=ref[i+1],z=ref[i+2]
    if(z<-52||x>68||y< -109||y>60)continue
    const dx=T[i]-A[i],dy=T[i+1]-A[i+1],dz=T[i+2]-A[i+2]
    const d=Math.hypot(dx,dy,dz)
    diff.face.push(d)
    if(y< -73&&x<31&&z>-12){diff.chin.push(d);diff.CX.push(dx);diff.CY.push(dy);diff.CZ.push(dz)}
    if(y< -53&&x>24)diff.jaw.push(d)
  }
  for(const side of [-1,1]){
    const a=controls(trial.values,side),b=controls(target.values,side)
    for(let i=0;i<6;i++){
      diff.brow.push(a[2][i]+a[3][i]-b[2][i]-b[3][i])
      diff.ink.push(.84*(a[5][i]-b[5][i])+(trial.values.browDensity||0)+side*(trial.values.browDensityBias||0)-(target.values.browDensity||0))
    }
  }
  const m=Object.fromEntries(Object.entries(diff).map(([k,v])=>[k,rms(v)]))
  if(!Object.values(m).every(Number.isFinite))throw Error(name)
  all.push(m)
  console.log(name.padEnd(9),trial.values.feminine,trial.values.photoFeminine,'|',Object.values(m).map(x=>x.toFixed(2)).join(' '))
 }
 const summary=Object.fromEntries(Object.keys(all[0]).map(k=>[k,+mean(all.map(v=>v[k])).toFixed(5)]))
 console.log('AVG',dir,all.length,summary)
 const rows=Object.fromEntries(names.map((k,i)=>[k,all[i]]))
 fs.writeFileSync('qa/roundtrip/'+dir+'/scores.json',JSON.stringify({n:all.length,summary,rows},null,2)+'\n')
}
