// Package thumbnails from the actual WebGL fittings, preserving stable IDs.
import fs from 'node:fs'
import {hairStyles}from '../src/lib/groom-styles.js'
const directory=process.argv[2]||'qa/v76/icons'
const dest=process.argv[3]||'src/lib/salon-icons.json'
const pictures=hairStyles.map(([,v],i)=>{
  const raw=fs.readFileSync(directory+'/hair'+i+'-card.webp')
  if(raw.length<1750||raw.toString('ascii',8,12)!=='WEBP')throw Error('Missing thumbnail '+i)
  return raw.toString('base64')
})
fs.writeFileSync(dest,JSON.stringify(pictures)+'\n')
console.log(dest,pictures.length,fs.statSync(dest).size)

