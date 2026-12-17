import path from 'node:path'
import fs from 'node:fs'
let I={}
let names='undo-2 redo-2 rotate-ccw chevron-down chevron-right chevron-left chevron-up check settings-2 sliders-horizontal scan-face bone layers layers-2 scan-line scan-eye hand move move-3d rotate-3d orbit scan search zoom-in zoom-out focus expand shrink plus minus glasses eye eye-off eye-closed face-slightly-smiling face-neutral face-grinning face-angry face-slightly-frowning accessibility mic volume-2 volume-x audio-lines play pause square repeat-2 refresh-cw loader-circle circle-help circle-question-mark sun sun-medium moon lamp-desk contrast palette swatch-book lightbulb box camera download upload image file-json file-box save folder-open trash-2 x panel-right-close panel-right-open split grip-vertical circle-dot circle circle-check check-check circle-slash-2 axis-3d columns-2 move-horizontal move-vertical maximize minimize fingerprint blend copy book-open info badge-info scan-line hand-grab pointer mouse-pointer-2 mouse-pointer-click dot frame square-dashed-mouse-pointer hand-coins spline settings circle-user-round wind waves-ladder grid-2x2 ellipsis circle-pause circle-play audio-waveform speech headphones equal approximately-equal waves-ladder keyboard brush brush-cleaning push-pin pin feather blend panels-top-left scan-text radius database shapes lock-keyhole save-all ruler rotate-cw rotate-3d align-horizontal-justify-center move-right file-down file-up chart-no-axes-column settings sun-dim user-round clock-3 focus circle-off goal crosshair scan-face dashed-line-square arrow-left-right maximize-2 minimize-2 image-down file-plus-2 arrow-down-to-line package inspect give-way square-dashed-bottom-code split-square-horizontal between-horizontal-start hand-pointing scan-search contrast panels-top-left grip-horizontal mountain-snow aperture droplet square-split-horizontal bot-message-square pause play plus-circle signpost'.split(' ')
for(let key of names){
 let file=path.resolve('node_modules/lucide/dist/esm/icons/'+key+'.mjs')
 if(!fs.existsSync(file))continue
 let mod=await import(file)
 I[key]=mod.default.map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
}
I.nose='<path d="M13.5 2.3c0 2.8.2 5.3 1.3 7.6L17 14c.5 1.2-.4 2.1-1.7 2.3-1.8.4-2.3 1.4-3.3 1.4s-1.5-1-3.3-1.4C7.4 16 6.5 15.2 7 14l2.1-4.1c1.2-2.3 1.4-4.8 1.4-7.6"/><path d="M6.2 11.9c-2 1.4-2.8 5.2 1.9 5.1m9.7-5.1c2 1.4 2.8 5.2-1.9 5.1"/>'
I.lips='<path d="M2 12c3-1.3 5.6-5 8.1-4.2L12 8.5l1.9-.7c2.5-.8 5.1 2.9 8.1 4.2-2.7 3.2-5.5 5.4-10 5.4S4.7 15.2 2 12Z"/><path d="M2 12c3.8.5 6.8-.1 10 0s6.2.5 10 0"/>'
I.head='<path d="M6 21l1.2-4.8C5.6 14.6 4 12.8 4 9a7.3 7.3 0 0 1 14.6-.2l.1.9 1.8 3.4c.4.7-.3 1-1.9 1v2.4c0 2.1-1.1 2.8-2.9 2.6l-2.3-.4-.4 2.3"/><path d="M16.2 10.5h.2M10.3 10a1.5 1.5 0 1 0 0 3"/>'
I.jaw='<path d="M4 4v5c0 4.7 1.1 6.8 5.7 10.7a3.6 3.6 0 0 0 4.6 0C18.9 15.8 20 13.7 20 9V4M9.3 14.6h5.4"/>'
I.muscle='<path d="M4 14C4 10 7 7 10.5 5l6-2 4.5-.5-.6 5.5-2.5 6c-1.8 3.8-4 5.4-8.3 5.4L3 21l1-7Z"/><path d="M4 19C9 17 15 11 18.5 5M5 16c1.7-2.5 3.1-5.7 9.5-10M9 18c3.7-1.9 6.5-4.9 9-8.5"/>'
I.hair='<path d="M4 16C1.1 9.8 4.8 3.8 10 4c2-1 4-2 7 0s5.9 5.5 3 12l-2-6c-4-.5-5-2.2-6-4-1 3.1-4.1 4.3-6 5Z"/><path d="M5 17c1 2 3.8 4 7 4s6-2 7-4"/>'
I.pinch='<path d="M11 12V5.7a1.9 1.9 0 1 1 3.8 0V10l4.6 1.2c1.6.6 2.1 1.5 1.7 3.2l-1.4 5.2c-.3 1.2-1 1.8-2.5 1.8h-6.5c-1 0-1.6-.3-2.2-1.1l-4.7-6.6a1.7 1.7 0 0 1 .6-2.6c.8-.4 1.7-.2 2.3.5l2.7 2.6M7 6a6 6 0 0 1 1.7-4.2M18.8 6A6 6 0 0 0 17 1.8"/>'
fs.writeFileSync('src/icons.js','// Lucide icons ISC / MIT, plus custom facial landmarks. See NOTICE.\nconst data='+JSON.stringify(I)+';\n'+`
export function icon(key,size=19,cls=''){
 return '<svg aria-hidden="true" class="icon '+cls+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(data[key]||data.circle)+'</svg>'
}`)
console.log('icons',Object.keys(I).length)
