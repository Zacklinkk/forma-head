// Store signed weights in small blocks. Restore float32 before CPU inference.
// Only tensors declared as FP32 constants are included in the transform.
import {readFileSync,writeFileSync}from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash}from 'node:crypto'
export function multiclass(output='build/segment.bin'){
 const bytes=readFileSync('source/head/selfie.tflite')
 if(createHash('sha256').update(bytes).digest('hex')!=='c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0')throw Error('Segmentation model mismatch')
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const short=i=>v.getUint16(i,true),long=i=>v.getInt32(i,true),ref=i=>i+long(i)
 const field=(t,k)=>{const vt=t-long(t),off=4+2*k;if(off>=short(vt)||!short(vt+off))return 0;return t+short(vt+off)}
 const tables=f=>!f?[]:Array.from({length:long(ref(f))},(_,j)=>ref(ref(f)+4+j*4))
 const model=ref(0),types=new Map()
 for(let g of tables(field(model,2)))for(let t of tables(field(g,0))){
   const slot=field(t,2)
   if(slot)types.set(long(slot),field(t,1)?v.getUint8(field(t,1)):0)
 }
 const buffers=tables(field(model,4)),chunks=[],step=48,masked=Buffer.from(bytes)
 let blocks=0,words=0
 for(let [index,b] of buffers.entries()){
   const mark=field(b,0)
   if(!mark||types.get(index)!==0)continue
   const a=ref(mark),length=long(a)
   if(length<1024||length%4!==0)continue
   const header=Buffer.alloc(8)
   header.writeUInt32LE(a+4,0);header.writeUInt32LE(length/4,4)
   chunks.push(header);masked.fill(0,a+4,a+4+length)
   const vals=new Float32Array(bytes.buffer,bytes.byteOffset+a+4,length/4)
   const packed=Buffer.alloc(vals.length+4*Math.ceil(vals.length/step))
   let write=0
   for(let k=0;k<vals.length;k+=step){
     const end=Math.min(k+step,vals.length)
     let m=0
     for(let j=k;j<end;j++)m=Math.max(m,Math.abs(vals[j]))
     const scale=m===0?1:m/127
     packed.writeFloatLE(scale,write);write+=4
     for(let j=k;j<end;j++)packed.writeInt8(Math.round(vals[j]/scale),write++)
   }
   chunks.push(packed);blocks++;words+=vals.length
 }
 const header=Buffer.alloc(16)
 header.write('FSEG',0);header.writeUInt32LE(bytes.length,4)
 header.writeUInt32LE(blocks,8);header.writeUInt32LE(step,12)
 const compressed=gzipSync(Buffer.concat([header,masked,...chunks]),{level:5})
 writeFileSync(output,compressed)
 console.log('Float32',blocks,words,bytes.length,'→',compressed.length)
}
if(process.argv[1]?.endsWith('multiclass.mjs'))multiclass()

