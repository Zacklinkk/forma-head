// Six independently editable cross sections. Their centers and margins live
// in material coordinates on the moving forehead, never at a fixed screen X.
export const browNames=['眉头','眉身','眉中','眉峰','眉梢','尾尖']
export const columns=['X','Y','Up','Down','Tilt','Ink']
export const browChannel=(i,d)=>'browK'+i+d
export const browKeys=browNames.flatMap((_,i)=>columns.map(d=>browChannel(i,d)))
export const browX=[10.15,18.05,28.61,38.90,48.14,57.3]
export const browY=[15.84,17.82,19.03,19.53,18.17,13.63]
export const browWidths=[3.45,5.46,5.42,4.92,3.72,1.27]
export const browXAmount=[7.4,8.51,9.75,10.,11.3,14.7]
export const browYAmount=[7.42,8.8,9.85,10.35,11.65,13.8]
const clip=(v,l,h)=>Math.min(h,Math.max(l,v))
const read=(c,k,side)=>(c[k]||0)+side*(c[k+'Bias']||0)
const param=(c,i,d,side)=>read(c,browChannel(i,d),side)
const ease=(a,b,t)=>{t=clip((t-a)/(b-a),0,1);return t*t*(3.-2.*t)}
const percent=x=>clip(x,-1,1)
export function controls(c,side){
 const reach=read(c,'browReach',side),bend=read(c,'browBend',side)
 const thick=read(c,'browThick',side),fine=read(c,'browTailFine',side)
 const X=[],Y=[],upper=[],lower=[],theta=[],ink=[]
 for(let i=0;i<6;i++){
  let v=d=>percent(param(c,i,d,side)),u=(browX[i]-browX[0])/(browX[5]-browX[0])
  const tail=ease(.53,1.,u)
  // An endpoint translates a small part of the adjacent arc. The endpoint
  // itself is entirely free. Neighbours remain editable after this falloff.
  const smooth=d=>v(d)+(i===4?.33*param(c,5,d,side):i===1?.29*param(c,0,d,side):i===3?.087*param(c,5,d,side):0)
  X[i]=browX[i]+reach*(11.*u-2.45)+smooth('X')*browXAmount[i]
  const end=read(c,'browTail',side)*(2.1*tail+2.33*tail*tail)
  Y[i]=browY[i]+bend*(4.56*Math.sin(3.45*u)-.53)+smooth('Y')*browYAmount[i]+end
  const w=browWidths[i]*(1.+.55*thick)*(1.-.56*fine*tail)
  upper[i]=clip(w*(1.+.79*v('Up'))+Math.max(0,v('Up'))*.92,.17,11.8)
  lower[i]=clip(w*(1.+.79*v('Down'))+Math.max(0,v('Down'))*.92,.17,11.8)
  theta[i]=1.08*v('Tilt')
  ink[i]=v('Ink')
 }
 // Retain root order when an artist shortens a tail past the penultimate knot.
 X[0]=clip(X[0],1.2,27.)
 X[5]=clip(X[5],X[0]+16.,76.)
 for(let i=1;i<5;i++)X[i]=clip(X[i],X[i-1]+2.46,X[5]-(5-i)*2.46)
 for(let i=0;i<6;i++){
   const floor=5.44-.0014*(X[i]-31.)**2-6.9*ease(44.,59.,X[i])
   Y[i]=clip(Y[i],floor+.42*lower[i],41.)
 }
 return [X,Y,upper,lower,theta,ink]
}
// A monotone cubic interpolant prevents sharp overshoots between short spans.
function hermite(a,i,t){
 const m=a[i],v=a[i+1],r=v-m
 const before=i?m-a[i-1]:r,after=i<4?a[i+2]-v:r
 const L=r*before>0?2*r*before/(r+before):0
 const R=r*after>0?2*r*after/(r+after):0
 return m+t*(L+t*(3.*r-2.*L-R+t*(L+R-2.*r)))
}
const K=200
export function buildCurve(c,side){
 const knots=controls(c,side)
 const samples=new Float32Array((K+1)*6)
 for(let j=0;j<=K;j++){
   let f=j/(K/5),i=Math.min(4,f|0),u=f-i
   for(let d=0;d<6;d++)samples[j*6+d]=hermite(knots[d],i,u)
 }
 // Reparameterize by arclength: a short section receives fewer roots. This
 // keeps a dragged tip from concentrating hundreds of hairs at the last point.
 const len=new Float32Array(K+1)
 for(let j=1;j<=K;j++){
  const t=j*6
  len[j]=len[j-1]+Math.hypot(samples[t]-samples[t-6],samples[t+1]-samples[t-5])
 }
 const linear=new Float32Array(samples.length)
 let k=0
 for(let j=0;j<=K;j++){
   let p=len[K]*j/K
   while(k<K-1&&len[k+1]<p)k++
   let u=clip((p-len[k])/Math.max(.00001,len[k+1]-len[k]),0,1)
   for(let d=0;d<6;d++)linear[6*j+d]=(1-u)*samples[6*k+d]+u*samples[6*(k+1)+d]
 }
 function sample(u,o){
   const p=K*clip(u,0,1),i=Math.min(K-1,p|0),t=p-i
   for(let d=0;d<6;d++)o[d]=linear[6*i+d]+t*(linear[6*(i+1)+d]-linear[6*i+d])
 }
 return {knots,length:len[K],sample}
}
export const browStyles=[
 ['自然',[0,0,0,0,0,0],[0,0,0,0,0,0],0,0,0],
 ['平眉',[.17,.07,-.015,-.076,-.035,.197],[.02,.03,.03,.09,.12,.13],.16,-.12,.14],
 ['弯月',[-.24,.12,.35,.36,.19,-.26],[-.10,-.03,.09,.15,.26,.17],-.12,.19,.11],
 ['剑眉',[-.25,-.29,-.12,.11,.26,.68],[-.16,.0,.01,.06,.12,.33],.34,-.03,.35],
 ['挑眉',[-.25,-.14,.09,.47,.095,-.19],[.14,.07,.21,.37,.09,.24],.09,.28,.16],
 ['柳叶',[-.27,.01,.11,.13,.0,-.14],[-.27,-.15,.09,.17,.22,.49],-.29,.42,-.10],
 ['垂尾',[.36,.19,.04,-.15,-.33,-.44],[-.02,.05,.11,-.22,-.24,-.32],.02,.14,.0]
]
export const styleKeys=[...browKeys,'browThick','browDensity','browLight','browTailFine','browReach','browBend','browArch','browInner','browTail','browLength']
export function browPreset(i){
 const [,Y,X,thick,fine,density]=browStyles[i]
 let v=Object.fromEntries(styleKeys.map(k=>[k,0]))
 for(let j=0;j<6;j++){v[browChannel(j,'Y')]=Y[j];v[browChannel(j,'X')]=X[j]}
 Object.assign(v,{browThick:thick,browTailFine:fine,browDensity:density})
 if(i===3){v.browK3Up=.28;v.browK0Tilt=.15;v.browK5Up=-.22;v.browK4Tilt=.4}
 if(i===4)v.browK3Up=.24
 return v
}
