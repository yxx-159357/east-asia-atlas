'use strict';
// Draw elevation behind the transparent vector surfaces. A tile finishing its
// download should never cause labels, boundary geometry or hit tests to rebuild.
const images=new Map(), tileErrors=new Set(), pendingTiles=new Set();
let viewTiles=[],queue=[];
const grids=[[3,0,8,0,7],[4,10,16,3,8],[5,20,32,5,16],[6,50,59,19,27],[7,104,113,43,50]];
function terrainPlan(){
 // Tiles are 512px wide in a 256px Web Mercator grid. Match display resolution
 // and keep the original highest detail at closer zooms.
 const density=z+Math.log2(ratio);
 const level=z>=5.9?7:density>6||z>5.4?6:density>5?5:density>4?4:3;
 const used=grids.filter(([n])=>n<=level&&(n!==4||level===4));
 const result=[];
 for(const [n,a,b,c,d] of used){
  const side=world*S/2**n;
  const x0=Math.floor((X-margin)/side),x1=Math.ceil((X+W+margin)/side);
  const y0=Math.floor((Y-margin)/side),y1=Math.ceil((Y+H+margin)/side);
  for(let x=n===3?x0:Math.max(a,x0);x<(n===3?x1:Math.min(b,x1));x++)
   for(let y=Math.max(y0,c);y<Math.min(y1,d);y++){
    // Skip a parent when the *visible* portion is covered by finer tiles.
    const u=Math.max(x*side,X-margin),v=Math.max(y*side,Y-margin);
    const r=Math.min((x+1)*side,X+W+margin),s=Math.min((y+1)*side,Y+H+margin);
    if(used.some(([k,l,right,t,bottom])=>{
     const h=world*S/2**k;
     return k>n&&u>=l*h&&v>=t*h&&r<=right*h&&s<=bottom*h;
    }))continue;
    const left=Math.round((x*side-X+margin)*ratio),top=Math.round((y*side-Y+margin)*ratio);
    const right=Math.round(((x+1)*side-X+margin)*ratio),bottom=Math.round(((y+1)*side-Y+margin)*ratio);
    const score=((x+.5)*side-X-W/2)**2+((y+.5)*side-Y-H/2)**2;
    result.push({key:n+'-'+(n===3?(x%8+8)%8:x)+'-'+y,n,left,top,right,bottom,score});
   }
 }
 return result;
}
function putTile(context,t){
 const img=images.get(t.key);
 if(img?.complete&&img.naturalWidth)context.drawImage(img,t.left,t.top,t.right-t.left,t.bottom-t.top);
}
function finishTile(key,img,ok){
 img.onload=img.onerror=null;
 pendingTiles.delete(key);
 if(!ok){images.delete(key);tileErrors.add(key)}
 for(const t of viewTiles){
  if(t.key!==key||!ok)continue;
  putTile(terrainCtx,t);
  // A partial parent may arrive after a sharper child.
  for(const fine of viewTiles)if(fine.n>t.n&&fine.left<t.right&&fine.right>t.left&&fine.top<t.bottom&&fine.bottom>t.top)putTile(terrainCtx,fine);
 }
 pumpTiles();assetStatus();
}
function pumpTiles(){
 while(queue.length&&pendingTiles.size<6&&!motion){
  const key=queue.shift();
  if(images.has(key)||tileErrors.has(key))continue;
  const img=new Image();
  images.set(key,img);pendingTiles.add(key);
  img.decoding='async';
  img.onload=()=>finishTile(key,img,true);
  img.onerror=()=>finishTile(key,img,false);
  img.src='data/terrain/'+key+'.webp';
 }
}
function relief(quick=false){
 painter();ctx.fillStyle='#abd0d6';ctx.fillRect(-margin,-margin,W+2*margin,H+2*margin);
 const plan=state.layers.relief?terrainPlan():[];
 // The actual coastlines keep the base map usable while images arrive or fail.
 if(!plan.length||plan.some(t=>!images.get(t.key)?.naturalWidth)){
  geo();ctx.fillStyle='#e7e6cf';
  for(const g of land)if(intersects(g.box))ctx.fill(pathFor(g),'evenodd');
 }
 ctx.resetTransform();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=quick?'low':'medium';
 if(quick){
  // Zoom-out previews only reuse memory. Do not start requests for intermediate views.
  for(const t of viewTiles){
   const [n,x,y]=t.key.split('-').map(Number),len=world*S/2**n;
   if(n===3)continue;
   putTile(ctx,{key:t.key,left:Math.round((x*len-X)*ratio),top:Math.round((y*len-Y)*ratio),
    right:Math.round(((x+1)*len-X)*ratio),bottom:Math.round(((y+1)*len-Y)*ratio)});
  }
  for(const t of plan)putTile(ctx,t);
  return;
 }
 viewTiles=plan;
 const keep=new Set(plan.map(t=>t.key));
 for(const k of tileErrors)if(!keep.has(k))tileErrors.delete(k);
 for(const t of plan)putTile(ctx,t);
 queue=plan.filter(t=>!images.has(t.key)).sort((a,b)=>a.score-b.score).map(t=>t.key);
 if(images.size>128)for(const k of images.keys()){
  if(images.size<=96)break;
  if(!keep.has(k)&&!pendingTiles.has(k))images.delete(k);
 }
 pumpTiles();
}
function retryTerrain(){
 tileErrors.clear();queue=viewTiles.filter(t=>!images.has(t.key)).map(t=>t.key);pumpTiles();
}
