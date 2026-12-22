// Shared preset -> rest guides stage. The upstream scalp binding and
// downstream volume, user comb, contact, shading and motion paths also
// run for browser editing, native curve baking and numerical replay.
import {barrelSections,looseTemple,finishSections,roundCanopy,graduate,tieFinish,lining,lob}from './dressing.js'
import {shortCurl}from './short-curl.js'
import {finishEnds}from './finish-ends.js'
import {blowout}from './blowout.js'
import {partFlow}from './part-flow.js'
import {templeLocks}from './temple-locks.js'
import {pomade}from './pomade.js'
import {crownComb}from './crown-comb.js'
import {whorl}from './whorl.js'
import {locksByRegion}from './locks-clusters.js'
import {locks} from './locks.js'
import {moveEdges}from './hairline.js'
import {salonGuides}from './salon-guides.js'
import {styleFlow}from './hair-flow.js'
export function styleGuides(data,S,ctrl,diff,objects,turns){
  const layered=(data.head.kind||0)>=2
  // Growth and hairline are material-space operations.
  styleFlow(data,ctrl,diff)
  const pins=objects[0]?.userData?.rootBinding
  pins?.reset()
  moveEdges(data,S,ctrl,diff,pins?(base,j,a,b,u,v)=>pins.change(base,S.conn,j,u,v):null)
  // Whole locks before small clumps.
  locks(data,layered?{...ctrl,bulk:0}:ctrl,diff)
  locksByRegion(data,ctrl,diff)
  templeLocks(data,ctrl,diff)
  partFlow(data,ctrl,diff)
  // Loose layers, exterior wave and the hidden lining.
  blowout(data,ctrl,diff)
  barrelSections(data,ctrl,diff)
  looseTemple(data,ctrl,diff)
  finishSections(data,ctrl,diff)
  roundCanopy(data,ctrl,diff,S)
  graduate(data,ctrl,diff)
  tieFinish(data,ctrl,diff)
  lining(data,ctrl,diff)
  lob(data,ctrl,diff)
  finishEnds(data,ctrl,diff)
  shortCurl(data,ctrl,diff)
  // The reference comb supplies fine variation and the inner lining.
  if(layered)salonGuides(data,S,ctrl,diff,pins)
  // Crops keep a whorl. Combed styles use the root frame.
  whorl(data,ctrl,diff)
  if(turns){crownComb(data,ctrl,diff,turns);pomade(data,ctrl,diff)}
}
