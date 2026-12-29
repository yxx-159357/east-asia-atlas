// Rebuild a scale-specific Natural Earth overview. No changes to source layers.
// Node 18+. Use --check to verify it matches the sources instead of writing.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['Coasts','Physical','Boundaries','views','frontiers'])require('../data/'+name+'.js');
const maxZoom=5.25;
const pixels=256*2**maxZoom;
// Douglas-Peucker in Web Mercator. Keep original vertices and endpoints.
// Do not collapse small islands or lake rings into open lines.
function reduce(line){
 if(line.length<=4)return line;
 const points=line.map(([x,y])=>[x*pixels/360,Math.asinh(Math.tan(Math.min(85,Math.max(-85,y))*Math.PI/180))*pixels/(2*Math.PI)]);
 const last=points.length-1,keep=new Uint8Array(line.length),todo=[[0,last]];
 keep[0]=keep[last]=1;
 while(todo.length){
  const [a,b]=todo.pop(),[x,y]=points[a],dx=points[b][0]-x,dy=points[b][1]-y,len=dx*dx+dy*dy;
  let far=.55**2,index=0;
  for(let i=a+1;i<b;i++){
   const u=points[i][0]-x,v=points[i][1]-y;
   const t=len?Math.min(1,Math.max(0,(u*dx+v*dy)/len)):0;
   const d=(u-t*dx)**2+(v-t*dy)**2;
   if(d>far){far=d;index=i}
  }
  if(index){keep[index]=1;todo.push([a,index],[index,b])}
 }
 const slim=line.filter((_,i)=>keep[i]);
 return slim.length<4&&line[0][0]===line[last][0]&&line[0][1]===line[last][1]?line:slim;
}
// Signed coordinate deltas, encoded in printable 5-bit groups (polyline).
function pack(line){
 let x=0,y=0,s='';
 function write(delta){
  let n=delta<0?-delta*2-1:delta*2;
  while(n>=32){s+=String.fromCharCode(95+(n&31));n>>>=5}
  s+=String.fromCharCode(63+n);
 }
 for(const [lon,lat] of line){
  const u=Math.round(lon*1e4),v=Math.round(lat*1e4);
  assert(lon===u/1e4&&lat===v/1e4,'Review source precision before packing');
  write(u-x);write(v-y);x=u;y=v;
 }
 return s;
}
// Preserve every vertex used by a river system or a dated border. In particular,
// a treaty may reference a subrange by the source's *original* vertex index.
const exact=new Set(Networks.flatMap(s=>s[1].split(' ')));
for(const d of DatedLines)if(Array.isArray(d[7]))for(const [n] of d[7])exact.add(n);
const physical=Physical.map(o=>o.l?{...o,l:o.l.map(l=>pack(exact.has(o.n)?l:reduce(l)))}:o);
const coasts=Coasts.map(l=>pack(reduce(l)));
// National, disputed and control lines are lossless. Provincial lines load on demand.
const edges=Boundaries.map((group,i)=>i===1?[]:group.map(pack));
const text='// Generated from Natural Earth by tools/overview.cjs\nwindow.AtlasOverview='+JSON.stringify({maxZoom,coasts,physical,edges,names:BoundaryNames})+';\n';
const file=path.join(__dirname,'..','data','Overview.js');
if(process.argv.includes('--check')){
 assert(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')===text,'Run node tools/overview.cjs to refresh Overview.js');
}else fs.writeFileSync(file,text);
console.log('Overview.js',Buffer.byteLength(text),'bytes, gzip',require('node:zlib').gzipSync(text).length);
