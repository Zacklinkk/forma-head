import fs from 'node:fs'
import {run} from './driver.mjs'
const live=!!process.env.LOCAL_VOICE
await run(process.env.SITE||'site/dist',async(page,ctx,errors)=>{
 if(live)await page.goto('http://127.0.0.1:'+process.env.LOCAL_VOICE+'/')
 await page.waitForFunction(()=>window.formaReady,null,{timeout:180000})
 const result=await page.evaluate(async live=>{
  const l=window.lab,v=l.speech;l.lock(true)
  const play=async(text,method,result=false)=>{
   const error=[]
   v.problem=s=>error.push(s)
   await v.speak(text,method)
   if(error.length)throw Error(error.join(' / '))
   const t=v.track
   const r={text,id:t.id,model:t.model,speaker:t.speaker,cues:t.cues.length,duration:t.duration,state:v.state,fs:t.buffer?.sampleRate}
   if(!v.playing)throw Error('Did not start')
   v.pause();v.seek(.4)
   if(v.position!==.4)throw Error('Seek failed')
   v.stop()
   if(result){
     const p=t.buffer.getChannelData(0),a=new Uint8Array(p.buffer)
     let u=''
     for(let i=0;i<a.length;i+=16384)u+=String.fromCharCode(...a.subarray(i,i+16384))
     r.raw=btoa(u)
     if(t.audio)r.importable=JSON.stringify({...t,buffer:undefined})
   }
   return r
  }
  const R=[]
  for(let d of l.demos){
   const r=await play(d.text,'auto')
   if(r.id!==d.id||r.model!=='qwen3.5-omni-plus'||r.speaker!=='Andre')throw Error('Invalid model')
   R.push(r)
  }
  for(let s of ['你好，我们一起去看看今天的天气吧。','这是一段用来测试发音的中文语音。','听到音乐的时候，我会轻轻地眨眼睛。','鼻子，嘴巴，耳朵，面颊，牙齿，下巴。','很高兴认识你，今天过得怎么样？']){
   R.push(await play(s,'auto',true))
  }
  if(live){
   if(l.ui.voice!=='online')throw Error('No voice bridge')
   R.push(await play('你好，你可以转到侧面，看看我说话时的下巴。','online',true))
  }
  return R
 },live)
 fs.mkdirSync('build/voice-check',{recursive:true})
 for(let [i,r]of result.entries()){
  if(r.raw){fs.writeFileSync('build/voice-check/'+i+'.f32',Buffer.from(r.raw,'base64'));delete r.raw}
  if(r.importable){fs.writeFileSync('deliver/Qwen-profile.json',r.importable);delete r.importable}
  console.log(i,r.id,r.text,r.speaker,r.duration,r.state)
 }
 fs.writeFileSync('build/voice-check/index.json',JSON.stringify(result))
},{width:800,height:780})
