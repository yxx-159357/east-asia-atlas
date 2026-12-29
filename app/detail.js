'use strict';
// Optional fine-detail files use <script> so the same site also runs from file://.
const fineData=new Map();
const originalCount=Physical.length;
let statusTimer=0;
function assetStatus(){
 if(!A.firstMap)return;
 const box=Q('#loading'),button=box.querySelector('button'),label=box.querySelector('span');
 const failed=[...fineData.values()].includes('failed')||tileErrors.size;
 const pending=[...fineData.values()].includes('loading')||viewTiles.some(t=>!images.get(t.key)?.naturalWidth);
 if(!failed&&!pending){
  clearTimeout(statusTimer);statusTimer=0;box.hidden=true;return;
 }
 function show(){
  label.textContent=failed?'部分细节未载入，仍可浏览地图。':'正在加载地图细节…';
  button.hidden=!failed;box.hidden=false;
 }
 if(!failed&&box.hidden){
  if(!statusTimer)statusTimer=setTimeout(()=>{statusTimer=0;show()},800);
 }else{clearTimeout(statusTimer);statusTimer=0;show()}
}
function firstMap(){
 if(A.firstMap)return;
 A.firstMap=true;
 const box=Q('#loading');
 box.hidden=true;box.classList.add('ready');
 box.querySelector('button').onclick=()=>{
  for(const [name,status] of fineData)if(status==='failed')fineData.delete(name);
  retryTerrain();requestDetails();assetStatus();
 };
}
function useWater(data){
 if(data.length!==originalCount)throw Error('Physical data changed. Refresh the overview.');
 const updates=[];
 for(const [target,ids] of sourceGroups){
  const lines=ids.flatMap(i=>data[i].l);
  if(!lines.every(l=>l?.length))throw Error('Missing water geometry');
  updates.push([target,lines]);
 }
 for(const [o,lines] of updates){
  o.l=lines;o.metrics=null;assignShape(o,lines,o.k==='lake');
 }
 for(const o of networks)o.l=o.parts.flatMap(p=>p.l);
}
function detailScript(name,apply){
 if(fineData.has(name))return;
 fineData.set(name,'loading');
 const tag=document.createElement('script'),old=window[name];
 function end(ok){
  tag.remove();
  fineData.set(name,ok?'done':'failed');
  if(ok){dataRevision++;if(!motion)scheduleDraw()}
  assetStatus();
 }
 tag.src='data/'+name+'.js';
 tag.onload=()=>{
  try{
   if(window[name]===old)throw Error('Missing detail data');
   apply(window[name]);
  }catch(e){console.warn(e);return end(false)}
  end(true);
 };
 tag.onerror=()=>end(false);
 document.head.appendChild(tag);
}
function requestDetails(){
 if(motion)return;
 const l=state.layers,s=state.sel;
 if(z>overviewLimit)detailScript('Coasts',rows=>{land=rows.map(l=>shape([l],true))});
 if((z>overviewLimit&&(l.rivers||l.lakes))||s&&sourceGroups.has(s)&&!networks.some(n=>n.parts.includes(s)))
  detailScript('Physical',useWater);
 if(z>=3.6&&(state.mode==='compare'||l.provinces))
  detailScript('Boundaries',rows=>{provincialLines=rows[1].map(l=>shape([l]))});
 assetStatus();
}
