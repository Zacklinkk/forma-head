import {Stage} from './stage.js'
const s=new Stage(document.querySelector('canvas'))
window.stage=s
s.init().then(()=>{window.ready=true}).catch(e=>{console.error(e);window.err=String(e)})
window.renderPose=async function({A={},C={},M=0,O={},cam={},dt=.016}={}){
 await s.setMode(M);Object.assign(s.options,{specs:true,hair:true,pads:false,bulk:0,parting:0,sweep:0,disorder:0,fringeLen:0,hairShine:1,fiberDensity:1,spring:1,cut:.5,span:.16,opacity:1},O)
 Object.assign(s.cam,{yaw:0,pitch:0,zoom:1,panX:0,panY:0},cam);s.bind(C);s.draw(A,dt)
 return {guides:s.hair.body.geometry.userData.count,filaments:s.hair.wisps.geometry.userData.count,aa:s.hair.body.material.alphaToCoverage,calls:s.renderer.info.render.calls,tris:s.renderer.info.render.triangles}
}
