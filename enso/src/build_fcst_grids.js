#!/usr/bin/env node
/* The forecast maps as data files:  node enso/src/build_fcst_grids.js
   Run after build_enso_roni.py and build_enso_fcst.py (the monthly GitHub refresh does).

   It loads the SAME page script as the forecast maps (enso.js with REG and FCST on, the maps' settings, metric
   units) in a sandbox, as build_local.js does, and for every month and season button the forecast page shows
   (fcMonths, fcSeasons) computes the map exactly as the page does: the fit per box (computeKey), the snow mask,
   the cap that keeps precipitation and snow from going below zero, and the % change (dispDiff). So each file
   holds, box for box, the numbers in that map.

   Output: enso/data/forecast/index.json and one file per month (YYYY-MM.json) and season (YYYY-djf.json,
   YYYY-mam.json; YYYY = the ENSO year, June start). Boxes: the 2° boxes in the 10° tiles that touch land (the
   same set the location page keeps). Older files in data/forecast/ are removed when their period is over. */
const fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=__dirname, ROOT=path.resolve(SRC,'..','..'), OUT=path.join(SRC,'..','data','forecast');

const el=new Proxy(function(){},{get:(t,k)=>k==='style'||k==='dataset'||k==='classList'?new Proxy({},{get:()=>()=>{}}):
  (k==='querySelectorAll'?()=>[]:(k==='appendChild'||k==='setAttribute'||k==='addEventListener'||k==='getContext')?()=>{}:''),set:()=>true});
const ctx={console,Math,JSON,Date,Promise,Set,Map,Proxy,Float32Array,Float64Array,Int32Array,Int16Array,Uint8Array,Uint8ClampedArray,
  Blob,Response,DecompressionStream,TextDecoder,URLSearchParams,setTimeout,clearTimeout,
  fetch:async url=>{ const p=path.join(ROOT,url.split('?')[0]);
    if(!fs.existsSync(p)) return new Response('',{status:404});
    return new Response(fs.readFileSync(p)); }};
ctx.window=ctx; ctx.window.addEventListener=()=>{}; ctx.window.innerWidth=1440;
ctx.document={getElementById:()=>el,querySelector:()=>el,querySelectorAll:()=>[],createElement:()=>el,
  documentElement:el,body:el,addEventListener:()=>{}};
ctx.location={hash:'',pathname:'/',hostname:'local'}; ctx.history={replaceState:()=>{}}; ctx.navigator={};
vm.createContext(ctx);

let js=fs.readFileSync(path.join(SRC,'enso.js'),'utf8')
  .replace('const REG=/*__REG__*/false;','const REG=true;').replace('const FCST=/*__FCST__*/false;','const FCST=true;');
/* run the page's code without starting the page: drop its top-level init(); call (other lines may follow it) */
if((js.match(/^init\(\);[ \t]*$/gm)||[]).length!==1) throw new Error('enso.js should call init(); once, on a line of its own: update build_fcst_grids.js');
js=js.replace(/^init\(\);[ \t]*$/m,'');
js+=`
;(async()=>{
  RONI=await (await fetch(ENSO_BASE+'data/roni.json')).json();
  RFC=await (await fetch(ENSO_BASE+'data/roni_fcst.json')).json();
  Object.assign(S,{dt:'on',sm:'on',base:'all',str:0.5,per:null,un:'C',mode:'diff'});   // the forecast page, metric
  const periods=[...fcMonths().map(o=>({file:ymStr(o.y,o.m),label:MFULL[o.m-1]+' '+o.y,o})),
                 ...fcSeasons().map(o=>({file:o.key,label:o.long,o}))];
  if(!periods.length){ __OUT(null); return; }                     // the maps show no forecast either
  const out={periods:[],fields:{}};
  for(const k of ['t2m','pr','sf']){
    S.f=k; S.thr=0; DS=await loadDS();
    const g=DS.grid, F2=out.fields[k]={grid:g,lat:DS.lat,lon:DS.lon,cells:DS.cells,by:{}};
    for(const P of periods){
      const o=P.o; S.fm=P.file;
      if(o.season){ S.av=o.season; } else { S.av='mon'; S.mi=MSEQ.indexOf(o.m); }
      S.ro=o.x; S.ph=S.ro<0?'ln':'en';                                  // as refresh() sets them
      const st=await computeKey(curKey(),false);
      if(isSnow()) snowMask(st);
      S.pc='abs'; const dAbs=dispDiff(st,0);                           // °C or mm/month, as the map's legend
      S.pc='pct'; const dPct=isTemp()?null:dispDiff(st,0);             // % of normal, as the map's % view
      const nrm=Float32Array.from(st.clim,v=>isFinite(v)?cvC(v):NaN);
      F2.by[P.file]={normal:nrm,change:dAbs,pct:dPct};
    }
    console.log(k,'done');
  }
  out.periods=periods.map(P=>({file:P.file,label:P.label,season:P.o.season||null,Y:P.o.Y,x:P.o.x,obs:P.o.obs,from:P.o.from||null}));
  out.issued=RFC.issued; out.mmmo=MM_MO;
  __OUT(out);
})().catch(e=>{ console.error(e); process.exitCode=1; });
`;
ctx.process=process;
/* tiles that touch land: the same rule as build_local.js (any coastline vertex in the tile, grown by 2°, or the tile
   centre inside a land polygon) */
function landTiles(){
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
const NAME={t2m:'temperature',pr:'precipitation',sf:'snowfall'};
const rnd=(v,n)=>v==null||!isFinite(v)?null:+(+v).toFixed(n);
ctx.__OUT=out=>{
  if(!out){                                                         // no forecast: say so, drop the old files
    fs.mkdirSync(OUT,{recursive:true});
    for(const f of fs.readdirSync(OUT)) if(/^\d{4}-(\d{2}|djf|mam)\.json$/.test(f)) fs.unlinkSync(path.join(OUT,f));
    fs.writeFileSync(path.join(OUT,'index.json'),JSON.stringify({source:'https://elninolanina.org/enso/ensofcst',
      readme:'https://elninolanina.org/enso/data/forecast/README.md',files:[],
      note:'No current El Niño / La Niña forecast (NOAA CPC\'s outlook has no December-February for this ENSO year yet).'},null,1)+'\n');
    console.log('no forecast periods: wrote an empty index'); return; }
  const land=landTiles(), T=out.fields.t2m, keepC=[];
  for(const k of ['pr','sf']) if(out.fields[k].lat.length!==T.lat.length) throw new Error(k+' is on a different grid from t2m');
  for(let c=0;c<T.lat.length;c++){ const la=T.lat[c], lo=((T.lon[c]%360)+360)%360;
    if(land.has(Math.floor(la/10)*10+'_'+Math.floor(lo/10)*10)) keepC.push(c); }
  const lat=keepC.map(c=>rnd(T.lat[c],2)), lon=keepC.map(c=>rnd(((T.lon[c]+180)%360+360)%360-180,2));
  const P0=out.periods[0], Y=P0.Y;
  const common={
    source:'https://elninolanina.org/enso/ensofcst',
    el_nino_strength:{roni_djf:P0.x,basis:P0.obs?'observed (NOAA CPC)':'NOAA CPC forecast, most likely value, issued '+(P0.from||out.issued),
      enso_year:Y+'-'+String((Y+1)%100).padStart(2,'0'),
      outlook:'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/outlook/'},
    units:{temperature:'°C, average over the period',
      precipitation:'mm/month (rain and snow as liquid water), average over the period; mm/month = mm/day × '+out.mmmo,
      snowfall:'mm/month of liquid water (roughly ×10 for fresh snow depth), average over the period; mm/month = mm/day × '+out.mmmo,
      change_pct:'% of normal, as the maps’ % view: precipitation divides by the normal or 0.1 mm/day, whichever is larger; snowfall is null where the normal is under 0.05 mm/day'},
    grid:{box_deg:T.grid.g,note:'lat/lon are box centres (lon -180..180); land and nearby coast only; null = left blank on the map (no data, or too little snow)'},
    method:'The numbers in the forecast maps at https://elninolanina.org/enso/ensofcst (metric view), computed by the same code. '+
      'Per 2° box: ERA5 (ECMWF) '+'values for each year since 1979, fitted against that year’s December-February Relative Oceanic Niño Index '+
      '(one straight line for El Niño years, one for La Niña years, long-term trend removed), read at the strength above. '+
      '"normal" = the average over all years; "change" = the fitted change (never taking precipitation or snow below zero); '+
      '"expected" = normal + change. A guide from history, not a weather forecast for any particular day.',
    credit:'elninolanina.org (Prof Dan Chavas, Purdue University). ERA5: Copernicus Climate Change Service. RONI: NOAA CPC.',
    built:new Date().toISOString().slice(0,16)+'Z'};
  fs.mkdirSync(OUT,{recursive:true});
  const files=[];
  for(const P of out.periods){
    const body={...common,period:P.label,el_nino_strength:{...common.el_nino_strength,roni_djf:P.x},lat,lon};
    for(const k of ['t2m','pr','sf']){ const D=out.fields[k].by[P.file], n=2;
      const nrm=keepC.map(c=>rnd(D.normal[c],n)), chg=keepC.map(c=>rnd(D.change[c],n));
      const f={normal:nrm,change:chg,expected:nrm.map((a,i)=>a==null||chg[i]==null?null:rnd(a+chg[i],n))};
      if(D.pct) f.change_pct=keepC.map(c=>rnd(D.pct[c],0));
      body[NAME[k]]=f; }
    fs.writeFileSync(path.join(OUT,P.file+'.json'),JSON.stringify(body));
    files.push({file:P.file+'.json',period:P.label}); }
  /* drop files for periods the maps no longer offer */
  const live=new Set(files.map(f=>f.file).concat('index.json'));
  for(const f of fs.readdirSync(OUT)) if(/^\d{4}-(\d{2}|djf|mam)\.json$/.test(f)&&!live.has(f)) fs.unlinkSync(path.join(OUT,f));
  fs.writeFileSync(path.join(OUT,'index.json'),JSON.stringify({...common,boxes:lat.length,
    base_url:'https://elninolanina.org/enso/data/forecast/',readme:'https://elninolanina.org/enso/data/forecast/README.md',files},null,1)+'\n');
  console.log('wrote',files.length,'files,',lat.length,'boxes, RONI DJF',P0.x,'->',OUT);
};
vm.runInContext(js,ctx,{filename:'enso.js'});
