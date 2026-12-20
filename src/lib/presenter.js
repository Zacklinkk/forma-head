import {talkTarget} from './look-turn.js'
// Optional 15-second voice sample. All cues use the audio clock so seeking,
// pause and playback-rate changes keep the same targets and turn timing.
const E=(x,a,b)=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,(x-a)/(b-a))))
export function presenter(t,closure) {
   const blink=(t,arr)=>Math.max(...arr.map(([when,d])=>closure(t-when,d)))
   let yaw,nod,roll,eyes,joy,raise,squint
    yaw=1.2*E(t,0,.46)-.85*E(t,.03,1.52)-6*E(t,1.68,2.26)+5.9*E(t,2.46,3.14)+3.9*Math.sin(t*.91)*E(t,1.62,4.82)*(1-E(t,6.24,8.04))
    yaw+=3.9*E(t,7.04,7.84)-32.4*E(t,8.06,8.91)+57.6*E(t,9.44,10.53)-29.2*E(t,10.94,11.89)-4.1*E(t,12.64,13.19)+5.6*E(t,13.45,14.32)
    roll=1.42*Math.sin(t*1.17)+.036*yaw
    nod=1.62*Math.sin(1.84*t)+.77*Math.cos(3.04*t)+Math.abs(yaw)*.047
    eyes=blink(t,[[1.93,.293],[4.36,.28],[7.28,.304],[9.165,.251],[11.50,.276],[14.56,.286]])
    joy=.155+.114*E(t,.6,1.64)-.094*E(t,2.28,3.53)+.35*E(t,4.54,6.33)-.27*E(t,6.61,7.51)+.13*E(t,9.59,11.7)+.19*E(t,13.27,14.44)
    raise=.092*(E(t,3.41,3.89)-E(t,4,4.6))+.14*(E(t,7.15,7.86)-E(t,8.32,9.1))
    squint=.145*(E(t,4.72,6.17)-E(t,6.81,7.65))+.067*E(t,13.37,14.63)

   const target=talkTarget(t)
   const p=E(t,0,.27)*(1-E(t,14.41,14.96))
   return {yaw:yaw*p,nod:nod*p,roll:roll*p,eyes,smile:p*(.59*joy-.148),raise:raise*p*.78,squint:(.8*squint-.035)*p,aimYaw:target.yaw*p,aimPitch:target.pitch*p}
}
