// Deliberate turns for a presentation. Model the gaze direction in space,
// not a rotation added to the iris. Stage.draw converts this into eye space.
export function turnAim(t,begin,end,angle) {
 const ease=(a,b)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,(t-a)/(b-a))))
 const duration=end-begin
 const lead=Math.min(.115,duration*.17)
 // A small orienting motion shares the start with the neck. As the head
 // decelerates the line of sight settles first and the eyes counter-rotate.
 const glance=Math.sign(angle)*Math.min(3.35,.105*Math.abs(angle))
 return glance*ease(begin-.012,begin+Math.min(.17,duration*.24))
      +(angle-glance)*ease(begin+.018,end-lead)
}
export function talkTarget(t){
 const ease=(a,b)=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,(t-a)/(b-a))))
 const sweep=turnAim(t,8.06,8.91,-31)+turnAim(t,9.44,10.53,62)-turnAim(t,10.94,11.89,31)
 const small=1.1*(ease(1.31,1.56)-ease(2.26,2.51))-1.65*(ease(3.6,3.84)-ease(4.4,4.62))
 return {
  yaw:sweep+small+.31*Math.sin(t*2.86),
  pitch:-1.14*(ease(8.04,8.46)-ease(9.43,9.93))+.75*(ease(9.43,9.93)-ease(10.94,11.39))+.35*Math.sin(3.32*t)
 }
}
