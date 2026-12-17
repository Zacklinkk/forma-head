// The sampled paths and the visible haircut use the same control values.
const opts=[
 ['center',{}],['left',{whorlX:-.94,whorlZ:-.18}],
 ['right',{whorlX:.88,whorlZ:.28}],['opposite',{whorlTwist:-.99}],
 ['buzz',{hairLength:-.77,topCrop:-.87,rootAir:-.41,taperHeight:.43}],
 ['rise',{hairLength:.69,topCrop:.68,rootAir:.46,taperHeight:.1}]
]
process.env.OUT=process.env.OUT||'whorls'
process.env.CASES=JSON.stringify(opts.map(([name,v],i)=>[name,{
  groom:6,base:3,flags:{specs:false},v,angle:i<4?0:54,
  panY:i<4?38:0,zoom:i<4?1.46:1.19,pitch:i<4?73:4,guides:i<4?1:0,density:2
}]))
process.env.W='571';process.env.H='606'
await import('./renders.mjs')
