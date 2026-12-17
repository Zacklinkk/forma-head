// Orthographic close-ups in the head frame. Each pair shares a scale
// computed from the live path and its optional reference.
export function plot(canvas,m,before){
 const W=canvas.clientWidth,H=canvas.clientHeight
 if(W<100||H<40)return
 const C=canvas.getContext('2d'),d=Math.min(2,window.devicePixelRatio||1)
 if(canvas.width!==Math.round(W*d)||canvas.height!==Math.round(H*d)){
  canvas.width=Math.round(W*d);canvas.height=Math.round(H*d)
 }
 C.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
 const span=(W-8)/2,pad=13,y0=24,h=H-y0
 C.clearRect(0,0,W,H)
 const all=before?[...m.pts,...before.pts]:m.pts
 const extent=key=>{
   const v=all.map(p=>p[key]),lo=Math.min(...v),hi=Math.max(...v)
   return {center:.5*(lo+hi),size:hi-lo}
 }
 const X=extent('x'),Y=extent('y'),Z=extent('z')
 const scale=Math.max(.001,Math.min((span-2*pad)/Math.max(X.size,Z.size,.35),(h-2*pad)/Math.max(Y.size,Z.size,.35)))
 const pow=10**Math.floor(Math.log10(16/scale))
 const step=pow*[1,2,5,10].find(n=>pow*n*scale>=16)
 C.lineJoin=C.lineCap='round'
 for(let i=0;i<2;i++){
   const x=i*(span+8),caption=i?'侧视 · 前 →':'俯视 · 前 ↓'
   C.save()
   C.beginPath();C.roundRect(x,0,span,H,9)
   C.fillStyle='#f2f5fa';C.fill();C.clip()
   C.fillStyle='#44516a';C.font='500 11px system-ui,sans-serif'
   C.textAlign='left';C.fillText(caption,x+8,17)
   C.strokeStyle='#e4e9f2';C.lineWidth=1
   C.beginPath()
   const unit=step*scale
   for(let a=x+span*.5%unit;a<x+span;a+=unit){C.moveTo(a,y0);C.lineTo(a,H)}
   for(let b=y0+(h*.5%unit);b<H;b+=unit){C.moveTo(x,b);C.lineTo(x+span,b)}
   C.stroke()
   const pos=p=>[x+span*.5+(i?p.z-Z.center:p.x-X.center)*scale,y0+h*.5+(i?Y.center-p.y:p.z-Z.center)*scale]
   const draw=(o,ghost)=>{
     C.beginPath();for(const p of o.pts)C.lineTo(...pos(p))
     C.lineWidth=ghost?1.8:2.6;C.strokeStyle=ghost?'#405ee5':'#1e314d'
     C.setLineDash(ghost?[3,3]:[]);C.stroke();C.setLineDash([])
     if(ghost)return
     for(const [k,color] of [[0,'#00828b'],[o.tie,'#405ee5'],[o.pts.length-1,'#f18413']]){
       if(k<0)continue
       C.beginPath();C.arc(...pos(o.pts[k]),4.1,0,Math.PI*2);C.fillStyle=color;C.fill()
       C.strokeStyle='#fff';C.lineWidth=1.6;C.stroke()
     }
   }
   if(before)draw(before,true)
   draw(m,false)
   C.restore()
 }
 return Number(step.toPrecision(3))
}
