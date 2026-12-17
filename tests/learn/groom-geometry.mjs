// All hair diagnostics use the shipping guide deformation. No image
// thresholding, no hand-picked outside vertex and no implicit gender scale.
import fs from'node:fs'
import {createHash}from'node:crypto'
import {gunzipSync}from'node:zlib'
import {resolve} from 'node:path'
import {drapedTurns} from './drape-turn.mjs'
const home=process.env.ORIGINAL||'.'
const read=mod=>import(resolve(home,'src',mod+'.js'))
const [{hairStyles},{decodeData,Rig,Volume},{followScalp},{alt,second,revision},{safeShape}]=await Promise.all(['lib/groom-styles','rig','lib/scalp-follow','lib/artist','limits'].map(read))
const readBin=key=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync(resolve(home,'build',key+'.bin')))).buffer)
const ids=(process.env.IDS||hairStyles.map((s,i)=>i).join(' ')).split(' ').map(Number)
const folder=process.argv[2]||'build/v76/hairGeom'
fs.mkdirSync(folder,{recursive:true})
const skin=new Rig(readBin('face')),vol=new Volume(readBin('fields'))
const stats=[]
const heads=JSON.parse(process.env.HEADS||'{"mid":{}}')
const q=(a,f)=>a.length?a[Math.floor(f*(a.length-1))]:null
const sort=a=>a.sort((x,y)=>x-y)
let last=-1,packed,rebind
for(const id of ids){
 const [title,v]=hairStyles[id],kind=v.cutStyle||0
 if(last!==kind){
   last=kind;packed=readBin(kind?'style'+kind:'groom');rebind=followScalp(packed,skin,[])
 }
 const {head:H,style,points:s,support:I,uvBary:W}=packed
 for(const [head,values] of Object.entries(heads)){
   let subject=kind>=2?alt.values:{...second.values,...revision}
   if(values.base===3)subject={...second.values,...revision}
   if(values.base===4)subject=alt.values
   const ctrl={feminine:subject.feminine||0,...v,...values}
   const c=safeShape({...subject,...ctrl})
   vol.solve(c);skin.bind(vol,c)
   const now=performance.now()
   const d=rebind(skin,ctrl,[])
   if(!d)throw Error('Cached state reused for '+id+' '+head)
   const ms=performance.now()-now
   const pts=new Float32Array(d.length),M=new Uint32Array(6*H.guides)
   const top=[],side=[],rear=[],lobe=[],chin=[],angles=[],diffRoot=[],ty=[]
   let invalid=0,kink=0,edges=0,p=H.cap
   for(let i=0;i<style.length;i+=7){
    const a=p,n=style[i],g=i/7,z=packed.zones?.[g]||0,join=z===3?Math.round(packed.joins[g]*(n-1)/65535):0
    M.set([p,n,z,join,packed.clusters?.[g]??g,style[i+2]],6*g)
    for(let j=0;j<n;j++,p++){
     let u=3*p
     for(let k=u;k<u+3;k++)pts[k]=s[k]*.01+d[k]
     let x=pts[u],y=pts[u+1],z=pts[u+2]
     if(!(Number.isFinite(x+y+z)))invalid++
     if(!j){
       let total=0
       for(let t=0;t<3;t++){
         const A=W[p*2]*.0001,B=W[p*2+1]*.0001
         const r=A*skin.shape[I[u]*3+t]+B*skin.shape[I[u+1]*3+t]+(1-A-B)*skin.shape[I[u+2]*3+t]
         total+=(r-pts[u+t])**2
       }
       diffRoot.push(Math.sqrt(total))
       continue
     }
     if(j>1){
       let dot=0,aa=0,bb=0
       for(let k=u;k<u+3;k++){
         const A=pts[k]-pts[k-3],B=pts[k-3]-pts[k-6]
         dot+=A*B;aa+=A*A;bb+=B*B
       }
       if(aa>.16&&bb>.16){
        const cos=dot/Math.sqrt(aa*bb)
        if(cos<0)kink++
        angles.push(Math.acos(Math.min(1,Math.max(-1,cos)))*180/Math.PI)
        edges++
       }
     }
     if(join&&j>=join){if(j>join+3)ty.push(Math.abs(x));continue}
     if(y>=81&&z>=-141&&z<=-14)top.push(y)
     if(y>8&&y<75&&z>=-129&&z<-6)side.push(Math.abs(x))
     if(y> -35&&y<78&&Math.abs(x)<57&&z< -89)rear.push(-z)
     if(y> -48&&y< -8)lobe.push(Math.abs(x))
     if(y>=-116&&y< -64)chin.push(Math.abs(x))
    }
   }
   for(let r of [top,side,rear,lobe,chin,ty,angles,diffRoot])sort(r)
   const u={title,id,kind,head,curves:H.guides,nodes:H.samples,clusters:H.clusters||null,time:ms,invalid,kink,edges,
    q99:q(angles,.99),q999:q(angles,.999),rootMax:q(diffRoot,1),rootMean:diffRoot.reduce((a,b)=>a+b,0)/diffRoot.length}
   for(let [k,b] of Object.entries({top,side,rear,lobe,chin,tail:ty}))u[k]=[.95,.99,.999].map(f=>q(b,f))
   if(process.env.MEASURE_BINDING==='1'){
    const digest=x=>createHash('sha256').update(x).digest('hex')
    const roots=new Float32Array(H.guides*3),ties=[]
    for(let o=0;o<M.length;o+=6){
      const base=M[o]*3,join=M[o+3]
      roots.set(pts.subarray(base,base+3),o/2)
      if(join){const t=base+3*join;ties.push(pts[t],pts[t+1],pts[t+2])}
    }
    Object.assign(u,{skinHash:digest(skin.shape),rootHash:digest(roots),joinHash:digest(Float32Array.from(ties)),joined:ties.length/3,
     draped:drapedTurns(pts,M,kind,vol),lastAngle:angles[angles.length-1],over105:angles.filter(a=>a>105).length})
   }
   stats.push(u)
   console.log(id,title,head,...[top,side,rear,lobe,chin,ty].map(b=>Math.round(q(b,.99))),kink,u.q99.toFixed(1),u.rootMax.toFixed(4))
   if(invalid)throw Error('nonfinite')
   if(process.env.SAVE){
    for(const [k,v]of Object.entries({pts,meta:M,skin:skin.shape}))fs.writeFileSync(folder+'/'+id+'-'+head+'.'+k,v)
   }
 }
}
fs.writeFileSync(folder+'/summary.json',JSON.stringify(stats,null,1))
