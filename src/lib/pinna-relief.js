// Local auricular chart. The rearward axis follows the ear from the tragus
// towards the free helix. Relief moves the existing welded skin, and carries
// both sides of each fold continuously. Distances in model millimetres.
const S=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const bell=x=>Math.exp(-.5*x*x)
const sn=.46947,cs=.88295
// Densely sample curved ridges once. A sum of soft segment potentials is
// smoother across joints than a nearest-point field on a polyline.
function arc(path,width){
 const line=[]
 for(let i=0;i<path.length-1;i++){
   const [x,y,r]=path[i],[u,v,t]=path[i+1]
   const d=Math.hypot(x-u,y-v),steps=Math.ceil(d/.65)
   for(let k=0;k<steps;k++){
     const a=(k+.5)/steps
     line.push([x+(u-x)*a,y+(v-y)*a,(r+(t-r)*a)*d/(steps*2.50663*width)])
   }
 }
 const s=-.5/(width*width)
 return (x,y)=>{
   let h=0
   for(const [a,b,w]of line){
     const q=((x-a)**2+(y-b)**2)*s
     if(q> -8)h+=Math.exp(q)*w
   }
   return h
 }
}
const yoke=arc([[.3,-31,.2],[5.35,-27,1.28],[8.32,-22,1.52],[8.27,-17,1.37],[6.1,-12,1.07],[4,-10,1.12],[1.46,-8,1.31],[.45,-4,1.22],[2,-.36,.21]],1.68)
const branch=arc([[5.59,-11,.67],[2.,-9.3,1.08],[-1.15,-9,1.4],[-5.27,-10.41,.54]],1.39)
const scapha=arc([[-1.,.21,.25],[5.68,-1.97,.7],[9.01,-5.68,1.25],[10.84,-11,1.3],[11.76,-17,1.39],[11.42,-22,1.29],[8.78,-27,1.03],[4.58,-31,.44]],1.47)
const crus=arc([[-11.53,-4.64,.25],[-9.31,-8,1.34],[-7.37,-11.54,1.47],[-3,-13.07,1.53],[1.91,-14.64,.24]],1.51)
const crest=arc([[-7.8,-11.9,.02],[-7.9,-3.17,.51],[-5.4,1.7,.7],[.37,4.3,.72],[6.7,3.97,.59],[12.12,-.24,1.26],[14.19,-7.14,1.6],[14.45,-14,1.5],[13.61,-20,1.34],[11.72,-25,.79],[8.4,-30,.49]],1.81)
export function cartilage(x,y,z){
 const u=(x-80)*sn-(z+74)*cs,d=(x-80)*cs+(z+74)*sn
 const local=S(57,72,x)*S(-42,-59,z)*S(-111,-92,z)*S(23,10,y)*S(-61,-49,y)
 const spot=(a,b,w,h)=>bell((u-a)/w)*bell((y-b)/h)
 const outer=S(-6.8,-.1,d)*S(-19,-10,u)*S(21,15,u)*S(14,6,y)*S(-42,-33,y)
 const rim=outer*(.87*crest(u,y)+.48*crus(u,y))
 const fold=outer*(yoke(u,y)+.87*branch(u,y)-.81*scapha(u,y)-1.24*spot(3.7,-5.8,2.78,2.04))
 const concha=outer*(-1.45*spot(-2.17,-10.96,3.14,2.04)-1.18*spot(3.1,-20.4,3.4,5.13))
 const tragus=outer*(2.34*spot(-10.66,-22.67,1.82,2.48)+1.4*spot(-3.36,-30.91,2.1,1.94)-1.25*spot(-8.59,-29.2,2.46,1.89))
 // Two attachment seams: preauricular crease and postauricular sulcus.
 const crease=local*bell((u+14.56+.11*(y+12))/2.35)*bell((y+12)/14.4)*S(-6,1,d)
 const back=local*bell((z+87.6+.09*y)/5.8)*bell((x-75.2-.128*y)/4.75)*bell((y+15.2)/14.)
 const crown=local*S(74.1,81.4,x)*S(-11,3,y)
 const root=local*bell((x-74.48)/2.22)*bell((y-.49)/7.81)*bell((z+74.5)/10.6)
 const lower=local*bell((y+41.7)/7.4)*bell((z+70.5)/9.5)
 const lobe=lower*bell((x-76.5)/4.72)
 const pad=lower*S(69,77,x)
 const notch=lower*bell((x-70.05)/3.04)
 // Round off the soft lobe and taper the upper attachment. An ear moves
 // with the skull through the root, not through its free posterior rim.
 const free=S(71.2,83,x)*local
 const bowl=local*S(58,72,x)*bell((u+7)/5.7)*bell((y+12)/8.1)*S(-7,1,d)
 const tuck=bell((z+66.3)/6.6)*bell((y+2.)/7.36)*bell((x-77.3)/4.35)
 const front=local*S(-7,-13,u)*S(-22,-14,d)*bell((y+18)/15.)
 const h=1.18*rim+1.1*fold+concha+.92*tragus-.94*crease-.66*bowl
 const dx=cs*h-1.43*back-.53*root-1.55*lobe+1.24*pad-.78*notch-.92*free-1.03*tuck-.78*front
 const dy=1.32*crown-1.09*root+1.61*notch+2.61*lobe+.29*pad-1.24*lower*bell((x-80.5)/3.28)-1.13*tuck
 const dz=sn*h-1.14*root-.15*crown+.91*back+.81*pad-.71*notch-1.79*tuck-.67*front+.56*free
 return {dx,dy,dz,fold:fold+.47*concha+.23*rim,tragus,crease,back}
}
