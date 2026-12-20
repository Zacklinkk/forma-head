// Manual gestures have their own presentation clock. With resting motion
// off, the last frame can predate the click by minutes. If the GPU stalls,
// advance by a bounded step on each visible frame. Audio keeps its own time.
const spans={pulse:3.15,manualBlink:.37,swallowAt:1.08}
export class ManualActions{
 constructor(){this.jobs=new Map()}
 get active(){return this.jobs.size>0}
 play(key,at){
  if(key==='pulse'&&this.jobs.has(key))return
  this.jobs.set(key,{last:at,cursor:0,duration:spans[key]})
 }
 cancel(key,pose){
  this.jobs.delete(key)
  pose[key]=-10
 }
 sync(now,pose){
  for(let [key,job] of this.jobs){
   const step=Math.min(job.duration/9,.085)
   job.cursor+=Math.min(step,Math.max(0,now-job.last))
   job.last=now
   pose[key]=now-job.cursor
   if(job.cursor>=job.duration)this.jobs.delete(key)
  }
 }
}
