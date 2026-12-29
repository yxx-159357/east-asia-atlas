// Run from any directory with Node.js 18+. No dependencies, network or browser required.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
global.window=global;
for(const name of ['Physical','Hydro','Localities','Boundaries','sources','gazetteer','history','actors','views','Outlines','frontiers']){
 require('../data/'+name+'.js');
}
require('../app/model.js');
require('../app/share.js');
const {places,all,events,chapters,networks,seek}=Atlas;
// A shared view can cross browsers. Personal records must stay on the sender's device.
const sharedState={...Atlas.state,year:1860,mode:'compare',chapter:7,cut:.44,
 notes:[{n:'private-note'}],sel:{id:'note-private'},layers:{...Atlas.state.layers,rivers:false}};
const sharedURL=new URL(Atlas.share.url(sharedState,{lat:46.7403,lng:134.3922},6.7));
assert.equal(sharedURL.origin+sharedURL.pathname,Atlas.share.site);
assert(!/note|private/.test(decodeURIComponent(sharedURL.href)));
const view=Atlas.share.parse(sharedURL.hash);
assert.deepEqual([view.year,view.chapter,view.period,view.lat,view.lng,view.zoom,view.split],[1860,7,'all',46.7403,134.3922,6.7,.44]);
assert(!view.layers.rivers&&view.layers.frontiers&&!('notes' in view.layers));
for(const bad of ['','#year=2050','#year=1636&lat=90&lng=122&z=5','#year=1636&lat=44&lng=121&z=NaN']){
 assert.equal(Atlas.share.parse(bad),null);
}
const coord=(p,msg)=>assert.ok(p?.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90,msg);
const find=n=>places.find(o=>o.n===n);
const idSet=new Set();
for(const o of all){
 assert(!idSet.has(o.id),'重复编号 '+o.id);
 idSet.add(o.id);
 coord(o.p,o.n);
 if(o.start)assert(o.start<=o.end,'时间顺序错误 '+o.n);
 for(const k of (o.refs||'').split(' ').filter(Boolean))assert(Sources[k]?.[1]?.startsWith('https://'),o.n+' 缺少资料 '+k);
 for(const n of (o.links||'').split(' ').filter(Boolean))assert(find(n),o.n+' 缺少关联地点 '+n);
 for(const n of o.route||[])assert(find(n),o.n+' 缺少路径端点 '+n);
 if(o.k==='tie')coord(o.to,o.n);
 if(o.l)for(const l of o.l)for(const p of l)coord(p,o.n);
}
for(const c of chapters)assert(c.events.every(Boolean)&&c.events.some(o=>o.start===c.y),c.n+' 缺少导读事件');
for(const s of networks)assert.equal(s.parts.length,s.links.split(' ').length,s.n);
const active=(name,year)=>Atlas.frontiers.filter(o=>o.n.includes(name)&&o.start<=year&&o.end>=year);
for(const [name,yes,no] of [['关宁锦',1636,1644],['尼布楚条约',1689,1688],['瑷珲条约',1858,1860],['北京条约',1860,1859],['库页岛',1905,1945],['三八线',1945,1944],['中韩界务条款',1909,1908]]){
 assert.equal(active(name,yes).length,1,name+' 起止年错误');
 assert.equal(active(name,no).length,0,name+' 误跨年代');
}
for(const [y,n,box,cut,idx] of BorderStudies){
 assert(cut>.1&&cut<.9&&chapters[idx]&&y>=Epochs.min&&y<=Epochs.max,n);
 assert(box[0]<box[2]&&box[1]<box[3],n);
}
for(const o of Atlas.frontiers){
 assert(o.l.every(l=>l.length>=2)&&o.refs&&o.info,o.n);
 if(o.style==='extent')assert(o.from<=o.start&&o.end<=o.to,o.n+' 超出源时间窗');
}
for(const i of [0,2])assert.equal(Boundaries[i].length,BoundaryNames[i].length);
assert(Atlas.modernBorders.every(o=>o.l.length&&o.n&&o.refs));
assert.equal(Atlas.modernBorders.find(o=>o.dmz)?.style,'control');
assert(Parallel38.flat().every(p=>p[1]===38));
assert(Parallel50.flat().every(p=>p[1]===50));
const dated=(key,y)=>Atlas.frontiers.find(o=>o.key===key&&o.start<=y&&y<=o.end);
assert(dated('jin',1636).l.flat().every(([x,y])=>x<119.5&&y<41.23),'1636 年争议部分未剪除');
assert(dated('khalkha',1636).l.flat().every(([x,y])=>y>=50.6),'误用喀尔喀南缘');
assert(!dated('ming',1644)&&!dated('qing',1644)&&!dated('jin',1644),'入关之年不外推整年领土');
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const [amur,ussuri,sungacha]=active('北京条约',1860)[0].l;
assert(distance(amur.at(-1),ussuri.at(-1))<.03&&distance(ussuri[0],sungacha[0])<.001,'条约界河汇口需复核');
for(const [name,expected] of Object.entries({'汉城':'首尔','서울':'首尔','江户':'东京','盛京':'沈阳',Vladivostok:'海参崴','哈巴罗夫斯克':'伯力','精奇里江':'结雅河','Амур':'黑龙江','鸭绿江':'鸭绿江','Tumen':'图们江'}))assert.equal(seek(name)[0].n,expected,name);
for(const n of ['黑龙江','松花江','嫩江','乌苏里江','图们江','鸭绿江','辽河']){
 const o=find(n);assert(o.l.length===1&&o.l[0].length>=100,n+' 缺少连续河线');
}
for(const [a,b] of [['嫩江','松花江'],['第二松花江','松花江'],['东辽河','辽河'],['西辽河','辽河'],['石勒喀河','黑龙江'],['额尔古纳河','黑龙江']]){
 assert.deepEqual(find(a).l[0].at(-1),find(b).l[0][0],a+' 和 '+b+' 汇流不连续');
}
let tiles=0;
for(const [z,l,r,t,b] of [[3,0,8,0,7],[4,10,16,3,8],[5,20,32,5,16],[6,50,59,19,27],[7,104,113,43,50]]){
 for(let x=l;x<r;x++)for(let y=t;y<b;y++){
  const name=path.join(__dirname,'..','data','terrain',z+'-'+x+'-'+y+'.webp');
  assert.equal(fs.readFileSync(name).subarray(8,12).toString(),'WEBP',name);tiles++;
 }
}
for(const [,file] of fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').matchAll(/(?:src|href)="([^"]+)"/g)){
 if(!file.startsWith('https:'))assert(fs.existsSync(path.join(__dirname,'..',file.split('?')[0])),file);
}
// Independently initialize the web overview. Compare identities and exact
// reference lines with the full-resolution source used in the checks above.
const vm=require('node:vm');
const world={};
world.window=world;
vm.createContext(world);
for(const file of ['data/Overview','app/overview','data/Hydro','data/Localities','data/gazetteer','data/sources','data/history','data/actors','data/views','data/Outlines','data/frontiers','app/model']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),world,{filename:file+'.js'});
}
assert.equal(world.Boundaries[1].length,0,'省界应按需加载');
const verify=(name,read)=>assert.equal(JSON.stringify(read(world.Atlas))===JSON.stringify(read(Atlas)),true,name+' 与原始数据不一致');
verify('搜索条目',a=>a.all.map(o=>[o.id,o.k,o.n,o.a,o.p]));
verify('联览水系',a=>a.networks.map(o=>o.l));
verify('历史界线',a=>a.frontiers.map(o=>o.l));
verify('现代界线',a=>a.modernBorders.map(o=>o.l));
console.log('已通过本地数据检查', {chapters:chapters.length,events:events.length,geography:places.length,networks:networks.length,frontiers:Atlas.frontiers.length,modern:Atlas.modernBorders.length,tiles});
