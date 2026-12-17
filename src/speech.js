import demos from './assets/demos.json'
import {asset,clamp} from './rig.js'
import {composeSpeech,phonetics} from './assets/voice.mjs'
export {demos}
function clock(){return performance.now()*.001}
function systemCues(text) {
 let t=.09,cues=[]
 for(const a of phonetics(text)){
  if(!a.py){t+=/[，、；：]/u.test(a.char)?.135:.21;continue}
  const dur=(a.tone===0?.172:.214)+(a.py.length>3?.027:0)
  const initial=/^(zh|ch|sh|[bpmfdtnlgkhjqxzcsywr])/.test(a.py)
  cues.push({...a,start:t,vowel:t+(initial?.064:0),end:t+dur,pitch:[.45,.72,.63,.29,.51][a.tone]??.5,energy:.82})
  t+=dur
 }
 return {id:'system',title:'设备语音',cues,text,duration:t+.13}
}
export function localVoices(){
 try{return (window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService&&/^(zh|cmn|yue)/i.test(v.lang)).sort((a,b)=>Number(/^zh[-_]CN/i.test(b.lang))-Number(/^zh[-_]CN/i.test(a.lang)))}catch{return []}
}
export function validateTrack(d) {
 const finite=n=>typeof n==='number'&&Number.isFinite(n)
 if(typeof d?.text!=='string'||d.text.length>2400||!d.cues?.length||d.cues.length>2400||!Array.isArray(d.cues)||typeof d.audio!=='string'||!/^data:audio\/mpeg;base64,[A-Za-z0-9+/]+=*$/u.test(d.audio)||!finite(d.duration)||d.duration>600||d.duration<=0)throw Error('请选择含语音和口型时间的轨道 JSON')
 let last=-1
 let cues=d.cues.map(v=>{
  if(![v.start,v.vowel,v.end].every(finite)||v.start<last||v.vowel<v.start||v.end<v.vowel||v.end>d.duration+.05||!Number.isInteger(v.index)||!(v.index>=0&&v.index<d.text.length)||typeof v.py!=='string')throw Error('轨道中的口型时间无效')
  last=v.start
  return {index:v.index,char:d.text[v.index],py:v.py.slice(0,12),start:v.start,vowel:v.vowel,end:v.end,pitch:finite(v.pitch)?clamp(v.pitch):.5,energy:finite(v.energy)?clamp(v.energy):.7}
 })
 const contour=Array.isArray(d.contour)&&d.contour.length<35000&&d.contour.every(k=>Array.isArray(k)&&finite(k[0])&&(k[1]==null||finite(k[1])))?d.contour:null
 return {id:'track',title:'导入轨道',cues,text:d.text,audio:d.audio,duration:d.duration,contour,contourHz:50}
}
export class Speech{
 constructor(change,error){
  this.change=change;this.problem=error
  this.track=demos[0];this.playing=false;this.offset=0;this.loading=false;this.rate=1
  this.serial=0;this.buffers=new Map();this.customText=''
 }
 get system(){return this.track?.id==='system'}
 get state(){return this.loading?'loading':this.playing?'playing':this.offset>0?'paused':'idle'}
 get position(){
   if(!this.playing)return this.offset
   let elapsed=this.system?clock()-this.origin:this.ctx.currentTime-this.origin
   return clamp(this.offset+elapsed*this.rate,0,this.track.duration)
 }
 get current(){return (this.playing||this.offset>0)&&this.track?this.track:null}
 wake(){
   if(!this.ctx)this.ctx=new AudioContext()
   if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})
 }
 finish(){
  this.playing=false;this.offset=0;this.source=null;this.utter=null;this.loading=false
  this.change('ended')
 }
 clear(){
   this.serial++
   if(this.utter){let synth=window.speechSynthesis;this.utter.onend=this.utter.onerror=null;this.utter=null;synth.cancel()}
   if(this.source){this.source.onended=null;try{this.source.stop();this.source.disconnect()}catch{}this.source=null}
   this.playing=false;this.loading=false
 }
 stop(){this.clear();this.offset=0;this.change('stop')}
 select(d){this.stop();this.track=d;this.change('select')}
 async prepare(t){
  if(t.buffer)return t.buffer
  if(this.buffers.has(t.id)&&t.id!=='track')return this.buffers.get(t.id)
  let d
  if(t.audio){
   let a=atob(t.audio.split(',')[1]);d=Uint8Array.from(a,k=>k.charCodeAt(0)).buffer
  }else d=await asset(t.file)
  let b=await this.ctx.decodeAudioData(d)
  if(Math.abs(b.duration-t.duration)>.12)throw Error('音轨时长与口型标记不一致')
  if(t.audio)t.buffer=b
  else this.buffers.set(t.id,b)
  return b
 }
 async start(){
  if(this.loading||this.playing)return
  this.wake()
  if(this.system){this.startSystem();return}
  const serial=++this.serial,t=this.track
  this.loading=true;this.change('load')
  try{
   let buf=await this.prepare(t)
   if(serial!==this.serial)return
   if(this.offset>=t.duration-.01)this.offset=0
   let s=this.ctx.createBufferSource()
   s.buffer=buf;s.playbackRate.value=this.rate;s.connect(this.ctx.destination)
   this.origin=this.ctx.currentTime+.012;this.playing=true;this.loading=false;this.source=s
   s.onended=()=>{if(serial===this.serial)this.finish()}
   s.start(this.origin,this.offset);this.change('start')
  }catch(e){if(serial===this.serial){this.stop();this.problem(e.message)}}
 }
 pause(){
  if(!this.playing)return
  this.offset=this.position
  if(this.system){window.speechSynthesis.pause();this.playing=false}
  else this.clear()
  this.change('pause')
 }
 async toggle(){if(this.loading)return;return this.playing?this.pause():this.start()}
 setRate(rate){
  let t=this.position
  if(this.playing&&!this.system){
   this.source.playbackRate.value=rate
   this.offset=t;this.origin=this.ctx.currentTime
  }
  if(this.system&&this.utter){this.stop()}
  this.rate=rate;this.change('rate')
 }
 seek(t,resume=false){
  if(this.system)return
  this.clear();this.offset=clamp(t,0,this.track.duration);this.change('seek')
  if(resume)this.start()
 }
 async speak(text,voice='auto'){
  if(this.loading)return
  text=text.trim()
  if(!text){this.problem('先输入想说的话');return}
  if(text.length>220){this.problem('自定义语音一次最多 220 字');return}
  this.stop();this.wake()
  this.customText=text
  if(voice==='auto'||voice==='online'){
   const preset=demos.find(d=>d.text===text)
   if(preset){this.select(preset);await this.start();return}
  }
  let v=localVoices().find(v=>v.voiceURI===voice)
  if(v&&voice!=='bank'){
   this.track=systemCues(text);this.voice=v;this.change('select');this.startSystem();return
  }
  let serial=++this.serial
  this.loading=true;this.change('load')
  try{
   if(voice==='online'){
    if(!window.formaLocalVoice||location.hostname!=='127.0.0.1')throw Error('请通过本机千问服务打开页面')
    const response=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json','X-Forma':'speech'},body:JSON.stringify({text})})
    const data=await response.json()
    if(serial!==this.serial)return
    if(!response.ok)throw Error(data.message||'合成失败，可选择千问离线音节')
    if(data.model!=='qwen3.5-omni-plus'||data.speaker!=='Andre')throw Error('服务返回的模型或音色不一致')
    this.track={...validateTrack(data),title:'千问 · 整句',model:data.model,speaker:data.speaker}
    this.loading=false;this.change('select');await this.start();return
   }
   if(!this.bank){
    const offline=new OfflineAudioContext(1,1,16000)
    this.bank=await offline.decodeAudioData(await asset('syllables.mp3'))
   }
   if(serial!==this.serial)return
   let track=composeSpeech(text,this.ctx,this.bank)
   this.track={...track,id:'bank',speaker:'Andre',title:'千问 · 离线音节'}
   this.loading=false;this.change('select');await this.start()
  }catch(e){if(serial===this.serial){this.stop();this.problem(e.message)}}
 }
 startSystem(){
   let synth=window.speechSynthesis
   if(this.utter){
    synth.resume();this.origin=clock();this.playing=true;this.change('start');return
   }
   let t=this.track,u=new SpeechSynthesisUtterance(t.text),id=++this.serial
   this.utter=u;u.voice=this.voice;u.lang=this.voice.lang;u.rate=this.rate
   this.offset=0;this.loading=true;this.change('load')
   const fallback=()=>{if(id===this.serial){this.stop();this.speak(t.text,'bank')}}
   u.onstart=()=>{if(id!==this.serial)return;this.playing=true;this.loading=false;this.origin=clock();this.change('start')}
   u.onboundary=e=>{
    if(id!==this.serial||!this.playing)return
    let c=t.cues.find(q=>q.index===e.charIndex)
    if(c){this.offset=c.start;this.origin=clock()}
   }
   u.onend=()=>{if(id===this.serial)this.finish()}
   u.onerror=fallback
   try{synth.speak(u)}catch{fallback()}
   setTimeout(()=>{if(this.loading&&this.utter===u)fallback()},2800)
 }
}

