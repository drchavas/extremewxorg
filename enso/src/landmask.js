/* Which 2° boxes count as land, for the location page (build_local.js) and the forecast data files
   (build_fcst_grids.js), so the two always cover the same places. (Dan 2026-12-27)
     landTiles(ROOT)   -> Set of 10° tile keys 'lat10_lon10' (lon 0..360) that touch land in the 1:110m outline
     landBoxes(ROOT)   -> {keep: Set of 2° box keys, key(lat, lon)}: boxes holding any land in Natural Earth 1:10m
                          (geo/landboxes_2deg.json)
   A box is kept if its tile is in landTiles (land plus the nearby coastal ocean) or its own key is in landBoxes. */
const fs=require('fs'), path=require('path');
/* tiles that touch land (any coastline vertex in the tile, grown by 2°, or the tile
   centre inside a land polygon) */
function landTiles(ROOT){
  const t=JSON.parse(fs.readFileSync(path.join(ROOT,'enso','geo','countries-110m.json'),'utf8'));
  const [sx,sy]=t.transform.scale, [tx,ty]=t.transform.translate;
  const arcs=t.arcs.map(a=>{ let x=0,y=0; return a.map(([dx,dy])=>{ x+=dx; y+=dy; return [x*sx+tx,y*sy+ty]; }); });
  const ring=ids=>{ const out=[]; for(const i of ids){ const a=i<0?arcs[~i].slice().reverse():arcs[i]; out.push(...(out.length?a.slice(1):a)); } return out; };
  const polys=[]; for(const g of t.objects.land.geometries){
    const P=g.type==='Polygon'?[g.arcs]:g.type==='MultiPolygon'?g.arcs:[]; for(const p of P) polys.push(p.map(ring)); }
  const keep=new Set(), key=(la,lo)=>Math.floor(la/10)*10+'_'+Math.floor((((lo%360)+360)%360)/10)*10;
  for(const p of polys) for(const r of p) for(const [lo,la] of r)
    for(const dla of [-2,0,2]) for(const dlo of [-2,0,2]) if(Math.abs(la+dla)<90) keep.add(key(la+dla,lo+dlo));
  const inside=(x,y,r)=>{ let c=false; for(let i=0,j=r.length-1;i<r.length;j=i++){ const [xi,yi]=r[i],[xj,yj]=r[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi) c=!c; } return c; };
  for(let la=-90;la<90;la+=10) for(let lo=0;lo<360;lo+=10){ const cx=lo+5>180?lo+5-360:lo+5, cy=la+5;
    if(polys.some(p=>inside(cx,cy,p[0])&&!p.slice(1).some(h=>inside(cx,cy,h)))) keep.add(la+'_'+lo); }
  return keep;
}
/* 2° boxes holding any land in Natural Earth 1:10m (land + minor islands), precomputed by build_landboxes.py into
   geo/landboxes_2deg.json (Dan 2026-12-27, after the second independent test: the 1:110m tile rule missed central
   Siberia, whose tiles are far from any coast and whose polygon crosses the date line, and the simplified admin-1
   outline missed ~100 small islands). Keys 'row_col' on the maps' grid: row = floor((lat+90)/2), col = floor((lon+180)/2). */
function landBoxes(ROOT){
  const L=JSON.parse(fs.readFileSync(path.join(ROOT,'enso','geo','landboxes_2deg.json'),'utf8'));
  const key=(la,lo)=>Math.floor((la+90)/2)+'_'+Math.floor(((((lo+180)%360)+360)%360)/2), keep=new Set();
  for(const [r,runs] of Object.entries(L.rows)) for(const [c0,c1] of runs) for(let c=c0;c<=c1;c++) keep.add(r+'_'+c);
  if(keep.size!==L.boxes) throw new Error('landboxes_2deg.json: expected '+L.boxes+' boxes, read '+keep.size);
  return {keep,key};
}
module.exports={landTiles,landBoxes};
