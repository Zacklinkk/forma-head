import {smooth as S}from '../rig.js'

// Long outer layers cross the top of the crown before turning toward
// the side of the head. A flat split just above every root would produce
// two ridges with a trough in between, especially from directly behind.
export function partFlow(data,ctrl,d){
 const {head,style,points:P,clusters}=data
 if(head.kind!==2&&head.kind!==3)return
 const {sin,cos,abs,exp}=Math
 const bob=head.kind===2
 const part=ctrl.parting||0,body=ctrl.crownVolume||0,front=ctrl.fringeLen||0
 const wave=ctrl.wave||0,air=ctrl.rootAir||0
 const pivot=bob?-12.3:-5.2
 let first=head.cap
 for(let k=0;k<style.length;k+=7){
    const n=style[k],start=first
    first+=n
    if(n<23)continue
    const a=start*3,fx=P[a]*.01,fz=P[a+2]*.01
    const phase=clusters[k/7]*3.187
    const side=P[a+3*Math.floor(n*.46)]>0?1:-1
    const change=.5+.5*sin(1.23*phase+cos(.71*phase))
    const skirt=n===27&&change<.74
    const trail=S(-51.,-120.,fz)*S(59.,10.,abs(fx))*S(.08,.84,change)
    const u=sin(fz*.039+fx*.035)+.34*sin(phase)+.21*cos(.72*phase)
    const h=.77+.28*style[k+6]+.12*cos(phase*2.15)+.055*u
    const bias=1.+.23*body+.084*air
    let len=0
    for(let j=1;j<n;j++){
      const q=a+j*3
      const x=.01*P[q]+d[q],y=.01*P[q+1]+d[q+1],z=.01*P[q+2]+d[q+2]
      if(y<23&&j>n*.43)break
      const A=P[q]-P[q-3],B=P[q+1]-P[q-2],C=P[q+2]-P[q-1]
      len+=.01*Math.sqrt(A*A+B*B+C*C)
      if(y<43)continue
      const close=S(2.3,17.+4.*h,len)
      const top=S(50.,99.,y)*close
      const ridge=pivot+3.2*sin(z*.047+.25)+.04*(z+44.)+2.4*u
      const dx=x-ridge
      const cross=exp(-dx*dx/1560.)
      const far=S(51.,-122.,z)
      const crest=9.4+3.2*far+u
      const slope=S(22.,52.,abs(dx))
      // Independent small arcs keep neighbouring locks from all peaking
      // on a plane. Lean the lifted section across the root line.
      const lift=top*(cross*crest*h*bias-slope*(x>0?3.7:2.4))
      const s=close*S(95.,25.,abs(x))*S(38.,95.,y)*S(-171.,-111.,z)
      const partShift=s*(23.6*part+(bob?-5.8:2.6)+3.1*sin(z*.038+.75)+1.7*u)
      const narrow=exp(-dx*dx/370.)
      const sweep=-dx*cross*.22*top
      const ripple=(.6+2.25*wave)*sin(phase*.31+.092*len+fx*.1)
      d[q]+=partShift+sweep+top*ripple*.70
      d[q+1]+=lift+top*(1.2+2.45*far)*narrow*(.8+.2*h)+top*ripple-partShift*(.0083*x+.003*partShift)
      d[q+2]+=close*(1.9*cross*sin(.04*z+.6)+top*.81*cos(phase+len*.07))
      // The part fades toward the crown. Let posterior locks sweep
      // across its end instead of reproducing the split at the nape.
      if(trail){
        const amount=trail*top*S(63.,15.,abs(x))*S(-70.,-119.,z)
        d[q]+=amount*(-.46*dx+6.3*sin(phase)*h)
        d[q+1]+=amount*(2.6+1.5*u)
        d[q+2]-=amount*(10.+3.4*u)
      }
      if(n===27){
       // Break the straight front boundary with a few lateral sweeps.
       const spread=S(0,12,len)*S(.50,.18,j/(n-1))
       d[q]-=spread*.32*dx
       d[q+1]-=spread*(3.7+3.*sin(phase*.2+.39*fx))
       // Graduated diagonal bangs, combed to either temple. Vary the
       // height of each family over the brow while keeping all roots.
       if(skirt){
        const a=j/(n-1),node=.274+.128*change+.016*sin(phase)
        const veil=S(.07,node,a)*S(.705,node+.018,a)
        const fine=S(4.,15.,style[k+2])
        const sway=(bob?1.:-1.)*side
        const gain=(.25+.56*fine)*(.88+.22*sway+.14*sin(phase))
        const reach=(bob?8.1:7.9)+5.63*sin(phase*.64)+8.*change+18.*front+1.2*sway
        const drop=veil*reach*gain
        const delay=S(.04,.24,a)*S(.71,.37,a)
        const pull=side*delay*(7.0+10.0*change+7.5*front+4.2*sin(phase))*gain
        d[q]-=pull
        d[q+1]-=drop
        d[q+2]+=veil*gain*(5.91+4.31*sin(1.41*phase)+.16*reach)
       }
      }
    }
    // Smooth curvature along the upper lock. The original end and the
    // barycentric root remain constraints. Two opposing traversals avoid
    // pushing a bend farther toward either end when recombing.
    for(let pass=0;pass<2;pass++){
      for(let j=1;j<n-1;j++){
        const u=a+3*(pass?n-1-j:j)
        const high=S(37.,78.,P[u+1]*.01+d[u+1])
        if(!high)continue
        const w=high*.232
        for(let i=u;i<u+3;i++)
          d[i]+=w*((P[i-3]+P[i+3]-2*P[i])*.01+d[i-3]+d[i+3]-2*d[i])
      }
    }
 }
}
