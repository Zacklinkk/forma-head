// Editing windows in unitless rig coordinates. These are hand-tuned interaction
// bounds, not biological confidence intervals. A window never silently edits an import.
const bands={
  jawSlope:[-.69,.71],jawTaper:[-.62,.77],malarSweep:[-.67,.73],orbitTurn:[-.64,.74],
  browTurn:[-.64,.64],malarTurn:[-.67,.73],cheekTurn:[-.68,.76],jawTurn:[-.66,.76],templeSpan:[-.64,.71],earHollow:[-.56,.66],ramusWidth:[-.72,.62],ramusDepth:[-.67,.67],
  throat:[-.74,.69],throatHeight:[-.8,.72],throatSoft:[-.68,.8],throatWidth:[-.64,.74],
  // [lower, upper, full excursion]
  eyeLevel:[-.53,.6],browHeight:[-.64,.79],browSpan:[-.65,.78],browBody:[-.62,.69],noseOffset:[-.38,.38],lipOffset:[-.42,.42],chinOffset:[-.46,.46],lowerHeight:[-.72,.68],midHeight:[-.63,.67],
  mouthWidth:[-.60,.67,1.20],upperLip:[-.77,.64,1.21],lowerLip:[-.79,.74,1.22],
  lips:[-.7,.82,1.16],lipSide:[-.46,.54],lipCurve:[-.50,.45],lipPeak:[-.72,.74],
  lipSupport:[-.56,.70],oralSupport:[-.54,.77],cornerLevel:[-.55,.41],cornerDepth:[-.49,.64],
  upperDepth:[-.55,.63],lowerDepth:[-.68,.67],eversion:[-.57,.73],lowerEversion:[-.68,.74],lipDepth:[-.5,.61],
  philtrum:[-.68,.69,1.12],maxilla:[-.63,.58],biteDepth:[-.5,.52],toothDepth:[-.54,.56],incisors:[-.64,.47],
  eyeSize:[-.65,.84,1.12],upperLid:[-.60,.69],lowerLid:[-.64,.66],innerEyeX:[-.61,.65,1.18],innerEyeY:[-.61,.62],outerEyeX:[-.63,.79,1.2],
  innerFold:[-.69,.7],slant:[-.56,.74],eyeDepth:[-.39,.57],orbit:[-.45,.65],irisSize:[-.53,.61],spacing:[-.56,.63,1.1],
  browArch:[-.69,.79,1.23],browInner:[-.61,.78,1.2],browTail:[-.72,.74,1.2],browLength:[-.78,.8,1.1],
  nasal:[-.56,.63],bridge:[-.69,.84,1.24],alar:[-.62,.63,1.13],rotation:[-.62,.53],tip:[-.55,.69],noseLength:[-.69,.78,1.19],
  wingZ:[-.47,.48],wingY:[-.52,.59],columella:[-.57,.68],rootWidth:[-.51,.63],tipWidth:[-.59,.68],
  width:[-.62,.66],chin:[-.62,.82,1.25],chinWidth:[-.64,.77,1.27],chinOut:[-.69,.65],mandible:[-.62,.76,1.16],
  cheekFill:[-.75,.79,1.18],buccalPad:[-.66,.76],cheekLower:[-.62,.75],malarPad:[-.64,.71],jowl:[-.57,.72],jawEdge:[-.42,.91,1.14],
  ramus:[-.63,.82,1.18],submental:[-.63,.71],neckTension:[-.68,.79],masseter:[-.62,.75,1.21],
  skullWidth:[-.55,.69,1.12],occiput:[-.53,.7],neckLean:[-.52,.55],earTilt:[-.64,.67],earScale:[-.59,.72]
}
export const commonBand=k=>bands[k]||[-.7,.73]
export const amplitude=k=>bands[k]?.[2]||1
const round=x=>Math.round(1000*x)/1000
export function windowFor(k,current,tuning=0){
 if(k==='feminine'||k==='photoFeminine')return [0,1,.01]
 if(k.startsWith('lash')||k==='browDensity'||k==='browLight')return [-1,1,.01]
 const [min,max]=commonBand(k),end=amplitude(k)
 if(tuning===2)return [-end,end,.005]
 if(tuning===1){
  const center=Math.max(-end+.22,Math.min(end-.22,current))
  return [round(center-.22),round(center+.22),.001]
 }
 return [round(current<min?Math.max(current-.12,-end):min),round(current>max?Math.min(current+.12,end):max),.005]
}
export function pointerWindow(k,value,ui){
 const el=document.getElementById('param-'+k)
 if(el)return [+el.min,+el.max,+el.step]
 return windowFor(k,value,ui.tuning)
}
