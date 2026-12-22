// TensorFlow Lite GLR-Small v4.0. The worker never receives a filename,
// original full photo, landmarks from other faces or a network endpoint.
import {loadLiteRt,loadAndCompile,Tensor} from '@litertjs/core'
let session
async function initialize(wasm,model){
  try{
    self.modelWasm=wasm
    await loadLiteRt('local.js')
    return await loadAndCompile(new Uint8Array(model),{accelerator:'wasm'})
  }finally{delete self.modelWasm}
}
async function infer(rgb){
  const engine=await session
  const image=new Tensor(rgb,[1,448,448,3])
  let outputs
  try{
    outputs=await engine.run(image)
    const xy=outputs.find(t=>t.toTypedArray().length===1458)
    const variance=outputs.find(t=>t.toTypedArray().length===729)
    if(!xy||!variance)throw Error('GLR 输出规格不匹配')
    return {points:xy.toTypedArray().slice(),variance:variance.toTypedArray().slice()}
  }finally{
    for(const t of outputs||[])t.delete()
    image.delete()
  }
}
let queue=Promise.resolve()
self.onmessage=({data})=>{
  const {id,wasm,model,rgb}=data
  if(wasm){session=initialize(wasm,model);return}
  queue=queue.then(async()=>{
    try{
      const {points,variance}=await infer(rgb)
      self.postMessage({id,points,variance},[points.buffer,variance.buffer])
    }catch(e){
      self.postMessage({id,error:String(e?.message||e)})
    }
  })
}
