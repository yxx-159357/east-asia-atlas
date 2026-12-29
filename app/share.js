'use strict';
// Generate a public URL from an explicit allowlist. Never serialize app state or local storage.
Atlas.share = (() => {
 const site='https://yxx-159357.github.io/east-asia-atlas/';
 const repo='https://github.com/yxx-159357/east-asia-atlas';
 const layerKeys=Object.keys(Atlas.state.layers).filter(k=>k!=='notes');
 const categories=['全部',...new Set(Atlas.events.map(o=>o.category))];
 function url(state,center,zoom){
  const query=new URLSearchParams({
   year:state.year,lat:center.lat.toFixed(4),lng:center.lng.toFixed(4),
   z:zoom.toFixed(2),chapter:state.chapter+1
  });
  const hidden=layerKeys.filter(k=>!state.layers[k]);
  if(hidden.length)query.set('hide',hidden.join(','));
  if(state.mode==='compare')query.set('split',Math.round(state.cut*100));
  if(state.period==='all')query.set('all','1');
  if(state.filter!=='全部'&&categories.includes(state.filter))query.set('filter',state.filter);
  return site+'#'+query;
 }
 function parse(hash){
  if(!hash.startsWith('#year=')||hash.length>600)return null;
  const q=new URLSearchParams(hash.slice(1));
  const number=key=>/^-?\d{1,4}(?:\.\d{1,6})?$/.test(q.get(key))?Number(q.get(key)):NaN;
  const year=number('year'),lat=number('lat'),lng=number('lng'),zoom=number('z');
  if(!(Number.isInteger(year)&&year>=Epochs.min&&year<=Epochs.max&&
    lat>=-10&&lat<=84&&lng>=18&&lng<=195&&zoom>=2.3&&zoom<=9.5))return null;
  const chapter=number('chapter')-1,split=number('split');
  const hidden=new Set((q.get('hide')||'').split(','));
  return {year,lat,lng,zoom,
   chapter:Number.isInteger(chapter)&&Atlas.chapters[chapter]?chapter:2,
   period:q.get('all')==='1'||year<Epochs.focus[0]||year>Epochs.focus[1]?'all':'focus',
   split:split>=5&&split<=95?split/100:null,
   filter:categories.includes(q.get('filter'))?q.get('filter'):'全部',
   layers:Object.fromEntries(layerKeys.map(k=>[k,!hidden.has(k)]))};
 }
 return {site,repo,download:repo+'/releases/latest/download/east-asia-atlas-offline.zip',url,parse};
})();
