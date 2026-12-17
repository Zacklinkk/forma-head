// Cross material boundaries on the actual section line. Only closed loops are
// considered, an unsegmented portion of the chord remains explicitly unclassified.
export const stages={bone:['骨','#ead4a6'],cart:['软骨','#72cec9'],tooth:['牙','#c6c9d6'],oral:['口腔','#a75965'],muscle:['肌肉','#db7564'],fascia:['筋膜','#eab6ab'],pad:['软垫','#f3bd4f'],eye:['眼球','#b3c9ea'],other:['未分层','#e9ecf3']}
export function intervals(shapes,q,pads=true){
 const dir=q.b.clone().sub(q.a).normalize(),dx=dir.dot(q.right),dy=-dir.dot(q.up),R=q.span*.5
 const hits=[],steps=[-R,R]
 for(let shape of shapes){
  if(shape.kind==='skin'||(!pads&&shape.kind==='pad'))continue
  let cross=[]
  for(let {pts:a,closed} of shape.lines){
   if(!closed)continue
   for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
    const p=a[j+1]*dx-a[j]*dy,t=a[i+1]*dx-a[i]*dy
    if((p>0)===(t>0))continue
    const u=p/(p-t)
    cross.push((a[j]+u*(a[i]-a[j]))*dx+(a[j+1]+u*(a[i+1]-a[j+1]))*dy)
   }
  }
  cross.sort((a,b)=>a-b)
  for(let j=0;j<cross.length-1;j+=2){
   let a=Math.max(-R,cross[j]),b=Math.min(R,cross[j+1])
   if(a+.0001>=b)continue
   hits.push({a,b,kind:shape.kind,id:shape.id})
   steps.push(a,b)
  }
 }
 steps.sort((a,b)=>a-b)
 const segments=[],total={}
 let overlap=0
 for(let j=1;j<steps.length;j++){
  let a=steps[j-1],b=steps[j],mid=(a+b)/2
  if(b<=a)continue
  let at=hits.filter(h=>h.a<=mid&&h.b>mid)
  if(at.length>1)overlap+=b-a
  const last=at[at.length-1]
  const type=last?.kind||'other'
  total[type]=(total[type]||0)+b-a
  const previous=segments[segments.length-1]
  if(previous?.type===type)previous.width+=b-a
  else segments.push({type,width:b-a})
 }
 return {segments,total,overlap}
}
export function updateSpan(el,s,span){
 if(!el||!s||span<.0001)return
 const desc=Object.entries(s.total).filter(([,v])=>v>=.05).map(([m,v])=>'<label><i style="background:'+stages[m][1]+'"></i>'+stages[m][0]+' '+v.toFixed(1)+'</label>').join('')
 const value='<div class="ticks">'+s.segments.map(x=>'<i style="width:'+(100*x.width/span).toFixed(1)+'%;background:'+stages[x.type][1]+'"></i>').join('')+'</div><div class="spanLegend">'+desc+'</div>'+(s.overlap>.05?'<small>其中有 '+s.overlap.toFixed(1)+' mm 网格重叠，按图层顺序计一次。</small>':'')
 if(el.dataset.result===value)return
 el.dataset.result=value;el.innerHTML=value
}

