export const points=[
 ['nasal',0,-35,39,'noseLength','tip'],['bridge',0,-11,20],['alar',18,-42,24,'wingY','wingZ'],['eyeSize',33,1,16],['spacing',20,0,15],
 ['malar',43,-24,15],['zygoma',60,-22,-1],['mandible',56,-74,-27,'jawDrop','gonialShape'],
 ['chin',0,-107,16],['lips',0,-76,26],['mouthWidth',28,-68,14,'cornerLevel','cornerDepth'],
 ['cheekX',44,-49,12,'cheekY','cheekFill'],['browBone',31,18,19],['masseter',61,-59,-37],['ears',81,-24,-73,'earUp','earForward']
]
// A handle can expose two independent axes as well as a profile-only direction.
export const groups={
 1:[
  ['innerEyeX',19,-1.4,14.4,'innerEyeY'],['outerEyeX',45,.02,12.,'slant'],
  ['upperLid',32.,4.3,17.67],['lowerLid',32.,-4.1,17.8],['browInner',15.,17.,20.],
  ['browArch',33.,21.,18.],['browTail',48.,17.,13.],['underEye',35.,-16.,15.]],
 2:[['noseRootX',0.,-5.,20.,'noseRootY','bridge'],['rootWidth',10.,-14.,18.,'noseLength','bridge'],['noseOffset',0.,-35.,39.,'noseLength','tip'],
    ['alar',18.,-42.,25.,'wingY','wingZ'],['columella',0.,-47.,29.],['maxilla',0.,-58.,23.]],
 3:[['browTurn',53,26,-3,'templeY','browTurn'],['malarTurn',52,-27,11,'malar','malarTurn'],
    ['cheekTurn',48,-52,9,'cheekY','cheekTurn'],['jawTurn',39,-83,3,'jawDrop','jawTurn'],
    ['earHollow',70,-25,-48],['ramusWidth',60,-69,-41,'jawDrop','ramusDepth'],['malarX',42.,-25.,12.,'malar','malarPad'],['zygoma',62.,-23.,-6.],['temple',66.,21.,-22.,'templeY'],['cheekX',48.,-50.,4.,'cheekY','cheekFill'],
    ['masseter',60.,-60.,-37.],['mandible',55.,-75.,-29.,'jawDrop','gonialShape'],
    ['jawTaper',35,-98,-7,'jawSlope','jawTurn'],['malarSweep',46,-33,7,'malar','malarSweep'],['orbitTurn',54,-5,-1,'templeY','orbitTurn'],['jowl',41.,-86.,-15.],['jawEdge',48.,-94.,-28.],['ramus',55.,-70.,-54.],
    ['chinWidth',18.,-101.,13.],['chinOffset',0.,-109.,16.,'chin','chinOut'],['submental',0.,-119.,-19.]],
 4:[['mouthWidth',27.,-69.,14.,'cornerLevel','cornerDepth'],['lipSide',16.5,-70.,22.],
    ['lipSupport',.0,-56.,25.],['lipOffset',0.,-70.,26.,'mouthLevel','lipDepth'],['upperLip',7.,-64.,28.,'upperLip','upperDepth'],
    ['lowerLip',6.,-80.,26.,'lowerLip','lowerDepth'],['mentalPad',0.,-96.,20.]],
 6:[['templeSpan',72,20,-58],['crown',0,112.,-69.],['skullWidth',71.,46.,-76.],['occiputHigh',0,53.,-177.],
    ['occiput',0.,-2.,-177.],['occiputLow',0.,-38.,-151.],['nape',0.,-95.,-135.],
    ['foreheadHeight',0.,65.,9.],['foreheadDepth',0.,33.,17.],['neckWidth',48.,-131.,-85.],
    ['throat',0.,-141.,-41.,'throatHeight','throat'],['neckLength',0.,-163.,-49.],['neckDepth',43.,-155.,-116.]],

 7:[['earWidth',83.,-17.,-85.,'earUp','earForward'],['earTopX',79.,3.,-78.,'earTop','earForward'],
    ['earRim',84.,-6.,-88.,'earRimY'],['lobeX',77.,-41.,-77.,'earLobe','earForward'],['earBowl',79.,-22.,-70.],
    ['earTilt',78.,-24.,-91.]]
}
