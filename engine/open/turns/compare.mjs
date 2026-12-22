import fs from 'node:fs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const [source='head-79',old='head-78',out='Forma-Hair.html',autos='fits',samples='']=process.argv.slice(2)
for(const arg of [source,old,autos,...(samples?[samples]:[])])if(!/^[\w-]+$/.test(arg))throw Error('Invalid batch name')
if(!/^[\w-]+\.html$/.test(out))throw Error('Invalid output file name')
process.chdir('qa/turns')
const art=[
 [7,'从分线转向耳后','先调「分线弧度」，改变前额的走向。再用「左右耳后收束」分别观察两侧耳朵露出的面积。'],
 [15,'把短发的转弯提到耳朵上方','调「卷度起点」观察卷发从哪里开始弯曲。增加「露耳程度」时，注意耳前的短发和耳后的弧线。'],
 [18,'看发梢如何越过肩线','向两边拖动「内扣与外翘」，再调整「前后层次差」。切换到背面，看看最短的一层落在什么位置。'],
 [8,'发根蓬起，发尾顺着肩膀落下','调整「额角发根挑高」，再比较「贴服」和「丰盈」。转到侧面检查前、后两层头发如何经过肩膀。'],
 [10,'让几组波纹错开','拖动「卷度起点」观察脸侧和后脑的弯曲。用「脸侧碎发」控制额头和面颊周围的发束。'],
 [16,'让长卷发在胸前落下','沿着外层发束看波峰经过颧骨和肩膀的位置。用「前后层次差」错开发尾，或用梳子梳开一束头发。'],
 [9,'先束起，再自由下垂','「马尾弧高」改变发圈外的弯曲，「马尾落向」让垂下的尾端偏向一侧。转头时留意发尾的惯性。'],
 [11,'低束点沿着后颈移动','先调发圈高度，再试「马尾落向」。从斜后方观察发根、发圈和尾端，检查头发与衣服的距离。'],
 [17,'薄刘海和马尾分开梳','先改「薄刘海覆盖」，再用「马尾弧高」调整背面。从侧面观察刘海和额头之间的空间。']
]
const icon=JSON.parse(fs.readFileSync(new URL('../../../src/lib/salon-icons.json',import.meta.url)))
const asFile=(path,format='png')=>'data:image/'+format+';base64,'+fs.readFileSync(path+'.'+format).toString('base64')
const scores=dir=>JSON.parse(fs.readFileSync('analysis/'+dir+'-scores.json'))
const before=scores(old),after=scores(source)
const chart=JSON.parse(fs.readFileSync('analysis/'+source+'-outlines.json'))
if(chart.versions[0]!==old||chart.versions[1]!==source)throw Error('Re-run outlines.py for these two batches')
const list=art.map(([id,lead,tip])=>{
 const pick=(dir,angles)=>angles.map(a=>{
  const path='analysis/'+dir+'/'+id+'-'+a
  return asFile(path,fs.existsSync(path+'.webp')?'webp':'png')
 })
 const details=JSON.parse(fs.readFileSync('analysis/'+autos+'/'+id+'.json'))
 let applied,locks
 if(samples){
   const data=JSON.parse(fs.readFileSync('analysis/'+samples+'/'+id+'.json'))
   if(data.base!==details.base||data.detected!==details.detected)throw Error('Click-through and manual file drop disagree for '+id)
   applied=pick(samples,[0,90,180])
   if(data.locks?.length)locks={values:data.locks,pics:pick(samples,['locks-0','locks-1'])}
 }
 return {id,applied,locks,outline:chart.charts[id],size:chart.size,fit:asFile('analysis/'+autos+'/'+id),details,score:[before[id],after[id]].map(v=>v.map(q=>q.iou)),title:hairStyles[id][0],lead,tip,icon:'data:image/webp;base64,'+icon[id],
  ideal:asFile('ideal/'+id),new:pick(source,[0,90,180]),old:pick(old,[0,90,180]),
  guides:pick(source,['g0','g90','g180']),more:pick(source,['45','0v58','-45'])}
})
const html=fs.readFileSync(new URL('compare.template.html',import.meta.url),'utf8').replace('__MEDIA__',()=>JSON.stringify(list))
fs.writeFileSync('analysis/'+out,html)
console.log(out,Buffer.byteLength(html))
