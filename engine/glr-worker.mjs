// Use the Apache-2.0 LiteRT compatibility module inside a dedicated local
// worker. Replace its URL loader with a byte loader so file:// never fetches.
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
const runtime='node_modules/@litertjs/core/wasm/litert_wasm_compat_internal'
export async function glrWorker(){
  const glue=readFileSync(runtime+'.js','utf8').split('// Export using')[0]
  if(!glue.includes('ModuleFactory'))throw Error('Incompatible LiteRT loader')
  const bundle=await build({
    entryPoints:['src/photo/glr-worker.js'],bundle:true,platform:'browser',
    format:'iife',external:['node:*'],minify:true,target:'es2020',write:false,legalComments:'inline',
    plugins:[{name:'litert-local',setup(b){
      b.onResolve({filter:/^@litertjs\/wasm-utils$/},()=>({path:'local-wasm',namespace:'local'}))
      b.onLoad({filter:/.*/,namespace:'local'},()=>({contents:glue+'\n'+loader}))
    }}]
  })
  return bundle.outputFiles[0].contents
}
const loader = `
export async function createWasmLib(Library){
  const code=await WebAssembly.compile(self.modelWasm)
  const mod=await ModuleFactory({
    printErr(msg){if(!/^INFO:/.test(msg))console.warn(msg)},
    instantiateWasm(imports,done){WebAssembly.instantiate(code,imports).then(done)}
  })
  return new Library(mod)
}`
