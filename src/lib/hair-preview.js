import * as T from 'three'

// A preview shares the live positions and bindings of the full geometry.
// Only the list of triangles is different. Avoid skipping the first bend,
// the point at the elastic or the end of a lock when decimating its strip.
export function reducedHair(geometry,data){
 const small=new T.BufferGeometry()
 for(const [k,v] of Object.entries(geometry.attributes))small.setAttribute(k,v)
 const {style,head,zones,joins}=data,short=head.kind===1
 const tri=new Uint32Array(geometry.index.count)
 let next=geometry.userData.baseCount
 if(!short)tri.set(geometry.index.array.subarray(0,next))
 else next=0
 let base=head.cap,shown=0
 for(let i=0,j=0;i<style.length;i+=7,j++){
   const n=style[i],tier=(style[i+2]-1)>>2
   const chance=short?[1,.90,.76,.61][tier]:[1,.77,.46,.32][tier]
   const r=Math.imul((j+1)^((j+1)>>>9),-1640531527)>>>0
   const start=base
   base+=2*n
   if(r>chance*4294967296)continue
   shown++
   const tie=zones?.[j]===3?Math.round(joins[j]*(n-1)/65535):-1
   const stride=n>21?3:2
   for(let t=0;t<n-1;){
     let h=Math.min(n-1,t+(t===0||t===tie?1:stride))
     if(t<tie&&h>tie)h=tie
     const a=start+2*t,b=start+2*h
     tri[next++]=a;tri[next++]=b;tri[next++]=a+1
     tri[next++]=b;tri[next++]=b+1;tri[next++]=a+1
     t=h
   }
 }
 if(base!==geometry.attributes.position.count)throw Error('预览网格索引不一致')
 small.setIndex(new T.BufferAttribute(tri.slice(0,next),1))
 small.userData.selected=shown
 return small
}

// A few fine strands at the silhouette conceal gaps between strips,
// particularly on a close crop. Use the same deterministic subset per frame.
export function reducedFibres(geometry,short){
 const small=new T.BufferGeometry()
 for(const [k,v]of Object.entries(geometry.attributes))small.setAttribute(k,v)
 const uv=geometry.attributes.uv.array,count=geometry.attributes.position.count
 const selected=[]
 for(let i=0,j=0;i<count;j++){
   let end=i+2
   while(end<count&&uv[2*end+1]>.000001)end+=2
   const r=Math.imul(j+1,-1640531527)>>>0
   if(r<4294967296*(short?.48:.16)){
     const stride=end-i>43?6:4
     for(let a=i;a<end-2;){
       const b=Math.min(end-2,a+stride)
       selected.push(a,b,a+1,b,b+1,a+1)
       a=b
     }
   }
   i=end
 }
 small.setIndex(new T.BufferAttribute(Uint32Array.from(selected),1))
 return small
}
