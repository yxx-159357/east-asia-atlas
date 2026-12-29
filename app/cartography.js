'use strict';
/* Leaflet owns projection, gestures and the viewport. All coordinates outside its API
   use [longitude, latitude]. Vectors are projected once, then culled at draw time. */
const map=A.map=L.map('map',{zoomControl:false,attributionControl:false,zoomSnap:.05,zoomDelta:.5,wheelPxPerZoomLevel:100,wheelDebounceTime:30,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false,minZoom:2.3,maxZoom:9.5,maxBounds:[[-9,19],[83,193]],maxBoundsViscosity:.78,keyboard:true,inertiaMaxSpeed:1250,inertiaDeceleration:4400});
const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden',true);Q('#map').append(canvas);
Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:210});
// The two views share a static physical map. Moving the divider only changes the clip.
const modernCanvas=canvas.cloneNode(false),backdrop=document.createElement('canvas');
modernCanvas.hidden=true;Q('#map').append(modernCanvas);
const preview=canvas.cloneNode(false);
preview.hidden=true;canvas.before(preview);
const previewCtx=preview.getContext('2d',{alpha:false});
let ctx=canvas.getContext('2d',{alpha:false}),margin=0,backKey='',baseHits=[],tileRevision=0;
const mainCtx=ctx,modernCtx=modernCanvas.getContext('2d',{alpha:false}),baseCtx=backdrop.getContext('2d',{alpha:false});
let motion=false,settling=0,hoverFrame=0,latestMouse;
function clipModern(dx=0,scale=1){
 const left=(state.cut*W-dx)/scale+margin;
 modernCanvas.style.clipPath='inset(0 0 0 '+Math.max(0,left)+'px)';
}
const PI=Math.PI,world=262144;
const merc=([lon,lat])=>[(lon+180)/360*world,world*(.5-Math.asinh(Math.tan(Math.min(85,Math.max(-85,lat))*PI/180))/(PI*2))];
const ll=([x,y])=>[y,x];
const mercBounds=(l)=>{
 let x=1e8,y=1e8,r=-1,b=-1;
 for(const [a,c] of l){x=Math.min(x,a);r=Math.max(r,a);y=Math.min(y,c);b=Math.max(b,c)}
 return [x,y,r,b];
};
function pathShape(lines,close=false){
 const path=new Path2D();const vertices=[];
 for(const line of lines){
  if(!line.length)continue;
  const a=line.map(merc);path.moveTo(...a[0]);
  for(let i=1;i<a.length;i++)path.lineTo(...a[i]);
  if(close)path.closePath();
  vertices.push(...a);
 }
 return {path,box:mercBounds(vertices)};
}
const land=Coasts.map(l=>pathShape([l],true));
const provincialLines=Boundaries[1].map(l=>pathShape([l]));
function frontierShape(o){
 if(!o.path)Object.assign(o,pathShape(o.l));
 return o;
}
const waterBodies=places.filter(o=>o.k==='lake'&&o.l);
const rivers=places.filter(o=>o.k==='river'&&o.l).sort((a,b)=>b.r-a.r);
for(let o of [...rivers,...waterBodies])Object.assign(o,pathShape(o.l,o.k==='lake'));
for(let o of all)o.world=merc(o.p);
const PColors={ming:'#355e78',qing:'#a23f2a',joseon:'#584884',edo:'#275b58',tribe:'#825527',rus:'#5a587a',daur:'#76533b',ryu:'#864542'};
const uiFont='"Microsoft YaHei","PingFang SC",sans-serif',songFont='"STZhongsong","Songti SC","SimSun",serif';
const val=(x,a,b)=>Math.max(a,Math.min(b,x));
let W,H,z,S,X,Y,ratio,frame=0,hitList=[],blocks=[],vbox,modernSide=false;
const point=o=>screen(o.world||merc(o.p));
const screen=([x,y])=>[x*S-X,y*S-Y];
const screenOf=p=>screen(merc(p));
const onScreen=([x,y],pad=10)=>x> -pad&&x<W+pad&&y> -pad&&y<H+pad;
const intersects=([a,b,c,d])=>a<vbox[2]&&c>vbox[0]&&b<vbox[3]&&d>vbox[1];
function painter(){ctx.setTransform(ratio,0,0,ratio,margin*ratio,margin*ratio)}
function geo(){ctx.setTransform(S*ratio,0,0,S*ratio,(margin-X)*ratio,(margin-Y)*ratio)}
function stroke(g,c,w,dash){
 ctx.strokeStyle=c;ctx.lineWidth=w/S;
 if(dash)ctx.setLineDash(dash.map(v=>v/S));
 ctx.stroke(g.path);if(dash)ctx.setLineDash([]);
}
const images=new Map(),inView=new Set();
function imageTile(level,x,y){
 let k=level+'-'+x+'-'+y;
 inView.add(k);
 if(!images.has(k)){
  const image=new Image();
  image.onload=()=>{tileRevision++;if(!motion)scheduleDraw()};
  image.src='data/terrain/'+k+'.webp';
  images.set(k,image);
 }
 const image=images.get(k);
 return image.complete&&image.naturalWidth>0?image:null;
}
const grids=[[3,0,8,0,7],[5,20,32,5,16],[6,50,59,19,27],[7,104,113,43,50]];
function relief(quick=false){
 inView.clear();
 painter();ctx.fillStyle='#abd0d6';ctx.fillRect(-margin,-margin,W+2*margin,H+2*margin);
 const left=(45+180)/360*world*S-X,top=5/32*world*S-Y;
 const contained=left<=-margin&&top<=-margin&&world*S-X>W+margin&&world*S/2-Y>H+margin;
 if(!state.layers.relief||!contained){
  geo();ctx.fillStyle='#e7e6cf';
  for(const g of land)if(intersects(g.box))ctx.fill(g.path,'evenodd');
  painter();
 }
 if(!state.layers.relief)return;
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=quick?'low':'medium';
 for(const [level,a,b,c,d] of grids){
  if(quick&&level>5)continue;
  if(level===6&&z<4.8||level===7&&z<5.9)continue;
  const len=world*S/2**level;
  const global=level===3;
  if(global&&contained)continue;
  const xMin=Math.floor((X-margin)/len),xMax=Math.ceil((X+W+margin)/len);
  for(let x=global?xMin:Math.max(a,xMin);x<(global?xMax:Math.min(b,xMax));x++)
   for(let y=Math.max(c,Math.floor((Y-margin)/len));y<Math.min(d,Math.ceil((Y+H+margin)/len));y++){
    const img=imageTile(level,global?(x%8+8)%8:x,y);
    if(img){
     const x0=Math.round((x*len-X)*ratio)/ratio,x1=Math.round(((x+1)*len-X)*ratio)/ratio;
     const y0=Math.round((y*len-Y)*ratio)/ratio,y1=Math.round(((y+1)*len-Y)*ratio)/ratio;
     ctx.drawImage(img,x0,y0,x1-x0,y1-y0);
    }
   }
 }
 if(!quick&&images.size>176)for(const k of images.keys()){
  if(images.size<=155)break;
  if(!inView.has(k))images.delete(k);
 }
}
// Fill only the view behind the scaled surface while the user zooms out.
// This low-resolution terrain pass carries no labels or picking information.
function previewTerrain(origin){
 const saved=[ctx,margin,ratio,z,S,X,Y,vbox];
 try{
  ctx=previewCtx;margin=0;ratio=Math.min(.65,820/W);
  X=origin.x;Y=origin.y;z=map.getZoom();S=2**(z-10);
  vbox=[X/S,Y/S,(X+W)/S,(Y+H)/S];
  const w=Math.round(W*ratio),h=Math.round(H*ratio);
  if(preview.width!==w||preview.height!==h){preview.width=w;preview.height=h}
  if(preview.hidden)preview.hidden=false;
  relief(true);
 }finally{[ctx,margin,ratio,z,S,X,Y,vbox]=saved}
}
function lineHit(o,w=9,fill=false){hitList.push({kind:'line',o,w,fill,modernSide})}
function squareHit(o,x,y,w,h,rot=0){hitList.push({kind:'label',o,x,y,w,h,rot,modernSide})}
function addbox(x,y,w,h,ang=0,force=false,pad=3){
 const b=Math.abs(Math.sin(ang)),a=Math.abs(Math.cos(ang));
 const dx=(a*w+b*h)*.5+pad,dy=(a*h+b*w)*.5+pad;
 const box=[x-dx,y-dy,x+dx,y+dy];
 if(!force&&(box[0]<-3||box[2]>W+3||box[1]<-3||box[3]>H+3||blocks.some(t=>t[0]<box[2]&&t[2]>box[0]&&t[1]<box[3]&&t[3]>box[1])))return false;
 blocks.push(box);return true;
}
const widths=new Map();
function measure(t){
 const key=ctx.font+'|'+t;
 if(widths.has(key))return widths.get(key);
 if(widths.size>12000)widths.clear();
 const w=ctx.measureText(t).width;widths.set(key,w);return w;
}
function label(o,name,x,y,size,color,opt={}){
 if(!name||!onScreen([x,y],60))return;
 const a=(opt.angle||0)*PI/180,space=opt.space||0;
 ctx.font=(opt.weight||'500')+' '+size+'px '+(opt.song?songFont:uiFont);
 const width=measure(name)+space*(name.length-1),h=size*1.18;
 if(!addbox(x,y,width,h,a,opt.force,opt.pad))return false;
 ctx.save();ctx.translate(x,y);ctx.rotate(a);
 ctx.fillStyle=color;ctx.strokeStyle=opt.halo||'#ffffefdc';ctx.lineWidth=opt.stroke||3;
 const ink=(t,px)=>{ctx.strokeText(t,px,1);ctx.fillText(t,px,1)};
 if(space>0){
  let start=-width/2;
  for(let s of name){const d=measure(s);ink(s,start+d/2);start+=d+space}
 }else ink(name,0);
 ctx.restore();squareHit(o,x,y,width+6,h+5,a);return true;
}
function dot(x,y,r,c,b='#fffced',w=1.6){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();if(w){ctx.lineWidth=w;ctx.strokeStyle=b;ctx.stroke()}
}
function badge(x,y,w,h,r,fill,border){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
 if(border){ctx.strokeStyle=border;ctx.lineWidth=1;ctx.stroke()}
}
function pointName(o,t,x,y,size=13,c='#283b32',opts={}){
 const w=size*[...t].reduce((a,c)=>a+(c.codePointAt(0)>240?1:.6),0)*.5+size*.68;
 const h=size*.5+9;
 for(let [dx,dy] of (opts.dir||[[w,0],[-w,0],[0,h],[0,-h]]))if(label(o,t,x+dx,y+dy,size,c,opts))return true;
 return false;
}
function highlight(o){
 if(!o)return;
 if(o.labelArea&&!o.zone)o.zone=pathShape(o.labelArea,true);
 if(o.path||o.zone){
  let g=o.path?o:o.zone;geo();
  if(o.k==='river'){stroke(o,'#fffbe8f2',6.5);stroke(o,'#006a9b',3.8)}
  else{ctx.fillStyle=o.zone?'#b269242e':'#519cbb9c';ctx.fill(g.path,'evenodd');stroke(g,o.zone?'#885523':'#225b7f',2,o.zone?[5,5]:null)}
  painter();
 }
}
const visibleGeo=A.visibleGeo=(o,modern=false)=>modern&&['city','province','modernBorder'].includes(o.k)||state.layers[layerFor[o.k]]&&!(modern&&['event','capital','garrison','group','conflict','tie','site','border'].includes(o.k));
function base(){
 geo();ctx.lineCap='round';ctx.lineJoin='round';
 for(const g of land)if(intersects(g.box))stroke(g,'#658e81ae',z<5?.55:.85);
 if(state.layers.lakes)for(let o of waterBodies){
  if(!intersects(o.box))continue;
  ctx.fillStyle='#90bfcb';ctx.fill(o.path,'evenodd');stroke(o,'#578f9eb3',.8);lineHit(o,6,true);
 }
 if(state.layers.rivers)for(let o of rivers){
  if(!intersects(o.box)||o.r>5&&z<3.65||o.r>7&&z<4.55)continue;
  const width=val((1.78-.12*o.r+(o.src ? .23 : 0))*2**((z-5)*.28),.6,4);
  stroke(o,o.r<4?'#4086a2':o.r<7?'#518fa8':'#679caebd',width);
  lineHit(o,Math.max(width+5,8));
 }
 painter();
}
function historicLines(){
 if(!state.layers.frontiers)return;
 const active=frontiers.filter(o=>near(o)&&intersects(frontierShape(o).box));
 geo();ctx.lineJoin='round';ctx.lineCap='round';
 for(const o of active){
  const region=o.style==='extent',treaty=o.style==='treaty',selected=state.sel===o;
  const defense=o.style==='defense',overlay=state.mode!=='compare'&&state.layers.borders;
  const w=(region?2.45:2.85)+(selected?1.45:0);
  const dash=region?[9,5]:treaty?null:defense?[1,5]:[3,5];
  if(region&&z>6.5&&!selected)ctx.globalAlpha=.73;
  stroke(o,'#fff4dccf',w+(overlay?1.25:2.65),overlay?dash:null);
  stroke(o,selected?'#952606':defense?'#155672':region?'#ac4725':treaty?'#a02f17':'#a33d1b',w,dash);
  if(defense){
   painter();ctx.fillStyle='#fffcf1';ctx.strokeStyle='#155672';ctx.lineWidth=1.7;
   for(const p of o.l[0]){const [x,y]=screenOf(p);ctx.fillRect(x-3,y-3,6,6);ctx.strokeRect(x-3,y-3,6,6)}
   geo();
  }
  ctx.globalAlpha=1;
  hitList.push({kind:'border',o,w:10,modernSide:false});
 }
 painter();
}
function divisions(modern){
 geo();
 const single=state.mode!=='compare';
 if((modern||single&&state.layers.provinces)&&z>=3.6){
  const visible=provincialLines.filter(g=>intersects(g.box));
  for(const g of visible)stroke(g,'#fff9e7a1',2.4);
  for(const g of visible)stroke(g,'#675e64ab',1.05,[4,3]);
 }
 if(modern||single&&state.layers.borders){
  const visible=modernBorders.filter(o=>intersects(frontierShape(o).box));
  const width=single&&state.layers.frontiers?4.55:2.75;
  for(const g of visible)stroke(g,'#fffbeded',width+(g===state.sel?4:2.35));
  for(const o of visible){
   const uncertain=o.style!=='standard';
   stroke(o,o===state.sel?'#181579':'#363b83',width+(o===state.sel?1.7:0),uncertain?[6,5]:null);
   hitList.push({kind:'border',o,w:9,modernSide:modern});
  }
 }
 painter();
 if(!modern)historicLines();
}
function linkCurve(a,b,color,type='route',object){
 const [x,y]=screenOf(a),[x1,y1]=screenOf(b),dx=x1-x,dy=y1-y;
 const len=Math.hypot(dx,dy);if(len<17)return;
 const bend=type==='route'?.106:.15;
 const mx=(x+x1)*.5-dy*bend,my=(y+y1)*.5+dx*bend;
 const ang=Math.atan2(y1-my,x1-mx),ex=x1-Math.cos(ang)*10,ey=y1-Math.sin(ang)*10;
 const line=new Path2D();line.moveTo(x,y);line.quadraticCurveTo(mx,my,ex,ey);
 ctx.save();ctx.strokeStyle='#fff7dcde';ctx.lineWidth=3.8;ctx.stroke(line);
 ctx.lineWidth=1.95;ctx.strokeStyle=color;
 ctx.setLineDash(type==='route'?[7,5]:[2,5]);ctx.stroke(line);
 ctx.restore();
 if(type==='route'){
  ctx.save();ctx.translate(ex,ey);ctx.rotate(ang);
  ctx.beginPath();ctx.moveTo(3,0);ctx.lineTo(-9,5.5);ctx.lineTo(-6,0);ctx.lineTo(-9,-5.5);ctx.closePath();
  ctx.lineWidth=1.6;ctx.strokeStyle='#fff7dc';ctx.stroke();ctx.fillStyle=color;ctx.fill();ctx.restore();
 }
 hitList.push({o:object,kind:'curve',line,modernSide:false});
}
function relations(){
 if(state.layers.ties)for(let o of ties.filter(o=>near(o)))linkCurve(o.p,o.to,'#785376',o.type,o);
 if(state.layers.events&&state.layers.routes)for(let o of events.filter(e=>near(e)&&fitsEvent(e))){
  for(let i=1;i<o.route.length;i++)linkCurve(coords(o.route[i-1]),coords(o.route[i]),'#a0482b','route',o);
 }
}
function badgeEvent(o,n,x,y,side=0){
 const name=n.length>16?n.slice(0,15)+'…':n;
 ctx.font='600 14px '+uiFont;
 const width=ctx.measureText(name).width+48,mid=val(x,10+width*.5,W-10-width*.5);
 let cy=y-38-side*38;if(cy<20)cy=y+39+side*38;
 if(!addbox(mid,cy,width,33,0,true))return;
 ctx.save();ctx.shadowColor='#24362442';ctx.shadowBlur=8;ctx.shadowOffsetY=3;
 badge(mid-width/2,cy-16,width,32,7,'#204e46','#ffffffcf');
 ctx.restore();
 if(!side&&Math.abs(x-mid)<width/2-8){
  const h=cy<y?1:-1;ctx.beginPath();ctx.moveTo(x-6,cy+15*h);ctx.lineTo(x,cy+22*h);ctx.lineTo(x+6,cy+15*h);ctx.fillStyle='#204e46';ctx.fill();
 }
 ctx.save();ctx.translate(mid-width/2+17,cy);ctx.rotate(PI/4);ctx.fillStyle='#e7bc73';ctx.fillRect(-4,-4,8,8);ctx.restore();
 ctx.fillStyle='#fffdf2';ctx.fillText(name,mid+4,cy+.5);
 ctx.beginPath();ctx.moveTo(mid+width/2-15,cy-4);ctx.lineTo(mid+width/2-11,cy);ctx.lineTo(mid+width/2-15,cy+4);ctx.lineWidth=1.6;ctx.strokeStyle='#d5e0d7';ctx.stroke();
 squareHit(o,mid,cy,width,34);
}
function markEvent(o,x,y,cap=false){
 if(cap){ctx.save();ctx.translate(x-9,y-9)}else{ctx.save();ctx.translate(x,y)}
 ctx.rotate(PI/4);ctx.fillStyle='#ad512c';ctx.fillRect(-5,-5,10,10);
 ctx.strokeStyle='#fff8dc';ctx.lineWidth=1.8;ctx.strokeRect(-5,-5,10,10);ctx.restore();
 squareHit(o,x-(cap?9:0),y-(cap?9:0),18,18);
}
function currentEvents(){return state.layers.events?events.filter(o=>near(o)&&fitsEvent(o)):[]}
function historical(){
 let group=state.layers.actors?actors.filter(o=>near(o)):[];
 let active=currentEvents();
 const used=new Set();
 for(let o of active){
  const [x,y]=point(o);if(!onScreen([x,y]))continue;
  const c=group.find(g=>g.k==='capital'&&g.loc===o.loc);
  if(!c)markEvent(o,x,y);
  if(!used.size&&z>3.5&&!state.sel&&state.mode!=='compare'&&x>84&&x<W-84)badgeEvent(o,o.n,x,y);
  used.add(o.loc);
 }
 for(const o of group.filter(g=>g.k==='capital')){
  const [x,y]=point(o);if(!onScreen([x,y]))continue;
  const c=PColors[o.color],city=place(o.loc);
  const key=active.some(e=>e.loc===o.loc);
  if(key)dot(x,y,15,'#a040252d','#fff9d387',1);
  dot(x,y,7.4,'#fffae7',c,2.2);dot(x,y,4.5,c,'white',0);
  squareHit(city,x,y,20,20);addbox(x,y,13,13,0,true,0);
  if(z>=2.65||key)pointName(city,title(city),x,y,z<3.65?13:15,'#28372c',{weight:700,halo:'#fffcebee',stroke:3.7,pad:1,dir:[[29,0],[-29,0],[0,20],[0,-20]]});
 }
 for(let o of group.filter(g=>g.k==='garrison'||g.k==='conflict')){
  const [x,y]=point(o);if(!onScreen([x,y])||z<4.1)continue;
  const c=PColors[o.color];
  if(o.k==='conflict'){
   ctx.save();ctx.setLineDash([4,3]);dot(x,y,16,'#af4c282c','#a3482e',1.7);ctx.restore();
  }else{ctx.fillStyle='#fff8e6';ctx.strokeStyle=c;ctx.lineWidth=2;ctx.fillRect(x-4,y-4,8,8);ctx.strokeRect(x-4,y-4,8,8)}
  squareHit(o,x,y,15,15);addbox(x,y,8,8,0,true,0);
  pointName(o,o.loc,x,y,12,'#2e4038',{weight:600,pad:1});
 }
 for(let o of group.filter(g=>g.anchor)){
  let [x,y]=screenOf(o.anchor);
  const main=o.k==='capital',color=PColors[o.color];
  if(!onScreen([x,y])||(!main&&z<3.75))continue;
  let t=['清','明'].includes(o.n)?'大'+o.n:o.n;
  const size=val((main?23:16)+(z-5)*1.8,12,main?27:19)-(t.length>5?2:0);
  if(z<3.7&&main)continue;
  const step=main?size*(t.length>3?.13:.39):size*.21;
  const opt={weight:main?600:500,space:step,song:true,halo:'#fff7dcda',stroke:main?4.5:3.6,pad:4};
  if(main){
   if(z<6.4&&!label(o,t,x,y,size,color,opt)){
    const deltas=[[size*.84,-size*.28],[0,-size*.62],[size,0],[-size,0],[0,-size]];
    for(let [dx,dy] of deltas)if(label(o,t,x+dx,y+dy,size-1,color,opt))break;
   }
   continue;
  }
  const w=size*t.length*1.38+16;
  if(label(o,t,x,y,size,color,opt)){
   ctx.save();ctx.beginPath();ctx.ellipse(x,y,w*.52,size*1.05,0,0,2*PI);ctx.setLineDash([3,4]);ctx.strokeStyle='#8e643982';ctx.lineWidth=1.05;ctx.stroke();ctx.restore();
  }
 }
 for(const o of active){
  const [x,y]=point(o);
  if(!onScreen([x,y]))continue;
  if(typeof o.loc==='string'&&!group.some(g=>g.loc===o.loc))pointName(place(o.loc),title(place(o.loc)),x,y,13,'#63301d',{weight:650});
 }
 return new Set(group.map(o=>o.loc).filter(Boolean));
}
// Project each river once. Cumulative lengths scale uniformly with the zoom.
function riverMetrics(l){
 const pts=l.map(merc),dist=new Float64Array(pts.length);
 for(let i=1;i<pts.length;i++)dist[i]=dist[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
 return {pts,dist,box:mercBounds(pts)};
}
function labelHydro(o,selected=false){
 const lines=o.l;
 if(!lines||!o.n||!intersects(o.box))return;
 const size=selected?15:(o.r<=2?14:12.5),col=selected?'#06466b':'#1c5d78';
 const len=size*o.n.length+6;
 o.metrics??=lines.filter(l=>l.length>=3).map(riverMetrics);
 for(const {pts,dist,box} of o.metrics){
  if(!intersects(box))continue;
  const total=dist.at(-1)*S;
  if(total<len*(selected ? .55 : 1.15))continue;
  let candidates=[];
  for(let i=1;i<pts.length-1;i++){
   const x=pts[i][0]*S-X,y=pts[i][1]*S-Y;
   if(!onScreen([x,y],-8))continue;
   const d=dist[i]*S;
   if(d<len*.35||total-d<len*.35)continue;
   if(candidates.length&&Math.abs(candidates.at(-1).d-d)<14)continue;
   candidates.push({x,y,d,i});
  }
  candidates.sort((a,b)=>Math.abs(a.d-total*.49)-Math.abs(b.d-total*.49));
  const drawn=[];
  for(let {x,y,d,i} of candidates){
   if(drawn.some(q=>Math.hypot(q.x-x,q.y-y)<Math.max(390,len*7)))continue;
   let a=i-1,b=i+1;
   while(a>0&&d-dist[a]*S<len*.53)a--;
   while(b+1<pts.length&&dist[b]*S-d<len*.53)b++;
   let ang=Math.atan2(pts[b][1]-pts[a][1],pts[b][0]-pts[a][0]);
   if(ang>PI/2)ang-=PI;if(ang< -PI/2)ang+=PI;
   if(Math.abs(ang)>1.27)ang=Math.sign(ang)*1.27;
   for(let dy of [-10,11]){
    if(label(o,o.n,x-Math.sin(ang)*dy,y+Math.cos(ang)*dy,size,col,{angle:ang*180/PI,song:true,weight:600,stroke:2.8,halo:'#f5f8e2e0',space:2,pad:2})){
     drawn.push({x,y});break;
    }
   }
   if(drawn.length>=(o.r===0?3:2))return;
  }
  if(drawn.length)return;
 }
}
const sortedRivers=rivers.slice().sort((a,b)=>(a.r-(a.src?2:0))-(b.r-(b.src?2:0)));
const topo=places.filter(o=>!['river','city','site','province'].includes(o.k)).sort((a,b)=>a.r-b.r);
const spots=places.filter(o=>['city','site','province'].includes(o.k)).sort((a,b)=>a.r-b.r);
const manualAngles={'太行山':-68,'大别山':-17,'天山山脉':-3,'东北平原':-67,'喜马拉雅山脉':12,'长白山':-49,'小兴安岭':27,'大兴安岭':-71,'朝鲜半岛':-66,'库页岛':77,'本州':-46,'武夷山脉':-52};
function topoLabel(o,modern){
 if(!o.n||!visibleGeo(o,modern))return;
 const [x,y]=point(o);if(!onScreen([x,y]))return;
 const wet=['sea','strait','lake'].includes(o.k);
 if(o.k==='isle'&&!modern&&state.layers.actors&&['朝鲜半岛','日本列岛'].includes(o.n)&&actors.some(e=>near(e)&&['朝鲜','德川幕府'].includes(e.n)))return;
 if(o.k==='isle'&&o.n==='日本列岛'&&z>=5.8)return;
 const threshold=(o.k==='lake'?3.05:o.k==='strait'?3.9:2.46)+.47*o.r;
 if(z<threshold)return;
 let size=val((o.k==='sea'?18:15)+.62*(z-5)-.6*o.r,11,19);
 let space=o.k==='sea'?size*.68:o.k==='mountain'?size*.45:o.k==='lake'?1:size*.3;
 if(o.k==='mountain'&&o.r<3)size+=1.3;
 if(z<4.25){size*=.88;space*=.45}
 const color=wet?'#2a637a':o.k==='mountain'?'#555336':o.k==='desert'?'#895f32':'#506045';
 const angle=o.angle??manualAngles[o.n]??0;
 const opt={angle,space,song:true,weight:wet&&o.k==='sea'?500:600,stroke:wet?2.8:3.2,halo:wet?'#d9efeeab':'#fffbe1bf',pad:3};
 if(!label(o,o.n,x,y,size,color,opt)&&o.r<=3)label(o,o.n,x,y,size-1,color,{...opt,space:1.5,pad:1});
}
function cityLabel(o,modern,occupied){
 if(!o.n||!visibleGeo(o,modern)||occupied.has(o.n)||!modern&&o.k==='site'&&state.year<1550)return;
 if(!modern&&state.year<({雅克萨:1649,瑷珲:1683,尼布楚:1658,多伦诺尔:1688,乌兰布通:1690}[o.n]||0))return;
 const [x,y]=point(o);if(!onScreen([x,y],0))return;
 if(o.k==='province'){
  if(z<4.25+o.r*.26)return;
  label(o,o.n,x,y,13,'#715566',{song:true,space:2,halo:'#fff8efe6',stroke:3.2});return;
 }
 let th=(o.cap?2.5:3.16)+o.r*.59;
 if(!modern&&o.k==='city'&&!o.curated)th+=.48;
 if(o.k==='site')th=3.8+o.r*.51;
 if(z<th)return;
 const prior=o.k==='site'||o.curated||o.cap;
 const useCurrent=modern||!state.layers.actors;
 let name=title(o,useCurrent);
 if(useCurrent&&['海参崴','伯力','海兰泡','尼布楚'].includes(o.n))name+='（'+o.n+'）';
 if(!useCurrent&&(o.n==='海参崴'&&state.year<1860||o.n==='伯力'&&state.year<1858))name='今'+o.n;
 const s=prior?13.2:12.2;
 const isSite=o.k==='site';
 if(pointName(o,name,x,y,s,isSite&&!name.startsWith('今')?'#704429':prior?'#293c34':'#394e42',{weight:prior?600:500,halo:'#fffdf0e6',stroke:3.1,pad:2})){
  dot(x,y,prior?3.25:2.55,isSite?'#915331':prior?'#364c44':'#596757','#fffbe9',1.25);
  addbox(x,y,6,6,0,true,0);
  squareHit(o,x,y,13,13);
 }
}
function selection(modern){
 const o=state.sel;if(!o||!visibleGeo(o,modern))return;
 if(o.k==='border'||o.k==='modernBorder')return;
 if(o.k==='network'){
  geo();
  const visible=o.parts.filter(p=>intersects(p.box));
  for(const p of visible)stroke(p,'#fffce7e6',p===o.parts[0]?6.2:4.2);
  for(const p of visible)stroke(p,p===o.parts[0]?'#07587e':'#117fa5',p===o.parts[0]?3.5:2.1);
  painter();for(let p of visible)labelHydro(p,p===o.parts[0]);return;
 }
 highlight(o);
 if(o.k==='river'){labelHydro(o,true);return}
 const [x,y]=point(o);if(!onScreen([x,y]))return;
 const col='#124f47';dot(x,y,13,'#ffffffa0',col,2);dot(x,y,6,col);
 addbox(x,y,23,23,0,true);
 const name=o.k==='pin'?'已选位置':title(o,modern);
 badgeEvent(o,name,x,y);squareHit(o,x,y,24,24);
}
function annotations(modern){
 modernSide=modern;
 ctx=modern?modernCtx:mainCtx;
 ctx.resetTransform();ctx.drawImage(backdrop,0,0);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineCap='round';
 ctx.save();painter();
 blocks=[];
 blocks.push([0,H-37,222,H+8],[W-292,H-19,W,H+6]);
 if(!Q('#legend').hidden&&Q('#legend').offsetWidth){
  const legend=Q('#legend');
  const half=modern?Math.min(350,W/2):legend.offsetWidth/2;
  blocks.push([legend.offsetLeft-half,H-61,legend.offsetLeft+half,H-9]);
 }
 if(!Q('#stage').classList.contains('reading'))blocks.push([W-71,5,W,H>300?154:70]);
 if(state.mode==='compare')blocks.push([W*.5-115,0,W*.5+115,61]);
 if(!phone())blocks.push([W-258,8,W,65]);
 if(compact()){
  const screen=Q('#stage').getBoundingClientRect();
  for(const el of [Q('.search'),Q('#unfold'),Q('#zoomStack'),Q('#boundaryBtn')]){
   const b=el.getBoundingClientRect();
   if(b.width)blocks.push([b.left-screen.left-3,b.top-screen.top-3,b.right-screen.left+3,b.bottom-screen.top+3]);
  }
 }
 divisions(modern);
 if(!modern)relations();
 const occupied=!modern?historical():new Set();
 selection(modern);
 if(state.sel)occupied.add(state.sel.n);
 if(state.layers.notes)for(let o of state.notes){
  if(!near(o)||o===state.sel)continue;
  const [x,y]=point(o);if(!onScreen([x,y]))continue;
  dot(x,y,7,'#c18326');squareHit(o,x,y,19,19);
  pointName(o,o.n.slice(0,9),x,y,12,'#764712',{weight:650});
 }
 const hydroLabels=state.layers.rivers?sortedRivers.filter(o=>o!==state.sel&&!state.sel?.parts?.includes(o)&&o.n&&intersects(o.box)&&z>=2.45+o.r*.56-(o.src ? .35 : 0)):[];
 for(const o of topo)if(o.r<3&&o!==state.sel&&['sea','mountain','upland'].includes(o.k))topoLabel(o,modern);
 for(const o of hydroLabels)if(o.r<4)labelHydro(o);
 for(const o of spots)if(o.r<3&&o.k!=='province')cityLabel(o,modern,occupied);
 for(const o of topo)if(!(o.r<3&&['sea','mountain','upland'].includes(o.k))&&o!==state.sel)topoLabel(o,modern);
 if(modern||state.mode!=='compare')for(const o of spots)if(o.k==='province')cityLabel(o,modern,occupied);
 for(const o of hydroLabels)if(o.r>=4)labelHydro(o);
 for(const o of spots)if(o.r>=3&&o.k!=='province')cityLabel(o,modern,occupied);
 ctx.restore();
}
// The map only changes on a date boundary. Years between boundaries share the
// same pixels and picking data. Always include place-name transitions.
const timeBreaks=[...new Set([
 ...[...events,...actors,...ties,...frontiers].flatMap(o=>[o.start,o.end+1]),
 ...places.flatMap(o=>o.past?.flatMap(([a,b])=>[a,b+1])||[]),
 1550,1649,1658,1683,1688,1690,1858,1860
])].sort((a,b)=>a-b);
const historySurface={key:null,hits:[]},todaySurface={key:null,hits:[]};
function paintSurface(cache,modern,key){
 if(cache.key===key){
  for(const h of cache.hits)hitList.push(h);
  return;
 }
 const start=hitList.length;annotations(modern);
 cache.hits=hitList.slice(start);cache.key=key;
}
function draw(){
 frame=0;
 if(!map._loaded)return;
 if(!preview.hidden)preview.hidden=true;
 const size=map.getSize();W=size.x;H=size.y;
 margin=innerWidth<=620?54:96;
 const w=W+margin*2,h=H+margin*2,compare=state.mode==='compare';
 ratio=Math.min(2,window.devicePixelRatio||1,Math.max(1,Math.sqrt(5300000/(w*h))));
 modernCanvas.hidden=!compare;
 for(const c of [backdrop,canvas,modernCanvas]){
  if(c===modernCanvas&&!compare){
   if(c.width>1){c.width=c.height=1;todaySurface.key=null;todaySurface.hits=[]}
   continue;
  }
  if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
   c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
  }
  if(c!==backdrop)Object.assign(c.style,{width:w+'px',height:h+'px',inset:-margin+'px auto auto '+(-margin)+'px',transformOrigin:'0 0',transform:'translate3d(0,0,0)'});
 }
 z=map.getZoom();S=2**(z-10);
 const offset=map.getPixelBounds().min;X=offset.x;Y=offset.y;
 vbox=[(X-margin)/S,(Y-margin)/S,(X+W+margin)/S,(Y+H+margin)/S];
 const key=[W,H,margin,ratio,z,X,Y,tileRevision,state.layers.relief,state.layers.lakes,state.layers.rivers].join('/');
 if(backKey!==key){
  ctx=baseCtx;hitList=[];modernSide=false;
  relief();base();baseHits=hitList;backKey=key;
 }
 hitList=baseHits.slice();
 const legend=Q('#legend');
 const notes=state.layers.notes?state.notes.filter(n=>near(n)).map(n=>[n.id,n.n,...n.p]):[];
 const shared=JSON.stringify([key,state.mode,state.layers,notes,state.sel?.id,state.sel?.p,state.sel?.n,
   Q('#stage').classList.contains('reading'),legend.offsetLeft,!!legend.offsetWidth]);
 paintSurface(historySurface,false,shared+'/'+legend.offsetWidth+'/'+state.filter+'/'+timeBreaks.findIndex(t=>t>state.year));
 if(compare){clipModern();paintSurface(todaySurface,true,shared)}
 ctx=mainCtx;
 const km=40075.0167*Math.cos(map.getCenter().lat*PI/180)/(world*S);
 const dist=[.1,.2,.5,1,2,5,10,20,50,100,200,500,1000,2000].filter(a=>a/km<=100).at(-1)||1;
 const scale=Q('#scale');scale.style.width=dist/km+'px';
 if(scale.textContent!==dist+' km')scale.innerHTML='<b>'+dist+' km</b>';
 Q('#coord').textContent=posText([map.getCenter().lng,map.getCenter().lat]);
 Q('[data-action="in"]').disabled=z>=map.getMaxZoom();Q('[data-action="out"]').disabled=z<=map.getMinZoom();
}
function scheduleDraw(){if(!frame)frame=requestAnimationFrame(draw)}
// Reuse the padded canvas through a gesture. Repaint at its edge and after the gesture.
function moveSurface(){
 if(!S||frame){scheduleDraw();return}
 const k=2**(map.getZoom()-z),origin=map.getPixelBounds().min;
 const dx=X*k-origin.x,dy=Y*k-origin.y;
 if(k===1&&dx===0&&dy===0&&!motion)return;
 motion=true;
 clearTimeout(settling);
 settling=setTimeout(()=>{motion=false;scheduleDraw()},85);
 const outside=dx-margin*k>0||dy-margin*k>0||dx+(W+margin)*k<W||dy+(H+margin)*k<H;
 if(k>2.65||k<.39||outside&&k>=1){scheduleDraw();return}
 if(outside)previewTerrain(origin);
 const transform='translate3d('+(dx+margin*(1-k))+'px,'+(dy+margin*(1-k))+'px,0) scale('+k+')';
 canvas.style.transform=transform;
 if(state.mode==='compare'){modernCanvas.style.transform=transform;clipModern(dx,k)}
}
function hitNow(p){
 if(motion||frame){clearTimeout(settling);motion=false;cancelAnimationFrame(frame);draw()}
 return hit(p);
}
function hit(point){
 const {x,y}=point,modern=state.mode==='compare'&&x>state.cut*W;
 const px=(x+X)/S,py=(y+Y)/S;
 painter();ctx.save();ctx.resetTransform();
 let result=null;
 for(let i=hitList.length-1;i>=0;i--){
  const h=hitList[i];
  if(h.kind!=='line'&&h.modernSide!==modern)continue;
  if(h.kind==='label'){
   let a=x-h.x,b=y-h.y,c=Math.cos(h.rot),s=Math.sin(h.rot);
   if(Math.abs(a*c+b*s)<=h.w/2&&Math.abs(b*c-a*s)<=h.h/2){result=h.o;break}
  }else if(h.kind==='curve'){
   ctx.lineWidth=10;if(ctx.isPointInStroke(h.line,x,y)){result=h.o;break}
  }else{
   const [l,t,r,b]=h.o.box,ext=6/S;
   if(px<l-ext||px>r+ext||py<t-ext||py>b+ext)continue;
   ctx.lineWidth=h.w/S;
   if(h.fill&&ctx.isPointInPath(h.o.path,px,py,'evenodd')||ctx.isPointInStroke(h.o.path,px,py)){result=h.o;break}
  }
 }
 ctx.restore();return result;
}
const shortScreen=()=>innerWidth>520&&innerHeight<=520&&innerWidth>innerHeight;
const phone=()=>innerWidth<=620&&!shortScreen();
const compact=()=>phone()||shortScreen();
function padding(detail=!Q('#right').hidden){
 const narrow=innerWidth<960;
 const l=state.collapsed||phone()?18:Q('#left').offsetWidth+32;
 const r=detail&&!phone()?Q('#right').offsetWidth+79:narrow?38:76;
 return {l,r,t:phone()?72:shortScreen()?44:24,b:phone()&&detail?Math.min(Q('#right').offsetHeight,map.getSize().y*.62)+26:phone()?34:shortScreen()?36:55};
}
function focusPoint(p,zoom,detail=true){
 const {l,t,r,b}=padding(detail);
 let level=val(zoom||map.getZoom(),map.getMinZoom(),map.getMaxZoom());
 const pt=map.project(ll(p),level).subtract([(l-r)/2,(t-b)/2]);
 map.setView(map.unproject(pt,level),level,{animate:false});
}
function fit(box,detail=false,maxZoom=8.5){
 let {l,r,t,b}=padding(detail);
 const [x,y,u,v]=box;
 const size=map.getSize();
 if(size.x-l-r<200)l=18;
 if(size.y-b-t<95)b=size.y*.42;
 map.fitBounds([[y,x],[v,u]],{paddingTopLeft:[l,t],paddingBottomRight:[r,b],maxZoom,animate:false});
}
function focusObject(o,detail=true){
 if(o.l){
  const b=mercBounds(o.l.flat());
  const ex=Math.max(.04,(b[2]-b[0])*.07),ey=Math.max(.04,(b[3]-b[1])*.08);
  fit([b[0]-ex,b[1]-ey,b[2]+ex,b[3]+ey],detail,8.4);
 }else if(o.bbox&&o.bbox[2]-o.bbox[0]<80)fit(o.bbox,detail,7.3);
 else focusPoint(o.p,o.k==='event'?Math.min(7,Math.max(5.7,map.getZoom())):o.k==='group'?5.4:6.85,detail);
}
map.on('move',moveSurface);
let draggingMap=false;
map.on('dragstart',()=>{draggingMap=true});
map.on('moveend',()=>{
 if(!draggingMap)return;
 draggingMap=false;motion=false;clearTimeout(settling);scheduleDraw();
});
map.on('resize',scheduleDraw);
map.on('mousemove',e=>{
 latestMouse=e;
 if(motion||hoverFrame)return;
 hoverFrame=requestAnimationFrame(()=>{
  hoverFrame=0;if(motion)return;
  Q('#map').classList.toggle('hover',!!hit(latestMouse.containerPoint));
  Q('#coord').textContent=posText([latestMouse.latlng.lng,latestMouse.latlng.lat]);
 });
});
map.on('click',e=>A.mapClick(hitNow(e.containerPoint),[e.latlng.lng,e.latlng.lat]));
map.on('contextmenu',e=>A.quickNote([e.latlng.lng,e.latlng.lat]));
new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});scheduleDraw()}).observe(Q('#stage'));
A.redraw=scheduleDraw;
