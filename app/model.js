'use strict';
// Data modules are scripts (not fetch requests), so file:// works without a server.
const A = window.Atlas = {};
const Q = (s,el=document)=>el.querySelector(s);
const QA = (s,el=document)=>Array.from(el.querySelectorAll(s));
const esc = t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const words = s=>(s||'').split(' ').filter(Boolean);
const kinds={river:'河流',lake:'湖泊与水库',sea:'海域',strait:'海峡',mountain:'山脉',plain:'平原',basin:'盆地',upland:'高原',desert:'荒漠',steppe:'草原',isle:'岛屿与半岛',city:'现代城市',site:'历史地点',province:'现代行政区',group:'人群活动区域',capital:'政权中心',garrison:'军事据点',conflict:'争夺地区',event:'历史事件',note:'笔记',pin:'地图位置',tie:'政治关系'};
const state=A.state={year:1636,chapter:2,mode:'map',side:'chapters',period:'focus',filter:'全部',cut:.53,sel:null,collapsed:false,notes:[],layers:{rivers:true,landforms:true,grass:true,lakes:true,seas:true,relief:true,borders:false,provinces:false,cities:true,actors:true,events:true,routes:true,ties:false,notes:true}};
const layerFor={river:'rivers',lake:'lakes',sea:'seas',strait:'seas',mountain:'landforms',upland:'landforms',plain:'landforms',isle:'landforms',basin:'landforms',steppe:'grass',desert:'grass',city:'cities',site:'actors',capital:'actors',garrison:'actors',group:'actors',conflict:'actors',province:'provinces',note:'notes',event:'events',tie:'ties'};
const normalize=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').replace(/[\s·’'\-._（）()《》]/g,'');
const simple={鹿兒島:'鹿儿岛',臺灣:'台湾岛',天山山脈:'天山山脉',沖繩島:'冲绳岛',四國:'四国',鄂爾多斯沙漠:'鄂尔多斯沙漠',日本:'日本列岛',青海湖:'青海湖'};
// Group continuous multi-name source records only where the identity is established.
const sameCourse=new Set(['伊希姆河','鄂畢河','小葉尼塞伊河','怒江','伊洛瓦底江','安加拉河','额尔齐斯河','布拉马普特拉河']);
const seen=new Map();
const sourceGroups=new Map();
const physicalFeatures=Physical.filter((o,index)=>{
 const target=seen.get(o.n);
 if(o.k==='river'&&target)sourceGroups.get(target).push(index);
 else if(o.l)sourceGroups.set(o,[index]);
 if(o.k!=='river'||!sameCourse.has(o.n))return true;
 if(!seen.has(o.n)){seen.set(o.n,o);return true}
 const first=seen.get(o.n);first.l.push(...o.l);first.a=[...new Set([...first.a,...o.a])];return false;
});
Object.assign(simple,{'鄂畢河':'鄂毕河','葉尼塞河':'叶尼塞河','科雷馬河':'科雷马河','因迪吉爾卡河':'因迪吉尔卡河','噴赤河':'喷赤河','小葉尼塞伊河':'小叶尼塞河'});
const places=A.places=[...Hydro,...physicalFeatures,...Localities];
for(let o of places) {
 if(simple[o.n]&&simple[o.n]!==o.n){o.a.push(o.n);o.n=simple[o.n]}
 if(o.n==='台湾岛')o.a.push('台湾','臺灣島');
 if(o.n==='朝鲜海峡')o.a.push('对马海峡','Tsushima Strait');
}
for(let o of Gazetteer) {
 const target=places.find(p=>p.n===o.n&&(!o.k||o.k===p.k)&&p.k!=='province');
 if(!target){places.push(o);continue}
 const aliases=[...new Set([...(o.a||[]),...target.a])];
 Object.assign(target,o,{a:aliases,curated:true});
}
// Priority of a search hit is independent of the source file's ordering.
const place=n=>places.find(o=>o.n===n&&o.k!=='province')||places.find(o=>o.n===n);
const coords=n=>Array.isArray(n)?n:place(n)?.p;
const near=(o,y=state.year)=>o.start<=y&&y<=o.end;
const when=o=>o.start===o.end?o.start+' 年':o.start+'–'+o.end+' 年';
const title=(o,modern=false,y=state.year)=>{
 if(!o)return '';
 if(modern)return o.modern&&o.k==='city'?o.modern:o.n;
 return o.past?.find(([a,b])=>y>=a&&y<=b)?.[2]||o.n;
};
const events=A.events=Epochs.events.map(([start,end,n,category,loc,area,info,people,refs,links,route],i)=>({start,end:end||start,n,k:'event',category,p:coords(loc),loc,area,info,people,refs,links,route:words(route),id:'ev'+i,r:0,a:[area,people,String(start)]}));
const chapters=A.chapters=Epochs.chapters.map(([n,subtitle,y,box,info,links,years],index)=>({n,subtitle,y,box,info,links,index,events:words(years).map(y=>events.find(e=>e.start===+y))}));
const actors=A.actors=Actors.map(([start,end,n,k,color,loc,anchor,info,refs,links],i)=>({start,end,n,k,color,loc,p:loc?coords(loc):anchor,anchor,info,refs,links,id:'actor'+i,r:1,a:[n==='清'?'大清 清朝':n==='明'?'大明 明朝':n==='朝鲜'?'朝鲜王朝 李朝':n==='后金'?'后金汗国':'']}));
const ties=A.ties=Ties.map(([start,end,n,a,b,type,refs],i)=>({start,end,n,p:coords(a),to:coords(b),type,k:'tie',refs,id:'tie'+i,links:[a,b].filter(x=>typeof x==='string').join(' '),info:'连线连接双方的代表地点，只表示联系，不复原行军道路、使节行程或政治疆界。'}));
const regions=Regions.map(([n,alt,bbox],i)=>({n:n+' · 区域',a:[n,...words(alt)],k:'region',id:'region'+i,bbox,p:[(bbox[0]+bbox[2])/2,(bbox[1]+bbox[3])/2]}));
const networks=A.networks=Networks.map(([n,links,info,refs],i)=>{
 const parts=words(links).map(name=>places.find(o=>o.k==='river'&&o.n===name)).filter(Boolean);
 return {n,links,info,refs,parts,p:parts[0].p,id:'system'+i,k:'network',l:parts.flatMap(o=>o.l),a:[n.replace('水系','流域')]};
});
kinds.network='水系联览';kinds.region='区域视图';layerFor.network='rivers';
kinds.border='历史界线';layerFor.border='frontiers';state.layers.frontiers=true;
const frontiers=A.frontiers=Outlines.map(([key,start,end,from,to,l])=>{
 let [name,info]=FrontierKeys[key];
 if(key==='jin'&&start>=1636){
  name='清初（入关前）';
  info+=' 1636 年改号为清。原库沿用 Later Jin Dynasty 至 1644 年，此处按政权更名区分。原图在蒙古高原和黑龙江流域有线段与今界高度重合，缺乏独立佐证，已删除。保留的南缘反映明朝北部的接触地带。';
 }
 if(key==='qing'&&start<=1695)info+=' 蒙古高原部分原图轮廓与今界高度相似，缺少足够佐证，已省略。';
 return {n:name+' · 范围概示',a:[name+'疆界',name+'边界','历史国界'],style:'extent',key,start,end,l,info,from,to,refs:'clio clioPaper'+(key==='khalkha'?' kh':key==='jin'?' qing south':key==='qing'&&start<=1695?' kh nz':'')};
}).concat(DatedLines.map(([n,start,end,style,refs,links,info,parts])=>({
 n,start,end,style,refs,links,info,a:style==='defense'?['辽西防线','明军防线']:style==='military'?['三八线','北纬38度']:['历史边界','历史国界',parts==='50N'?'桦太 北纬50度 朴茨茅斯条约':/鸭绿江|图们江/.test(n)?'朝鲜边界':'清俄边界'],
 l:parts==='38N'?Parallel38:parts==='50N'?Parallel50:parts==='forts'?[words(links).map(coords)]:parts.map(([name,a,b])=>place(name).l[0].slice(a,b))
})));
for(const [i,o] of frontiers.entries()){
 const line=o.l.reduce((a,b)=>a.length>b.length?a:b);
 Object.assign(o,{id:'boundary'+i,k:'border',r:3,p:line[Math.floor(line.length/2)]});
}
kinds.modernBorder='现代分界';layerFor.modernBorder='borders';
const modernBorders=A.modernBorders=[];
const pairMap=new Map();
for(const group of [0,2])for(const [i,[left,right,type]] of BoundaryNames[group].entries()){
 const a=EdgeNames[left]||left,b=EdgeNames[right]||right,dmz=type==='Line'&&[a,b].includes('韩国');
 const ab=EdgeShortcuts[a+'/'+b],ba=EdgeShortcuts[b+'/'+a],short=ab||ba;
 const style=group===0?'standard':type==='Line'?'control':'uncertain';
 const pair=short?short:[a,b].sort().join('/');
 const label=style==='standard'?'国界':style==='control'?'控制线':'争议或未定界段';
 const key=pair+'|'+style;
 if(!pairMap.has(key)){
  const n=dmz?'朝鲜半岛军事分界线':(short||a+'与'+b)+label;
  const o={id:'modernEdge'+modernBorders.length,n,k:'modernBorder',style,dmz,refs:dmz?'admin armistice':'admin',
   l:[],r:2,a:[a+'与'+b,b+'与'+a,pair+'边界','现代'+label,dmz?'停战线 DMZ 三八线对照':''],pair:[a,b]};
  pairMap.set(key,o);modernBorders.push(o);
 }
 const o=pairMap.get(key),line=Boundaries[group][i];o.l.push(line);
 if(!o.p||line.length>o.longest){o.longest=line.length;o.p=line[Math.floor(line.length/2)]}
}
const all=A.all=[...places,...events,...actors,...ties,...networks,...regions,...frontiers,...modernBorders];
const byID=A.byID=new Map();
function register(o,i){
 o.id=o.id||'geo'+i;
 // Most users pan and read before searching. Build each alias list only once.
 if(o.k==='note')o.index=searchTerms(o);
 byID.set(o.id,o);
}
function searchTerms(o){
 return [o.n,o.modern,...(o.a||[]),o.people,o.area,...(o.past||[]).map(c=>c[2])].filter(Boolean).map(normalize);
}
all.forEach(register);
const seek=(q,limit=32)=>{
 const term=normalize(q); if(!term)return [];
 let matches=[];
 for(const o of all.concat(state.notes)){
  if(!o.n)continue;
  if(o.k==='border'&&o.style==='extent'&&!near(o))continue;
  let score=0;
  o.index??=searchTerms(o);
  for(const [i,n] of o.index.entries()){
   if(n===term)score=Math.max(score,i===0?120:110);
   else if(n.startsWith(term))score=Math.max(score,i===0?88:78);
   else if(n.includes(term))score=Math.max(score,i===0?65:52);
  }
  if(!score)continue;
  if(o.k==='province')score-=6;
  if(o.k==='river'||o.curated)score+=6;
  if(o.start&&!near(o))score-=4;
  matches.push([score-(o.r||0)*.4,o]);
 }
 return matches.sort((a,b)=>b[0]-a[0]).slice(0,limit).map(m=>m[1]);
};
const fitsEvent=e=>(state.filter==='全部'||state.filter===e.category);
const uniqueYears=()=>[...new Set(events.filter(fitsEvent).map(e=>e.start).concat(state.notes.map(n=>n.start)))].sort((a,b)=>a-b);
function periodName(y){
 if(y<1368)return '元代';if(y<1583)return '明代';if(y<1616)return '明末';
 if(y<1636)return '明末 · 后金';if(y<1644)return '明末 · 清初';
 if(y<=1722)return '清初';if(y<=1840)return '清代';if(y<=1911)return '晚清';
 if(y<1931)return '近代东亚';if(y<1945)return '战争年代';return '战后东亚';
}
function periodBounds(){return state.period==='focus'?Epochs.focus:[Epochs.min,Epochs.max]}
const posText=p=>Math.abs(p[1]).toFixed(2)+'°'+(p[1]>=0?'N':'S')+'  ·  '+Math.abs(p[0]).toFixed(2)+'°'+(p[0]>=0?'E':'W');
A.seek=seek;
