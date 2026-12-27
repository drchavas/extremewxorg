/* Which 2° boxes count as land, for the location page (build_local.js) and the forecast data files
   (build_fcst_grids.js), so the two always cover the same places. (Dan 2026-12-27)
     landTiles(ROOT)   -> Set of 10° tile keys 'lat10_lon10' (lon 0..360) that touch land in the 1:110m outline
     islandBoxes(ROOT) -> {keep: Set of 2° box keys, key(lat, lon)}: boxes holding land in the 1:10m outline, plus
                          remote islands that outline drops (ISLANDS)
   A box is kept if its tile is in landTiles or its own key is in islandBoxes. */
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
/* small islands (Dan 2026-12-27, from the independent test: the Azores, Cape Verde, Tahiti, Guam … had map values but no
   file values): 2° boxes with any vertex of the 1:10m admin-1 outline (the file the maps draw borders with), plus
   inhabited or notable islands that even its simplified outline drops. Keys 'r_k' on the maps' grid (row = floor((lat+90)/2),
   column = floor((lon+180)/2)). */
const ISLANDS=[[-27.11,-109.35,'Easter Island'],[-25.07,-130.10,'Pitcairn'],[-37.11,-12.28,'Tristan da Cunha'],
  [70.98,-8.50,'Jan Mayen'],[-9.20,-171.85,'Tokelau'],[8.72,167.73,'Kwajalein'],[1.45,173.00,'Tarawa'],
  [-23.12,-134.97,'Mangareva'],[-38.72,77.53,'Saint-Paul'],[18.80,-110.95,'Revillagigedo'],[27.09,142.19,'Bonin'],
  [24.29,153.98,'Minamitori'],[-37.83,77.56,'Amsterdam Island'],[-40.32,-9.93,'Gough Island']];
function islandBoxes(ROOT){
  const zlib=require('zlib'), t=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT,'enso','geo','admin1-10m.json.gz'))).toString());
  const [sx,sy]=t.transform.scale, [tx,ty]=t.transform.translate, key=(la,lo)=>Math.floor((la+90)/2)+'_'+Math.floor(((((lo+180)%360)+360)%360)/2);
  const keep=new Set();
  for(const a of t.arcs){ let x=0,y=0; for(const [dx,dy] of a){ x+=dx; y+=dy; keep.add(key(y*sy+ty,x*sx+tx)); } }
  for(const [la,lo] of ISLANDS) keep.add(key(la,lo));
  return {keep,key};
}
module.exports={landTiles,islandBoxes,ISLANDS};
