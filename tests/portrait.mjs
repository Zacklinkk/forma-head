import {run} from './driver.mjs'
let poses={
 face:{},flat:{C:{cornerLevel:-.58,lipCurve:-.16}},relaxed:{C:{cornerLevel:-.3,lipCurve:-.12}},down:{C:{cornerLevel:-.87,lipCurve:-.23}},sloped:{cam:{yaw:-54},C:{cornerLevel:-.58,lipCurve:-.16}},pads:{M:1,O:{pads:true},cam:{yaw:-24}},pulse:{A:{smile:.91,squint:.22}},rounder:{C:{buccalPad:.83,malarPad:.7}},orange:{C:{buccalPad:.8},M:1,O:{pads:true}},crop:{O:{fringeLen:-.82,parting:-.55,bulk:-.77,disorder:.76,sweep:-.54,hairShine:.81,fiberDensity:1.19,spring:.7}},bang:{O:{fringeLen:.88,parting:.42,bulk:.22,disorder:.48,sweep:.47,hairShine:1.04,fiberDensity:1.33,spring:1.23}},comb:{O:{parting:.83,fringeLen:-.42,bulk:-.41,disorder:-.81,sweep:-.96,hairShine:1.28,fiberDensity:.66,spring:.58}},wideJaw:{C:{jawArc:.75,chinWidth:.89}},thinJaw:{C:{jawArc:-.72,chinWidth:-.72}},hair:{cam:{zoom:1.57,panY:61}},bare:{O:{specs:false}},profile:{cam:{yaw:78}},tilt:{cam:{yaw:-39},A:{smile:.57}},blinkDetail:{cam:{zoom:2.8,panY:18},O:{specs:false},A:{blinkL:1,blinkR:1}},blink:{O:{specs:false},A:{blinkL:1,blinkR:1}},jaw:{A:{jaw:.63,part:.6},cam:{yaw:9}},big:{O:{specs:false},C:{eyeSize:1,orbit:1,nasal:1,malar:1}},bone:{M:2},muscle:{M:1},cut:{M:3},
 blinkBig:{O:{specs:false},C:{eyeSize:1,orbit:1},A:{blinkL:1,blinkR:1}},small:{O:{specs:false},C:{eyeSize:-1,orbit:-1,nasal:-1,malar:-1}},talk:{A:{jaw:.28,part:.65,round:.8}},head:{A:{yaw:29,nod:5}},rear:{cam:{yaw:180}},above:{cam:{yaw:38,pitch:54}},beneath:{cam:{yaw:25,pitch:-27}},close:{cam:{zoom:1.45,panY:20}},eye:{O:{specs:false},cam:{zoom:2.8,panY:32}},oblique:{O:{specs:false},cam:{yaw:47,zoom:1.6,panY:15}},mouth:{O:{specs:false},cam:{zoom:2.7,panY:-38},A:{jaw:.35,part:.61}}
}
await run('web',async(page,ctx,errors)=>{
 await page.waitForFunction(()=>!!(window.ready||window.err),null,{timeout:120000})
 if(errors.length)throw Error(errors[0])
 for(let name of (process.argv.length>2?process.argv.slice(2):Object.keys(poses))){
  let msg=await page.evaluate(v=>window.renderPose(v),poses[name])
  if(errors.length)throw Error(errors[0])
  await page.screenshot({path:'qa/web/'+name+'.png',timeout:120000})
  console.log(name,msg)
 }
},{width:+process.env.W||750,height:+process.env.H||850})

