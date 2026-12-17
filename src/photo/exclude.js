// Optional image-space exclusion strokes. Keep them separate from the
// segmentation used by hairstyle matching. All layers die with the photo.
export function exclusions(image){
 if(!image?.parts)return null
 const {w,h}=image.parts
 if(!image.excluded){
   const overlay=document.createElement('canvas')
   overlay.width=w;overlay.height=h
   const ctx=overlay.getContext('2d',{willReadFrequently:true})
   const pixels=new Uint8Array(w*h)
   const strokes=[]
   function redraw(){
     ctx.clearRect(0,0,w,h);ctx.strokeStyle=ctx.fillStyle='#e24c76'
     ctx.lineCap=ctx.lineJoin='round'
     for(const {r,path}of strokes){
       ctx.lineWidth=2*r;ctx.beginPath()
       ctx.moveTo(...path[0]);for(const p of path)ctx.lineTo(...p)
       ctx.stroke()
       if(path.length===1){ctx.beginPath();ctx.arc(...path[0],r,0,Math.PI*2);ctx.fill()}
     }
     const data=ctx.getImageData(0,0,w,h).data
     for(let i=0;i<pixels.length;i++)pixels[i]=data[4*i+3]>90?1:0
   }
   const point=([x,y])=>[x*w/image.w,y*h/image.h]
   image.excluded={overlay,pixels,strokes,
    begin(p,r){
      if(strokes.length>=48)return false
      strokes.push({path:[point(p)],r:r*w/image.w});redraw();return true
    },
    move(p){
      const u=strokes.at(-1)
      if(!u||u.path.length>=2400)return
      const q=point(p),prev=u.path.at(-1)
      if(Math.hypot(q[0]-prev[0],q[1]-prev[1])<.65)return
      u.path.push(q)
      ctx.beginPath();ctx.lineWidth=u.r*2;ctx.moveTo(...prev);ctx.lineTo(...q);ctx.stroke()
    },
    end:redraw,
    back(){strokes.pop();redraw()},
    clear(){strokes.length=0;redraw()}
   }
 }
 return image.excluded
}
