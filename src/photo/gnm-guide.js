// Keep the second observation path optional, local and independent of the
// editor's 478 hand-editable landmarks. Never persist a source crop or GLR
// coordinates in the exported character.
import {hasGLR,readGLR} from './glr.js'
import {readBasis,fitBasis,transferUncertainty,referenceFeatures} from './gnm-shape.js'
import {readSupport} from './gnm-depth.js'
import {asset} from '../rig.js'
let loading
export const available=()=>!!(hasGLR()&&globalThis.FORMA_ASSETS?.['gnm.bin'])
async function load(key){
  const bytes=await asset(key+'.bin')
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
function source(){
  return loading??=Promise.all([load('gnm').then(doc=>({...readBasis(doc),support:readSupport(doc.depth)})),
    globalThis.FORMA_ASSETS?.['transfer.bin']?load('transfer'):null]).catch(e=>{loading=null;throw e})
}
function edited(im){
  return im.excluded?.strokes?.length||['edits','headEdits','foreheadEdits','turnEdits'].some(k=>Object.keys(im[k]||{}).length)
}
export async function enrich(images,on){
  const targets=images.filter(im=>!im.synthetic&&!im.profile&&im.points?.length===478)
  const clear=()=>{for(const p of images){delete p.gnmGuide;delete p.gnmSigmas}}
  if(!on||!available()){clear();return null}
  if(!targets.length||targets.some(edited)){clear();return {manual:true}}
  try{
    // Switching modes or dragging the fit amount must not rerun inference.
    const [basis,operator]=await source()
    for(const p of targets)if(p.glr===undefined)p.glr=await readGLR(p.image,p)
    const result=fitBasis(basis,targets)
    clear()
    if(!result)return {weak:true}
    let count=0
    for(const view of result.views){
      if(view.confidence<.18)continue
      const im=view.image
      im.gnmSigmas=transferUncertainty(view)
      im.gnmGuide={
        features:referenceFeatures(basis,result,view),
        count:view.count,confidence:view.confidence,operator,edges:basis.edges,support:basis.support,
        scale:view.scale,errors:view.projected
      }
      count++
    }
    return {count,weak:!count}
  }catch(e){
    clear()
    console.warn('GNM calibration unavailable',e?.message||e)
    return {unavailable:true}
  }
}
export function drawGuide(g,im,screen){
  const {glr:pts,gnmGuide:fit}=im
  if(!fit||!pts)return
  g.save()
  const valid=p=>p[0]>1&&p[1]>1&&p[0]<im.w-1&&p[1]<im.h-1
  g.lineWidth=.8;g.strokeStyle='rgba(242,250,255,.63)'
  g.beginPath()
  for(const [a,b] of fit.edges)if(valid(pts[a])&&valid(pts[b])){
    g.moveTo(...screen(pts[a]));g.lineTo(...screen(pts[b]))
  }
  g.stroke()
  for(let j=0;j<pts.length;j++){
    const q=pts[j]
    if(!valid(q))continue
    const [x,y]=screen(q),weak=q[2]/fit.scale>1.7||fit.errors[3*j+2]>3
    g.beginPath()
    g.arc(x,y,weak?1.44:1.23,0,Math.PI*2)
    g.fillStyle=weak?'#ffb445':'#007e78'
    g.strokeStyle=weak?'#563611':'#e0ffff'
    g.lineWidth=.6;g.fill();g.stroke()
  }
  g.restore()
}
