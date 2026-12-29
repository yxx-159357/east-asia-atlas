'use strict';
// Only Natural Earth data use this representation. Keep all original records
// available as plain scripts for detailed zoom, offline use and source review.
const overviewLimit=AtlasOverview.maxZoom;
(()=>{
 function line(s){
  let i=0,x=0,y=0;
  function delta(){
   let shift=0,n=0,b;
   do{
    b=s.charCodeAt(i++)-63;
    if(!(b>=0&&b<=63)||shift>30)throw Error('Invalid overview coordinate');
    n|=(b&31)<<shift;shift+=5;
   }while(b>=32);
   return n&1?~(n>>>1):n>>>1;
  }
  const pts=[];
  while(i<s.length){
   x+=delta();y+=delta();pts.push([x/1e4,y/1e4]);
  }
  return pts;
 }
 const {coasts,physical,edges,names}=AtlasOverview;
 window.Coasts=coasts.map(line);
 for(const feature of physical)if(feature.l)feature.l=feature.l.map(line);
 window.Physical=physical;
 window.Boundaries=edges.map(lines=>lines.map(line));
 window.BoundaryNames=names;
 delete window.AtlasOverview;
})();
