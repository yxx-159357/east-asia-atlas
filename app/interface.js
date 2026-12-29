'use strict';
const $=id=>document.getElementById(id);
const intCN='一二三四五六七八九十';
const action=(a,content,cl='',extra='')=>`<button data-action="${a}" class="${cl}" ${extra}>${content}</button>`;
const jump=(o,txt,cl='',extra='')=>o?`<button data-id="${esc(o.id)}" class="${cl}" ${extra}>${txt}</button>`:'';
const chips=s=>`<div class="chips">${words(s).map(n=>jump(place(n),esc(n))).join('')}</div>`;
const typeName=o=>o.k==='event'?o.category:o.k==='note'?o.category:kinds[o.k]||'地理对象';
const which=o=>({river:'water',network:'water',region:'map',lake:'water',sea:'water',strait:'water',mountain:'mount',plain:'mount',upland:'mount',event:'flag',note:'note',capital:'flag',province:'map'})[o.k]||'pin';
const dateRange=o=>o.start?when(o)+' · ':'';
const refs=(s,o=null)=>`<div class="refs">${[...new Set(words(s))].filter(k=>Sources[k]).map(k=>link(Sources[k][0],Sources[k][1])).join('')}${o?.url?link('WaterwayMap · '+o.n+' 原始河段',o.url):''}${(o?.extra||[]).map((t,i)=>link('源段数据 '+(i+1),t)).join('')}</div>`;
const link=(label,url)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external',14)}</a>`;
let resultList=[],pickIndex=0,playing=null,notification=0,editing=false,selecting=false,lastClick=null,chapterInfo=null,editDraft=null,returnTo=null;
const toast=(txt,t=2600)=>{clearTimeout(notification);$('toast').textContent=txt;$('toast').hidden=false;notification=setTimeout(()=>$('toast').hidden=true,t)};
const cssActive=(s,on)=>QA(s).forEach(el=>{el.classList.toggle('active',on(el));el.setAttribute('aria-pressed',String(on(el)))});
function collapse(v){
 state.collapsed=v;$('panel').hidden=v;$('unfold').hidden=!v;
 if(A.firstMap&&compact())scheduleDraw();
}

// Notes stay independent of the immutable gazetteer. Imported content is always text.
const STORE='eastasia.reader.notes.v1', DRAFT=STORE+'.draft';
const categories=['笔记','地点','问题','事件'];
let storeOK=true,damaged=false,imports=[],draftData=null;
const newID=()=> 'note-'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
function cleanNote(o,draft=false){
 if(!o||typeof o!=='object'||!Array.isArray(o.p)||o.p.length!==2||!o.p.every(Number.isFinite)||o.p[0]<18||o.p[0]>195||o.p[1]<-10||o.p[1]>84)throw Error('地图坐标超出可用区域');
 if(!Number.isInteger(o.start)||o.start<Epochs.min||o.start>Epochs.max)throw Error('年份超出时间轴范围');
 if(!categories.includes(o.category)||typeof o.n!=='string'||o.n.length>120||(!draft&&!o.n.trim())||typeof o.body!=='string'||o.body.length>30000)throw Error('请核对标题、类别与正文长度');
 if(typeof o.id!=='string'||!/^note-[\w-]{3,90}$/.test(o.id))throw Error('笔记编号无效');
 return {id:o.id,n:o.n,category:o.category,k:'note',p:o.p.map(x=>+x.toFixed(6)),start:o.start,end:o.start,body:o.body,chapter:Number.isInteger(o.chapter)&&chapters[o.chapter]?o.chapter:-1,anchor:typeof o.anchor==='string'?o.anchor.slice(0,150):'',modified:Number.isFinite(o.modified)?o.modified:0};
}
function receiveNotes(list){
 for(const old of state.notes)byID.delete(old.id);
 state.notes=list.sort((a,b)=>b.modified-a.modified);
 state.notes.forEach(o=>{register(o);o.index.push(normalize(o.anchor),normalize(o.body),String(o.start))});
 $('count').textContent=list.length||'';timeline();scheduleDraw();
}
function toDisk(list){return list.map(({index,...note})=>note)}
function saveNotes(list){
 if(!damaged)try{
  localStorage.setItem(STORE,JSON.stringify(toDisk(list)));storeOK=true;
 }catch{storeOK=false}
 receiveNotes(list);
 if(!storeOK||damaged)toast('浏览器无法写入，当前更改仅在本页。请立即导出备份。',7500);
 return storeOK&&!damaged;
}
function loadNotes(){
 try{
  const s=localStorage.getItem(STORE);
  if(s)try{receiveNotes(JSON.parse(s).map(o=>cleanNote(o)))}catch{damaged=true;toast('本地笔记格式异常，已停止覆盖。请从笔记面板导出原文件。',6000)}
  try{draftData=cleanNote(JSON.parse(localStorage.getItem(DRAFT)),true)}catch{}
  localStorage.setItem(STORE+'.check','ok');localStorage.removeItem(STORE+'.check');
 }catch{storeOK=false;toast('本地存储不可用，笔记请用 JSON 导出。',5400)}
}
function notesPanel(){
 if(editing)keepDraft();
 stop();state.sel=null;
 panel('我的笔记',`<div class="row" style="justify-content:space-between"><h2>阅读笔记</h2><span class="tag">${state.notes.length} 条</span></div>
 <div class="row" style="margin:12px 0">${action('add',icon('plus',16)+'新建笔记','solid')}${draftData?action('draft','继续草稿','outline'):''}</div>
 ${state.notes.length?'<input id="noteSearch" placeholder="查找笔记、地点、年份" aria-label="查找笔记" style="width:100%">':''}
 <div class="notelist" id="myList"></div>
 <small>${damaged?'本地数据未能解析，已停止覆盖。请先导出。':storeOK?'笔记保存在当前浏览器。移动文件、切换浏览器或清理数据前，请导出备份。':'当前浏览器存储不可用。关闭网页前，请先导出备份。'}</small>${damaged?action('raw','导出异常数据','outline'):''}`,action('import',icon('upload',16)+'导入 JSON','outline')+action('export',icon('download',16)+'导出备份','outline',state.notes.length?'':'disabled'),false,'note');
 function list(){
  let q=normalize($('noteSearch')?.value);
  const results=state.notes.filter(o=>o.index.some(t=>t.includes(q)));
  $('myList').innerHTML=results.map(noteRow).join('')||`<p class="quote">${q?'没有找到相符的记录。':'选中地图上的地点或河流后，点击“记一笔”。也可直接在地图上点击右键。'}</p>`;
 }
 if($('noteSearch'))$('noteSearch').oninput=list;
 list();scheduleDraw();
}
function centerPoint(){
 const s=map.getSize(),pd=padding(false);
 const pt=map.containerPointToLatLng([(s.x+pd.l-pd.r)/2,s.y/2]);return [pt.lng,pt.lat];
}
function beginNote(o=null,p=null){
 stop();clearSearch();showLayers(false);
 if(editing){toast('请先保存或取消正在编辑的笔记');return}
 if(!o&&draftData){
  return showModal('有一份尚未保存的草稿',`<p>${esc(draftData.n||'未命名')} · ${draftData.start} 年</p><div class="row">${action('dropDraft','舍弃并新建','outline')}${action('draft','继续编辑','solid')}</div>`);
 }
 const target=state.sel;
 const anchor=p?'':target?.n||'';
 const pos=p||((['river','lake','pin','border','modernBorder'].includes(target?.k))&&lastClick?lastClick:target?.p)||centerPoint();
 const t=o||{id:newID(),n:'',body:'',category:'笔记',start:state.year,chapter:state.chapter,p:pos,anchor};
 editDraft={...t,p:[...t.p]};
 returnTo=state.mode;
 renderEdit();
}
function renderEdit(){
 const t=editDraft;
 const exists=state.notes.some(n=>n.id===t.id);
 panel(exists?'编辑记录':'新建记录',`<form id="noteForm">
 <div class="row">
 <label>类型<select name="category">${categories.map(n=>`<option${t.category===n?' selected':''}>${n}</option>`).join('')}</select></label>
 <label>关联年份<input type="number" name="start" step="1" min="${Epochs.min}" max="${Epochs.max}" required value="${t.start}"></label>
 </div>
 <label>标题<input name="title" required autocomplete="off" maxlength="120" value="${esc(t.n)}" placeholder="写下主题"></label>
 <label>内容<textarea name="body" maxlength="30000" placeholder="记录想法、页码或待查的问题…">${esc(t.body)}</textarea></label>
 <label>关联章节<select name="chapter"><option value="-1">不关联章节</option>${chapters.map((c,i)=>`<option value="${i}"${i===t.chapter?' selected':''}>第${intCN[i]}章 · ${esc(c.n)}</option>`).join('')}</select></label>
 <div class="row" style="justify-content:space-between"><div><small>${esc(t.anchor||'自定位置')}</small><small>${posText(t.p)}</small></div>${action('choosePos',icon('pin',14)+'重新选点','tag','type="button"')}</div>
 </form>`,action('cancelEdit','取消','outline')+'<button type="submit" form="noteForm" class="solid">'+icon('check',16)+'保存记录</button>',true,'pen');
 $('noteForm').oninput=keepDraft;
 $('noteForm').onsubmit=e=>{
  e.preventDefault();keepDraft();let o;
  try{o=cleanNote({...editDraft,n:editDraft.n.trim(),modified:Date.now()})}catch(err){toast(err.message);return}
  const ok=saveNotes([o,...state.notes.filter(n=>n.id!==o.id)]);
  editing=false;discardDraft();
  openObject(o,true);if(ok)toast('已保存至本地 · '+o.start+' 年');
 };
}
function keepDraft(){
 if(!editing||!$('noteForm'))return;
 const f=new FormData($('noteForm')),y=Number(f.get('start'));
 Object.assign(editDraft,{n:f.get('title'),body:f.get('body'),category:f.get('category'),start:y>=Epochs.min&&y<=Epochs.max&&Number.isInteger(y)?y:editDraft.start,chapter:Number(f.get('chapter'))});
 if(editDraft.n||editDraft.body){
  draftData={...editDraft};
  try{localStorage.setItem(DRAFT,JSON.stringify(draftData))}catch{}
 }
}
function discardDraft(){draftData=null;try{localStorage.removeItem(DRAFT)}catch{}}
function endPicking(){
 selecting=false;$('picking').hidden=true;$('map').classList.remove('picking');
 collapse(!!A.beforePick);
}
function pick(){
 keepDraft();selecting=true;A.beforePick=state.collapsed;collapse(true);
 pane.hidden=true;$('stage').classList.remove('reading');$('map').classList.add('picking');$('picking').hidden=false;
}
function finishPick(p,o){
 endPicking();
 if(p){editDraft.p=p;editDraft.anchor=o?.n||''}
 renderEdit();keepDraft();if(p)focusPoint(p,map.getZoom(),true);
}
function downloadNotes(raw=false){
 const s=raw?localStorage.getItem(STORE):JSON.stringify({format:'eastasia-reader',version:1,notes:toDisk(state.notes)},null,2);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'application/json;charset=UTF-8'}));
 a.download='发现东亚-'+(raw?'原数据':'笔记')+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$('importFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const data=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
  if(data.format!=='eastasia-reader'||data.version!==1||!Array.isArray(data.notes))throw Error('请选择图谱导出的笔记备份。');
  const ids=new Set(state.notes.map(o=>o.id));
  const fingerprint=o=>JSON.stringify([o.n,o.body,o.p,o.start,o.category,o.chapter,o.anchor]);
  const copies=new Set(state.notes.map(fingerprint));
  imports=[];
  for(const entry of data.notes){
   let n=cleanNote(entry),key=fingerprint(n);
   if(copies.has(key))continue;
   if(ids.has(n.id))n.id=newID();
   copies.add(key);ids.add(n.id);imports.push(n);
  }
  if(!imports.length)return toast('没有需要新增的记录');
  showModal('合并笔记',`<p>新增 ${imports.length} 条，跳过 ${data.notes.length-imports.length} 条重复记录。保留全部已有笔记，内容有变化的同编号记录另存一份。</p><div class="row">${action('cancelModal','取消','outline')}${action('merge','确认导入','solid')}</div>`);
 }catch(err){toast('导入失败，未修改笔记。'+(err instanceof SyntaxError?'JSON 格式错误。':err.message),5000)}
};
A.quickNote=p=>{if(selecting)finishPick(p);else{A.quick=p;beginNote(null,p)}};
A.mapClick=(o,p)=>{
 if(selecting){finishPick(p,o);return}
 if(editing){toast('要改变位置，请点击“重新选点”');return}
 if(!$('layers').hidden||!$('changeYear').hidden||!$('hits').hidden){showLayers(false);$('changeYear').hidden=true;clearSearch();return}
 if(o){openObject(o,false,p);return}
 if(!pane.hidden){dismiss();return}
 openObject({n:'地图位置',id:'map-pin',k:'pin',p},false,p);
};
const actions={
 share,copyView,sendView,
 compareBorders:()=>setBoundaries('split'),boundaries:boundaryGuide,
 pastOnly:()=>setBoundaries('past'),overlayBorders:()=>setBoundaries('both'),nowOnly:()=>setBoundaries('now'),
 layers:()=>showLayers($('layers').hidden),resetLayers:()=>{state.layers={...defaults};layers();legend();scheduleDraw()},
 collapse:()=>{if(compact()&&state.collapsed&&!pane.hidden)dismiss();collapse(!state.collapsed)},clear:()=>{clearSearch();$('query').focus()},
 guide,chapterFit:()=>chooseChapter(state.chapter),sources,help:()=>help(),key:()=>help(true),
 add:()=>{A.quick=null;beginNote()},edit:()=>beginNote(state.sel),allNotes:()=>mode('notes'),
 draft:()=>{$('modal').close();if(draftData)beginNote(draftData)},
 dropDraft:()=>{$('modal').close();discardDraft();beginNote(null,A.quick)},
 choosePos:pick,abortPick:()=>finishPick(),cancelEdit:()=>{
  editing=false;discardDraft();if(returnTo==='notes')notesPanel();else if(state.sel)details(state.sel);else dismiss()
 },
 close:()=>{if(editing){keepDraft();if(draftData)toast('草稿已保留，可在“我的笔记”中继续')}dismiss()},
 delete:()=>showModal('删除这条记录？',`<p>${esc(state.sel.n)} · ${state.sel.start} 年</p><div class="row">${action('cancelModal','保留','outline')}${action('confirmDelete','确认删除','outline danger')}</div>`),
 confirmDelete:()=>{$('modal').close();saveNotes(state.notes.filter(o=>o.id!==state.sel?.id));mode('notes')},
 raw:()=>downloadNotes(true),export:()=>downloadNotes(),import:()=>$('importFile').click(),
 merge:()=>{$('modal').close();const ok=saveNotes([...state.notes,...imports]);imports=[];notesPanel();if(ok)toast('已合并笔记')},
 cancelModal:()=>$('modal').close(),
 focus:()=>focusObject(state.sel,true),home:()=>{dismiss();fit([58,8,160,66]);toast('东亚与相邻地区',1400)},
 in:()=>map.zoomIn(.6),out:()=>map.zoomOut(.6),
 period:()=>{stop();state.period=state.period==='focus'?'all':'focus';if(state.period==='focus'&&(state.year<1580||state.year>1700))setYear(1636);else timeline()},
 prev:()=>{stop();step(-1)},next:()=>{stop();step(1)},play,editYear:yearPicker,
 fullscreen:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('此窗口不支持网页全屏，可用浏览器全屏键 F11')}}
};
document.addEventListener('fullscreenchange',()=>{$('fullscreen').innerHTML=icon(document.fullscreenElement?'shrink':'full')});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(!e.target.closest('#changeYear,#yearBtn'))$('changeYear').hidden=true;
 if(!e.target.closest('#mapTools,#map'))showLayers(false);
 if(!e.target.closest('.search,#hits,#map')){$('hits').hidden=true;$('query').setAttribute('aria-expanded','false')}
 if(!b||b.disabled)return;
 const d=b.dataset;
 if(selecting&&d.action!=='abortPick'){toast('选择一个地图位置，或取消选点');return}
 if(d.action){actions[d.action]?.();return}
 if(d.study!==undefined){setBoundaries('split',BorderStudies[Number(d.study)]);return}
 if(d.mode){mode(d.mode);return}
 if(d.side){state.side=d.side;side(true);return}
 if(d.chapter!==undefined){chooseChapter(+d.chapter);return}
 if(d.year){stop();$('changeYear').hidden=true;setYear(+d.year);return}
 if(d.id){if($('modal').open)$('modal').close();openObject(byID.get(d.id),true);return}
});
document.addEventListener('keydown',e=>{
 if($('modal').open||e.isComposing)return;
 if(e.key==='Escape'){
  if(selecting)finishPick();else if(!$('hits').hidden)clearSearch();else if(!$('layers').hidden)showLayers(false);
  else if(!$('changeYear').hidden)$('changeYear').hidden=true;else if(!pane.hidden)actions.close();else stop();
  return;
 }
 if(e.target.matches('input,textarea,select'))return;
 if(e.key==='/'){e.preventDefault();$('query').focus()}
});
$('modal').onclick=e=>{if(e.target===$('modal')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();keepDraft()}});
loadNotes();
function chapterTitle(c){return '第'+intCN[c.index]+'章　'+c.n+(c.subtitle?'：'+c.subtitle:'')}
function eventRow(o){return jump(o,`<em>${o.start}</em><b>${esc(o.n)}<small>${o.category} · ${esc(o.area)}</small></b>`,'evrow '+(near(o)?'current':''))}
function side(renderScroll=false){
 const el=$('sideBody'),old=el.scrollTop;
 const sideKey=[state.side,state.chapter,state.filter,...events.filter(o=>near(o)).map(o=>o.id)].join('/');
 if(!renderScroll&&el.dataset.key===sideKey)return;
 el.dataset.key=sideKey;
 cssActive('[data-side]',e=>e.dataset.side===state.side);
 if(state.side==='chapters'){
  el.innerHTML=chapters.map(c=>{
   const active=c.index===state.chapter;
   const year=c.events.find(o=>near(o));
   return `<section class="ch ${active?'selected':''}">
   <button class="chhead" data-chapter="${c.index}" title="${esc(chapterTitle(c))}" aria-expanded="${active}"><em>${String(c.index+1).padStart(2,'0')}</em><b>${esc(c.n)}</b>${icon(active?'down':'right',15)}</button>
   ${active?`<div class="sub">${action('guide',esc(c.subtitle||'本章读图提示')+icon('info',13),'','title="查看本章读图提示与相关地点"')}</div><div class="list">${c.events.map(o=>jump(o,`<i></i><span>${o.start}</span>${esc(o.n)}`,o===year?'selected':'')).join('')}</div>`:''}</section>`;
  }).join('');
 }else{
  el.innerHTML=`<div class="eventfilter"><select id="category" aria-label="筛选事件类别">${['全部',...new Set(events.map(o=>o.category))].map(k=>`<option value="${k}" ${state.filter===k?'selected':''}>${k==='全部'?'全部类别':k}</option>`).join('')}</select><small>${events.filter(fitsEvent).length} 条事件</small></div>`+events.filter(fitsEvent).map(eventRow).join('');
  $('category').onchange=e=>{state.filter=e.target.value;state.layers.events=true;side(true);timeline();layers();legend();scheduleDraw()};
 }
 el.scrollTop=old;
 if(renderScroll){
  const active=state.side==='chapters'?Q('.ch.selected'):Q('.evrow.current')||QA('.evrow').find(e=>byID.get(e.dataset.id).start>=state.year)||QA('.evrow').at(-1);
  if(active){
   const y=active.getBoundingClientRect().top-el.getBoundingClientRect().top;
   if(y+active.offsetHeight>el.clientHeight||y<0)el.scrollTop+=y-(el.clientHeight-active.offsetHeight)*.45;
  }
 }
}
function chooseChapter(i){
 stop();dismiss();clearSearch();state.chapter=i;state.side='chapters';state.filter='全部';
 state.layers.events=true;state.layers.actors=true;state.layers.rivers=true;
 const c=chapters[i];
 if(compact())collapse(true);
 state.year=c.y;state.period=i===2||i===3?'focus':'all';
 if(state.mode==='notes')mode('map');
 side(true);timeline();layers();legend();fit(c.box);scheduleDraw();
}
const groupDefs=[
 ['边界对照',[['frontiers','历史疆界与界河','#ac4725'],['borders','现代国界参考线','#363b83'],['provinces','现代一级行政区','#907e8e']]],
 ['自然地理',[['relief','地形高程','#a2b68d'],['rivers','河流与支流','#4d92b4'],['landforms','山脉、高原、盆地与平原','#9a9266'],['grass','草原与荒漠','#d8b677'],['lakes','湖泊与水库','#78b1c5'],['seas','海域与海峡','#aacfd8']]],
 ['历史空间',[['actors','政权、部族与历史地点','#af6950'],['events','历史事件','#c28844'],['routes','事件方向示意','#b44b2d'],['ties','政权关系示意','#86628c']]],
 ['现代参照与笔记',[['cities','现代地名','#466660'],['notes','我的标记 · 按年份','#cf9132']]]
];
function layers(){
 const scale=state.layers.relief?'<div class=reliefkey><div></div><span>0</span><span>800</span><span>1,800</span><span>3,400</span><span>6,200 m</span></div>':'';
 $('layers').innerHTML=groupDefs.map(([group,items])=>`<div class="lgroup"><div class="ltitle">${group}</div>${items.map(([key,title,col])=>`<label class="layer"><span class="sw" style="background:${col}"></span>${title}<input type="checkbox" role="switch" data-layer="${key}" ${state.layers[key]?'checked':''}></label>${key==='relief'?scale:''}`).join('')}</div>`).join('')+`<small class="muted">${state.mode==='compare'?'右侧固定显示现代地名与行政线。':''}河道与地形为现代参照。行政线采用 Natural Earth 数据，不代表历史疆界或主权立场。</small><div class="row" style="justify-content:space-between;margin-top:10px">${action('resetLayers','恢复默认','tag')}${action('sources','图层说明 '+icon('external',13),'tag')}</div>`;
 if(state.mode==='compare'){
  for(const key of ['borders','provinces']){
   const s=Q('[data-layer="'+key+'"]');s.checked=true;s.disabled=true;
   s.parentElement.title='分屏右侧固定显示。选择「界线对读」可切换到单图。';
  }
  Q('#layers .lgroup').insertAdjacentHTML('beforeend','<small>右侧固定显示现代界线。左侧随年份切换。</small>');
 }
}
const defaults={...state.layers};
function showLayers(open){$('layers').hidden=!open;$('layersBtn').setAttribute('aria-expanded',String(open));if(open)layers()}
function legend(){
 $('pastLabel').textContent=state.year+' 年 · 历史';
 const {actors,events,ties,routes}=state.layers;
 const item=(s,t)=>`<span><i class="sym ${s}"></i>${t}</span>`;
 let parts=[];
 if(state.layers.frontiers){
  const types=new Set(frontiers.filter(o=>near(o)).map(o=>o.style));
  if(types.has('extent'))parts.push(item('frontier','历史范围概示'));
  if(types.has('river'))parts.push(item('oldriver','历史界河'));
  if(types.has('treaty'))parts.push(item('treaty','条约界段'));
  if(types.has('military'))parts.push(item('oldriver','受降分区'));
  if(types.has('defense'))parts.push(item('defense','边防据点连线'));
  if(!types.size)parts.push('<span>该年暂无历史界线</span>');
 }
 if(state.mode==='compare'||state.layers.borders){
  parts.push(item('todayline','现代国界'));
  parts.push(item('control','控制线或争议线'));
 }
 if(actors&&A.actors.some(o=>near(o))&&state.mode!=='compare'){
  if(A.actors.some(o=>o.k==='capital'&&near(o)))parts.push(item('capital','政权中心'));
  if(A.actors.some(o=>o.k==='garrison'&&near(o)))parts.push(item('garrison','军事据点'));
  if(A.actors.some(o=>o.k==='group'&&near(o)))parts.push(item('group','群体活动'));
 }
 if(events&&currentEvents().length&&state.mode!=='compare')parts.push(item('event','历史事件'));
 if(events&&routes&&currentEvents().some(o=>o.route.length)&&state.mode!=='compare')parts.push(item('route','方向示意'));
 if(ties&&A.ties.some(o=>near(o)))parts.push(item('tie','政权关系'));
 if(!parts.length&&events&&!currentEvents().length)parts.push('<span>该年暂无匹配事件</span>');
 const legendHTML=parts.join('')+action('key',icon('info',15),'','aria-label="图例说明" title="图例说明"');
 if(legendHTML!==$('legend')._markup){$('legend').innerHTML=legendHTML;$('legend')._markup=legendHTML}
 $('legend').hidden=!parts.length;
}
$('layers').onchange=e=>{
 const key=e.target.dataset.layer;if(!key)return;
 state.layers[key]=e.target.checked;
 if(key==='routes'&&state.layers.routes)state.layers.events=true;
 if(key==='events'&&!state.layers.events)state.layers.routes=false;
 if(state.sel&&layerFor[state.sel.k]===key&&!state.layers[key]&&!editing)dismiss();
 layers();legend();scheduleDraw();
};
function timeline(){
 const y=state.year,[a,b]=periodBounds(),w=$('timeline').clientWidth;
 const pc=n=>((n-a)*100/(b-a)).toFixed(4)+'%';
 $('year').textContent=y;$('era').textContent=periodName(y);
 $('pastLabel').textContent=y+' 年 · 历史';
 $('timeline').style.setProperty('--value',pc(y));
 Object.assign($('yearBar'),{min:a,max:b,value:y});
 $('yearBar').setAttribute('aria-valuetext',y+' 年 · '+periodName(y));
 const years=uniqueYears(),short=state.period==='focus';
 let unit=short?(w<390?40:w<720?20:10):(w<410?200:w<830?100:50);
 let d='';
 const tickKey=[w,a,b].join('/');
 if($('ticks').dataset.key!==tickKey){
  let ticks='';
  for(let t=a;t<=b;t+=short?2:10){
   const major=(t-a)%unit===0||t===b;
   const label=major&&(t===b||(b-t)/(b-a)*w>36);
   ticks+=`<div class="tick ${major?'major':''}" style="left:${pc(t)}">${label?`<b>${t}</b>`:''}</div>`;
  }
  $('ticks').innerHTML=ticks;$('ticks').dataset.key=tickKey;
  $('scope').innerHTML=icon('expand',16)+(short?'全部时段':'聚焦明清');
  $('scope').title=short?'切换至 1300–1950 年':'切换至 1580–1700 年';
 }
 for(let t of years.filter(t=>t>=a&&t<=b))d+=`<i style="left:${pc(t)}"></i>`;
 const defs=short?[[1592,'朝鲜之战'],[1616,'后金建立'],[1636,'大清建立'],[1644,'清军入关'],[1689,'尼布楚条约']]:[[1368,'明朝建立'],[1449,'土木之变'],[1592,'朝鲜之战'],[1644,'清军入关'],[1689,'尼布楚条约'],[1842,'南京条约'],[1895,'马关条约'],[1945,'日本投降']];
 const marks=[];
 for(const [t,n] of defs.sort((a,b)=>Number(b[0]===y)-Number(a[0]===y))){
  const x=(t-a)/(b-a)*w,dx=n.length*6+4;
  if(!years.includes(t)||marks.some(v=>Math.abs(v[0]-x)<v[1]+dx+5)||x-dx< -16||x+dx>w+15)continue;
  marks.push([x,dx]);d+=`<button class="ep ${y===t?'active':''}" title="${t} 年" data-year="${t}" style="left:${pc(t)}">${n}</button>`;
 }
 if($('dots')._markup!==d){$('dots').innerHTML=d;$('dots')._markup=d}
 Q('[data-action=prev]').disabled=!years.some(t=>t<y);Q('[data-action=next]').disabled=!years.some(t=>t>y);
}
function setYear(value,keep=false){
 const n=val(Math.round(Number(value)),Epochs.min,Epochs.max);if(!Number.isFinite(n))return;
 state.year=n;
 if(n<Epochs.focus[0]||n>Epochs.focus[1])state.period='all';
 if(!keep&&!editing&&state.sel?.start&&!near(state.sel))dismiss();
 if(!keep&&state.sel&&!editing&&state.sel.k!=='note')details(state.sel);
 timeline();side();legend();scheduleDraw();
}
function step(dir){
 const years=uniqueYears();
 const next=dir>0?years.find(t=>t>state.year):years.filter(t=>t<state.year).at(-1);
 if(next==null){stop();return}
 setYear(next);const o=events.find(v=>v.start===next&&fitsEvent(v))||state.notes.find(n=>n.start===next);
 if(o&&!editing){dismiss();focusPoint(o.p,Math.min(5.7,Math.max(4.7,map.getZoom())),false)}
 if(state.side==='events')side(true);
}
function stop(){if(playing)clearInterval(playing);playing=null;$('play').innerHTML=icon('play');$('play').title='按事件年份播放'}
function play(){
 if(playing)return stop();
 if(!uniqueYears().some(t=>t>state.year))setYear(uniqueYears()[0]);
 $('play').innerHTML=icon('pause');$('play').title='暂停';playing=setInterval(()=>step(1),2900);
}
// Coalesce rapid range updates. Always commit the last value on release.
let yearFrame=0;
function applySlider(){
 cancelAnimationFrame(yearFrame);yearFrame=0;
 if(+$('yearBar').value!==state.year)setYear($('yearBar').value);
}
$('yearBar').oninput=()=>{
 if(playing)stop();
 if(!yearFrame)yearFrame=requestAnimationFrame(applySlider);
};
$('yearBar').onchange=applySlider;
$('yearBar').onpointermove=e=>{
 const rect=$('timeline').getBoundingClientRect(),[a,b]=periodBounds(),x=val(e.clientX-rect.left,0,rect.width);
 const y=Math.round(a+x/rect.width*(b-a));
 const o=events.find(o=>o.start===y&&fitsEvent(o));
 $('tickHint').textContent=y+' 年'+(o?' · '+o.n:'');$('tickHint').hidden=false;$('tickHint').style.left=val(x,25,rect.width-20)+'px';
};
$('yearBar').onpointerleave=$('yearBar').onpointerup=$('yearBar').onpointercancel=()=>{$('tickHint').hidden=true};
Q('#changeYear form').onsubmit=e=>{e.preventDefault();stop();setYear($('yearInput').value);$('changeYear').hidden=true};
function yearPicker(){
 const box=$('changeYear');box.hidden=!box.hidden;
 if(box.hidden)return;
 Object.assign($('yearInput'),{min:Epochs.min,max:Epochs.max,value:state.year});
 $('shortcuts').innerHTML=[1368,1449,1592,1616,1625,1636,1644,1689,1691,1842,1895,1905,1910,1931,1945,1950].map(t=>`<button data-year="${t}">${t}</button>`).join('');
 if(!compact())$('yearInput').select();
}
function clearSearch(){ $('hits').hidden=true;$('query').setAttribute('aria-expanded','false');$('query').value='';Q('.search button').hidden=true }
function search(){
 const q=$('query').value.trim();
 if(!q){
  clearSearch();resultList=[];
  $('hits').innerHTML='<div class="browse"><b>重点水系</b><div class="chips">'+networks.slice(0,5).map(o=>jump(o,o.n)).join('')+'</div><b>快速定位</b><div class="chips">'+regions.map(o=>jump(o,o.a[0])).join('')+'</div></div>';
  $('hits').hidden=false;$('query').setAttribute('aria-expanded','true');return;
 }
 resultList=seek(q);pickIndex=0;
 $('hits').innerHTML=resultList.map((o,i)=>{
   const alt=o.modern||o.a?.filter(n=>normalize(n).includes(normalize(q))).slice(0,1).join('')||o.a?.[0]||'';
   return jump(o,icon(which(o),17)+`<b>${esc(o.n)}<small>${esc(dateRange(o)+typeName(o)+(alt?' · '+alt:''))}</small></b>`,i===0?'current':'','role="option"');
 }).join('')||'<p class="muted" style="padding:6px 10px">本地图谱暂无匹配项。可试试“盛京”“阿穆尔河”或“皇太极”。</p>';
 $('hits').hidden=false;$('hits').scrollTop=0;Q('.search button').hidden=false;$('query').setAttribute('aria-expanded','true');
}
$('query').oninput=search;$('query').onfocus=search;
$('query').onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'&&resultList[pickIndex]&&!$('hits').hidden){e.preventDefault();openObject(resultList[pickIndex],true);$('query').blur()}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault();if(!resultList.length)return;
  pickIndex=(pickIndex+(e.key==='ArrowUp'?-1:1)+resultList.length)%resultList.length;
  QA('#hits button').forEach((b,i)=>b.classList.toggle('current',i===pickIndex));Q('#hits .current')?.scrollIntoView({block:'nearest'});
 }
};
function cut(pct){
 state.cut=val(pct,.05,.95);
 $('compare').style.setProperty('--cut',state.cut*100+'%');
 $('divider').setAttribute('aria-valuenow',String(Math.round(state.cut*100)));
 if(state.mode==='compare'&&W)clipModern();
}
// Keep the divider drag out of the browser's kinetic scrolling gesture.
$('divider').addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
$('divider').onpointerdown=e=>{
 if(e.pointerType==='mouse')e.preventDefault();
 $('divider').focus({preventScroll:true});
 if(motion||frame){clearTimeout(settling);motion=false;cancelAnimationFrame(frame);draw()}
 $('divider').setPointerCapture(e.pointerId);
};
$('divider').onpointermove=e=>{
 if(!$('divider').hasPointerCapture(e.pointerId))return;
 const rect=$('stage').getBoundingClientRect();
 cut((e.clientX-rect.left)/rect.width);
};
$('divider').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();cut(state.cut+(e.key==='ArrowLeft'?-.025:.025))}};
function mode(m){
 stop();clearSearch();showLayers(false);
 state.mode=m;$('compare').hidden=m!=='compare';
 cssActive('[data-mode]',b=>b.dataset.mode===m);
 if(m==='notes')notesPanel();
 else{dismiss();collapse(compact()||m==='compare');if(m==='compare')cut(.50)}
 layers();legend();scheduleDraw();
}
function setBoundaries(which,study=null){
 if($('modal').open)$('modal').close();
 const collapsed=state.collapsed;
 state.layers.frontiers=which!=='now';
 if(which!=='split')state.layers.borders=which!=='past';
 mode(which==='split'?'compare':'map');
 if(which!=='split')collapse(collapsed);
 if(study){
  const [year,,bbox,split,chapter]=study;
  state.chapter=chapter;state.period=year>=1580&&year<=1700?'focus':'all';
  setYear(year);fit(bbox);cut(split);
 }
}
function boundaryGuide(){
 stop();clearSearch();showLayers(false);
 const active=frontiers.filter(o=>near(o)&&intersects(frontierShape(o).box));
 const presets=BorderStudies.map(([y,t],i)=>`<button data-study="${i}"><b>${y}</b>${esc(t)}${icon('right',14)}</button>`).join('');
 const current=state.mode==='compare'?'compareBorders':state.layers.frontiers?(state.layers.borders?'overlayBorders':'pastOnly'):state.layers.borders?'nowOnly':'';
 const buttons=[['pastOnly','仅历史界线'],['nowOnly','仅现代界线'],['overlayBorders','古今叠加'],['compareBorders','左右分屏']].map(([k,s])=>action(k,s,k===current?'solid':'outline')).join('');
 showModal('界线对读',`<p>红褐色看历史，蓝紫色看现代。拖动分屏中线对照同一地点，也可以把两组线叠在一张图上。</p>
  <div class="borderKeys"><span><i class="sym frontier"></i>政权范围概示</span><span><i class="sym todayline"></i>现代国界</span>
  <span><i class="sym oldriver"></i>历史界河或受降分区</span><span><i class="sym control"></i>控制线或争议线</span>
  <span><i class="sym treaty"></i>条约界段</span><span><i class="sym defense"></i>边防据点连线</span></div>
  <div class="borderChoice">${buttons}</div>
  <h3>选择年代，直接分屏</h3><div class="studyList">${presets}</div>
  <h3>${state.year} 年 · 当前视野附近</h3>
  <div class="chips">${active.map(o=>jump(o,esc(o.n))).join('')||'此处没有收录相应界段。'}</div>
  <p class="muted">${state.year===1644?'清军入关的当年局势变化很快，明、清两朝只展示节点与事件。':state.year===1368?'元明交替当年缺乏可靠分期轮廓，本图只示节点与事件。':state.year>=1636&&state.year<=1695?'原图部分轮廓与今天的国界过于相近，缺少独立佐证，已省略。':''}空白处包括未收录或未定界的地带。点选界线可查依据。</p>`);
}
const pane=$('right');
function restoreView(){
 const v=A.share.parse(location.hash);
 if(!v||editing||selecting)return;
 if($('modal').open)$('modal').close();
 Object.assign(state.layers,v.layers);
 state.year=v.year;state.chapter=v.chapter;state.filter=v.filter;state.period=v.period;
 state.side=v.filter==='全部'?'chapters':'events';
 mode(v.split?'compare':'map');
 if(v.split)cut(v.split);
 map.setView([v.lat,v.lng],v.zoom,{animate:false});
 side(true);timeline();scheduleDraw();
}
function init(){
 collapse(compact());side();layers();timeline();legend();cut(.53);fit(chapters[2].box);
 restoreView();
 window.addEventListener('hashchange',restoreView);
 let small=compact();
 window.addEventListener('resize',()=>{
  if(compact()&&!small)collapse(true);
  small=compact();map.invalidateSize();timeline();scheduleDraw();
 });
 // Some phone keyboards resize the visual viewport without resizing the layout.
 if(window.visualViewport){
  const syncKeyboard=()=>{
   const h=visualViewport.height;
   if(visualViewport.scale===1&&innerHeight-h>95&&document.activeElement?.matches('input,textarea,select'))
    document.body.style.setProperty('--typing-height',h+'px');
   else document.body.style.removeProperty('--typing-height');
  };
  visualViewport.addEventListener('resize',syncKeyboard);
  document.addEventListener('focusout',()=>requestAnimationFrame(syncKeyboard));
 }
}
init();

function panel(label,html,foot='',isEdit=false,iconName='pin'){
 pane.hidden=false;pane.classList.toggle('editing',isEdit);$('stage').classList.add('reading');
 editing=isEdit;
 pane.innerHTML=`<div class="detailtop"><span>${icon(iconName,16)}${esc(label)}</span>${action('close',icon('x',19),'','title="关闭" aria-label="关闭详情"')}</div><div class="detailbody">${html}</div>${foot?'<div class="detailfoot">'+foot+'</div>':''}`;
 if(innerWidth<980&&!state.collapsed)collapse(true);
 showLayers(false);
}
function dismiss(){
 if(editing)keepDraft();
 if(selecting)endPicking();
 editing=false;pane.hidden=true;state.sel=null;chapterInfo=null;$('stage').classList.remove('reading');
 if(state.mode==='notes'){state.mode='map';cssActive('[data-mode]',b=>b.dataset.mode==='map')}
 scheduleDraw();
}
function guide(){
 const c=chapters[state.chapter];chapterInfo=c;state.sel=null;scheduleDraw();
 panel('第'+intCN[c.index]+'章 · 读图提示',`<h2>${esc(c.n)}</h2><div class="alt">${esc(c.subtitle)}</div><p>${esc(c.info)}</p>
 <h3>相关地理</h3>${chips(c.links)}<h3>事件与人物</h3>
 ${c.events.map(o=>jump(o,`<em>${o.start}</em><b>${esc(o.n)}<small>${esc(o.people)}</small></b>`,'evrow')).join('')}
 <p class="muted">章名据 2024 年修订版。读图提示和年份由图谱编写，未摘录书中观点。</p>${refs('book')}`,action('chapterFit',icon('map')+'查看本章范围','outline')+action('add',icon('pen')+'记一笔','solid'),false,'book');
}
function noteRow(o){return jump(o,icon('note',17)+`<b>${esc(o.n)}<small>${o.start} 年 · ${esc(o.category)} · ${esc(o.anchor||posText(o.p))}</small></b>`,'noterow')}
function details(o){
 if(o.k==='modernBorder'){
  const label={standard:'陆地国界参考线',control:'实际控制线',uncertain:'争议或未定界段'}[o.style];
  const note=o.dmz?'现代参照显示朝鲜停战协定划定的军事分界线大致走向。选择 1945 年对比北纬 38 度的受降分区。':o.style==='standard'?'蓝紫实线依据现代陆地边界数据绘制。数据经过概化，界河与现代水系可能略有偏移。':'蓝紫虚线提示存在控制、争议或未定界的情况。数据集的分类和取舍不等于法律认定。';
  const waters=({'中俄国界':'额尔古纳河 黑龙江 乌苏里江 松阿察河','中朝国界':'鸭绿江 图们江','朝俄国界':'图们江'})[o.n];
  panel('现代参照',`<h2>${esc(o.n)}</h2><div class="meta"><span class="tag">现代</span>${label}</div><p>${note}</p>
   ${o.dmz?'<button class="outline" data-study="'+BorderStudies.findIndex(s=>s[0]===1945)+'">与三八线分屏对照</button>':action('boundaries',icon('split',16)+'界线对读','outline')}
   ${waters?'<h3>相关河流</h3>'+chips(waters):''}
   <h3>资料与可信度</h3><small>Natural Earth 1∶1000 万，适合区域参照。此线只对应现代图层，不跟随历史年份变化，不能作为划界或主权依据。</small>${refs(o.refs)}`,
   action('focus',icon('home',16)+'查看全线','outline')+action('add',icon('pen',16)+'记一笔','solid'),false,'map');
  return;
 }
 if(o.k==='border'){
  const kind={extent:'政权外缘 · 概略',river:'界河 · 选段',treaty:'条约界段 · 选段',military:'军事分区 · 参照',defense:'防守节点 · 连线示意'}[o.style];
  const area=o.style==='extent',parallel=o.style==='military';
  const defense=o.style==='defense',island=o.l===Parallel50;
  const note=area?'据 Cliopatria 收录的 '+o.from+'–'+o.to+' 年区间资料裁切和简化。仅供区域尺度比较，局部位置可信度较低。虚线断开处没有补绘。':defense?'点线只表示防御据点间的联系，不表示连续城墙、军事控制边缘或国界。':island?'取北纬 50 度与现代库页岛陆地轮廓的交段，未复原界碑和局部调整。':parallel?'按北纬 38 度与现代陆地轮廓相交绘制。只用于了解受降分区。':'以资料记载的界河为依据，沿今天的河道选段显示。未复原古河槽、江心岛归属或精确分界点。';
  const context=events.filter(e=>e.start>=o.start&&e.start<=o.end&&(words(e.links).some(n=>words(o.links).includes(n))||o.l===Parallel50&&e.start===1905&&e.category==='条约')).slice(0,5);
  const other=frontiers.filter(e=>e!==o&&e.style==='treaty'&&words(o.links).some(n=>words(e.links).includes(n)));
  panel('历史界线',`<h2>${esc(o.n)}</h2><div class="meta"><span class="tag">${when(o)}</span>${kind}</div>
   <p>${esc(o.info)}</p><div class="quote">年份表示本图显示时段。空白处不表示无人管辖。</div>
   ${state.mode==='compare'?'':action('compareBorders',icon('split',16)+'与现代国界对照','outline')}
   ${o.links?'<h3>关联地点</h3>'+chips(o.links):''}
   ${other.length?'<h3>关联界段</h3><div class="chips">'+other.map(e=>jump(e,e.start+' · '+esc(e.n))).join('')+'</div>':''}
   ${context.length?'<h3>相关事件</h3>'+context.map(eventRow).join(''):''}
   <h3>资料与可信度</h3><small>${esc(note)}</small>${refs(o.refs+(area||parallel||defense||island?' ne':' ne osm water'))}`,
   action('focus',icon('home',16)+'查看全线','outline')+action('add',icon('pen',16)+'记一笔','solid'),false,'map');
  return;
 }
 if(o.k==='note'){
  const chapter=chapters[o.chapter];
  panel('我的'+(o.category==='笔记'?'笔记':'记录'),`<h2>${esc(o.n)}</h2><div class="meta"><span class="tag">${o.start} 年</span>${esc(o.category)}</div><div class="muted">${esc(o.anchor||'自定位置')} · ${posText(o.p)}</div>
  <p style="white-space:pre-wrap">${esc(o.body||'未添加正文')}</p>
  ${chapter?`<small>${esc(chapterTitle(chapter))}</small>`:''}
  <div class="row" style="margin-top:16px">${action('delete','删除','danger')}${action('allNotes','返回笔记列表','tag')}</div>`,
  action('focus',icon('home',16)+'定位','outline')+action('edit',icon('pen',16)+'编辑','solid'),false,'note');return;
 }
 const isEvent=o.k==='event',isArea=o.k==='group',isRiver=o.k==='river',marked=o.k==='pin',city=o.k==='city',isActor=['capital','garrison','conflict','group'].includes(o.k);
 const displayed=title(o,false);
 const knownPlace=o.loc&&typeof o.loc==='string'?place(o.loc):null;
 const closeNotes=state.notes.filter(n=>n.anchor===o.n||Math.hypot(n.p[0]-o.p[0],n.p[1]-o.p[1])<.015);
 const info=o.info||({
   city:'以现代聚落中心作地理参照。此条尚未考证各时期的建城、政权归属与名称沿革。',
   province:'显示现代一级行政区的名称定位点。启用现代行政区图层，可与周围的政区分界对读。',
   river:'选中河线为本地图谱收录的同名河段。汇流点上下游可能使用不同名称。现有资料不足以逐年复原河道。',
   lake:'以现代湖盆或水库轮廓定位。岸线和水面范围会随时段、水位及工程而变化。',
   pin:'可在此处添加阅读笔记、问题、地点或自己的历史事件。'
 }[o.k]||'以地理名称定位这一区域。图钉表示注记位置，不能据此推断地貌的精确范围。');
 const aliases=[...new Set([o.n,...(o.a||[])])].filter(n=>n&&n!==displayed&&n!==o.modern).slice(0,7);
 let extra='';
 if(o.modern)extra+=`<div class="alt">今 · ${esc(o.modern)}</div>`;
 if(displayed!==o.n&&!o.modern)extra+=`<div class="alt">今 · ${esc(o.n)}</div>`;
 if(isEvent)extra+=`<div class="alt">${esc(o.area)}</div>`;
 if(!isEvent&&!isActor&&aliases.length)extra+=`<div class="alt">${aliases.map(esc).join(' / ')}</div>`;
 if(isActor&&knownPlace)extra+=`<div class="alt">${esc(kinds[o.k])} · ${esc(title(knownPlace))}</div>`;
 let html=`<h2>${esc(displayed||kinds[o.k])}</h2>${extra}<div class="meta">${o.start?'<span class="tag">'+when(o)+'</span>':''}${isEvent?'<span class="tag">'+o.category+'</span>':''}${isArea?'区域提示 · 无固定边线':o.k==='network'?'水系选段 · '+o.parts.length+' 条':posText(o.p)}</div>`;
 if(o.people)html+=`<small>相关人物　${esc(o.people)}</small>`;
 html+=`<p>${esc(info)}</p>`;
 if(o.chron)html+='<h3>名称与沿革</h3>'+o.chron.map(([t,m])=>`<div class="historyrow"><span>${esc(t)}</span>${esc(m)}</div>`).join('');
 if(o.route?.length)html+=`<div class="quote">方向示意　${o.route.map(n=>esc(title(place(n)))).join(' → ')}<br>只连接代表地点，不复原实际路径。</div>`;
 if(isRiver){
  const systems=networks.filter(s=>s.parts.includes(o));
  if(systems.length)html+='<h3>联看水系</h3><div class="chips">'+systems.map(s=>jump(s,icon('water',15)+s.n)).join('')+'</div>';
 }
 const associated=frontiers.filter(e=>e.style!=='extent'&&(
  (isEvent&&e.start===o.start&&(o.category==='条约'||o.start===1945))||
  (!isEvent&&words(e.links).includes(o.n))
 ));
 if(associated.length){
  html+='<h3>查看历史界线</h3><div class="chips">'+associated.map(e=>jump(e,e.start+' · '+esc(e.n))).join('')+'</div>';
 }
 if(isEvent){
  const study=BorderStudies.findIndex(s=>s[0]===o.start);
  if(study>=0)html+='<p><button class="outline" data-study="'+study+'">'+icon('split',15)+esc(BorderStudies[study][1])+' · 古今对照</button></p>';
 }
 if(o.links)html+='<h3>'+(o.k==='network'?'已收录的河流与河段':'关联地点')+'</h3>'+chips(o.links);
 if(!isEvent&&!marked&&o.k!=='network'){
  const related=events.filter(e=>e.loc===o.n||words(e.links).includes(o.n)).sort((a,b)=>Math.abs(a.start-state.year)-Math.abs(b.start-state.year));
  if(related.length)html+='<h3>相关事件</h3>'+related.slice(0,6).map(eventRow).join('');
 }
 if(isEvent||isActor){
  const same=actors.filter(a=>near(a,isEvent?o.start:state.year)&&a!==o&&a.k!=='garrison');
  const connections=ties.filter(a=>near(a,isEvent?o.start:state.year));
  if(same.length||connections.length)html+='<h3>同期势力与联系</h3><div class="chips">'+[...same,...connections].map(a=>jump(a,esc(a.n))).join('')+'</div>';
 }
 if(closeNotes.length)html+='<h3>此处的笔记</h3>'+closeNotes.map(noteRow).join('');
 if(!marked){
  let note='',more='';
  if(o.k==='network'){
   note='深蓝突出首条河流，浅蓝为同水系选段。汇流关系按现代水系整理，非完整流域边线。单击河名可查看对应河段的出处和精度。';more='ne osm';
  }else if(isRiver){
   note=(o.src==='osm'?'OSM 河道，经 WaterwayMap 提取与简化。':o.src==='both'?'采用 Natural Earth 概化河线，并结合 OSM 河段或汇口位置校接。':'Natural Earth 概化河线，可能包含湖库中心线。')+' 显示的是可核对的现代河段，源头、汊流和入海口可能缺段。';
   more=o.src==='osm'?'osm water':o.src==='both'?'ne osm water':'ne';
  }else if(isActor||o.k==='tie')note=(isArea?'定位可信度较低。题字附近是区域参照，虚线环不表示分布边缘。':'节点有史料依据。年份只限定本图展示时段，地点按现代地理近似定位。');
  else if(isEvent)note='年代有资料依据。空间精度为'+(Array.isArray(o.loc)||/一带|附近|周边|流域|中心|地区|沿海/.test(o.area)?'区域级':'城市或地点级')+'，不表示遗址精确坐标。';
  else if(o.k==='site')note='位置为今地或遗址附近的参考点，精度到城镇或地区。';
  else if(city||o.k==='province'){more='admin';note='坐标为现代聚落或行政区注记点。古称、今名与外语名可能并行。'}
  else{more='ne';note=o.labelArea?'选中时的虚线色片是 Natural Earth 的文字放置区域，不是实测地貌边缘。':'按区域尺度标注。非测绘定位，不能用于界线判定。'}
  html+=`<h3>资料与可信度</h3><small>${esc(note)}</small>${refs((o.refs||'')+' '+more,o)}`;
 }
 panel(isEvent?'历史事件':typeName(o),html,action('focus',icon('home',16)+(isRiver?'查看全河':'重新定位'),'outline')+action('add',icon('pen',16)+'记一笔','solid'),false,which(o));
}
function openObject(o,focus=false,clicked=null){
 if(!o)return;
 if(editing)keepDraft();
 stop();clearSearch();showLayers(false);$('changeYear').hidden=true;
 if(o.k==='region'){dismiss();if(compact())collapse(true);fit(o.bbox);toast(o.a[0],1200);return}
 if(state.mode==='notes'&&o.k!=='note')mode('map');
 if(state.mode==='compare'&&['event','group','capital','tie','garrison','conflict','site'].includes(o.k))mode('map');
 lastClick=clicked;chapterInfo=null;state.sel=o;
 if(o.k==='event'&&!fitsEvent(o))state.filter='全部';
 if(o.start&&(!near(o)||focus&&o.k==='event'))setYear(o.start,true);
 if(o.k==='event'){
  state.layers.events=true;
  const c=chapters.find(c=>c.events.includes(o));if(c)state.chapter=c.index;
 }
 if(layerFor[o.k]&&!(o.k==='modernBorder'&&state.mode==='compare'))state.layers[layerFor[o.k]]=true;
 if(o.k==='province'&&state.mode!=='compare')state.layers.borders=true;
 if(o.route?.length)state.layers.routes=true;
 if(o.k==='note'&&o.chapter>=0)state.chapter=o.chapter;
 details(o);side(true);timeline();legend();
 if(focus){
  if(state.mode==='compare'&&o.k==='border')cut(.79);
  if(state.mode==='compare'&&o.k==='modernBorder')cut(.2);
  if(o.route?.length>1&&o.k==='event'){
   const [x,y,u,v]=mercBounds(o.route.map(coords)),ex=val((u-x)*.35,1.5,4),ey=val((v-y)*.3,1.6,4);
   fit([x-ex,y-ey,u+ex,v+ey],true,6.4);
  }else focusObject(o,true);
 }else if(map._loaded){
  const cur=map.latLngToContainerPoint(ll(clicked||o.p)),sz=map.getSize(),pad=padding();
  const left=state.collapsed?12:pad.l+12,right=sz.x-pad.r-28,btm=sz.y-pad.b-15;
  if(cur.x>right||cur.x<left||cur.y>btm||cur.y<75)focusPoint(clicked||o.p,map.getZoom(),true);
  if(state.mode==='compare'&&o.k==='modernBorder'&&cur.x>right)cut(.23);
 }
 scheduleDraw();
}
function showModal(title,body){
 const el=$('modal');el.innerHTML=action('cancelModal',icon('x',20),'closebtn','aria-label="关闭对话框"')+'<h2>'+esc(title)+'</h2>'+body;
 if(!el.open)el.showModal();
}
function share(){
 stop();
 const {site,repo,download,url}=A.share;
 const view=url(state,map.getCenter(),map.getZoom());
 showModal('分享与下载',`<p>朋友打开链接就能浏览图谱，无需注册。你的笔记保存在当前浏览器里，分享链接不会包含笔记内容。</p>
 <label class="viewChoice"><input type="checkbox" id="withView"> 带上当前地图视野 · ${state.year} 年${state.mode==='compare'?' · 古今对照':''}</label>
 <div class="shareLine"><input type="text" readonly aria-label="图谱链接" id="shareURL" value="${esc(site)}">${action('copyView','复制链接','solid')}</div>
 ${navigator.share?action('sendView',icon('share',17)+'通过系统分享','outline'):''}
 <small id="shareStatus" role="status">默认打开图谱首页。</small>
 <h3>离线使用</h3><p>下载后将整个压缩包解压，双击文件夹里的 <b>index.html</b>。在线版和离线版的笔记各自保存，换用前请先导出备份。</p>
 <div class="shareLinks"><a href="${download}" target="_blank" rel="noopener noreferrer">${icon('download',17)}下载离线图谱</a>${link('GitHub 源码',repo)}</div>`);
 $('shareURL').onclick=e=>e.target.select();
 $('withView').onchange=e=>{
  $('shareURL').value=e.target.checked?view:site;
  $('shareStatus').textContent=e.target.checked?'链接包含地图中心坐标、缩放、年份、章节、图层和分屏设置。':'默认打开图谱首页。';
 };
}
async function sendView(){
 try{
  await navigator.share({title:'发现东亚 · 历史地理图谱',url:$('shareURL').value});
 }catch(e){
  if(e.name!=='AbortError'&&$('shareStatus'))$('shareStatus').textContent='系统分享不可用，请复制链接。';
 }
}
async function copyView(){
 const input=$('shareURL'),message=$('shareStatus'),url=input.value;
 try{
  await navigator.clipboard.writeText(url);
  if(input.value===url)message.textContent='链接已复制，可以发给朋友了。';
 }catch{
  input.focus();input.select();message.textContent='链接已选中，请按 Ctrl+C 或长按复制。';
 }
}
function sources(){
 showModal('资料与制图说明',`<p>图谱本地运行，外部资料链接需要联网。底图采用 Web 墨卡托投影。时间轴改变历史标注，河道、湖库、地形及普通城镇均为现代位置参照。</p>
 <h3>历史界线</h3><p>红褐长虚线取自 Ed Chalstrey 与 James Bennett 的 Cliopatria v0.2.2（Seshat Global History Databank），按 <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 选取、裁切和简化。只保留部分陆上轮廓。这些范围估计不能用来判定直接统治、法定国界或逐年战线。历史界河另按文献沿现代河道选段显示。点击相应线段查看来源。</p>${refs('clio clioPaper kj nz bjtext ports parallel')}
 <h3>地理数据</h3><p>Natural Earth 1∶1000 万比例尺的陆地、湖泊、地貌注记、城市与行政线为公共领域数据。现代行政线为该数据集所示的概化参考，不代表本图的主权判断。地貌虚线色片仅代表文字排布范围。</p>
 <p>东北部分河道源自 © OpenStreetMap contributors，经 WaterwayMap 提取，按河段选择、抽稀并校接汇口。独立数据文件 <a download href="data/Hydro.js">Hydro.js</a> 按 <a target="_blank" rel="noopener" href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a> 提供。松花江等局部使用 Natural Earth 补段。河流详情提供具体说明。</p>
 <p>高程晕渲由 Mapzen Terrain Tiles 数值计算，源数据包括 GMTED2010、SRTM、ETOPO1 等。采用浅绿至赭色、灰白分层，低地到高地依次变浅或偏暖，深水偏蓝。主要区域约为 0.6–2.4 千米的赤道像元尺度，地图边缘超出高程区后显示基础轮廓。放大不会增加原始精度。</p>
 ${refs('ne admin osm water dem tile attr leaf')}<div class="refs">${link('Mapzen 高程数据署名 · 离线文本','vendor/Terrain-Credits.txt')}${link('Leaflet 许可 · 离线文本','vendor/Leaflet-LICENSE.txt')}</div>
 <h3>历史与阅读</h3><p>十章标题按宋念申《发现东亚》2024 年修订版（新星出版社，ISBN 9787513356183）校对。读图提示、时间节点和解释为独立编写。按年显示 ${events.length} 条选编事件，重点为明末清初。未收录的时间和地区会留空。</p>
 <p>政权与人群用中心、据点或文字定位。年份表示图层显示窗口，非完整存续年代。事件地点多取现代城镇或遗址附近。每条记录下方可展开阅读其依据。</p>${refs('book')}
 <details><summary style="cursor:pointer;margin-top:13px;color:var(--teal)">浏览历史与地理参考资料</summary>${refs(Object.keys(Sources).filter(k=>!words('book ne admin osm water dem tile attr leaf hydro chgis ml').includes(k)).join(' '))}</details>`);
}
function help(key=false){
 showModal(key?'地图图例':'使用图谱',`<p>${key?'从符号读出空间关系。':'滚轮或双指缩放，拖动平移。按 / 搜索古名、今名、外文、人物或事件。按 Esc 收起窗口。点右侧定位按钮返回东亚全图。'}</p>
 <p><b>圆心</b> 表示政权常设中心。朱红为后金或清，蓝色为明，紫色为朝鲜，青色为江户幕府。方框为驻防节点，虚线环只标出群体活动方向，圈的大小不表示范围。</p>
 <p><b>菱形</b> 标记事件。朱色箭头提示先后地点或移动方向，紫色点线提示政权联系，均不表示准确路径或边界。深色事件标签可点开。点击古称可查现代对照。</p>
 <p><b>时间轴</b> 上的小圆点表示已收录的事件年份。点击左下角年份可精确跳转。前后按钮跳到相邻事件，播放按事件年步进。日期空白只代表尚未收录。</p>
 <p><b>古今对照</b> 左侧显示历史年份，右侧固定显示现代国界、地名与行政区。拖动中线让同一地点在两幅图中切换。单图模式可在「图层」中叠加现代国界。</p>
 <p><b>界线对读</b> 可切换叠加、分屏或单独查看一组界线。红褐长虚线表示政权概略范围，短虚线是历史界河选段或受降分区，实线表示条约界段。蓝紫实线表示现代国界，蓝紫虚线表示控制线或争议线。蓝绿色点线只连接边防据点。界线可以点开查阅，缺乏依据的地段留空。</p>
 <p><b>阅读笔记</b> 点击地点后选“记一笔”，或右键地图直接新建。笔记只在对应年份显示，列表可查全部。文件位置、浏览器或配置变化可能影响本地存储，请定期导出 JSON。</p>${action('sources','数据与来源','outline')}`);
}
