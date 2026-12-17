import fs from 'node:fs'
import path from 'node:path'
import {chromium} from 'playwright'
import http from 'node:http'
export async function run(root,cb,{width=820,height=920,offline=false,sw=false,hash='',reducedMotion='no-preference'}={}){
 let server,browser
 try{
  let url
  if(offline)url='file://'+path.resolve(root)
  else{
   server=http.createServer((req,res)=>{
    let p=decodeURIComponent(req.url.split('?')[0]);if(p==='/')p='/index.html'
    let file=path.resolve(root+p)
    if(!file.startsWith(path.resolve(root)+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile()){
     res.writeHead(404);return res.end('not found')
    }
    let ext=p.split('.').at(-1)
    res.writeHead(200,{'Content-type':({html:'text/html;charset=utf-8',js:'application/javascript',css:'text/css',webp:'image/webp',jpg:'image/jpeg',mp3:'audio/mpeg',woff2:'font/woff2'})[ext]||'application/octet-stream'})
    fs.createReadStream(file).pipe(res)
   })
   await new Promise(r=>server.listen(0,'127.0.0.1',r))
   url='http://127.0.0.1:'+server.address().port+'/'
  }
  let executablePath='runtime/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
  if(!fs.existsSync(executablePath))executablePath=process.env.CHROME
  browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage',...(process.env.FORMA_EGL==='1'?['--use-gl=angle','--use-angle=gl-egl','--ozone-platform=x11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']),'--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required',...(sw?['--disable-webgl']:[])]})
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,acceptDownloads:true,reducedMotion})
  const page=await ctx.newPage()
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(!m.text().includes('ReadPixels'))console.log(m.type(),m.text().slice(0,3300))})
  page.on('pageerror',e=>{console.error(e);errors.push(String(e))})
  if(offline)await ctx.setOffline(true)
  await page.goto(url+hash,{waitUntil:'load',timeout:240000})
  await cb(page,ctx,errors)
  if(errors.length)throw Error(errors[0])
 } finally {if(browser)await browser.close(); if(server)server.close()}
}
