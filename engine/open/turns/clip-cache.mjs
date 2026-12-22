// A rerun may use a different groom with exactly the same cut ID.
// Reject stale or partly overwritten frames before composing the reel.
import fs from 'node:fs'
import {createHash} from 'node:crypto'

export const fingerprint=bytes=>createHash('sha256').update(bytes).digest('hex')
export const version=createHash('sha256').update(fs.readFileSync('qa/editor.html')).update(fs.readFileSync(new URL('motion.mjs',import.meta.url))).digest('hex')
export const frameFile=(folder,i)=>folder+'/'+String(i).padStart(3,'0')+'.jpg'

export function completeClip(folder,id,W,H,expected){
 try{
  const q=JSON.parse(fs.readFileSync(folder+'/clip.json'))
  if(q.version!==version||q.id!==id||q.W!==W||q.H!==H||q.frames.length!==expected.length||q.hashes?.length!==expected.length)return false
  return expected.every((i,k)=>q.frames[k][0]===i&&fingerprint(fs.readFileSync(frameFile(folder,i)))===q.hashes[k])
 }catch(e){
  if(e.code==='ENOENT'||e instanceof SyntaxError||e instanceof TypeError)return false
  throw e
 }
}
