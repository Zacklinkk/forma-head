import {Vector3} from 'three'
import {sampling} from './measure.js'

const teal='#00828b',amber='#f18413',navy='#15223f',blue='#344ee7'
function dot(c,p,r,col){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2)
 c.fillStyle=col;c.fill();c.strokeStyle='white';c.lineWidth=1.75;c.stroke()
}
function curve(c,points){
 c.beginPath()
 for(let p of points)c.lineTo(p.x,p.y)
 c.strokeStyle=navy+'72';c.lineWidth=6;c.stroke()
 c.strokeStyle='#fff';c.lineWidth=4.7;c.stroke()
 const a=points[0],b=points.at(-1),grad=c.createLinearGradient(a.x,a.y,b.x,b.y)
 grad.addColorStop(0,teal);grad.addColorStop(.5,'#1fbea9');grad.addColorStop(1,amber)
 c.strokeStyle=grad;c.lineWidth=2.7;c.stroke()
}
function arrowheads(c,pts){
 let s=0,interval=48
 for(let j=1;j<pts.length;j++){
   const a=pts[j-1],b=pts[j],x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)
   s+=d
   if(s<interval||d<2)continue
   s=0
   c.save();c.translate((a.x+b.x)*.5,(a.y+b.y)*.5);c.rotate(Math.atan2(y,x))
   c.beginPath();c.moveTo(-3,-4);c.lineTo(2,0);c.lineTo(-3,4)
   c.strokeStyle='white';c.lineWidth=4.6;c.stroke();c.strokeStyle=navy;c.lineWidth=2.2;c.stroke();c.restore()
 }
}
function trace(c,pts){
 c.setLineDash([5,5])
 c.beginPath();for(const p of pts)c.lineTo(p.x,p.y)
 c.strokeStyle='#fff';c.lineWidth=4.2;c.stroke()
 c.strokeStyle=blue;c.lineWidth=2.2;c.stroke()
 c.setLineDash([])
}
function label(c,pts,n,w,h){
 const p=pts[0]
 if(p.x<0||p.x>w||p.y<0||p.y>h)return
 const compact=w<540||h<500
 const xs=pts.map(r=>r.x)
 const side=p.x>w*.76||p.x<w*.50&&p.x>w*.24?-1:1
 const f=compact?11:12
 c.font='600 '+f+'px "Inter",system-ui,sans-serif'
 const title='#'+n,length=Math.ceil(c.measureText(title).width)+20
 const endX=Math.max(16,Math.min(w-length-16,p.x+side*(compact?40:60)-(side<0?length:0)))
 const endY=Math.max(compact?66:98,Math.min(h-(compact?86:119),p.y+(p.y>.48*h?-36:40)))
 const pin=endX+(side<0?length:0)
 c.lineWidth=2.5;c.strokeStyle=navy+'33'
 c.beginPath();c.moveTo(p.x,p.y);c.lineTo(pin,endY);c.stroke()
 c.strokeStyle='white';c.lineWidth=1.3;c.stroke()
 c.fillStyle=navy+'e8';c.beginPath();c.roundRect(endX,endY-11,length,22,7);c.fill()
 c.fillStyle='white';c.textBaseline='middle';c.fillText(title,endX+10,endY)
}
export function overlay(stage){
 const el=document.createElement('canvas'),c=el.getContext('2d')
 el.id='strandOverlay';el.hidden=true;el.setAttribute('aria-hidden','true')
 stage.canvas.parentElement.append(el)
 return (m,before)=>{
   el.hidden=!m
   if(!m)return
   const w=stage.width,h=stage.height
   if(el.width!==stage.canvas.width||el.height!==stage.canvas.height){
     el.width=stage.canvas.width;el.height=stage.canvas.height
   }
   c.setTransform(el.width/w,0,0,el.height/h,0,0)
   c.clearRect(0,0,w,h)
   c.lineCap=c.lineJoin='round'
   const p=m.screen,start=p[0],end=p.at(-1)
   if(before){
     const {project}=sampling(stage)
     const points=before.pts.map(v=>project(v.clone().applyMatrix4(stage.m),new Vector3()))
     trace(c,points)
   }
   label(c,p,m.id+1,w,h)
   curve(c,p);arrowheads(c,p)
   if(m.tie>=0)dot(c,p[m.tie],4.5,blue)
   const limit=Math.hypot(end.x-start.x,end.y-start.y)<13?3.6:5.1
   dot(c,start,limit,teal);dot(c,end,limit,amber)
 }
}
