// Excerpt two MIT-licensed WebGL blending helpers. Keep attribution and licence alongside them.
import fs from 'node:fs'
const source=fs.readFileSync('source/hairlib/hair-shader.js','utf8')
let code=`// Derived from threejs-hair-shader by Sander Mørch-Jensen — creategamecharacters.com
// SPDX-License-Identifier: MIT
// https://github.com/creategamecharacters/threejs-hair-shader/blob/f0d6cf0d4d309c55b9c5d11370e0a04d04ad05d3/src/hair-shader.js
// Coverage/tone GLSL is adapted to Forma's lighting and tangent attributes.
`
for (let name of ['keepCanvasOpaque','keepCanvasOpaqueStraight']){
 let a=source.indexOf('function '+name+'(')
 if(a<0)throw Error('No source helper')
 code+='export '+source.slice(a,source.indexOf('\n}',a)+2)+'\n'
}
const license=fs.readFileSync('source/hairlib/LICENSE','utf8')
fs.writeFileSync('src/lib/hair-pass.js',code+'\n/*!\n'+license+'\n*/\n')

