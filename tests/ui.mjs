import {run} from './driver.mjs'
let shots=process.argv.slice(2)
await run('site/dist',async(page,ctx,errors)=>{
 await page.waitForFunction(()=>window.formaReady||document.querySelector('#loading p'),null,{timeout:80000})
 if(errors.length)throw Error(errors[0])
 await page.evaluate(()=>{let l=window.lab;l.get().flags.live=false;l.markDirty();l.render(performance.now(),true)})
 let cfg={big:[1650,950],desk:[1380,840],laptop:[1240,730],small:[1000,705],ipad:[820,1060],phone:[393,852],mini:[350,678],land:[835,393],skin:[1320,840],parts:[1320,840],ratios:[1440,910],noseRatio:[1440,910],ratioM:[393,852],sag:[1440,910],sagN:[1440,910],arch:[1440,910],zygo:[1440,910],sagM:[393,852],hair:[1330,900],hairMobile:[393,852],act:[1320,840],voice:[1320,840],light:[1320,840],close:[1320,840],cut:[1320,840],pins:[1320,840]}
 for(let k of (shots.length?shots:Object.keys(cfg))){
  let [width,height]=cfg[k];await page.setViewportSize({width,height})
  await page.evaluate(async k=>{let l=window.lab
    if(['sag','sagN','arch','zygo','sagM'].includes(k)){
     await l.press(null,'mode:4')
     l.study.change(k==='arch'?11:k==='zygo'?17:0)
     l.refresh()
     l.param('nasal',k==='sagN'?.85:0)
     l.param('smile',k==='zygo'?.9:0)
    }
    if(['ratios','noseRatio','ratioM'].includes(k)){
      l.tab('shape');await l.press(null,'page:5')
      await l.press(null,'metric:'+(k==='ratios'?0:k==='noseRatio'?3:7))
      if(k==='noseRatio')l.param('alar',.66)
    }
    if(k==='parts'){l.tab('anatomy');await l.setMode(1);l.part(8)}
    if(['act','voice','light','hair'].includes(k))l.tab(k)
    if(k==='hairMobile')l.tab('hair')
    if(k==='cut'){l.tab('anatomy');await l.press(null,'page:1');await l.setMode(3)}
    if(k==='pins'){l.tab('shape');l.press(null,'tool:pinch')}
    if(k==='close'){l.stage.cam.zoom=1.41;l.stage.cam.panY=10}
    l.stage.resize();l.render(performance.now(),true)
  },k)
  await page.waitForTimeout(270)
  await page.screenshot({path:'qa/'+k+'.png',timeout:90000})
  console.log(k,await page.evaluate(()=>[window.lab.frame().toFixed(1),...['#model','#panel'].map(k=>{let b=document.querySelector(k);return [b.clientWidth,b.clientHeight,b.scrollHeight]})]))
 }
})
