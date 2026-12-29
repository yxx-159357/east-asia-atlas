'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),{gzipSync}=require('node:zlib');
// Optional local benchmark. Supply Playwright and its Chromium runtime separately.
const app=path.resolve(__dirname,'..');
const trials=Number(process.argv[2]||3);
if(!Number.isInteger(trials)||trials<1)throw Error('Expected a positive number of rounds');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
const cache=new Map();
function index(dir){
 for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
  if(ent.name[0]==='.'||ent.isSymbolicLink())continue;
  const filename=path.join(dir,ent.name);
  if(ent.isDirectory()){if(dir!==app||['vendor','app','data'].includes(ent.name))index(filename);continue}
  const ext=path.extname(filename),type=mime[ext];if(!type)continue;
  const rel=path.relative(app,filename).replaceAll('\\','/');
  if(!/^(?:app\/|data\/|vendor\/|index\.html$)/.test(rel))continue;
  const raw=fs.readFileSync(filename),gzip=!['.webp','.jpg','.png'].includes(ext);
  const body=gzip?gzipSync(raw):raw;
  cache.set('/east-asia-atlas/'+rel,{body,headers:{'content-type':type,'content-length':body.length,'cache-control':'public, max-age=600',...(gzip?{'content-encoding':'gzip'}:{})}});
 }
}
index(app);
const server=http.createServer((req,res)=>{
 const key=req.url.split('?')[0],file=cache.get(key.endsWith('/')?key+'index.html':key);
 if(!file){res.writeHead(404);return res.end()}
 res.writeHead(200,file.headers);res.end(file.body);
});
const profiles=[
 {name:'mobile-20M',width:390,height:844,rate:4,mbps:20,latency:30},
 {name:'desktop-4M',width:1440,height:900,rate:1,mbps:4,latency:100},
 {name:'mobile-4M',width:390,height:844,rate:4,mbps:4,latency:100},
 {name:'desktop-20M',width:1440,height:900,rate:1,mbps:20,latency:30}
];
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/east-asia-atlas/';
 const browser=await chromium.launch({executablePath:process.env.ATLAS_BROWSER||undefined,headless:true,args:['--disable-extensions','--disable-background-networking']});
 console.log('Chromium',browser.version());
 const results=[];
 try{
  for(let i=1;i<=trials;i++)for(const profile of profiles){
   const {name,width,height,rate,mbps,latency}=profile,mobile=width<620;
   if(process.argv[3]&&process.argv[3]!==name)continue;
   const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,hasTouch:mobile,isMobile:mobile,locale:'zh-CN'});
   const p=await c.newPage(),cdp=await c.newCDPSession(p),issues=[];
   p.on('pageerror',e=>issues.push(e.message));
   p.on('response',r=>{if(r.status()>=400)issues.push(r.url())});
   await cdp.send('Emulation.setCPUThrottlingRate',{rate});
   await cdp.send('Network.enable');
   if(mbps)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:mbps*125000,uploadThroughput:1250000});
   await c.addInitScript(()=>{
    const stats=window.__startup={tasks:[]};
    new PerformanceObserver(list=>{for(const e of list.getEntries())stats.tasks.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true});
    // The scale is populated at the end of the first draw, after the map canvas has been painted.
    const obs=new MutationObserver(()=>{
     if(!document.querySelector('#scale')?.textContent||!window.Atlas?.map?.dragging?.enabled())return;
     stats.draw=performance.now();obs.disconnect();
     requestAnimationFrame(()=>{stats.ready=performance.now()});
    });
    obs.observe(document,{childList:true,subtree:true});
   });
   for(const mode of ['cold','warm']){
    await p.goto(url,{waitUntil:'commit',timeout:60000});
    await p.waitForFunction(()=>window.__startup?.ready>0,null,{timeout:60000});
    await p.waitForLoadState('networkidle',{timeout:60000});
    await p.waitForFunction(()=>!document.querySelector('#loading:not([hidden])'),null,{timeout:60000});
    const record=await p.evaluate(()=>{
     const {ready,draw,tasks}=window.__startup;
     const resources=performance.getEntriesByType('resource'),scripts=resources.filter(r=>r.initiatorType==='script'),
           tiles=resources.filter(r=>r.name.includes('/terrain/'));
     const sum=(rs,k)=>rs.reduce((total,e)=>total+e[k],0);
     const end=rs=>Math.round(Math.max(0,...rs.map(e=>e.responseEnd)));
     const pre=scripts.filter(r=>r.responseEnd<=draw);
     const maxTask=Math.max(0,...tasks.filter(t=>t[0]<draw).map(t=>t[1]));
     return {ready:Math.round(ready),firstDraw:Math.round(draw),lastPreDrawScript:end(pre),
      scriptCount:pre.length,jsTransferred:sum(pre,'transferSize'),jsRaw:sum(pre,'decodedBodySize'),
      terrainEnd:end(tiles),terrainCount:tiles.length,terrainTransferred:sum(tiles,'transferSize'),
      totalTransferred:sum(resources,'transferSize'),maxLongTask:maxTask,
      paint:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0)};
    });
    if(issues.length)throw new Error(issues.join(', '));
    console.log(name,i,mode,record.ready,'ms, last JS',record.lastPreDrawScript,'ms, map tiles',record.terrainCount,'last tile',record.terrainEnd,'max task',record.maxLongTask,'ms');
    results.push({name,i,mode,...record});
   }
   await c.close();
  }
  if(!results.length)throw Error('Unknown profile');
  const summary=[];
  for(const name of new Set(results.map(r=>r.name)))for(const mode of ['cold','warm']){
   const sample=results.filter(r=>r.name===name&&r.mode===mode);
   const median=key=>{
    const values=sample.map(r=>r[key]).sort((a,b)=>a-b);
    return (values[Math.floor(trials/2)]+values[Math.ceil(trials/2)-1])/2;
   };
   const row={name,mode};
   for(const k of ['ready','lastPreDrawScript','maxLongTask','jsTransferred','terrainEnd','terrainCount','totalTransferred'])row[k]=median(k);
   summary.push(row);
  }
  console.table(summary);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
