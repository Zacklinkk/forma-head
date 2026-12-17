// Sample an eye-aligned occupancy map, with negative values for pixels
// outside the source photo. A cropped forehead must not vote for a buzz cut.
export const W=68,H=110,cell=4,top=166
export function footprint(photo){
 const map=new Int8Array(W*H)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const x=(i+.5-W/2)*cell,y=top-j*cell
   let n=0,hits=0
   for(let dx=-1.5;dx<=1.5;dx+=1)for(let dy=-1.5;dy<=1.5;dy+=1){
     const [u,v]=photo.pixel(x+dx,y+dy)
     if(u<0||v<0||u>=photo.w||v>=photo.h)continue
     n++;if(photo.region(u,v)===1)hits++
   }
   map[j*W+i]=n?Math.round(15*hits/n):-1
 }
 return map
}
