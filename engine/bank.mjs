import {build}from'esbuild'
await build({entryPoints:['source/qvoice/voice-src.mjs'],format:'esm',target:'es2020',minify:true,charset:'utf8',bundle:true,legalComments:'inline',outfile:'src/assets/voice.mjs'})
