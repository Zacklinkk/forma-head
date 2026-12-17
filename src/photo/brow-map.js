import {buildCurve,browX,browXAmount,browYAmount,browWidths,browChannel,browKeys} from '../lib/brow-curve.js'
import {sideValue}from '../cranial.js'
import {Motion}from '../motion.js'
import {clamp,smooth}from '../rig.js'
import {safeShape}from '../limits.js'
const clip=(k,t=.93)=>clamp(k,-t,t)
const round=n=>+n.toFixed(3)
export function browFit(stage,result,input,old,options){
 const im=result.views[0].image
 if(!input?.brows||options.enabled[0]===false||Math.abs(im.pose.yaw)>18)return
 const c=result.solution,field=stage.field,r=stage.meshes.skin.userData.rig,chart=stage.brow
 const local=im.plane?.local
 if(!local)return
 const tgt=safeShape(c)
 stage.supportKey=null
 field.solve(tgt)
 r.bind(field,tgt,stage.brushes)
 r.pose(new Motion().evaluate(0,{...c,nod:0,yaw:0,roll:0,gazeX:0,gazeY:0},null,0,false),null,null,true)
 chart.attach(r.pos)
 const [tx,ty,scale,roll,yaw,pitch]=result.post[0]
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
 const k=Math.cos(roll)*Math.exp(scale),l=Math.sin(roll)*Math.exp(scale)
 const {mag,origin,distance}=result.views[0]
 const tmp=new Float64Array(3)
 const values=[]
 for(let b of input.brows){
  const {side,trust:T,nodes}=b
  const proposal={}
  const forward=(x,y)=>{
    chart.at(x,y,side,tmp)
    const U=tmp[0]*cy+(tmp[2]+48)*sy,V=-tmp[0]*sy+(tmp[2]+48)*cy,W=tmp[1]+12
    const a=(distance-63.7)/Math.max(64,distance-V*cp-W*sp)
    const b=(-W*cp+V*sp)*a
    const uv=local([origin[0]+mag*(tx+k*U*a-l*b),origin[1]+mag*(ty+l*U*a+k*b)])
    return [uv[0]*side,uv[1]]
  }
  const [X,Y,U,D]=buildCurve(c,side).knots
  // Compute position differences against the moving brow pad, including
  // the newly adjusted orbital rim, arch, brow height and expression.
  for(let j=0;j<6;j++){
    const input=nodes[j]
    let weight=.24+.62*T
    const P=forward(X[j],Y[j]),horizontal=forward(X[j]+.76,Y[j]),vertical=forward(X[j],Y[j]+.76)
    const dx=input.x-P[0]+(j===0?-.62:j===5?.73:0),dy=input.y-P[1]-(j<2?.66:.04)
    const a=(horizontal[0]-P[0])/.76,d=(vertical[1]-P[1])/.76
    const u=(vertical[0]-P[0])/.76,v=(horizontal[1]-P[1])/.76
    const det=Math.max(.28,a*d-u*v)
    const put=(key,change,limit=1)=>{
      let name=browChannel(j,key)
      proposal[name]=clip(sideValue(old,name,side)+clip(change,limit))
    }
    put('X',weight*(d*dx-u*dy)/det/browXAmount[j],.68)
    put('Y',weight*(a*dy-v*dx)/det/browYAmount[j],.75)
    const q=.60*T
    put('Up',q*(input.up/Math.max(U[j],1.9)-1.),.55)
    put('Down',q*(input.down/Math.max(D[j],1.9)-1.),.55)
    put('Ink',T*(input.density-.419)*1.03,.34)
    const yBefore=nodes[Math.max(0,j-1)],yAfter=nodes[Math.min(5,j+1)]
    const delta=Math.atan2(yAfter.y-yBefore.y,yAfter.x-yBefore.x)
    put('Tilt',T*(.19*delta+.074),.27)
  }
  for(let p of ['X','Y']){
   for(let j of [1,3,4,2]){
    const key=browChannel(j,p)
    proposal[key]=.78*proposal[key]+.11*(proposal[browChannel(j-1,p)]+proposal[browChannel(j+1,p)])
   }
  }
  proposal.browDensity=clip(.27*sideValue(old,'browDensity',side)+T*(b.density-.434)*1.52)
  proposal.browThick=clip(.75*sideValue(old,'browThick',side)+.20*T*clip((b.center-14.)/8.))
  values.push(proposal)
 }
 for(let key of Object.keys(values[0])){
  const a=values[0][key],b=values[1][key]
  if(!Number.isFinite(a+b))continue
  const bias=options.asymmetry?clip(.5*(b-a),.46):(old[key+'Bias']||0)
  const value=clip(.5*(a+b),1.-Math.abs(bias))
  for(let [name,q]of [[key,value],[key+'Bias',bias]]){
   if(name!==key&&!options.asymmetry)continue
   c[name]=round(q)
   if(!result.vars.includes(name))result.vars.push(name)
   if(!result.changed.includes(name)&&Math.abs((old[name]||0)-c[name])>.001)result.changed.push(name)
  }
 }
}

