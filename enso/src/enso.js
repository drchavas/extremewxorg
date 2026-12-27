/* ==========================================================================
   El Nino / La Nina composites on a global grid.

   Laid out like scstrend_grid.html — two linked Leaflet maps, one above the
   other, controls in the header, SVG panels underneath — but global, like
   tctrend.html, and with a different question on the lower map: not "how has
   this changed" but "how is this month different in El Nino (or La Nina)
   years".

   Every statistic is computed here, in the browser, from per-year fields:
   climatology, the per-box linear trend, the composites and their t-tests.
   That keeps the RONI threshold, the period and the trend option live, and it
   means the panel for a clicked box is the same arithmetic as the map.

   The maps are drawn on an equirectangular CRS (EPSG:4326) rather than Web
   Mercator. These are climate fields; Mercator would make the Arctic look like
   half the planet, and an equal-angle grid box should look like one.
   ========================================================================== */

/* REG: the regression page (ensoreg.html), built from these same sources by assemble.sh.
   Instead of compositing the years past a RONI threshold it fits each box's anomalies to
   the Dec-Feb RONI of every year, with separate slopes for RONI > 0 and RONI < 0, and
   maps the fitted difference from RONI 0 at the value on the slider. */
const REG=/*__REG__*/false;
const FCST=/*__FCST__*/false;   // the forecast page (ensofcst.html): the regression read at CPC's forecast
/* SCI: the science page (ensoscience.html, 2026-11-13) carries both views. Its two tabs pick one at
   load (#view=reg is the regression view, as REG; otherwise the composites); the template keeps each
   view's own blocks in <v-c>/<v-r>, and the one not shown is removed here, before anything reads the
   page. A tab reloads the page in the other view, keeping the shared settings in the link. */
const SCI=typeof SCI_PAGE!=='undefined';
if(SCI){
  document.querySelectorAll(REG?'v-c':'v-r').forEach(e=>e.remove());
  document.querySelectorAll('v-c,v-r').forEach(e=>e.replaceWith(...e.childNodes));
  document.querySelectorAll('.viewtabs a').forEach(a=>{
    const on=(a.dataset.view==='reg')===REG; a.classList.toggle('on',on);
    if(on) a.setAttribute('aria-current','page');
    a.addEventListener('click',e=>{ e.preventDefault(); if(!on) switchView(a.dataset.view); });
  });
}
/* links to "the composite version" (marked data-comp): the science page switches to its Composite tab; elsewhere
   they go to /enso/ensogrid (the site's root is the location page since 2026-11-13) */
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('a[data-comp]'); if(!a) return;
  if(SCI){ e.preventDefault(); switchView('comp'); } });
function switchView(v){
  const p=new URLSearchParams(location.hash.slice(1));
  ['ph','s','cp','b','r','view'].forEach(k=>p.delete(k));      // settings that belong to one view only
  const q=(v==='reg'?'view=reg&':'')+p.toString();
  try{ history.replaceState(null,'',location.pathname+location.search+(q?'#'+q:'')); }catch(e){}
  location.reload();
}
const MSEQ=[6,7,8,9,10,11,12,1,2,3,4,5];          // the slider: Jun (year 0) .. May (year +1)
const NM=MSEQ.length;
/* What the maps average over. The composite page opens on Dec–Feb (the regression pages on
   the whole ENSO year): June of year 0 to May of year +1, e.g. "1997–98". Seasons are the three-month blocks of that year; "Single
   month" brings back the month slider. `mis` index MSEQ. */
const AVGS=[
  {k:'yr', label:'ENSO year', long:'ENSO year (Jun–May)', mis:[0,1,2,3,4,5,6,7,8,9,10,11]},
  {k:'jja',label:'Jun–Aug',   long:'June–August (year 0)', mis:[0,1,2]},
  {k:'son',label:'Sep–Nov',   long:'September–November (year 0)', mis:[3,4,5]},
  {k:'djf',label:'Dec–Feb',   long:'December–February', mis:[6,7,8]},
  {k:'mam',label:'Mar–May',   long:'March–May (year +1)', mis:[9,10,11]},
  {k:'mon',label:'Month',     long:'Single month'}];
function AV(){ return AVGS.find(a=>a.k===S.av)||AVGS[0]; }
/* the key every data call takes: a month index for single months, else the average's key */
function curKey(){ return S.av==='mon' ? S.mi : S.av; }
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MFULL=['January','February','March','April','May','June','July','August','September',
             'October','November','December'];
const SEAS=['DJF','JFM','FMA','MAM','AMJ','MJJ','JJA','JAS','ASO','SON','OND','NDJ'];
const CMAP={
  seq:['#ffffcc','#ffeda0','#fed976','#feb24c','#fd8d3c','#fc4e2a','#e31a1c','#bd0026','#800026'],
  div:['#053061','#2166ac','#4393c3','#92c5de','#d1e5f0','#f7f7f7','#fddbc7','#f4a582','#d6604d','#b2182b','#67001f'],
  temp:['#313695','#4575b4','#74add1','#abd9e9','#e0f3f8','#ffffbf','#fee090','#fdae61','#f46d43','#d73027','#a50026'],
  wet:['#fbfdf6','#e0f3db','#ccebc5','#a8ddb5','#7bccc4','#4eb3d3','#2b8cbe','#0868ac','#084081','#2d0a63'],
  snow:['#f7fbff','#deebf7','#c6dbef','#9ecae1','#6baed6','#4292c6','#2171b5','#08519c','#08306b','#3f007d'],
  brbg:['#543005','#8c510a','#bf812d','#dfc27d','#f6e8c3','#f5f5f5','#c7eae5','#80cdc1','#35978f','#01665e','#003c30']
};
const THEME={
  dark :{bg:'#111c26',panel:'#16212e',ink:'#e6edf3',mute:'#9fb0c0',line:'#2a3a4d',
         grid:'#22303f',axis:'#6d8299',pt:'#6cb6ff',fit:'#ffb14e',neu:'#5d6f82',
         en:'#ff6b5a',ln:'#5aa9ff',coast:'rgba(128,140,152,.95)',border:'rgba(128,140,152,.85)',admin1:'rgba(150,162,174,.6)',
         sea:'#0b1119',sel:'#ff3ecb',dot:'rgba(0,0,0,.62)',enFill:'rgba(255,107,90,.85)',lnFill:'rgba(90,169,255,.85)'},
  light:{bg:'#eaf2fa',panel:'#ffffff',ink:'#16212e',mute:'#5b6b7c',line:'#c9d4de',
         grid:'#e6ecf2',axis:'#8494a4',pt:'#2b7bd4',fit:'#d4770f',neu:'#b3bec9',
         en:'#c8321f',ln:'#1f63b8',coast:'rgba(12,18,26,.78)',border:'rgba(12,18,26,.6)',admin1:'rgba(12,18,26,.34)',
         sea:'#eef2f6',sel:'#c2007a',dot:'rgba(0,0,0,.62)',enFill:'rgba(200,50,31,.85)',lnFill:'rgba(31,99,184,.85)'}
};
function T(){ return THEME[S.theme]; }

/* Every field the page offers. `src` says how its per-year values are made:
   era5 — pre-built monthly fields, one file per variable per month
   tc   — IBTrACS positions binned by 5° box, year and month (built here)
   scs  — the 2° Storm Events grids already served for scstrend_grid.html   */
const FIELDS=[
  {k:'t2m', grp:'ERA5 reanalysis — global', label:'Temperature (2 m)', src:'era5', v:'t2m'},
  {k:'pr',  grp:'ERA5 reanalysis — global', label:'Precipitation', src:'era5', v:'pr'},
  {k:'sf',  grp:'ERA5 reanalysis — global', label:'Snowfall (water equivalent)', src:'era5', v:'sf'},
  {k:'tcd', grp:'Tropical cyclones — global (IBTrACS)', label:'TC track density', src:'tc', kind:'n',
   thresholds:[{label:'Vmax ≥ 34 kt (TS+)',bins:[0,1,2]},{label:'Vmax ≥ 64 kt (Cat 1+)',bins:[1,2]},
               {label:'Vmax ≥ 96 kt (Cat 3+)',bins:[2]}]},
  {k:'tcace',grp:'Tropical cyclones — global (IBTrACS)', label:'TC accumulated cyclone energy (ACE)', src:'tc', kind:'a'},
  {k:'tcgen',grp:'Tropical cyclones — global (IBTrACS)', label:'TC genesis', src:'tc', kind:'g'},
  {k:'hail', grp:'U.S. severe weather — 2° grid (Storm Events)', label:'Hail', src:'scs', file:'grid_hail.json.gz'},
  {k:'tornado', grp:'U.S. severe weather — 2° grid (Storm Events)', label:'Tornado', src:'scs', file:'grid_tornado.json.gz'},
  {k:'wind', grp:'U.S. severe weather — 2° grid (Storm Events)', label:'Thunderstorm wind', src:'scs', file:'grid_wind.json.gz'}
];
/* The variable menu: every field at every intensity, so a choice says exactly
   what it shows. [field, threshold index, label]. */
const MENU=[
  {g:'Global climate (ERA5 reanalysis)', items:[['t2m',0,'Temperature'],['pr',0,'Precipitation'],['sf',0,'Snowfall']]},
  {g:'Tropical cyclones, worldwide (IBTrACS)', items:[
    ['tcd',0,'Tropical cyclone days — all storms (≥ 39 mph)'],['tcd',1,'Tropical cyclone days — hurricanes & typhoons (≥ 74 mph)'],
    ['tcd',2,'Tropical cyclone days — major (≥ 111 mph)'],['tcace',0,'Tropical cyclone energy (ACE)'],
    ['tcgen',0,'Tropical cyclone formation']]},
  {g:'U.S. severe weather (NOAA Storm Events)', items:[
    ['hail',0,'Hail — all reports'],['hail',1,'Hail — ≥ 1 inch'],['hail',2,'Hail — ≥ 2 inches'],['hail',3,'Hail — ≥ 3 inches'],
    ['tornado',0,'Tornadoes — all (EF0+)'],['tornado',1,'Tornadoes — EF1+'],['tornado',2,'Tornadoes — EF2+'],['tornado',3,'Tornadoes — EF3+'],
    ['wind',0,'Thunderstorm wind — all reports'],['wind',1,'Thunderstorm wind — ≥ 58 mph'],['wind',2,'Thunderstorm wind — ≥ 75 mph'],
    ['wind',3,'Thunderstorm wind — ≥ 92 mph']]}];
function menuItem(){ for(const g of MENU) for(const it of g.items) if(it[0]===S.f&&it[1]===S.thr) return it;
  for(const g of MENU) for(const it of g.items) if(it[0]===S.f) return it; return MENU[0].items[0]; }
/* Paths from the site root, not relative to the page: the maps page is also served at
   elninolanina.org/ itself (a Cloudflare rewrite to /enso/ensogrid), where relative paths would
   point at the root. ENSO_BASE holds this folder's data and outlines. */
const ENSO_BASE='/enso/';
const SCS_BASE='/scs/trends/';
function F(){ return FIELDS.find(f=>f.k===S.f)||FIELDS[0]; }
function isCount(){ return F().src!=='era5'; }
function isTemp(){ return F().k==='t2m'; }
function isPrecip(){ return F().k==='pr'||F().k==='sf'; }   // the two water fluxes
function isSnow(){ return F().k==='sf'; }
/* Two preset periods: the satellite era from 1979, or 2000 on, each clipped to
   the field's own record (IBTrACS starts in 1980 here). Every field opens on 1979: for a public page the larger sample matters
   most. Storm Events report counts rose steeply into the late 1990s, but the
   per-box trend removal copes: over 1979-2025, removing a quadratic instead of a
   linear trend changes the U.S. El Nino - La Nina maps by 3-13% (RMS) and flips
   the sign of at most 4% of boxes, for hail, tornado and wind in every season.
   2000 on remains a click away, for the more uniform part of that record. */
const PERIOD_START={all:1979,recent:2000};
function defaultPer(){ return 'all'; }
function defaultPeriod(){
  const a=PERIOD_START[S.per]||1979;
  return DS?[Math.max(a,DS.ey0),DS.ey1]:[a,2025];
}

/* --------------------------------------------------------------- numerics */
/* display numbers: a typographic minus, and no "−0.00" for a value that rounds to zero */
function fmt(v,d){ if(v==null||!isFinite(v)) return '—'; const s=v.toFixed(d==null?2:d);
  return /^-0(\.0+)?$/.test(s)?s.slice(1):s.replace(/^-/,'−'); }
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function sgn(v,d){ if(!isFinite(v)) return fmt(v,d); const a=fmt(Math.abs(v),d);
  return /^0(\.0+)?$/.test(a)?a:(v>=0?'+':'−')+a; }
function betacf(a,b,x){
  const FP=1e-300,E=3e-12; let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;
  if(Math.abs(d)<FP)d=FP; d=1/d; let h=d;
  for(let m=1;m<=200;m++){
    const m2=2*m; let aa=m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d; if(Math.abs(d)<FP)d=FP; c=1+aa/c; if(Math.abs(c)<FP)c=FP; d=1/d; h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d; if(Math.abs(d)<FP)d=FP; c=1+aa/c; if(Math.abs(c)<FP)c=FP; d=1/d;
    const del=d*c; h*=del; if(Math.abs(del-1)<E) break;
  }
  return h;
}
function gammaln(x){
  const c=[76.18009172947146,-86.50532032941677,24.01409824083091,
           -1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x,tmp=x+5.5; tmp-=(x+0.5)*Math.log(tmp);
  let ser=1.000000000190015; for(let j=0;j<6;j++) ser+=c[j]/++y;
  return -tmp+Math.log(2.5066282746310005*ser/x);
}
function betai(a,b,x){
  if(x<=0)return 0; if(x>=1)return 1;
  const bt=Math.exp(gammaln(a+b)-gammaln(a)-gammaln(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2) ? bt*betacf(a,b,x)/a : 1-bt*betacf(b,a,1-x)/b;
}
/* two-sided p for Student's t */
function tp(t,df){ if(!(df>0)||!isFinite(t))return 1; return betai(df/2,0.5,df/(df+t*t)); }
function quantile(s,q){ if(!s.length)return 0; const h=(s.length-1)*q,l=Math.floor(h),u=Math.ceil(h);
  return s[l]+(s[u]-s[l])*(h-l); }
function niceUp(x){
  if(!(x>0)) return 1;
  const e=Math.pow(10,Math.floor(Math.log10(x))), m=x/e;
  const steps=[1,1.2,1.5,2,2.5,3,4,5,6,7,8,9,10];
  for(const s of steps) if(m<=s*1.0001) return s*e;
  return 10*e;
}
function niceAxis(vmin,vmax,nTicks){
  nTicks=nTicks||5;
  if(!(vmax-vmin>1e-9)){ vmin=Math.min(vmin,-1); vmax=Math.max(vmax,1); }   // a flat series
  const span=vmax-vmin;
  const raw=span/nTicks, e=Math.pow(10,Math.floor(Math.log10(raw))), m=raw/e;
  const step=(m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*e;
  let lo=Math.floor(vmin/step+1e-9)*step, hi=Math.ceil(vmax/step-1e-9)*step;
  if(hi<=vmax*1.0001 && vmax>0) hi+=step;
  if(lo>=vmin*1.0001 && vmin<0) lo-=step;
  return {lo,hi,step};
}
function decFor(step){ return step>=1?0:step>=0.1?1:step>=0.01?2:3; }
function hex2rgb(h){return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
const _rampCache=new Map();
function rampRGB(st,t){
  t=Math.max(0,Math.min(1,t));
  let st2=_rampCache.get(st); if(!st2){ st2=st.map(hex2rgb); _rampCache.set(st,st2); }
  const x=t*(st2.length-1), i=Math.min(st2.length-2,Math.floor(x)), f=x-i;
  const a=st2[i], b=st2[i+1];
  return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f];
}

async function gzFetch(url,binary){
  if(!('DecompressionStream' in window)) throw new Error('this browser cannot decompress the data');
  const r=await fetch(url); if(!r.ok) throw new Error('could not fetch '+url+' ('+r.status+')');
  const st=new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'));
  const res=new Response(st);
  return binary ? await res.arrayBuffer() : JSON.parse(await res.text());
}

/* ------------------------------------------------------------------- RONI */
/* NOAA CPC's Relative Oceanic Nino Index: the Nino-3.4 SST anomaly minus the
   tropical-mean (20S-20N) anomaly, rescaled. It is CPC's operational index since
   2025 because the plain ONI drifts warm with the whole tropical ocean. v[i] is
   the 3-month season centered on calendar month i%12 of year year0+i/12, so the
   DJF that closes ENSO year Y is index (Y+1-year0)*12. */
let RONI=null;
function roniIdx(y,m0){ return (y-RONI.year0)*12+m0; }
function roniAt(y,m0){ const i=roniIdx(y,m0); return (i>=0&&i<RONI.v.length)?RONI.v[i]:null; }
/* An ENSO year is the twelve months June of year Y to May of Y+1. It is classified by its
   Dec-Feb RONI, which must reach the chosen strength and sit inside an episode
   of at least five consecutive overlapping seasons beyond +/-0.5 — CPC's own
   episode rule, so a single warm DJF poking over the line is not an El Nino —
   all on the values rounded to 0.1, as CPC does. */
/* CPC colors its RONI episode table from the value rounded to 0.1, so a DJF of 0.45
   counts as +0.5. Testing the two-decimal values instead made 1979–80, 1987–88 and
   2014–15 neutral where CPC calls them El Niño. Round half away from zero first. */
function r1(x){ return x==null ? null : Math.sign(x)*Math.floor(Math.abs(x)*10+0.5+1e-9)/10; }
let _R1=null;
function classify(thr){
  const out=new Map();
  if(!RONI) return out;
  if(!_R1||_R1.src!==RONI.v) _R1={src:RONI.v,v:RONI.v.map(r1)};
  const v=_R1.v;
  for(let Y=RONI.year0; ; Y++){
    const i=roniIdx(Y+1,0);
    if(i>=v.length) break;
    const x=v[i]; if(x==null) continue;
    let c='N';
    for(const [s,lab] of [[1,'EN'],[-1,'LN']]){
      if(s*x>=thr-1e-9){
        let a=i,b=i;
        while(a-1>=0 && v[a-1]!=null && s*v[a-1]>=0.5-1e-9) a--;
        while(b+1<v.length && v[b+1]!=null && s*v[b+1]>=0.5-1e-9) b++;
        if(b-a+1>=5) c=lab;
      }
    }
    out.set(Y,c);
  }
  return out;
}

/* ------------------------------------------------------------- datasets */
/* A dataset is one field on one grid, reduced to the only thing the statistics
   need: for a slider month, a dense (ENSO year x box) matrix of values, NaN
   where there is no observation (a month NCEI never published) — which is
   different from zero (a month with no hail). */
const S={f:'t2m',thr:0,mode:'diff',ph:'en',str:0.5,av:REG?'yr':'djf',   // the composite page opens on Dec–Feb, when events peak
         mi:6,per:null,y0:null,y1:null,dt:'on',pc:'pct',un:'F',
         sm:'on',sig:1,ct:0,base:'all',pt:null,theme:'light',ro:1.5};
let DS=null;                 // the current dataset
const DSCACHE={};            // key -> dataset
let ERA5IX=null, TCRAW=null; const SCSRAW={};
function calYear(Y,mi){ return MSEQ[mi]>=6?Y:Y+1; }
/* "YYYY-MM" -> number of months since year 0, for "is this month published?" */
function ymNum(y,m){ return y*12+(m-1); }
/* the last ENSO year whose whole June..May is published by month number `last` */
function lastEnsoYear(last){ return Math.floor((last-4)/12)-1; }

function gridOf(meta,global){
  return {lat0:meta.lat0, lon0:meta.lon0, g:meta.grid, nlat:meta.nlat, nlon:meta.nlon, global:!!global};
}
function finishDS(ds){
  const g=ds.grid;
  ds.NC=ds.cells.length;
  ds.cidx=new Int32Array(g.nlat*g.nlon).fill(-1);
  ds.cells.forEach((gi,c)=>{ ds.cidx[gi]=c; });
  ds.w=new Float32Array(ds.NC);
  ds.lat=new Float32Array(ds.NC); ds.lon=new Float32Array(ds.NC);
  ds.cells.forEach((gi,c)=>{
    const r=Math.floor(gi/g.nlon), k=gi%g.nlon;
    ds.lat[c]=g.lat0+(r+0.5)*g.g; ds.lon[c]=g.lon0+(k+0.5)*g.g;
    ds.w[c]=Math.cos(ds.lat[c]*Math.PI/180);
  });
  ds.NY=ds.years.length;
  ds.Xcache={};
  /* XK(key): a month index goes straight to X; an average key sums the months
     (count fields: days, storms, energy per season or per ENSO year). A year with any
     of its months unpublished or lost (Storm Events June/July 1993) is missing as a
     whole, not counted short. ERA5 serves its averages pre-built (see loadDS). */
  ds.XK=async key=>{
    if(typeof key==='number') return ds.X(key);
    if(ds.XA) return ds.XA(key);
    const ck='k:'+key; if(ds.Xcache[ck]) return ds.Xcache[ck];
    const mis=AVGS.find(a=>a.k===key).mis;
    const parts=[]; for(const mi of mis) parts.push(await ds.X(mi));
    const out=new Float32Array(ds.NY*ds.NC);
    for(let i=0;i<out.length;i++){ let t=0; for(const P of parts) t+=P[i]; out[i]=t; }   // NaN propagates
    return (ds.Xcache[ck]=out);
  };
  return ds;
}

async function loadDS(){
  const f=F();
  const key=f.k+(f.src==='era5'||f.kind==='a'||f.kind==='g'?'':':'+S.thr);
  if(DSCACHE[key]) return DSCACHE[key];
  let ds;
  if(f.src==='era5'){
    if(!ERA5IX){ const r=await fetch(ENSO_BASE+'data/era5_index.json');
      if(!r.ok) throw new Error('could not fetch data/era5_index.json ('+r.status+')');
      ERA5IX=await r.json(); }
    const ix=ERA5IX, g=gridOf(ix,true), NCg=g.nlat*g.nlon;
    ds={key,f,grid:g,cells:Int32Array.from({length:NCg},(_,i)=>i),
        years:ix.years.slice(), ey0:ix.years[0], ey1:ix.years[ix.years.length-1], agg:'wmean'};
    const era5File=key=>`${ENSO_BASE}data/era5_${f.v}_${typeof key==='number'?String(MSEQ[key]).padStart(2,'0'):key}.bin.gz`;
    ds.XA=key=>ds.X(key);
    ds.X=async mi=>{
      if(ds.Xcache[mi]) return ds.Xcache[mi];
      const p=(async()=>{
        const buf=await gzFetch(era5File(mi),true);
        const q=new Int16Array(buf), NC=ds.NC, NY=ds.NY, sc=ix.scale;
        if(q.length!==NC*(NY+1)) throw new Error('unexpected ERA5 file size');
        const X=new Float32Array(NY*NC);
        for(let y=0;y<NY;y++){ const o=NC*(y+1), b=y*NC;
          for(let c=0;c<NC;c++) X[b+c]=(q[c]+q[o+c])/sc; }
        return X;
      })();
      ds.Xcache[mi]=p;
      p.catch(()=>{ delete ds.Xcache[mi]; });
      return p;
    };
  } else if(f.src==='tc'){
    if(!TCRAW) TCRAW=await gzFetch(ENSO_BASE+'data/tc_month.json.gz');
    const d=TCRAW, m=d.meta, g=gridOf(m,true);
    const NCg=g.nlat*g.nlon, ny=m.year1-m.year0+1;
    const [ty,tm]=m.through.split('-').map(Number);
    const last=ymNum(ty,tm);
    const ey1=Math.min(m.year1, lastEnsoYear(last));
    ds={key,f,grid:g,cells:Int32Array.from({length:NCg},(_,i)=>i),
        years:[], ey0:m.year0, ey1, agg:'sum'};
    for(let Y=ds.ey0;Y<=ds.ey1;Y++) ds.years.push(Y);
    /* dense calendar (year, month, box) */
    const D=new Float32Array(ny*12*NCg);
    if(f.kind==='g'){
      for(let k=0;k<d.gci.length;k++) D[(d.gyi[k]*12+d.gmi[k]-1)*NCg+d.gci[k]]+=1;
    } else {
      const keep=new Uint8Array(3);
      (f.kind==='n'?f.thresholds[Math.min(S.thr,f.thresholds.length-1)].bins:[0,1,2]).forEach(b=>keep[b]=1);
      for(let k=0;k<d.ci.length;k++){
        if(!keep[d.bi[k]]) continue;
        D[(d.yi[k]*12+d.mi[k]-1)*NCg+d.ci[k]] += f.kind==='n' ? d.n[k]/4 : d.a[k]/100;
      }
    }
    ds.X=async mi=>{
      if(ds.Xcache[mi]) return ds.Xcache[mi];
      const NC=ds.NC, X=new Float32Array(ds.NY*NC).fill(NaN), mm=MSEQ[mi];
      ds.years.forEach((Y,y)=>{
        const cy=calYear(Y,mi), yi=cy-m.year0;
        if(yi<0||yi>=ny||ymNum(cy,mm)>last) return;
        X.set(D.subarray((yi*12+mm-1)*NCg,(yi*12+mm)*NCg),y*NC);
      });
      return (ds.Xcache[mi]=X);
    };
  } else {
    if(!SCSRAW[f.k]) SCSRAW[f.k]=await gzFetch(SCS_BASE+'data/'+f.file);
    const d=SCSRAW[f.k], m=d.meta, g=gridOf(m,false);
    if(!f.thresholds) f.thresholds=m.thresholds.map(t=>({label:t.label}));
    const ti=Math.min(S.thr,d.v.length-1), v=d.v[ti];
    const cells=[...new Set(d.ci)].sort((a,b)=>a-b);
    const ny=m.year1-m.year0+1;
    const thr=m.through?m.through.split('-').map(Number):[m.year1,12];
    const last=ymNum(thr[0],thr[1]);
    const ey1=Math.min(m.year1-1, lastEnsoYear(last));
    ds={key,f,grid:g,cells:Int32Array.from(cells),years:[],ey0:m.year0,ey1,agg:'mean'};
    for(let Y=ds.ey0;Y<=ds.ey1;Y++) ds.years.push(Y);
    finishDS(ds);
    const NC=ds.NC, D=new Float32Array(ny*12*NC);
    for(let k=0;k<d.ci.length;k++){
      const c=ds.cidx[d.ci[k]]; if(c<0) continue;
      D[(d.yi[k]*12+d.mi[k]-1)*NC+c]+=v[k];
    }
    const gaps=new Set((m.gaps||[]).map(([y,mm])=>ymNum(y,mm)));
    ds.X=async mi=>{
      if(ds.Xcache[mi]) return ds.Xcache[mi];
      const X=new Float32Array(ds.NY*NC).fill(NaN), mm=MSEQ[mi];
      ds.years.forEach((Y,y)=>{
        const cy=calYear(Y,mi), yi=cy-m.year0, n=ymNum(cy,mm);
        if(yi<0||yi>=ny||n>last||gaps.has(n)) return;
        X.set(D.subarray((yi*12+mm-1)*NC,(yi*12+mm)*NC),y*NC);
      });
      return (ds.Xcache[mi]=X);
    };
    ds.gaps=m.gaps||[]; ds.through=m.through||null;
    ds.meta=m;
    return (DSCACHE[key]=ds);
  }
  finishDS(ds);
  if(f.src==='tc') ds.meta=TCRAW.meta;
  return (DSCACHE[key]=ds);
}

/* ---------------------------------------------------------- smoothing */
/* Same smoother as the parent pages: a Gaussian of sigma one grid box (5° on
   the TC grid, 2° on the U.S. grid), cut off at two boxes, normalized over the
   boxes that exist so a coastline is not dragged towards the empty ocean, and
   wrapping in longitude only where the grid is global. It is applied to each
   year's map before compositing, so the dots and the colors describe the same
   field. Only the count fields are offered it: ERA5 fields are smooth already. */
function neighbors(ds){
  if(ds.nbr) return ds.nbr;
  const g=ds.grid, R=2, sig=1, idx=[], wts=[], off=[0];
  for(let c=0;c<ds.NC;c++){
    const gi=ds.cells[c], li=Math.floor(gi/g.nlon), ki=gi%g.nlon;
    for(let dy=-R;dy<=R;dy++){ const lj=li+dy; if(lj<0||lj>=g.nlat) continue;
      for(let dx=-R;dx<=R;dx++){
        let kj=ki+dx;
        if(g.global) kj=((kj%g.nlon)+g.nlon)%g.nlon; else if(kj<0||kj>=g.nlon) continue;
        const n=ds.cidx[lj*g.nlon+kj]; if(n<0) continue;
        idx.push(n); wts.push(Math.exp(-0.5*(dx*dx+dy*dy)/(sig*sig)));
      } }
    off.push(idx.length);
  }
  return (ds.nbr={idx:Int32Array.from(idx),w:Float32Array.from(wts),off:Int32Array.from(off)});
}
function smoothX(ds,X){
  const nb=neighbors(ds), NC=ds.NC, out=new Float32Array(X.length).fill(NaN);
  for(let y=0;y<ds.NY;y++){
    const b=y*NC;
    for(let c=0;c<NC;c++){
      if(!isFinite(X[b+c])) continue;
      let s=0,ww=0;
      for(let j=nb.off[c];j<nb.off[c+1];j++){ const u=X[b+nb.idx[j]]; if(!isFinite(u)) continue;
        s+=nb.w[j]*u; ww+=nb.w[j]; }
      out[b+c]=ww>0?s/ww:X[b+c];
    }
  }
  return out;
}
function smoothOn(){ return isCount() && S.sm==='on'; }

/* ---------------------------------------------------------- statistics */
/* Window: the ENSO years of the dataset inside From..To, each tagged EN, LN or N.
   A year the RONI cannot classify yet (its DJF is in the future) is left out. */
function windowYears(){
  /* c: 'EN' / 'LN' at the chosen strength; 'N' truly neutral (no event even at 0.5);
     'W' an event weaker than the chosen strength (in neither composite nor the neutral baseline) */
  const [a,b]=yearsSel(), cls=classify(S.str), cls5=S.str>0.5+1e-9?classify(0.5):cls, out=[];
  DS.years.forEach((Y,y)=>{ if(Y<a||Y>b) return; let c=cls.get(Y); if(!c) return;
    if(c==='N'&&cls5.get(Y)!=='N') c='W'; out.push({y,Y,c,x:roniAt(Y+1,0)}); });
  return out;
}
/* truly neutral years (no event even at the 0.5 level) from ENSO year a on, and the last classified year */
/* neutral years from `a` to the end of the data on screen (RONI can run a year past it) */
function nNeutral(a){ const e=lastDataYear(); let k=0; classify(0.5).forEach((c,Y)=>{ if(c==='N'&&Y>=a&&Y<=e) k++; }); return k; }
function lastDataYear(){ return DS?Math.min(lastRoniYear(),DS.ey1):lastRoniYear(); }
function lastRoniYear(){ let m=0; classify(0.5).forEach((c,Y)=>{ if(Y>m) m=Y; }); return m; }
function yearsSel(){
  if(S.per!=='custom') return defaultPeriod();
  const [d0,d1]=[Math.max(1979,DS.ey0),DS.ey1];
  let a=S.y0==null?d0:S.y0, b=S.y1==null?d1:S.y1;
  if(a>b) [a,b]=[b,a];                                // a reversed range is a typo, not a request
  a=Math.max(DS.ey0,Math.min(a,DS.ey1)); b=Math.min(DS.ey1,Math.max(b,a));
  /* at least five years: grow forward first, then backward, so a start at the very
     beginning of the record still gets five years rather than collapsing to one */
  if(b-a<4) b=Math.min(DS.ey1,a+4);
  if(b-a<4) a=Math.max(DS.ey0,b-4);
  return [a,b];
}
/* One series -> everything the map and the panel need.
   Anomaly: departure from the period mean, or from the least-squares line
   through the period when the trend is removed.
   El Nino (La Nina): mean anomaly over those years — i.e. how they differ from a
   typical year. p from Welch's t-test of those years against all the other years.
   (A one-sample t-test of the phase years against zero was used at first; it
   misbehaves exactly where it matters for rare events: if every El Nino year is a
   zero, their detrended residuals are just the trend line, the variance is ~0 and
   t is huge — rare U.S. hazards were the worst case.)
   El Nino minus La Nina: difference of the two means; p from Welch's t-test.
   If both groups have no spread at all, p is 1: there is nothing to test. */
function seriesStats(xs,ys,cs,detrend,ph){
  const n=ys.length;
  if(n<3) return null;
  let mx=0,my=0; for(let i=0;i<n;i++){ mx+=xs[i]; my+=ys[i]; } mx/=n; my/=n;
  let b=0;
  if(detrend){ let sxx=0,sxy=0; for(let i=0;i<n;i++){ const dx=xs[i]-mx; sxx+=dx*dx; sxy+=dx*(ys[i]-my); }
    b=sxx>0?sxy/sxx:0; }
  const r=new Float64Array(n);
  for(let i=0;i<n;i++) r[i]=ys[i]-(my+b*(xs[i]-mx));
  let sE=0,nE=0,sL=0,nL=0;
  for(let i=0;i<n;i++){ if(cs[i]==='EN'){sE+=r[i];nE++;} else if(cs[i]==='LN'){sL+=r[i];nL++;} }
  const mE=nE?sE/nE:NaN, mL=nL?sL/nL:NaN;
  let vE=0,vL=0;
  for(let i=0;i<n;i++){ if(cs[i]==='EN') vE+=(r[i]-mE)**2; else if(cs[i]==='LN') vL+=(r[i]-mL)**2; }
  vE=nE>1?vE/(nE-1):NaN; vL=nL>1?vL/(nL-1):NaN;
  /* Welch's t between group g (indices where cs==lab, or the complement) */
  const welch=(m1,v1,n1,m2,v2,n2)=>{
    if(!(n1>1&&n2>1)) return 1;
    const a=v1/n1, c=v2/n2, se=Math.sqrt(a+c);
    if(!(se>0)) return 1;
    const df=(a+c)**2/((a*a)/(n1-1)+(c*c)/(n2-1));
    return tp((m1-m2)/se,df);
  };
  const rest=lab=>{ let s1=0,k=0; for(let i=0;i<n;i++) if(cs[i]!==lab){ s1+=r[i]; k++; }
    const m=k?s1/k:NaN; let v=0; for(let i=0;i<n;i++) if(cs[i]!==lab) v+=(r[i]-m)**2;
    return [m,k>1?v/(k-1):NaN,k]; };
  /* the neutral years alone, for S.base==='neu' (El Nino or La Nina minus neutral years) */
  const neu=()=>{ let s1=0,k=0; for(let i=0;i<n;i++) if(cs[i]==='N'){ s1+=r[i]; k++; }
    const m=k?s1/k:NaN; let v=0; for(let i=0;i<n;i++) if(cs[i]==='N') v+=(r[i]-m)**2;
    return [m,k>1?v/(k-1):NaN,k]; };
  let d,p;
  if(ph==='en'||ph==='ln'){
    const [m1,v1,n1]=ph==='en'?[mE,vE,nE]:[mL,vL,nL];
    if(S.base==='neu'){ const [mo,vo,no]=neu(); d=m1-mo; p=welch(m1,v1,n1,mo,vo,no); }
    else { d=m1; const [mo,vo,no]=rest(ph==='en'?'EN':'LN'); p=welch(m1,v1,n1,mo,vo,no); }
  }
  else { d=mE-mL; p=welch(mE,vE,nE,mL,vL,nL); }
  return {mean:my,slope:b,mx,r,mE,mL,nE,nL,d,p,n};
}
/* ----- the regression page: two-sided linear fit on Dec-Feb RONI -----
   Each box's values y are fitted by least squares, in one step, to
     y = y0 + a*(t - tbar) + b+ * max(x,0) + b- * min(x,0)
   t the ENSO year (left out with Trend: kept), x the year's Dec-Feb RONI (two decimals).
   The trend is fitted jointly with RONI, not removed first: RONI itself trends toward La
   Nina over 1979-2025, and a separate first step would hand part of the La Nina signal
   to the trend. Two straight lines meeting at RONI 0 give El Nino and La Nina their own
   slopes.
   The map at slider value v is the fitted value at v minus the climatology (the period
   mean, as on the composite page):  b+ * (max(v,0) - mean max(x,0)) + b- * (min(v,0) - mean min(x,0)).
   Measuring from the fitted point at RONI 0 instead lets a curved El Nino response, or
   noise in that point, leak into the La Nina map with El Nino's sign.
   p (and the dots) test the slope of the side shown, so they are the same all along a side:
   df = n - 3, one fewer with the trend. */
function sideOf(v){ return v>0?'p':v<0?'n':''; }
function mapAt(f,v){ return f.bp*((v>0?v:0)-f.mp)+f.bn*((v<0?v:0)-f.mn); }
/* r: y minus its least-squares line on [1, t] (or minus its mean); tc: the centered years
   (null with the trend kept). By Frisch-Waugh, regressing r on the hinge terms with [1, t]
   projected out gives the slopes of the joint fit. */
function regFit(rx,r,n,df,tc){
  let mp=0,mn=0,mr=0,kp=0,kn=0;
  for(let i=0;i<n;i++){ const x=rx[i]; mp+=x>0?x:0; mn+=x<0?x:0; mr+=r[i]; if(x>0) kp++; else if(x<0) kn++; }
  mp/=n; mn/=n; mr/=n;
  const A=new Float64Array(n), B=new Float64Array(n);
  for(let i=0;i<n;i++){ const x=rx[i]; A[i]=(x>0?x:0)-mp; B[i]=(x<0?x:0)-mn; }
  if(tc){ let stt=0,sa=0,sb=0; for(let i=0;i<n;i++){ stt+=tc[i]*tc[i]; sa+=tc[i]*A[i]; sb+=tc[i]*B[i]; }
    if(stt>0){ const ka=sa/stt, kb=sb/stt; for(let i=0;i<n;i++){ A[i]-=ka*tc[i]; B[i]-=kb*tc[i]; } } }
  let Spp=0,Snn=0,Spn=0,Spr=0,Snr=0,Q=0;
  for(let i=0;i<n;i++){ const a=A[i], b=B[i], e=r[i]-mr;
    Spp+=a*a; Snn+=b*b; Spn+=a*b; Spr+=a*e; Snr+=b*e; Q+=e*e; }
  const det=Spp*Snn-Spn*Spn;
  const out={bp:NaN,bn:NaN,pp:NaN,pn:NaN,c:NaN,mp,mn,kp,kn,df};
  if(!(det>1e-12*(Spp*Snn+1e-30))||kp<2||kn<2||df<1) return out;
  const bp=(Snn*Spr-Spn*Snr)/det, bn=(Spp*Snr-Spn*Spr)/det;
  let ssr=Q-(bp*Spr+bn*Snr); if(ssr<1e-9*Q) ssr=0;              // round-off, not spread
  out.bp=bp; out.bn=bn; out.c=mapAt(out,0);
  if(Q>0&&ssr>0){ const s2=ssr/df;
    out.pp=tp(bp/Math.sqrt(s2*Snn/det),df); out.pn=tp(bn/Math.sqrt(s2*Spp/det),df); }
  else { out.pp=1; out.pn=1; }                                  // no spread at all: nothing to test
  return out;
}
function regStats(xs,ys,rx,detrend){
  const n=ys.length;
  if(n<5) return null;
  let mx=0,my=0; for(let i=0;i<n;i++){ mx+=xs[i]; my+=ys[i]; } mx/=n; my/=n;
  let b=0; const tc=detrend?new Float64Array(n):null;
  if(detrend){ let sxx=0,sxy=0; for(let i=0;i<n;i++){ const dx=xs[i]-mx; tc[i]=dx; sxx+=dx*dx; sxy+=dx*(ys[i]-my); }
    b=sxx>0?sxy/sxx:0; }
  const r=new Float64Array(n);
  for(let i=0;i<n;i++) r[i]=ys[i]-(my+b*(xs[i]-mx));
  const fit=regFit(rx,r,n,n-3-(detrend?1:0),tc), v=S.ro, side=sideOf(v);
  /* the trend of the joint fit, and each year's departure from climatology with only that
     trend removed (the panel's dots, which the fitted lines pass through) */
  let a=0;
  if(detrend&&isFinite(fit.bp)){ let st=0,sy=0; for(let i=0;i<n;i++){ const x=rx[i];
      st+=tc[i]*tc[i]; sy+=tc[i]*(ys[i]-my-fit.bp*((x>0?x:0)-fit.mp)-fit.bn*((x<0?x:0)-fit.mn)); }
    a=st>0?sy/st:0; }
  else if(detrend) a=b;
  const rp=new Float64Array(n); for(let i=0;i<n;i++) rp[i]=ys[i]-my-a*(xs[i]-mx);
  const d = isFinite(fit.bp) ? mapAt(fit,v) : NaN;
  const p = side==='p' ? fit.pp : side==='n' ? fit.pn : NaN;
  return {mean:my,slope:a,mx,r:rp,...fit,d,p,n};
}
/* ----- the forecast page -----
   CPC's official RONI outlook (data/roni_fcst.json, from build_enso_fcst.py) gives, for nine
   coming 3-month seasons, percentiles of the forecast RONI. Each month is mapped with the
   regression above at the Dec-Feb RONI of its ENSO year (Jun-May), as on the strength page:
   the observed value once that winter is in the record, otherwise CPC's median (the 50th
   percentile, its "most likely" value). The months offered run from this month to the center
   of CPC's last season, and only within ENSO years whose Dec-Feb is known or forecast. */
let RFC=null, FCO=null;            // the outlook; the month on screen
function ymStr(y,m){ return y+'-'+String(m).padStart(2,'0'); }
function fcDJF(Y){
  if(RONI){ const v=roniAt(Y+1,0); if(v!=null) return {x:v,obs:true}; }
  const s=RFC&&RFC.seasons.find(q=>q.code==='DJF'&&q.center===ymStr(Y+1,1));
  return s?{x:s.q['50'],obs:false,q:s.q,from:s.carried_from||null}:null;
}
function fcMonths(){
  if(!RFC||!RFC.seasons.length) return [];
  const now=new Date(), out=[]; let y=now.getFullYear(), m=now.getMonth()+1;
  const [ly,lm]=RFC.seasons[RFC.seasons.length-1].center.split('-').map(Number);
  while(y*12+m<=ly*12+lm){ const Y=m>=6?y:y-1, d=fcDJF(Y); if(d) out.push({y,m,Y,...d}); if(++m>12){ m=1; y++; } }
  return out;
}
/* the seasons offered before the months (Dan 2026-11-13): Dec-Feb and Mar-May of each ENSO year whose Dec-Feb is
   known or forecast, while the season is not over. Key 'YYYY-djf' / 'YYYY-mam', YYYY = the ENSO year (June start). */
const FSEAS=[{k:'djf',m0:12,dy0:0,m1:2,dy1:1},{k:'mam',m0:3,dy0:1,m1:5,dy1:1}];
function fcSeasons(){
  if(!RFC||!RFC.seasons.length) return [];
  const now=new Date(), ym=now.getFullYear()*12+now.getMonth()+1, L=fcMonths(), out=[];
  [...new Set(L.map(q=>q.Y))].forEach(Y=>{ const d=fcDJF(Y); if(!d) return;
    FSEAS.forEach(s=>{ const end=(Y+s.dy1)*12+s.m1; if(end<ym) return;
      const a=s.k==='djf'?{k:'djf',label:'Dec–Feb',yr:`${Y}–${String(Y+1).slice(2)}`,long:`December ${Y} – February ${Y+1}`}
                         :{k:'mam',label:'Mar–May',yr:`${Y+1}`,long:`March–May ${Y+1}`};
      out.push({...a,key:`${Y}-${s.k}`,Y,y:Y+s.dy0,m:s.m0,season:s.k,...d}); }); });
  return out;
}
/* the month on screen: the one asked for, else next month (or this one, if it is the last); or a season */
function fcPick(){
  const L=fcMonths(); if(!L.length) return null;
  { const s=fcSeasons().find(q=>q.key===S.fm); if(s) return s; }
  let o=L.find(q=>ymStr(q.y,q.m)===S.fm);
  if(!o){ const s0=fcSeasons()[0]; if(s0&&!S.fm){ S.fm=s0.key; return s0; }      // default: Dec-Feb (Dan 2026-11-15)
    o=L[Math.min(1,L.length-1)]; S.fm=ymStr(o.y,o.m); }
  return o;
}
/* CPC updates on the 2nd Thursday of each month: an outlook from two months back, or from
   last month after mid-month, may have been replaced */
function fcStale(){
  if(!RFC) return true; const [iy,im]=RFC.issued.split('-').map(Number), now=new Date();
  const k=(now.getFullYear()*12+now.getMonth()+1)-(iy*12+im);
  return k>=2||(k===1&&now.getDate()>=16);
}
/* The whole map for one month. */
function mapStats(X,win){
  const NC=DS.NC, n=win.length, clim=new Float32Array(NC).fill(NaN),
        diff=new Float32Array(NC).fill(NaN), p=new Float32Array(NC).fill(NaN);
  const xs=new Float64Array(n), ys=new Float64Array(n), cs=new Array(n), rx=new Float64Array(n);
  const det=S.dt==='on', cnt=isCount();
  for(let c=0;c<NC;c++){
    let k=0, any=false;
    for(const w of win){ const v=X[w.y*NC+c]; if(!isFinite(v)) continue;
      xs[k]=w.Y; ys[k]=v; cs[k]=w.c; rx[k]=w.x; k++; if(v!==0) any=true; }
    /* a count box that never saw a storm in this month has nothing to composite:
       leave it uncolored rather than paint a confident zero difference */
    if(k<3 || (cnt && !any)) continue;
    const st=REG ? regStats(xs.subarray(0,k),ys.subarray(0,k),rx.subarray(0,k),det)
                 : seriesStats(xs.subarray(0,k),ys.subarray(0,k),cs.slice(0,k),det,S.ph);
    if(!st) continue;
    clim[c]=st.mean; diff[c]=st.d; p[c]=st.p;
  }
  return {clim,diff,p};
}
/* ------------------------------------------------- field significance */
/* Which boxes get a dot. A box-by-box t-test dots about one box in twenty by
   chance, and on a smooth field those chance dots come in clumps that look like
   patterns; shrinking the boxes, on the other hand, makes every box noisier and
   real patterns harder to dot. A cluster-based permutation test (Maris &
   Oostenveld 2007) sidesteps both: it asks whether a whole *patch* is stronger
   than chance, and it learns what chance looks like from the data themselves.
     1. Each box gets a Welch t for the composite (as in seriesStats); boxes at
        |t| beyond the two-sided 5% point join same-sign neighbors (8-connected,
        wrapping in longitude on a global grid) into patches.
     2. A patch's strength is its mass: the sum of |t| times box area (cos lat),
        so a patch means the same thing whatever the box size.
     3. The El Nino / La Nina labels are shuffled across the years nperm() times and
        steps 1-2 redone on the whole map each time (on the same, possibly
        smoothed, maps, so the shuffles share their spatial correlation); the
        largest chance patch anywhere on the map is recorded each time.
     4. A real patch is significant if fewer than 5% of shuffles produced a
        chance patch as strong; its boxes are dotted.
   This holds the chance of dotting any spurious patch on the map to 5%.
   Shuffling treats years as exchangeable, so back-to-back La Nina years make it
   somewhat generous; detrending is done once, before shuffling, since the trend
   does not depend on the labels. */
/* shuffles: 1000 on the 16,200-box ERA5 grid (a few seconds), 2000 on the TC and U.S.
   grids (well under a second); Monte Carlo SE of a p near 0.05 is 0.007 / 0.005 */
function nperm(){ return DS&&DS.NC>5000 ? 1000 : 2000; }
let CL_P=0.05;                                        // the cluster-forming threshold (two-sided p)
const _TCRIT={};
function tcrit(df){                                  // two-sided CL_P point of Student's t
  const T=_TCRIT[CL_P]||(_TCRIT[CL_P]=new Float64Array(802).fill(NaN));
  const k=Math.min(801,Math.max(2,Math.round(df*2)));
  let v=T[k]; if(v===v) return v;
  let lo=0.5, hi=60; const d=k/2;
  for(let i=0;i<50;i++){ const m=(lo+hi)/2; if(tp(m,d)>CL_P) lo=m; else hi=m; }
  return (T[k]=(lo+hi)/2);
}
function mulberry(a){ return ()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a);
  t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function nb8(ds){
  if(ds.nb8) return ds.nb8;
  const g=ds.grid, out=new Int32Array(ds.NC*8).fill(-1);
  for(let c=0;c<ds.NC;c++){
    const gi=ds.cells[c], li=Math.floor(gi/g.nlon), ki=gi%g.nlon; let q=0;
    for(let dy=-1;dy<=1;dy++){ const lj=li+dy; if(lj<0||lj>=g.nlat) continue;
      for(let dx=-1;dx<=1;dx++){ if(!dx&&!dy) continue;
        let kj=ki+dx;
        if(g.global) kj=((kj%g.nlon)+g.nlon)%g.nlon; else if(kj<0||kj>=g.nlon) continue;
        const n=ds.cidx[lj*g.nlon+kj]; if(n>=0) out[c*8+(q++)]=n; } }
  }
  return (ds.nb8=out);
}
/* X: the (year x box) matrix the map was computed from (smoothed if the map is);
   win: windowYears(); ok(c): may box c carry a dot; alive(): is this state still on
   screen. Resolves to {sig: Uint8Array per box, nPatch, nSig}, null if there is
   nothing to test, or undefined if abandoned. The shuffles are seeded from the
   state, so the same settings always give the same dots. */
async function clusterTest(X,win,ok,alive,seedKey){
  const ds=DS, NC=ds.NC, ph=S.ph, det=S.dt==='on';
  const labA=ph==='ln'?'LN':'EN';
  /* the years in the test: El Nino and La Nina for El Nino - La Nina; the phase and the
     neutral years against a neutral baseline; otherwise every year */
  const J=[]; win.forEach((w,j)=>{
    if(ph==='enln'){ if(w.c==='EN'||w.c==='LN') J.push(j); }
    else if(S.base==='neu'){ if(w.c===labA||w.c==='N') J.push(j); }
    else J.push(j); });
  const n=J.length, aObs=[]; J.forEach((j,jj)=>{ if(win[j].c===labA) aObs.push(jj); });
  const kA=aObs.length;
  if(kA<2||n-kA<2) return null;
  /* residuals over the whole window (the trend line uses every year, as on the map),
     kept for the tested years only; totals over those years per box */
  const E=[]; for(let c=0;c<NC;c++) if(ok(c)) E.push(c);
  const R=new Float64Array(E.length*n).fill(NaN), tS=new Float64Array(E.length), tQ=new Float64Array(E.length),
        tN=new Int32Array(E.length), wt=new Float64Array(E.length), loc=new Int32Array(NC).fill(-1);
  const m=win.length;
  E.forEach((c,e)=>{
    loc[c]=e; wt[e]=ds.w[c];
    let k=0,sx=0,sy=0; for(let j=0;j<m;j++){ const v=X[win[j].y*NC+c]; if(v===v){ k++; sx+=win[j].Y; sy+=v; } }
    if(k<3) return;
    const mx=sx/k, my=sy/k; let b=0;
    if(det){ let sxx=0,sxy=0; for(let j=0;j<m;j++){ const v=X[win[j].y*NC+c]; if(v===v){ const dx=win[j].Y-mx; sxx+=dx*dx; sxy+=dx*(v-my); } }
      b=sxx>0?sxy/sxx:0; }
    for(let jj=0;jj<n;jj++){ const j=J[jj], v=X[win[j].y*NC+c];
      if(v===v){ const r=v-(my+b*(win[j].Y-mx)); R[e*n+jj]=r; tS[e]+=r; tQ[e]+=r*r; tN[e]++; } }
  });
  const NE=E.length, t=new Float64Array(NE), sg=new Int8Array(NE), lab=new Int32Array(NE), stack=new Int32Array(NE);
  const NB=nb8(ds);
  /* t and the threshold sign for one labeling (A = list of tested-year indices) */
  const tmap=A=>{
    for(let e=0;e<NE;e++){
      let sA=0,qA=0,nA=0; const o=e*n;
      for(let i=0;i<A.length;i++){ const r=R[o+A[i]]; if(r===r){ sA+=r; qA+=r*r; nA++; } }
      const nB=tN[e]-nA; sg[e]=0; t[e]=0;
      if(nA<2||nB<2) continue;
      const sB=tS[e]-sA, qB=tQ[e]-qA, mA=sA/nA, mB=sB/nB;
      let vA=(qA-sA*mA)/(nA-1), vB=(qB-sB*mB)/(nB-1);
      const sc=1e-9*((qA+qB)/(nA+nB)+1e-30);       // round-off, not spread
      if(vA<sc) vA=0; if(vB<sc) vB=0;
      const a=vA/nA, c=vB/nB, se2=a+c; if(!(se2>0)) continue;
      const tt=(mA-mB)/Math.sqrt(se2), df=se2*se2/((a*a)/(nA-1)+(c*c)/(nB-1));
      t[e]=tt; if(Math.abs(tt)>=tcrit(df)) sg[e]=tt>0?1:-1;
    }
  };
  /* label patches; returns array of masses (index = patch id - 1) */
  const patches=()=>{
    lab.fill(0); const mass=[];
    for(let e0=0;e0<NE;e0++){
      if(!sg[e0]||lab[e0]) continue;
      const id=mass.length+1, s=sg[e0]; let sp=0, ms=0;
      stack[sp++]=e0; lab[e0]=id;
      while(sp){ const e=stack[--sp]; ms+=Math.abs(t[e])*wt[e];
        const c=E[e]; for(let q=0;q<8;q++){ const nc=NB[c*8+q]; if(nc<0) break; const f=loc[nc];
          if(f>=0&&!lab[f]&&sg[f]===s){ lab[f]=id; stack[sp++]=f; } } }
      mass.push(ms);
    }
    return mass;
  };
  tmap(aObs); const obs=patches(), obsLab=Int32Array.from(lab);
  if(!obs.length) return {sig:new Uint8Array(NC),nPatch:0,nSig:0};
  const rnd=mulberry(hashStr(seedKey)), idx=Int32Array.from({length:n},(_,i)=>i), A=new Int32Array(kA);
  const NP=nperm(), maxes=new Float64Array(NP);
  let t0=performance.now();
  for(let p=0;p<NP;p++){
    for(let i=0;i<kA;i++){ const r=i+Math.floor(rnd()*(n-i)); const x=idx[i]; idx[i]=idx[r]; idx[r]=x; A[i]=idx[i]; }
    tmap(A); const ms=patches(); let mx=0; for(const v of ms) if(v>mx) mx=v; maxes[p]=mx;
    if(performance.now()-t0>40){ await new Promise(r=>setTimeout(r,0)); if(!alive()) return undefined; t0=performance.now(); }
  }
  const sigP=obs.map(ms=>{ let k=0; for(let p=0;p<NP;p++) if(maxes[p]>=ms) k++; return (k+1)/(NP+1); });
  const sig=new Uint8Array(NC);
  for(let e=0;e<NE;e++){ const id=obsLab[e]; if(id&&sigP[id-1]<0.05) sig[E[e]]=1; }
  return {sig,nPatch:obs.length,nSig:sigP.filter(p=>p<0.05).length};
}
/* The regression page's patch test: as clusterTest, but each box's statistic is the t of
   the slope on the side shown (regFit), and a shuffle permutes the years' RONI values
   across the years. Each box's values are reduced once to their departures from the
   line on [1, t]; for every shuffle the hinge terms are rebuilt from the shuffled RONI
   with [1, t] projected out, so every shuffle is the same joint fit as the map's. */
async function regClusterTest(X,win,ok,alive,seedKey){
  const ds=DS, NC=ds.NC, det=S.dt==='on', side=sideOf(S.ro), n=win.length, df0=n-3-(det?1:0);
  if(!side||n<5) return null;
  const x0=Float64Array.from(win,w=>w.x);
  if(Math.min(x0.filter(v=>v>0).length,x0.filter(v=>v<0).length)<3) return null;
  const T0=Float64Array.from(win,w=>w.Y), tbar=T0.reduce((s,v)=>s+v,0)/n, TC=T0.map(v=>v-tbar);
  let TT=0; for(let j=0;j<n;j++) TT+=TC[j]*TC[j];
  const E=[]; for(let c=0;c<NC;c++) if(ok(c)) E.push(c);
  const NE=E.length, R=new Float64Array(NE*n).fill(NaN), full=new Uint8Array(NE), Qe=new Float64Array(NE),
        wt=new Float64Array(NE), loc=new Int32Array(NC).fill(-1);
  E.forEach((c,e)=>{
    loc[c]=e; wt[e]=ds.w[c];
    let k=0,sx=0,sy=0; for(let j=0;j<n;j++){ const v=X[win[j].y*NC+c]; if(v===v){ k++; sx+=win[j].Y; sy+=v; } }
    if(k<5) return;
    const mx=sx/k, my=sy/k; let b=0;
    if(det){ let sxx=0,sxy=0; for(let j=0;j<n;j++){ const v=X[win[j].y*NC+c]; if(v===v){ const dx=win[j].Y-mx; sxx+=dx*dx; sxy+=dx*(v-my); } }
      b=sxx>0?sxy/sxx:0; }
    let q=0; for(let j=0;j<n;j++){ const v=X[win[j].y*NC+c];
      if(v===v){ const r=v-(my+b*(win[j].Y-mx)); R[e*n+j]=r; q+=r*r; } }
    full[e]=k===n?1:0; Qe[e]=q;
  });
  const t=new Float64Array(NE), sg=new Int8Array(NE), lab=new Int32Array(NE), stack=new Int32Array(NE), NB=nb8(ds);
  const xp=new Float64Array(n), xn=new Float64Array(n), rr=new Float64Array(n), xx=new Float64Array(n), tt0=new Float64Array(n);
  /* t of the shown side's slope for every box, for RONI values x (one per year) */
  const tmap=x=>{
    let mp=0,mn=0; for(let j=0;j<n;j++){ const v=x[j]; mp+=v>0?v:0; mn+=v<0?v:0; } mp/=n; mn/=n;
    let Spp=0,Snn=0,Spn=0;
    for(let j=0;j<n;j++){ const v=x[j]; xp[j]=(v>0?v:0)-mp; xn[j]=(v<0?v:0)-mn; }
    if(det&&TT>0){ let sa=0,sb=0; for(let j=0;j<n;j++){ sa+=TC[j]*xp[j]; sb+=TC[j]*xn[j]; }
      const ka=sa/TT, kb=sb/TT; for(let j=0;j<n;j++){ xp[j]-=ka*TC[j]; xn[j]-=kb*TC[j]; } }
    for(let j=0;j<n;j++){ Spp+=xp[j]*xp[j]; Snn+=xn[j]*xn[j]; Spn+=xp[j]*xn[j]; }
    const D=Spp*Snn-Spn*Spn, tc=tcrit(df0), ok2=D>1e-12*(Spp*Snn+1e-30);
    for(let e=0;e<NE;e++){
      sg[e]=0; t[e]=0; const o=e*n;
      if(full[e]){
        if(!ok2) continue;
        let a=0,b=0; for(let j=0;j<n;j++){ const r=R[o+j]; a+=xp[j]*r; b+=xn[j]*r; }
        const bp=(Snn*a-Spn*b)/D, bn=(Spp*b-Spn*a)/D, Q=Qe[e];
        let ssr=Q-(bp*a+bn*b); if(ssr<1e-9*Q) ssr=0;
        if(!(ssr>0)) continue;
        const s2=ssr/df0, tt=side==='p'?bp/Math.sqrt(s2*Snn/D):bn/Math.sqrt(s2*Spp/D);
        t[e]=tt; if(Math.abs(tt)>=tc) sg[e]=tt>0?1:-1;
      } else {                                       // a box with missing years: fit its own subset
        let k=0, tb=0; for(let j=0;j<n;j++){ const r=R[o+j]; if(r===r){ rr[k]=r; xx[k]=x[j]; tt0[k]=T0[j]; tb+=T0[j]; k++; } }
        if(k<5) continue;
        tb/=k; for(let q=0;q<k;q++) tt0[q]-=tb;
        const f=regFit(xx.subarray(0,k),rr.subarray(0,k),k,k-3-(det?1:0),det?tt0.subarray(0,k):null), b1=side==='p'?f.bp:f.bn, p1=side==='p'?f.pp:f.pn;
        if(!isFinite(b1)||!(p1<1)) continue;
        const tt=Math.sign(b1)*tcritP(p1,f.df); t[e]=tt; if(p1<CL_P) sg[e]=tt>0?1:-1;
      }
    }
  };
  const patches=()=>{
    lab.fill(0); const mass=[];
    for(let e0=0;e0<NE;e0++){
      if(!sg[e0]||lab[e0]) continue;
      const id=mass.length+1, s=sg[e0]; let sp=0, ms=0;
      stack[sp++]=e0; lab[e0]=id;
      while(sp){ const e=stack[--sp]; ms+=Math.abs(t[e])*wt[e];
        const c=E[e]; for(let q=0;q<8;q++){ const nc=NB[c*8+q]; if(nc<0) break; const f=loc[nc];
          if(f>=0&&!lab[f]&&sg[f]===s){ lab[f]=id; stack[sp++]=f; } } }
      mass.push(ms);
    }
    return mass;
  };
  tmap(x0); const obs=patches(), obsLab=Int32Array.from(lab);
  if(!obs.length) return {sig:new Uint8Array(NC),nPatch:0,nSig:0};
  const rnd=mulberry(hashStr(seedKey)), xs=Float64Array.from(x0);
  const NP=nperm(), maxes=new Float64Array(NP);
  let t0=performance.now();
  for(let p=0;p<NP;p++){
    for(let i=n-1;i>0;i--){ const r=Math.floor(rnd()*(i+1)); const v=xs[i]; xs[i]=xs[r]; xs[r]=v; }
    tmap(xs); const ms=patches(); let mx=0; for(const v of ms) if(v>mx) mx=v; maxes[p]=mx;
    if(performance.now()-t0>40){ await new Promise(r=>setTimeout(r,0)); if(!alive()) return undefined; t0=performance.now(); }
  }
  const sigP=obs.map(ms=>{ let k=0; for(let p=0;p<NP;p++) if(maxes[p]>=ms) k++; return (k+1)/(NP+1); });
  const sig=new Uint8Array(NC);
  for(let e=0;e<NE;e++){ const id=obsLab[e]; if(id&&sigP[id-1]<0.05) sig[E[e]]=1; }
  return {sig,nPatch:obs.length,nSig:sigP.filter(p=>p<0.05).length};
}
/* |t| with two-sided p at df (for boxes fitted on their own subset of years) */
function tcritP(p,df){ let lo=0, hi=80; for(let i=0;i<50;i++){ const m=(lo+hi)/2; if(tp(m,df)>p) lo=m; else hi=m; } return (lo+hi)/2; }
/* the series for the panel: one box, or the dataset's aggregate */
async function boxSeries(key){
  const X=await DS.XK(key), win=windowYears(), NC=DS.NC, c=selCell();
  const xs=[],ys=[],cs=[],Ys=[],rx=[];
  for(const w of win){
    let v;
    if(c>=0) v=X[w.y*NC+c];
    else {
      let s=0,ww=0,k=0;
      for(let j=0;j<NC;j++){ const u=X[w.y*NC+j]; if(!isFinite(u)) continue;
        if(DS.agg==='wmean'){ s+=DS.w[j]*u; ww+=DS.w[j]; } else { s+=u; ww+=1; } k++; }
      v = !k?NaN : DS.agg==='sum'? s : s/ww;
    }
    if(!isFinite(v)) continue;
    xs.push(w.Y); ys.push(v); cs.push(w.c); Ys.push(w.Y); rx.push(w.x);
  }
  const st=REG ? regStats(xs,ys,rx,S.dt==='on') : seriesStats(xs,ys,cs,S.dt==='on',S.ph);
  return {xs,ys,cs,rx,st};
}
function selCell(){
  if(!S.pt||!DS) return -1;
  return cellAt(S.pt[0],S.pt[1]);
}
function cellAt(lat,lon){
  const g=DS.grid;
  const r=Math.floor((lat-g.lat0)/g.g); if(r<0||r>=g.nlat) return -1;
  const lonN=(((lon-g.lon0)%360)+360)%360, k=Math.floor(lonN/g.g+1e-9);
  if(k<0||k>=g.nlon) return -1;
  return DS.cidx[r*g.nlon+k];
}

/* ------------------------------------------------------- color + units */
/* Units are applied at the last step; the statistics stay in source units. */
/* U.S. units (the default, S.un 'F'): °F, and rain and snow (water) in inches per month of
   30.44 days; metric ('C'): °C and mm per month (same month length), so both systems show a
   monthly total, as the location page does. The choice is shared with the other ENSO pages. */
const MM_MO=30.44, IN_MO=30.44/25.4;
function usOn(){ return S.un==='F'; }
function cvC(v){ return isTemp()?(usOn()?v*1.8+32:v) : isPrecip()?v*(usOn()?IN_MO:MM_MO) : v; }   // a value
function cvD(v){ return isTemp()?(usOn()?v*1.8:v) : isPrecip()?v*(usOn()?IN_MO:MM_MO) : v; }      // a difference
function unitsSave(){ try{ localStorage.setItem('ensoUnits2',S.un); }catch(e){} }
/* key renamed 2026-11-13 (was ensoUnits): choices saved before the automatic default existed, many of them
   test clicks, no longer override it */
function unitsSaved(){ try{ return localStorage.getItem('ensoUnits2'); }catch(e){ return null; } }
function unitAbs(){
  const f=F();
  if(f.src==='era5') return isTemp()?(usOn()?'°F':'°C'):(usOn()?'in/month':'mm/month');
  if(f.src==='tc') return f.kind==='n'?'storm-days':f.kind==='a'?'10⁴ kt²':'storms';
  return (f.countword||'day')+'s';
}
function qtyWord(){
  const f=F();
  if(f.src==='era5') return isTemp()?'temperature':isSnow()?'snowfall':'precipitation';
  if(f.src==='tc') return f.kind==='n'?'TC storm-days':f.kind==='a'?'ACE':'TC formations';
  return f.label.toLowerCase()+' '+(f.countword||'day')+'s';
}
function pctOn(){ return S.pc==='pct' && !isTemp(); }
/* below this a water flux is "none to speak of": no % of climatology, no dots */
function minFlux(){ return isSnow()?0.05:0.1; }
/* what one value of a count field covers: a month, a season, or the ENSO year */
function perWord(){ return S.av==='mon'?'mo':S.av==='yr'?'yr':'season'; }
function phaseName(ph){ if(REG&&!ph) return roName(S.ro); return {en:'El Niño',ln:'La Niña',enln:'El Niño − La Niña'}[ph||S.ph]; }
/* the regression page's slider value in words */
function roTxt(v){ return (v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(FCST?2:1)+'°C'; }
function roWord(v){ const a=Math.abs(v); return a<0.75?'weak':a<1.25?'moderate':a<1.75?'strong':'very strong'; }
function roName(v){ if(!v) return 'Neutral (RONI 0)';
  if(Math.abs(v)<0.5-1e-9) return `Near-neutral (RONI ${roTxt(v)})`; const w=roWord(v);
  return `${w[0].toUpperCase()+w.slice(1)} ${v>0?'El Niño':'La Niña'} (RONI ${roTxt(v)})`; }
function roPhrase(v){ if(Math.abs(v)<0.5-1e-9) return 'a near-neutral year'; return `a ${roWord(v)} ${v>0?'El Niño':'La Niña'}`; }
function roSpan(v){ return v ? `<span class="ph-${v>0?'en':'ln'}">${esc(roName(v))}</span>` : esc(roName(0)); }
/* the strongest Dec-Feb RONI on each side among the years in the fit */
function roExtremes(win){ let hi=null, lo=null;
  win.forEach(w=>{ if(w.x>0&&(!hi||w.x>hi.x)) hi=w; if(w.x<0&&(!lo||w.x<lo.x)) lo=w; }); return {hi,lo}; }

/* ERA5 scales are fixed, so that sliding through the months or switching phase
   never silently re-scales the colors. Count fields follow the data on screen,
   as on the parent pages: their seasonal cycle is so strong (hail in February
   against hail in May) that one scale for all twelve months leaves the quiet
   months a uniform pale wash. */
function domains(statsAll){
  const f=F(), two=S.ph==='enln';
  if(f.src==='era5'){
    /* fixed per field and per averaging length: a year-long mean anomaly is a good
       deal smaller than a single month's, so one scale for both would leave the
       default (whole-year) map a pale wash. */
    const ix=S.av==='mon'?0:S.av==='yr'?2:1;          // month / season / year
    if(isTemp()){
      /* °F bars use their own round ends (ticks at quarters: -30, 0, 30, 60, 90 °F), not
         converted °C ones (-22, 5, 32, 59, 86) */
      const cl=S.un==='F'?[-30,90]:[-30,30];
      const dC=[[3,5],[2,3],[1.5,2.5]][ix][two?1:0];
      const dd=S.un==='F'?{3:6,5:8,2:4,1.5:3,2.5:4}[dC]:dC;
      return {clim:{lo:cl[0],hi:cl[1],st:CMAP.temp},
              diff:pctOn()?null:{lo:-dd,hi:dd,st:CMAP.div}};
    }
    if(isSnow()){
      let dd=[[1,1.5],[0.8,1.2],[0.4,0.6]][ix][two?1:0];
      dd=usOn()?{1:1.2,1.5:2,0.8:1,1.2:1.5,0.4:0.5,0.6:0.8}[dd]           // in/month
              :[[30,40],[20,40],[10,20]][ix][two?1:0];                     // mm/month
      return {clim:{lo:0,hi:usOn()?4:120,st:CMAP.snow},
              diff:pctOn()?{lo:two?-100:-50,hi:two?100:50,st:CMAP.brbg}:{lo:-dd,hi:dd,st:CMAP.brbg}};
    }
    let dd=[[3,5],[2.5,4],[1.5,2.5]][ix][two?1:0];
    dd=usOn()?{3:4,5:6,2.5:3,4:5,1.5:2}[dd]                              // in/month
            :[[100,160],[80,120],[50,80]][ix][two?1:0];                  // mm/month
    return {clim:{lo:0,hi:usOn()?16:400,st:CMAP.wet},
            diff:pctOn()?{lo:two?-100:-50,hi:two?100:50,st:CMAP.brbg}:{lo:-dd,hi:dd,st:CMAP.brbg}};
  }
  const cv=[], dv=[];
  statsAll.forEach(s=>{ if(!s) return;
    for(let c=0;c<s.clim.length;c++){ if(isFinite(s.clim[c])&&s.clim[c]>0) cv.push(s.clim[c]);
      const d=s.disp[c]; if(isFinite(d)) dv.push(Math.abs(d)); } });
  cv.sort((a,b)=>a-b); dv.sort((a,b)=>a-b);
  /* percent change on a count field: at most ±200%, so the few boxes with a tiny
     climatology saturate rather than stretch the scale */
  const hc=niceUp(quantile(cv,0.98)), hd=Math.min(niceUp(quantile(dv.filter(x=>x>0),0.95)),pctOn()?200:Infinity);
  return {clim:{lo:0,hi:hc,st:CMAP.seq},diff:{lo:-hd,hi:hd,st:CMAP.div}};
}
/* Percent change (the default for everything but temperature). For precipitation
   the percentage is taken of at least 0.1 mm/day, so a desert box (where the
   difference is tiny too) reads as a modest percentage instead of a hole or a wild
   number. Snowfall is left blank below 0.05 mm/day and a count field below 5% of
   its typical (98th-percentile) value: there a percentage of a near-zero
   climatology is noise. Any remaining large percentage saturates the color scale
   (domains). Returns the denominator, or NaN for a box left blank. */
function pctDenom(cl,climRef){
  if(!isFinite(cl)) return NaN;
  if(isSnow()) return cl>=0.05-1e-9 ? cl : NaN;
  if(isPrecip()) return Math.max(cl,0.1);
  return (cl>0 && cl>=(climRef||0)*0.05) ? cl : NaN;     // the same floor below which a count box carries no dot
}
function dispDiff(st,climRef){
  const out=new Float32Array(st.diff.length).fill(NaN);
  for(let c=0;c<out.length;c++){
    let d=st.diff[c]; if(!isFinite(d)) continue;
    /* the regression is a straight line, so read near the strongest years it can fall below zero: a count or a
       water amount cannot drop by more than all of it, so cap the change at minus the climatology (-100%), as
       the location page does (QA 2026-11-13). Composites cannot go below zero anyway. */
    if(REG&&!isTemp()&&isFinite(st.clim[c])&&st.clim[c]>=0) d=Math.max(d,-st.clim[c]);
    if(pctOn()){ const q=pctDenom(st.clim[c],climRef); if(!isFinite(q)) continue; out[c]=100*d/q; }
    else out[c]=cvD(d);
  }
  return out;
}
function rgbaFor(vals,dom){
  const g=DS.grid, out=new Uint8ClampedArray(g.nlat*g.nlon*4);
  for(let c=0;c<DS.NC;c++){
    const v=vals[c]; if(!isFinite(v)) continue;
    const rgb=rampRGB(dom.st,(v-dom.lo)/(dom.hi-dom.lo)), o=DS.cells[c]*4;
    out[o]=rgb[0]; out[o+1]=rgb[1]; out[o+2]=rgb[2]; out[o+3]=255;
  }
  return out;
}
/* dots only on boxes the map colors (a box blank in percent mode keeps none) */
function sigMask(res,disp){
  const g=DS.grid, out=new Uint8Array(g.nlat*g.nlon);
  for(let c=0;c<DS.NC;c++) if(res.sig[c]&&(!disp||isFinite(disp[c]))) out[DS.cells[c]]=1;
  return out;
}

/* ------------------------------------------------------- the linked maps */
let mapA=null, mapB=null, layA=null, layB=null, syncing=false, refA=[], refB=[], selA=[], selB=[];
const REND={A:null,B:null};
const FieldLayer=(typeof L==='undefined')?null:L.GridLayer.extend({
  /* GridLayer's own default minZoom is 0, and on a phone the whole world fits only at
     zoom -0.75: below 0 the layer silently drew nothing and both maps came up empty. */
  options:{minZoom:-2},
  createTile(coords){
    const cv=document.createElement('canvas'); cv.width=256; cv.height=256;
    paintTile(cv,coords,this.options.which);
    return cv;
  }
});
/* Paint one 256 px tile straight from the grid: every pixel looks up the box
   it falls in. EPSG:4326 is linear in both axes, so a box is a plain
   rectangle at every zoom and nothing is resampled. */
/* Repaint the tiles already on the map in place. GridLayer.redraw() is not used:
   at a fractional zoom (fitBounds with zoomSnap 0.25, the ±0.5 zoom buttons) it rebuilds
   tiles at an unrounded tile zoom with the longitude wrap of the previous integer zoom,
   so tiles were painted with another tile's longitudes (the Pacific repeated over the
   Americas). paintTile wraps longitude itself, so the tile's own coords are enough. */
function repaintTiles(lay,which){
  if(!lay||!lay._tiles) return;
  for(const k in lay._tiles){ const t=lay._tiles[k]; if(t&&t.el) paintTile(t.el,t.coords,which); }
}
let HATCHN=0;
const HATCHC={dark:[[61,74,90],[28,38,51]],light:[[170,179,189],[225,230,235]]};
let HATCH=HATCHC.light;
function paintTile(cv,coords,which){
  HATCH=HATCHC[S.theme==='dark'?'dark':'light'];
  const R=REND[which]; if(!R) return;
  const crs=L.CRS.EPSG4326, z=coords.z;
  const nw=crs.pointToLatLng(L.point(coords.x*256,coords.y*256),z),
        se=crs.pointToLatLng(L.point(coords.x*256+256,coords.y*256+256),z);
  const g=R.grid, dLon=(se.lng-nw.lng)/256, dLat=(nw.lat-se.lat)/256;
  const ctx=cv.getContext('2d'), img=ctx.createImageData(256,256), px=img.data;
  const colI=new Int32Array(256), rowI=new Int32Array(256);
  for(let i=0;i<256;i++){
    const lon=nw.lng+dLon*(i+0.5), lonN=(((lon-g.lon0)%360)+360)%360, k=Math.floor(lonN/g.g);
    colI[i]= k<g.nlon ? k : -1;
    const lat=nw.lat-dLat*(i+0.5), r=Math.floor((lat-g.lat0)/g.g);
    rowI[i]= (r>=0&&r<g.nlat) ? r : -1;
  }
  for(let j=0;j<256;j++){
    const r=rowI[j]; if(r<0) continue;
    for(let i=0;i<256;i++){
      const k=colI[i]; if(k<0) continue;
      const o=(r*g.nlon+k)*4; if(!R.rgba[o+3]) continue;
      const q=(j*256+i)*4;
      if(R.rgba[o+3]===254){ const hc=((coords.x*256+i+coords.y*256+j)%5<2)?HATCH[0]:HATCH[1];   // too rare for %
        px[q]=hc[0]; px[q+1]=hc[1]; px[q+2]=hc[2]; px[q+3]=255; continue; }
      px[q]=R.rgba[o]; px[q+1]=R.rgba[o+1]; px[q+2]=R.rgba[o+2]; px[q+3]=R.rgba[o+3];
    }
  }
  ctx.putImageData(img,0,0);
  /* significance dots, once a box is big enough on screen to carry one */
  const cellPx=g.g/dLon;
  if(R.sig){
    /* zoomed far out (phones), one dot per block of 2x2 or 3x3 boxes, set if any box
       in the block is significant, so dots never silently vanish */
    const B=cellPx>=3.2?1:Math.min(4,Math.ceil(3.2/cellPx));
    ctx.fillStyle=T().dot;
    const rad=Math.max(0.8,Math.min(2.4,cellPx*B*0.12));
    const r0=Math.max(0,Math.floor((se.lat-g.lat0)/g.g)), r1=Math.min(g.nlat-1,Math.floor((nw.lat-g.lat0)/g.g));
    const k0=Math.floor((nw.lng-g.lon0)/g.g)-1, k1=Math.ceil((se.lng-g.lon0)/g.g)+1;
    const rb0=Math.floor(r0/B)*B, kb0=Math.floor(k0/B)*B;
    for(let rb=rb0;rb<=r1;rb+=B){
      const y=(nw.lat-(g.lat0+(rb+B/2)*g.g))/dLat;
      for(let kb=kb0;kb<=k1;kb+=B){
        let on=false;
        for(let r=rb;r<rb+B&&!on;r++){ if(r<0||r>=g.nlat) continue;
          for(let kk=kb;kk<kb+B;kk++){
            const lonC=g.lon0+(kk+0.5)*g.g, lonN=(((lonC-g.lon0)%360)+360)%360, k=Math.floor(lonN/g.g);
            if(k<g.nlon && R.sig[r*g.nlon+k]){ on=true; break; } } }
        if(!on) continue;
        const x=(g.lon0+(kb+B/2)*g.g-nw.lng)/dLon;
        ctx.beginPath(); ctx.arc(x,y,rad,0,6.2832); ctx.fill();
      }
    }
  }
}
function makeMap(id,zoomCtl){
  const m=L.map(id,{crs:L.CRS.EPSG4326,zoomSnap:0.25,zoomDelta:0.5,minZoom:-1,maxZoom:7,
    zoomControl:false,worldCopyJump:false,maxBounds:[[-90,-220],[90,580]],maxBoundsViscosity:0.9,
    attributionControl:zoomCtl});
  /* a title bubble in the top-left corner, so the variable is never lost; added
     before the zoom buttons so they stack underneath it */
  const tb=L.control({position:'topleft'});
  tb.onAdd=()=>{ const d=L.DomUtil.create('div','mapbubble'); d.id=id+'Bubble'; return d; };
  tb.addTo(m);
  if(zoomCtl) L.control.zoom({position:'topleft'}).addTo(m);
  if(zoomCtl) m.attributionControl.setPrefix(false).addAttribution(
    'ERA5: ECMWF/C3S · IBTrACS, Storm Events: NOAA NCEI · RONI: NOAA CPC · coast: Natural Earth');
  return m;
}
function linkMaps(a,b){
  const relay=(src,dst)=>()=>{ if(syncing) return; syncing=true;
    dst.setView(src.getCenter(),src.getZoom(),{animate:false}); syncing=false; };
  a.on('move zoom',relay(a,b)); b.on('move zoom',relay(b,a));
}
/* Coastlines and borders sit on top of the field. Three copies, so the
   Pacific-centered default and any amount of panning keep their outlines. */
let WORLD=null, ADMIN1=null, A1LINES=null, A1FEAT=null;
/* First-level divisions worldwide (U.S. states, Canadian provinces, Indian states, ...)
   from Natural Earth 1:10m admin-1, simplified to 6% of its vertices (geo/admin1-10m.json.gz,
   ~360 KB). Drawn as thin lines over the field, like the state outlines on the U.S.
   pages, so a place inside a country can be found — and used to name the place under
   the cursor in the hover readout. Fetched after the first map is up. */
function setAdmin1(topo){
  ADMIN1=topo;
  const o=Object.values(topo.objects)[0];
  /* borders between divisions of the same country; international borders and
     coastlines are already drawn from the 110m country file */
  A1LINES=topojson.mesh(topo,o,(a,b)=>a!==b&&a.properties.adm0_a3===b.properties.adm0_a3);
  A1FEAT=topojson.feature(topo,o).features.map(f=>{
    const polys=f.geometry?(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates):[];
    let x0=180,x1=-180,y0=90,y1=-90;
    polys.forEach(p=>p[0].forEach(([x,y])=>{ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }));
    return {name:f.properties.name, adm:f.properties.admin, polys, bb:[x0,y0,x1,y1]};
  });
}
/* The lower 48 as one outline, merged from the admin-1 states (Alaska and Hawaii
   are not on the U.S. grid) */
let L48=null;
function usL48(){
  if(L48||!ADMIN1) return L48;
  const o=Object.values(ADMIN1.objects)[0];
  L48=topojson.merge(ADMIN1,o.geometries.filter(g=>g.properties&&g.properties.adm0_a3==='USA'&&
    !['Alaska','Hawaii'].includes(g.properties.name)));
  return L48;
}
function inRing(x,y,r){
  let c=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];
    if(((yi>y)!==(yj>y)) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) c=!c;
  }
  return c;
}
const ADM_SHORT={'United States of America':'United States','Russian Federation':'Russia',
  'Democratic Republic of the Congo':'DR Congo','United Kingdom':'UK'};
/* "Indiana, United States" for a point, or '' over the ocean or before the file loads */
function admin1At(lat,lon){
  if(!A1FEAT) return '';
  const x=((lon+180)%360+360)%360-180;
  for(const f of A1FEAT){
    if(x<f.bb[0]||x>f.bb[2]||lat<f.bb[1]||lat>f.bb[3]) continue;
    for(const p of f.polys){
      if(!inRing(x,lat,p[0])) continue;
      let hole=false; for(let h=1;h<p.length;h++) if(inRing(x,lat,p[h])) hole=true;
      if(!hole) return (f.name?f.name+', ':'')+(ADM_SHORT[f.adm]||f.adm);
    }
  }
  return '';
}
/* Natural Earth's Russia and Fiji cross the antimeridian, so a few of their
   arcs jump from +180 to -180 between consecutive points. Drawn on a flat map
   that jump is a line straight across the world (at 17°S and 67°N); split the
   lines there instead. */
function splitJumps(lines){
  const out=[];
  lines.forEach(ln=>{
    let cur=[ln[0]];
    for(let i=1;i<ln.length;i++){
      if(Math.abs(ln[i][0]-ln[i-1][0])>180){ if(cur.length>1) out.push(cur); cur=[]; }
      cur.push(ln[i]);
    }
    if(cur.length>1) out.push(cur);
  });
  return out;
}
function shiftLines(gj,dx){
  const lines=gj.type==='LineString'?[gj.coordinates]:gj.coordinates;
  return {type:'Feature',properties:{},geometry:{type:'MultiLineString',
    coordinates:splitJumps(lines).map(l=>l.map(c=>[c[0]+dx,c[1]]))}};
}
function addRefLayers(){
  [[mapA,refA]].forEach(([m,ref])=>{
    ref.forEach(l=>m.removeLayer(l)); ref.length=0;
    const t=T();
    const coast=topojson.mesh(WORLD,WORLD.objects.land);
    const border=topojson.mesh(WORLD,WORLD.objects.countries,(a,b)=>a!==b);
    /* one canvas renderer per map for the ~4,600 admin-1 outlines: as SVG paths in
       three copies they made panning sluggish */
    if(!m._a1r) m._a1r=L.canvas({padding:0.5});
    [-360,0,360].forEach(dx=>{
      if(A1LINES){ const l=L.geoJSON(shiftLines(A1LINES,dx),{interactive:false,renderer:m._a1r,
        style:{color:t.admin1,weight:.55,fill:false,opacity:a1Opacity(m)}}).addTo(m); l._a1=true; ref.push(l); }
      ref.push(L.geoJSON(shiftLines(border,dx),{interactive:false,style:{color:t.border,weight:.8,fill:false}}).addTo(m));
      ref.push(L.geoJSON(shiftLines(coast,dx),{interactive:false,style:{color:t.coast,weight:.9,fill:false}}).addTo(m));
    });
  });
}
/* the division lines recede at the whole-globe view, where Africa and Europe would
   otherwise be a tangle, and come up to full strength once zoomed in */
function a1Opacity(m){ return m.getZoom()<1.75 ? 0.5 : 1; }
function a1Zoom(){
  refA.forEach(l=>{ if(l._a1) l.setStyle({opacity:a1Opacity(mapA)}); });
}
function fullView(){
  const f=F();
  syncing=true;
  /* not animated: a second fit during a zoom animation is undone when the first
     animation ends (Leaflet re-applies its target), which could leave a global
     field on the U.S. view after quick field switches */
  if(f.src==='scs') mapA.fitBounds([[24,-126],[50,-66]],{paddingTopLeft:[8,cbNarrow()?8:52],paddingBottomRight:[8,8],animate:false});   // room for the title bubble
  else if(f.src==='tc') mapA.fitBounds([[-50,25],[55,385]],{padding:[4,4],animate:false});
  else mapA.fitBounds([[-75,20],[82,380]],{padding:[0,0],animate:false});
  syncing=false;
}
/* ------------------------------------------- climatology contour lines */
/* Optional (Advanced settings): contours of the climatology drawn over whichever
   map is showing, so an El Nino or La Nina change can be read against the normal
   (e.g. a +30% precipitation change in a 1 mm/day desert vs a 10 mm/day monsoon).
   Marching squares on the box centres, with linear interpolation along the edges
   and the saddle cases resolved by the cell mean; longitude wraps on a global grid.
   A few labels per level, at most one per ~30 x 40 degree block (6 x 8 on the U.S. grid). */
let CONT=null;
function contourLevels(v0){
  const v=[]; for(const x of v0) if(isFinite(x)) v.push(x);
  if(v.length<4) return [];
  v.sort((a,b)=>a-b);
  const lo=quantile(v,0.02), hi=quantile(v,0.98);
  if(isPrecip()){
    const L=usOn()?(isSnow()?[0.1,0.25,0.5,1,2,4]:[0.5,1,2,4,8,16])          // in/month
                  :(isSnow()?[2,5,10,25,50,100]:[10,25,50,100,200,400]);     // mm/month
    return L.filter(x=>x>=lo&&x<=hi);
  }
  const ax=niceAxis(lo,hi,isTemp()?12:5), out=[];
  for(let u=ax.lo;u<=ax.hi+1e-9;u+=ax.step){ const r=+u.toFixed(6); if(r>=lo&&r<=hi&&(isTemp()||r>0)) out.push(r); }
  return out;
}
function contourSegs(vals,lev){
  const g=DS.grid, NL=g.nlat, NK=g.nlon, A=new Float64Array(NL*NK).fill(NaN);
  for(let c=0;c<DS.NC;c++) A[DS.cells[c]]=vals[c];
  const segs=[], kmax=g.global?NK:NK-1;
  for(let r=0;r<NL-1;r++){
    const y0=g.lat0+(r+0.5)*g.g, y1=y0+g.g;
    for(let k=0;k<kmax;k++){
      const k2=(k+1)%NK;
      const a=A[r*NK+k], b=A[r*NK+k2], c=A[(r+1)*NK+k2], d=A[(r+1)*NK+k];
      if(!(a===a&&b===b&&c===c&&d===d)) continue;
      const idx=(a>lev?1:0)|(b>lev?2:0)|(c>lev?4:0)|(d>lev?8:0);
      if(idx===0||idx===15) continue;
      const x0=g.lon0+(k+0.5)*g.g, x1=x0+g.g, t=(p,q)=>(lev-p)/(q-p);
      const B=[y0,x0+t(a,b)*g.g], R=[y0+t(b,c)*g.g,x1], T=[y1,x0+t(d,c)*g.g], W=[y0+t(a,d)*g.g,x0];
      switch(idx){
        case 1: case 14: segs.push([W,B]); break;
        case 2: case 13: segs.push([B,R]); break;
        case 3: case 12: segs.push([W,R]); break;
        case 4: case 11: segs.push([R,T]); break;
        case 6: case 9:  segs.push([B,T]); break;
        case 7: case 8:  segs.push([W,T]); break;
        case 5: case 10: { const hiMid=(a+b+c+d)/4>lev;
          if((idx===5)===hiMid){ segs.push([W,T]); segs.push([B,R]); } else { segs.push([W,B]); segs.push([R,T]); } }
      }
    }
  }
  return segs;
}
function drawContours(vals){
  if(CONT){ mapA.removeLayer(CONT); CONT=null; }
  if(!S.ct||!vals) return;
  const levs=contourLevels(vals); if(!levs.length) return;
  const g=DS.grid, shifts=g.global?[-360,0,360]:[0], grp=L.layerGroup();
  const rend=mapA._ctr||(mapA._ctr=L.canvas({padding:0.5}));
  /* labels: in each block, the segment nearest the block's centre, and only where the
     contour has some length there (no labels on specks) */
  const bl=g.global?[45,60]:[8,12], placed=[], near=g.global?[7,14]:[1.2,2.4];   // no two labels on top of each other
  for(const lev of levs){
    const segs=contourSegs(vals,lev); if(!segs.length) continue;
    const lab=String(+lev.toFixed(4)).replace('-','−'), best=new Map();
    for(const dx of shifts){
      grp.addLayer(L.polyline(dx?segs.map(s=>s.map(p=>[p[0],p[1]+dx])):segs,
        {renderer:rend,interactive:false,color:'#0d1117',weight:1.1,opacity:.75}));
    }
    for(const s of segs){
      const la=(s[0][0]+s[1][0])/2, lo=(s[0][1]+s[1][1])/2, bi=Math.floor(la/bl[0]), bj=Math.floor(lo/bl[1]), key=bi+':'+bj;
      const dc=Math.hypot(la-(bi+0.5)*bl[0],lo-(bj+0.5)*bl[1]), cur=best.get(key);
      if(!cur) best.set(key,{la,lo,dc,n:1});
      else { cur.n++; if(dc<cur.dc){ cur.la=la; cur.lo=lo; cur.dc=dc; } }
    }
    for(const b of best.values()){ if(b.n<4) continue;
      if(placed.some(q=>Math.abs(q[0]-b.la)<near[0]&&Math.abs(q[1]-b.lo)<near[1])) continue;
      placed.push([b.la,b.lo]);
      for(const dx of shifts) grp.addLayer(L.marker([b.la,b.lo+dx],{interactive:false,keyboard:false,
        icon:L.divIcon({className:'clab',html:lab,iconSize:null})})); }
  }
  CONT=grp.addTo(mapA);
}
function drawSelection(){
  requestAnimationFrame(pinTip);
  const t=T();
  selA.forEach(l=>mapA.removeLayer(l)); selA.length=0;
  const c=selCell();
  if(c<0){
    /* No box chosen on the U.S. grid: the series is the mean over all U.S. boxes,
       so the whole lower 48 is outlined, as on the U.S. trend pages. The global
       fields' aggregate is the whole map, which needs no outline. */
    const l48=usL48();
    if(DS&&!DS.grid.global&&l48)
      selA.push(L.geoJSON(l48,{interactive:false,
        style:{color:t.sel,weight:2.6,opacity:1,fill:false}}).addTo(mapA));
    return;
  }
  const g=DS.grid, la=DS.lat[c]-g.g/2, lo=DS.lon[c]-g.g/2;
  const shifts = g.global?[-360,0,360]:[0];
  shifts.forEach(dx=>selA.push(L.rectangle([[la,lo+dx],[la+g.g,lo+g.g+dx]],
    {interactive:false,color:t.sel,weight:2.6,fill:false}).addTo(mapA)));
}
/* phones: the colorbar goes under the map as a horizontal strip, so it covers no data */
function cbNarrow(){ return typeof window!=='undefined'&&window.innerWidth<=640; }
function drawColorbar(el,dom,title,isDiff){
  const h=cbNarrow();
  const host=h?document.getElementById('cbHost'):document.getElementById('mapMain');
  if(host&&el.parentElement!==host) host.appendChild(el);
  el.classList.toggle('h',h);
  const grad='linear-gradient(to '+(h?'right':'top')+','+dom.st.join(',')+')';
  const ticks=[];
  let d=0; for(;d<4;d++){ let ok=true; for(let i=0;i<=4;i++){ const v=(dom.lo+(dom.hi-dom.lo)*i/4)*Math.pow(10,d);
    if(Math.abs(v-Math.round(v))>1e-6) ok=false; } if(ok) break; }
  for(let i=0;i<=4;i++){ const v=dom.lo+(dom.hi-dom.lo)*i/4;
    let s=isDiff?sgn(v,d):fmt(v,d); if(isDiff&&Math.abs(v)<1e-9) s='0';
    if(i===4) s='≥ '+s; if(i===0 && (isDiff||dom.lo!==0)) s='≤ '+s;
    ticks.push(s); }
  /* each label at its own quarter of the strip (top = highest on the vertical bar) */
  const wEm=Math.max(...ticks.map(t=>t.length))*0.6+0.4;
  const spans=ticks.map((t,i)=>h?`<span style="left:${i*25}%">${t}</span>`:`<span style="top:${100-i*25}%">${t}</span>`).join('');
  const hatch=isDiff&&S.mode!=='clim'&&HATCHN>0;
  el.innerHTML=`<div class="cap">${esc(title)}</div><div class="row">`+
    `<div class="strip" style="background:${grad}"></div>`+
    `<div class="ticks" style="${h?'':'width:'+wEm.toFixed(1)+'em'}">${spans}</div></div>`+
    (isDiff&&S.sig&&SIGNOW!==null?`<div class="zchip"><i></i><span>${sigChipText()}</span></div>`:'')+
    (hatch?`<div class="zchip" title="These boxes see too little of this on average for a % change to mean much; switch Show as to Absolute to see them"><i class="hatch"></i><span>too rare for %</span></div>`:'');
}
/* --------------------------------------------------------- hover readout */
function placeName(c){
  if(c<0) return aggLabel();
  const g=DS.grid, h=g.g/2, la=DS.lat[c], lo=((DS.lon[c]+540)%360)-180, d=g.g<2?1:0;
  const rng=(a,b,P,N)=> a>=-1e-9 ? `${a.toFixed(d)}–${b.toFixed(d)}°${P}`
                      : b<=1e-9 ? `${(-b).toFixed(d)}–${(-a).toFixed(d)}°${N}`
                      : `${(-a).toFixed(d)}°${N}–${b.toFixed(d)}°${P}`;
  return rng(la-h,la+h,'N','S')+', '+rng(lo-h,lo+h,'E','W');
}
function aggLabel(){
  const f=F();
  if(f.src==='era5') return 'global mean (area-weighted)';
  if(f.src==='tc') return 'global total, all boxes';
  return `mean over all ${DS.NC} U.S. boxes`;
}
function tipHtml(c,lat,lon){
  const s=CUR; if(!s) return '';
  const raw=CURRAW||s, d=decs();
  /* the forecast page: just the value plotted (Dan 2026-11-13) */
  if(FCST){
    if(S.mode==='clim'){ const cl=s.clim[c]; return isFinite(cl)?`<b>${fmt(cvC(cl),d.c)}</b> ${esc(unitAbs())}${isCount()?'/'+perWord():''}`:'—'; }
    const df=s.disp[c];
    return isFinite(df)?`<b>${sgn(df,d.d)}</b>${pctOn()?'%':' '+esc(unitAbs())}`:(pctOn()?'too rare here for a %':'—');
  }
  const where=(lat!=null)?admin1At(lat,lon):'';
  let h=`<b>${esc(placeName(c))}</b>${where?`<br><span style="opacity:.8">${esc(where)}</span>`:''}<br>`;
  const cl=s.clim[c], df=s.disp[c];
  h+=`${esc(tkShort())} climatology: <b>${fmt(cvC(cl),d.c)}</b> ${esc(unitAbs())}${isCount()?'/'+perWord():''}`;
  if(smoothOn()&&isFinite(raw.clim[c])&&Math.abs(raw.clim[c]-cl)>1e-3) h+=` (this box ${fmt(cvC(raw.clim[c]),d.c)})`;
  h+='<br>';
  if(isFinite(df)){
    const pn=phaseName()+(!REG&&S.base==='neu'&&S.ph!=='enln'?' − neutral':'');
    h+=`${esc(pn)}: <b>${sgn(df,d.d)}</b> ${pctOn()?'%':esc(unitAbs())}`;
    if(smoothOn()&&isFinite(raw.disp[c])&&Math.abs(raw.disp[c]-df)>1e-3) h+=` (this box ${sgn(raw.disp[c],d.d)})`;
    const p=s.p[c]; if(isFinite(p)) h+=` · p ${p<0.001?'< 0.001':'= '+fmt(p,3)}`;
    if(SIGNOW&&SIGNOW!=='pending'&&SIGNOW.sig[c]) h+=' · in a significant patch';
  } else h+=`${esc(phaseName())}: —`+(pctOn()&&isFinite(s.diff[c])?' (climatology too small for %; try Absolute)':'');
  return h;
}
function decs(){
  const f=F();
  if(f.src==='era5') return isPrecip()&&!usOn() ? {c:0,d:pctOn()?0:1} : {c:1,d:pctOn()?0:2};   // mm/month needs fewer decimals
  const hi=CURDOM?CURDOM.clim.hi:1;
  return {c:hi<1?3:hi<10?2:1,d:pctOn()?0:(hi<1?3:2)};
}
function wireHover(m,tipId){
  const tip=document.getElementById(tipId);
  /* the readout for the box under the pointer: on hover with a mouse, and on a tap (phones fire no hover) */
  const show=e=>{
    /* a clicked box keeps its readout pinned beside it (pinTip); the pointer's readout waits until it is let go */
    if(selCell()>=0){ tip.style.display='none'; return; }
    /* while a new state loads, CUR still holds the old numbers: no readout until it is drawn */
    if(BUSY||!DS||!CUR){ tip.style.display='none'; return; }
    const c=cellAt(e.latlng.lat,e.latlng.lng);
    if(c<0||!isFinite(CUR.clim[c])){ tip.style.display='none'; return; }
    tip.innerHTML=tipHtml(c,e.latlng.lat,e.latlng.lng);
    const W=m.getContainer().clientWidth, H=m.getContainer().clientHeight, p=e.containerPoint;
    tip.style.maxWidth=Math.max(160,W-12)+'px';                   // never wider than the map (phones)
    tip.style.display='block';
    const tw=tip.offsetWidth, th=tip.offsetHeight;
    /* beside the pointer where it fits, else on the other side; always kept inside the map (QA 2026-11-13) */
    let x=p.x+14+tw>W? p.x-14-tw : p.x+14; x=Math.max(6,Math.min(W-tw-6,x));
    let y=Math.max(4,p.y-10); if(y+th>H-4) y=Math.max(4,p.y-14-th);
    tip.style.left=x+'px'; tip.style.top=y+'px';
  };
  m.on('mousemove',show);
  m.on('mouseout',()=>{ tip.style.display='none'; });
  m.on('click',e=>{
    show(e);
    const c=cellAt(e.latlng.lat,e.latlng.lng);
    if(c<0){ S.pt=null; }
    else if(selCell()===c) S.pt=null;
    else S.pt=[DS.lat[c],((DS.lon[c]+540)%360)-180];
    drawSelection(); drawPanels(); writeHash();
    if(S.pt){ tip.style.display='none'; boxHint(); } else show(e);
  });
  m.on('move zoom',pinTip);
}
/* the readout of the clicked box, kept up beside it (Dan, 2026-11-13): it follows the box when the map is
   dragged or zoomed and the numbers when the month or field changes; a second click on the box, or ×, lets it go */
function pinTip(){
  let pin=document.getElementById('tipPin');
  const host=document.getElementById('mapMain'); if(!host||!mapA) return;
  if(!pin){ pin=document.createElement('div'); pin.id='tipPin'; pin.className='tip pin'; host.appendChild(pin);
    pin.addEventListener('click',e=>{ if(!e.target.closest('.pinx')) return; e.stopPropagation();
      S.pt=null; drawSelection(); drawPanels(); writeHash(); pinTip(); });
    ['mousedown','dblclick','wheel','touchstart'].forEach(ev=>pin.addEventListener(ev,e=>e.stopPropagation())); }
  const c=(DS&&CUR&&!BUSY)?selCell():-1;
  if(c<0||!isFinite(CUR.clim[c])){ pin.style.display='none'; return; }
  const W=host.clientWidth, H=host.clientHeight, g=DS.grid;
  /* the copy of the box in view (the world maps repeat every 360°) */
  const pts=(g.global?[-360,0,360]:[0]).map(dx=>mapA.latLngToContainerPoint([DS.lat[c],DS.lon[c]+dx]));
  const p=pts.find(q=>q.x>=0&&q.x<=W&&q.y>=0&&q.y<=H);
  if(!p){ pin.style.display='none'; return; }
  const lon=((DS.lon[c]+540)%360)-180;
  pin.innerHTML=`<button class="pinx" type="button" aria-label="Close this readout">×</button>`+tipHtml(c,DS.lat[c],lon);
  pin.style.maxWidth=Math.max(160,W-12)+'px'; pin.style.display='block';
  const tw=pin.offsetWidth, th=pin.offsetHeight, half=mapA.latLngToContainerPoint([DS.lat[c],DS.lon[c]+g.g/2]).x-mapA.latLngToContainerPoint([DS.lat[c],DS.lon[c]]).x;
  const off=Math.abs(half)+8;
  let x=p.x+off+tw>W? p.x-off-tw : p.x+off; x=Math.max(6,Math.min(W-tw-6,x));
  let y=Math.max(4,p.y-th/2); if(y+th>H-4) y=Math.max(4,H-4-th);
  pin.style.left=x+'px'; pin.style.top=y+'px';
}

/* zoom in around S.pt, about continent-wide (from the world view); the U.S. maps are already that size */
function zoomToPt(){
  if(!S.pt) return;
  fullView();
  if(F().src!=='scs'){ const lo=S.pt[1]<20?S.pt[1]+360:S.pt[1];   // the world maps run 20°E-380°E
    syncing=true; mapA.setView([Math.max(-60,Math.min(70,S.pt[0])),lo],mapA.getZoom()+2,{animate:false}); syncing=false; }
  writeHash();
}
/* ---- the forecast page's place search (Dan 2026-11-17): type a place; the map zooms there and the place's box is
   selected with its readout up, as when coming from the home page. Open-Meteo geocoding, as on the home page. */
const PS={items:[],on:-1,seq:0,timer:null,cache:{}};
const PS_US={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',
  DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',
  KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',
  MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',
  NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',
  SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',
  WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',PR:'Puerto Rico'};
const PS_CC={usa:'US',us:'US','united states':'US',america:'US',uk:'GB','united kingdom':'GB',england:'GB',britain:'GB'};
const psNorm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const psLabel=p=>[p.admin1&&p.admin1!==p.name?p.admin1:null,p.country].filter(Boolean).join(', ');
async function psGeo(name){
  const k=psNorm(name);
  if(!PS.cache[k]) PS.cache[k]=fetch('https://geocoding-api.open-meteo.com/v1/search?count=20&language=en&format=json&name='+encodeURIComponent(name))
    .then(r=>r.json()).catch(e=>{ delete PS.cache[k]; throw e; });
  const j=await PS.cache[k], out=[], seen=new Map();
  (j.results||[]).filter(p=>{ const c=p.feature_code||'PPL'; return /^(PPL|ADM[12]$|PCL)/.test(c)&&!/^(PPLX|PPLH|PPLQ|PPLW|PCLH)$/.test(c); })
    .forEach(p=>{ const id=psNorm(p.name)+'|'+psLabel(p), i=seen.get(id);
      if(i==null){ seen.set(id,out.length); out.push(p); } else if((p.population||0)>(out[i].population||0)) out[i]=p; });
  return out.filter(p=>psNorm(p.name).startsWith(k)).concat(out.filter(p=>!psNorm(p.name).startsWith(k)));
}
function psMatch(p,rest){
  const x=psNorm(rest); if(!x) return true;
  const st=PS_US[rest.trim().toUpperCase()], cc=PS_CC[x], f=[p.admin1,p.admin2,p.country].map(psNorm);
  return (st&&p.country_code==='US'&&psNorm(p.admin1)===psNorm(st))||(cc&&p.country_code===cc)||psNorm(p.country_code)===x||
         f.some(v=>v&&(v===x||v.startsWith(x)||(x.length>3&&v.includes(x))));
}
async function psFind(q){
  const parts=q.split(',').map(x=>x.trim()).filter(Boolean); if(!parts.length) return [];
  let res=await psGeo(parts[0]);
  if(parts.length>1){ const f=res.filter(p=>parts.slice(1).every(x=>psMatch(p,x))); if(f.length) res=f; }
  if(!res.length){ const w=parts[0].split(/\s+/);           // "Paris France", "Fort Wayne Indiana"
    for(let i=w.length-1;!res.length&&i>0;i--){ const all=await psGeo(w.slice(0,i).join(' ')); res=all.filter(p=>psMatch(p,w.slice(i).join(' '))); } }
  if(!res.length){ const n=parts[0];                          // a typo: drop the last letters
    for(let k=n.length-1;!res.length&&k>=Math.max(4,n.length-5);k--) res=(await psGeo(n.slice(0,k))).filter(p=>psNorm(p.name).startsWith(psNorm(n.slice(0,k)))); }
  return res;
}
function psClose(){ const ul=document.getElementById('fsSugg'); if(!ul) return; ul.hidden=true; ul.innerHTML=''; PS.items=[]; PS.on=-1;
  document.getElementById('fsQ').setAttribute('aria-expanded','false'); }
function psShow(items){
  const ul=document.getElementById('fsSugg'); PS.items=items; PS.on=-1;
  if(!items.length){ psClose(); return; }
  ul.innerHTML=items.map((p,i)=>`<li role="option" id="fs${i}" data-i="${i}" aria-selected="false">${esc(p.name)}<small>${esc(psLabel(p))}</small></li>`).join('');
  ul.hidden=false; document.getElementById('fsQ').setAttribute('aria-expanded','true');
}
function psMove(d){
  if(!PS.items.length) return; PS.on=(PS.on+d+PS.items.length)%PS.items.length;
  document.querySelectorAll('#fsSugg li[data-i]').forEach(li=>{ const on=+li.dataset.i===PS.on; li.classList.toggle('on',on); li.setAttribute('aria-selected',on); });
}
function psPick(p){
  psClose(); PS.seq++;
  const q=document.getElementById('fsQ'); q.value=[p.name,psLabel(p)].filter(Boolean).join(', ');
  document.getElementById('fsMsg').textContent='';
  S.pt=[+p.latitude,+p.longitude]; zoomToPt(); drawSelection(); drawPanels();
  if(selCell()<0) document.getElementById('fsMsg').textContent='This map has no data there (the U.S. severe-weather maps cover the lower 48 only).';
  document.getElementById('fsClear').hidden=false;
}
function wirePlaceSearch(){
  const q=document.getElementById('fsQ'); if(!q) return;
  const cl=document.getElementById('fsClear'), msg=document.getElementById('fsMsg');
  q.addEventListener('input',()=>{ clearTimeout(PS.timer); cl.hidden=!q.value&&!S.pt; msg.textContent='';
    const v=q.value.trim(); if(v.length<3){ psClose(); return; }
    PS.timer=setTimeout(async()=>{ const seq=++PS.seq; try{ const r=await psFind(v); if(seq===PS.seq&&q.value.trim()===v) psShow(r.slice(0,6)); }catch(e){} },220); });
  q.addEventListener('keydown',e=>{ if(e.key==='ArrowDown'){ e.preventDefault(); psMove(1); } else if(e.key==='ArrowUp'){ e.preventDefault(); psMove(-1); }
    else if(e.key==='Escape') psClose(); });
  q.addEventListener('blur',()=>setTimeout(psClose,150));
  document.getElementById('fsSugg').addEventListener('mousedown',e=>{ const li=e.target.closest('li[data-i]'); if(!li) return; e.preventDefault(); psPick(PS.items[+li.dataset.i]); });
  document.getElementById('fsForm').onsubmit=async e=>{ e.preventDefault(); clearTimeout(PS.timer);
    if(PS.on>=0&&PS.items[PS.on]){ psPick(PS.items[PS.on]); return; }
    const v=q.value.trim(); if(!v) return; msg.textContent='Searching…'; const seq=++PS.seq;
    try{ const r=await psFind(v); if(seq!==PS.seq) return;
      if(!r.length){ msg.textContent='No place found. Try a nearby city, or add the state or country after a comma.'; return; }
      psPick(r[0]); }catch(err){ msg.textContent='The place search is not responding. Try again.'; } };
  cl.onclick=()=>{ q.value=''; cl.hidden=true; msg.textContent=''; psClose(); S.pt=null; fullView(); drawSelection(); drawPanels(); writeHash(); q.focus(); };
  if(S.pt) cl.hidden=false;
}

/* ------------------------------------------------------------- refresh */
let CUR=null, CURRAW=null, CURDOM=null, TOKEN=0, STATS=null, BUSY=false;
/* which view the maps were last fitted to (U.S. or global). Decided by the refresh
   that actually draws, so switching fields quickly cannot leave a U.S. field
   on the world view. */
let VIEWSCOPE=null;
function statKey(){
  return [S.f,S.thr,S.ph,S.str,yearsSel().join('-'),S.dt,S.pc,S.un,S.sm,S.base,REG?S.ro:''].join('|');
}
async function computeKey(key,smooth){
  const X0=await DS.XK(key);
  const X=smooth?smoothX(DS,X0):X0;
  const st=mapStats(X,windowYears()); st.X=X;      // kept for the significance test
  return st;
}
/* significance results by state (see clusterTest); CURSK is the state on screen */
const SIGCACHE=new Map(), SIGRUN=new Map(); let SIGNOW=null, CURSK=null, DOMD=null;
function sigChipText(){ return SIGNOW==='pending' ? 'testing patches…' : 'significant patch'; }
function runSig(st,sk){
  if(SIGRUN.has(sk)) return;
  const dry=isPrecip()?minFlux():-Infinity, win=windowYears();
  const ok=c=>isFinite(st.p[c])&&isFinite(st.diff[c])&&!(st.clim[c]<dry);
  const job=(REG?regClusterTest:clusterTest)(st.X,win,ok,()=>CURSK===sk,sk).then(res=>{
    if(res===undefined) return;                          // abandoned: the state moved on
    if(!res) res={sig:new Uint8Array(DS.NC),nPatch:0,nSig:0};
    SIGCACHE.set(sk,res); if(SIGCACHE.size>40) SIGCACHE.delete(SIGCACHE.keys().next().value);
    if(CURSK!==sk) return;
    SIGNOW=res; REND.D.sig=sigMask(res,CUR&&CUR.disp); if(S.mode!=='clim') repaintTiles(layA,'A');
    document.querySelectorAll('#cbMain .zchip span').forEach(e=>e.textContent=sigChipText());
    if(S.mode!=='clim') writeTitles(DOMD);
  }).catch(err=>console.error(err)).finally(()=>SIGRUN.delete(sk));
  SIGRUN.set(sk,job);
}
/* the last state that drew successfully, so a failed download can fall back to it
   (and the controls never sit on a state the map is not showing) */
let LASTGOOD=null, ERRNOTE=null;
function failRefresh(text){
  loading(false); BUSY=false;
  const msg=document.getElementById('msg'), want=JSON.stringify(S);
  if(LASTGOOD && want!==LASTGOOD){
    ERRNOTE={text,want}; Object.assign(S,JSON.parse(LASTGOOD)); refresh();   // redraw what was on screen, then say what failed
  } else {
    msg.style.display='block'; msg.textContent=text+' ';
    const a=document.createElement('a'); a.href='#'; a.textContent='Try again';
    a.onclick=e=>{ e.preventDefault(); msg.style.display='none'; refresh(); }; msg.appendChild(a);
  }
}
function showErrNote(){
  const msg=document.getElementById('msg');
  if(!ERRNOTE){ msg.style.display='none'; return; }
  const {text,want}=ERRNOTE; ERRNOTE=null;
  msg.style.display='block'; msg.textContent=text+' The map still shows the previous selection. ';
  const a=document.createElement('a'); a.href='#'; a.textContent='Try again';
  a.onclick=e=>{ e.preventDefault(); msg.style.display='none'; Object.assign(S,JSON.parse(want)); refresh(); }; msg.appendChild(a);
}
async function refresh(){
  const tok=++TOKEN;
  if(FCST){                                                        // the forecast page: the month picks the strength
    FCO=fcPick();
    if(!FCO){ const m=document.getElementById('msg'); m.style.display='block';
      m.textContent='The El Niño / La Niña forecast on this page is out of date or missing: see NOAA CPC\'s ENSO outlook for the latest.'; return; }
    S.mode='diff';                                                   // no Climatology view on this page (Dan 2026-11-14)
    if(FCO.season) S.av=FCO.season; else { S.av='mon'; S.mi=MSEQ.indexOf(FCO.m); }
    S.ro=FCO.x; }
  if(REG){ S.ph=S.ro<0?'ln':'en'; S.str=0.5; S.base='all'; }      // the slider stands in for phase and strength
  BUSY=true; document.querySelectorAll('.tip').forEach(e=>e.style.display='none');
  const msg=document.getElementById('msg');
  let ds;
  try{ ds=await loadDS(); }
  catch(err){ console.error(err); if(tok===TOKEN) failRefresh('Could not load '+F().label.toLowerCase()+' ('+err.message+').'); return; }
  if(tok!==TOKEN) return;
  DS=ds;
  syncControls();
  let st, raw, tk, need=0;
  try{
    loading(true);
    tk=curKey();
    if(isCount()){
      const key=statKey()+'|'+tk;
      if(!STATS||STATS.key!==key){
        st=await computeKey(tk,smoothOn());
        if(tok!==TOKEN) return;
        const cv=[]; for(const v of st.clim) if(v>0) cv.push(v);
        cv.sort((a,b)=>a-b);
        const climRef=quantile(cv,0.98);
        activeMask(st,climRef); st.disp=dispDiff(st,climRef);
        if(smoothOn()){ raw=await computeKey(tk,false); activeMask(raw,climRef); raw.disp=dispDiff(raw,climRef); }
        else raw=st;
        STATS={key,st,raw,climRef};
      }
      st=STATS.st; raw=STATS.raw;
      CURDOM=domains([st]);
    } else {
      st=await computeKey(tk,false);
      if(isSnow()) snowMask(st);
      st.disp=dispDiff(st,0); raw=st;
      STATS={climRef:0};
      CURDOM=domains([st]);
    }
    /* one El Nino (or La Nina) year is not a composite: say so and draw nothing,
       rather than a full map of a single year's anomaly titled "minus climatology" */
    const w=windowYears(), nE=w.filter(x=>x.c==='EN').length, nL=w.filter(x=>x.c==='LN').length, nN=w.filter(x=>x.c==='N').length;
    need=S.ph==='en'?nE:S.ph==='ln'?nL:Math.min(nE,nL);
    if(S.base==='neu'&&S.ph!=='enln') need=Math.min(need,nN);
    /* regression: the years on the side shown (RONI > 0 or < 0); at RONI 0 the map is zero by construction */
    if(REG) need = Math.min(w.filter(x=>x.x>0).length, w.filter(x=>x.x<0).length);   // both lines need 3+ years
    if(need<(REG?3:2)){ st={...st,disp:new Float32Array(st.disp.length).fill(NaN),p:new Float32Array(st.p.length).fill(NaN)}; }
    loading(false);
  } catch(err){
    console.error(err); if(tok===TOKEN) failRefresh('Could not load these data ('+err.message+').'); return;
  }
  if(tok!==TOKEN) return;
  showErrNote();
  CUR=st; CURRAW=raw; BUSY=false;
  const climDisp=Float32Array.from(st.clim,v=>isFinite(v)?cvC(v):NaN);
  let domD=CURDOM.diff;
  if(!domD){   // ERA5 temperature as % is not offered; guard anyway
    domD={lo:-50,hi:50,st:CMAP.div};
  }
  /* one map: it shows the climatology or the composite difference */
  REND.C={grid:DS.grid,rgba:rgbaFor(climDisp,CURDOM.clim),sig:null};
  /* dots come from the patch test, which takes up to a second or two on the ERA5
     grid: draw the map at once, and add the dots when the test is done */
  /* the test depends only on the data being tested: not on % vs absolute or °C/°F (or
     smoothing for ERA5), so those must not change the shuffles or the dots */
  const sk=[S.f,S.thr,S.ph,REG?'reg'+sideOf(S.ro):S.str,yearsSel().join('-'),S.dt,smoothOn()?'sm':'raw',S.ph==='enln'?'all':S.base,tk].join('|');   // the baseline does not enter El Niño − La Niña
  CURSK=sk;
  const testable = REG ? (need>=3&&S.ro!==0) : need>=2;     // regression: RONI 0 has no slope to test
  SIGNOW = (S.sig && testable && S.mode!=='clim') ? (SIGCACHE.get(sk)||'pending') : null;
  REND.D={grid:DS.grid,rgba:rgbaFor(st.disp,domD),sig:(SIGNOW&&SIGNOW!=='pending')?sigMask(SIGNOW,st.disp):null};
  /* boxes with a climatology and a change, but too little of either for a % change: hatched
     (alpha 254 marks them for paintTile), so a blank is never read as "no change" */
  HATCHN=0;
  if(pctOn()&&need>=(REG?3:2)) for(let c=0;c<DS.NC;c++)
    if(isFinite(st.clim[c])&&isFinite(st.diff[c])&&!isFinite(st.disp[c])){ REND.D.rgba[DS.cells[c]*4+3]=254; HATCHN++; }
  REND.A=new Proxy({},{get:(o,k)=>(S.mode==='clim'?REND.C:REND.D)[k]});
  if(!layA){
    layA=new FieldLayer({which:'A',className:'fieldlayer',tileSize:256,updateWhenZooming:false,keepBuffer:4}).addTo(mapA);
  } else repaintTiles(layA,'A');
  drawContours(climDisp);
  if(VIEWSCOPE!==(DS.f.src==='scs')){ VIEWSCOPE=(DS.f.src==='scs'); fullView(); }
  drawSelection();
  DOMD=domD; writeTitles(domD);
  if(SIGNOW==='pending') runSig(st,sk);
  document.getElementById('guide').innerHTML=guideHtml();
  /* the forecast page: its maps are the science page's regression maps read at the forecast strength, so the
     methods live there (Dan, 2026-11-13) */
  document.getElementById('methodsBody').innerHTML=FCST
    ? `<p>Maps are calculated from the regressions fit to historical data on the <a href="ensoscience#view=reg">Science page (Regression tab)</a>. `+
      `For full details, scroll down on that page.</p>`
    : methodsHtml();
  await drawPanels();
  writeHash();
  if(tok===TOKEN) LASTGOOD=JSON.stringify(S);
  if(!isCount()) prefetch();
}
/* Count fields: a box that sees this hazard in only one or two years of the
   period is drawn blank rather than as a pale, confident number — below 2% of
   the field's typical (98th-percentile) monthly climatology. Below 5% it is
   drawn but not dotted: a t-test on a series that is zero in nearly every year
   reports "significant" for a difference of a fraction of a storm-day. */
function activeMask(s,climRef){
  for(let c=0;c<s.clim.length;c++){
    const cl=s.clim[c];
    if(!(cl>=0.02*climRef)){ s.clim[c]=NaN; s.diff[c]=NaN; s.p[c]=NaN; }
    else if(cl<0.05*climRef) s.p[c]=NaN;
  }
}
/* In single-month mode, fetch the next and previous months quietly so stepping
   does not stall. Only those two: prefetching all twelve (~12 MB) starved a
   slow connection, so a field change could sit for ten seconds behind it. */
function prefetch(){
  if(S.av!=='mon') return;
  const ds=DS;
  [S.mi+1,S.mi-1].forEach(k=>{ const mi=(k+NM)%NM; ds.X(mi).catch(()=>{}); });
}
/* a small "Loading…" chip on both maps while data are fetched or computed, so a
   map still showing the previous field is never mistaken for the new one */
let LOADT=null;
function loading(on){
  clearTimeout(LOADT);
  const set=v=>document.querySelectorAll('.loadchip').forEach(e=>e.style.display=v);
  if(on) LOADT=setTimeout(()=>set('block'),120); else set('none');
  document.body.style.cursor=on?'progress':'';
}
/* ERA5 snowfall: boxes that essentially never see snow (< 0.01 mm/day water
   equivalent in this month or average) are left uncolored on both maps. */
function snowMask(s){
  /* 1e-6: float32 stores 0.01 as 0.0099999998 */
  for(let c=0;c<s.clim.length;c++) if(!(s.clim[c]>=0.01-1e-6)){ s.clim[c]=NaN; s.diff[c]=NaN; s.p[c]=NaN; }
}
function monthLabel(mi,long){
  const m=MSEQ[mi], nm=(long?MFULL:MONTHS)[m-1];
  return nm+(m<6?' (+1)':' (0)');
}
/* labels for whatever the maps average over */
function tkLong(){ if(FCST&&FCO) return FCO.season?FCO.long:`${MFULL[FCO.m-1]} ${FCO.y}`; return S.av==='mon' ? MFULL[MSEQ[S.mi]-1] : AV().long; }
function tkShort(){ return S.av==='mon' ? MFULL[MSEQ[S.mi]-1] : S.av==='yr' ? 'ENSO-year' : AV().label; }
/* years of the window that have data for this field and average (Storm Events lost June-July 1993) */
function yearsWithData(win){
  const X=CUR&&CUR.X; if(!X||!DS) return win.length;
  const NC=DS.NC; let n=0;
  for(const w of win){ const o=w.y*NC; for(let c=0;c<NC;c++) if(isFinite(X[o+c])){ n++; break; } }
  return n;
}
/* ---------------------------------------------- forecast page: download the data (Dan 2026-12-27)
   The numbers behind the map, from the published files in data/forecast/ (built by src/build_fcst_grids.js from
   this same code, so they match the map). CSV for spreadsheets, in the units on screen; or the JSON file itself. */
const DLBASE=ENSO_BASE+'data/forecast/', DLVARS=[['t2m','temperature'],['pr','precipitation'],['sf','snowfall']];
function dlSync(){
  const bar=document.getElementById('dlBar'); if(!bar||!FCO||!S.fm) return;
  const era=F().src==='era5', per=FCO.season?FCO.long:`${MFULL[FCO.m-1]} ${FCO.y}`;
  document.getElementById('dlLab').textContent=`Download the numbers for ${per} (${usOn()?'U.S.':'metric'} units):`;
  const one=document.getElementById('dlMap');
  one.hidden=!era; one.textContent=era?`${isTemp()?'Temperature':isSnow()?'Snowfall':'Precipitation'} (CSV)`:'';
  document.getElementById('dlNote').hidden=era;
  const js=document.getElementById('dlJson'); js.href=DLBASE+S.fm+'.json'; js.setAttribute('download','elninolanina_forecast_'+S.fm+'.json');
}
function dlCSV(which,btn){
  const key=S.fm, us=usOn(), s0=btn.textContent;
  btn.disabled=true; btn.textContent='Preparing…';
  fetch(DLBASE+key+'.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }).then(d=>{
    const vars=DLVARS.filter(v=>which==='all'||v[0]===which);
    const conv=(name,x,isDiff)=>x==null?'':name==='temperature'?(us?(isDiff?x*1.8:x*1.8+32).toFixed(2):x.toFixed(2))
                                                                :(us?(x/25.4).toFixed(3):x.toFixed(2));
    const unit=name=>name==='temperature'?(us?'F':'C'):(us?'in_per_month':'mm_per_month');
    const head=['lat','lon'];
    /* snowfall is liquid water, about a tenth of the snow depth: say so in its column names */
    const col=n=>n==='snowfall'?'snowfall_water_equiv':n;
    for(const [,n] of vars){ for(const q of ['normal','change','expected']) head.push(`${col(n)}_${q}_${unit(n)}`); if(n!=='temperature') head.push(`${col(n)}_change_pct`); }
    const rows=[head.join(',')];
    for(let i=0;i<d.lat.length;i++){
      const r=[d.lat[i],d.lon[i]];
      for(const [,n] of vars){ const f=d[n];
        r.push(conv(n,f.normal[i],false),conv(n,f.change[i],true),conv(n,f.expected[i],false));
        if(n!=='temperature') r.push(f.change_pct[i]==null?'':f.change_pct[i]); }
      rows.push(r.join(','));
    }
    const name=`elninolanina_forecast_${key}_${which==='all'?'all':vars[0][1]}_${us?'us':'metric'}.csv`;
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}));
    a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1000);
    btn.textContent=s0;
  }).catch(err=>{ console.error(err); btn.textContent='Download failed: try again'; setTimeout(()=>btn.textContent=s0,3000); })
    .finally(()=>{ btn.disabled=false; });
}
function writeTitles(domD){
  if(FCST) dlSync();
  const [a,b]=yearsSel(), f=F(), win=windowYears();
  const nE=win.filter(w=>w.c==='EN').length, nL=win.filter(w=>w.c==='LN').length;
  const grid=`${DS.grid.g}° box`;
  const unitP = isCount() ? `${unitAbs()} per ${perWord()==='mo'?'month':perWord()==='yr'?'ENSO year':'season'}` : unitAbs();
  const per = f.src==='era5' ? (isTemp()?'Mean 2 m temperature':isSnow()?'Mean snowfall rate (water equivalent)':'Mean precipitation rate')
            : `${qtyWord()[0].toUpperCase()+qtyWord().slice(1)} per ${grid}`;
  const when = S.av==='mon' ? `${MFULL[MSEQ[S.mi]-1]} of` : S.av==='yr' ? 'averaged over' : `${AV().label} of`;
  const range=`${a}–${String(a+1).slice(2)} to ${b}–${String(b+1).slice(2)}`;
  const nN=win.filter(w=>w.c==='N').length, neu=S.base==='neu'&&S.ph!=='enln';
  const phs=S.ph==='enln'?`<span class="ph-en">El Niño</span> minus <span class="ph-ln">La Niña</span>`
          :(S.ph==='en'?`<span class="ph-en">El Niño</span>`:`<span class="ph-ln">La Niña</span>`)+(neu?' minus neutral years':' minus climatology');
  const yrs=n=>n===1?'year':'years';
  const nTxt=(S.ph==='en'?`${nE} El Niño ${yrs(nE)}`:S.ph==='ln'?`${nL} La Niña ${yrs(nL)}`
            :`${nE} El Niño and ${nL} La Niña years`);
  const neuTxt=neu?` vs ${nN} neutral ${yrs(nN)}`:'';
  const ctTxt=S.ct?` · contours: climatology (${f.src==='era5'?unitAbs():unitAbs()+'/'+perWord()})`:'';
  const nData=yearsWithData(win);
  let need=S.ph==='en'?nE:S.ph==='ln'?nL:Math.min(nE,nL);
  let short=S.ph==='en'?'El Niño':S.ph==='ln'?'La Niña':(nE<=nL?'El Niño':'La Niña');
  if(neu&&nN<need){ need=nN; short='neutral'; }
  const title=document.getElementById('mapTitle'), sub=document.getElementById('mapSub'),
        warn=document.getElementById('mapWarn');
  if(S.mode==='clim'){
    /* the forecast page names the variable in the title (no inset box there; Dan 2026-11-13) */
    title.textContent=FCST ? `${tkLong()}: ${fcVar()} climatology` : `Climatology · ${tkLong()}`;
    sub.innerHTML=esc(`${per}, ${when} ${nData===win.length?'all '+win.length+' years':'the '+nData+' years with data'}, ${range} (${unitP})`+ctTxt)+srcTag()+smTag();
    warn.textContent='';
    const climCap = f.src==='era5' ? unitAbs() : unitAbs()+'/'+perWord();
    drawColorbar(document.getElementById('cbMain'),CURDOM.clim,climCap,false);
  } else if(REG){
    const side=sideOf(S.ro), nP=win.filter(w=>w.x>0).length, nM=win.filter(w=>w.x<0).length, ex=roExtremes(win);
    const fitOK=Math.min(nP,nM)>=3, testable=fitOK&&!!S.ro;
    title.innerHTML=FCST ? `${esc(tkLong())}: change in ${esc(fcVar())} `+
      `(<span class="ph-${S.ro>0?'en':'ln'}">${esc(Math.abs(S.ro)<0.5-1e-9?'near-neutral':roWord(S.ro)+' '+(S.ro>0?'El Niño':'La Niña'))}</span>, RONI ${roTxt(S.ro)})` : `${roSpan(S.ro)} minus climatology · ${esc(tkLong())}`;
    sub.innerHTML=esc(`${per} · fitted to the Dec–Feb RONI of all ${win.length} years, ${range}, one line each for El Niño and La Niña · `+
      (pctOn()?'% change from climatology':unitAbs())+` · `+
      (S.dt==='on'?'linear trend removed':'trend kept')+
      (S.sig&&testable?' · dots: significant patches':'')+ctTxt)+srcTag()+smTag();
    const far = side==='p' ? (ex.hi&&S.ro>ex.hi.x+1e-9 ? ex.hi : null) : side==='n' ? (ex.lo&&S.ro<ex.lo.x-1e-9 ? ex.lo : null) : null;
    const noDots = S.sig&&SIGNOW&&SIGNOW!=='pending'&&!(REND.D&&REND.D.sig&&REND.D.sig.some(v=>v));
    const big=win.filter(w=>w.x>=2-1e-9).map(w=>ensoLabel(w.Y));
    const lev = side==='p'&&big.length>=2 ? ` The El Niño line leans on the ${big.length===4?'four':big.length} strongest events (${big.join(', ')})`+
      (big.includes('1991–1992')?', and 1991–92 also carries the cooling from the Pinatubo eruption':'')+'.' : '';
    const weak = Math.abs(S.ro)<0.75 && S.ro ? ` At this weak strength the map is largely the stronger events' pattern scaled down, so it can overstate a weak ${side==='p'?'El Niño':'La Niña'}, especially for rain.` : '';
    const fcPre = FCST&&FCO ? `What the past ${win.length} years suggest for ${FCO.season?FCO.long:MFULL[FCO.m-1]} in ${roPhrase(S.ro)} `+
      `(${FCO.obs?'the observed':'CPC’s most likely'} Dec–Feb RONI, ${roTxt(S.ro)}), from the strength page’s fit. A guide from history, not NOAA’s forecast for that month.` : '';
    warn.textContent = FCST&&fitOK&&S.ro ? fcPre+lev+(far?` No year in ${a}–${b} reached ${roTxt(S.ro)} (strongest: ${ensoLabel(far.Y)}, ${sgn(far.x,2)}°C), so this map extends the line beyond the record.`:'')+
        ` Read coherent patterns (dotted = unlikely to be chance), not the value in any single box.`+(noDots?' Note: no patch on this map passes the significance test.':'')
      : !fitOK
      ? `Only ${Math.min(nP,nM)} year${Math.min(nP,nM)===1?'':'s'} in ${a}–${b} had a Dec–Feb RONI ${nP<nM?'above':'below'} 0: too few to fit both lines, so nothing is drawn. Widen the period.`
      : !S.ro
      ? `RONI 0, where the two lines meet, compared with the average year: a neutral year is not quite an average one, since El Niño and La Niña years pull the average their way. No dots here: the dots test the El Niño or La Niña slope.`
      : `Two straight lines fitted through all ${win.length} years, one for El Niño (${nP} years above RONI 0) and one for La Niña (${nM} below), read at ${roTxt(S.ro)} and compared with the average year.`+
        lev+weak+` Read coherent patterns (dotted = unlikely to be chance), not the value in any single box.`+
        (far?` No year in ${a}–${b} reached ${roTxt(S.ro)} (strongest: ${ensoLabel(far.Y)}, ${sgn(far.x,2)}°C), so this map extends the line beyond the record.`:'')+
        (noDots?' Note: no patch on this map passes the significance test.':'');
    drawColorbar(document.getElementById('cbMain'),domD,pctOn()?'% change':isCount()?unitAbs()+'/'+perWord():unitAbs(),true);
  } else {
    title.innerHTML=`${phs} · ${esc(tkLong())}`;
    const thrTxt=S.ph==='en'?`RONI ≥ +${S.str.toFixed(1)}°C`:S.ph==='ln'?`RONI ≤ −${S.str.toFixed(1)}°C`:`RONI ≥ +${S.str.toFixed(1)} / ≤ −${S.str.toFixed(1)}°C`;
    sub.innerHTML=esc(`${per} · ${nTxt} (${thrTxt} in Dec–Feb)${neuTxt}, ${range} · `+
      (pctOn()?'% change from climatology':unitAbs())+` · `+
      (S.dt==='on'?'linear trend removed':'trend kept')+
      (S.sig?' · dots: significant patches':'')+ctTxt)+srcTag()+smTag();
    /* name the empty case instead of drawing a blank map */
    warn.textContent = need<2
      ? `Only ${need} ${short} year${need===1?'':'s'} in ${a}–${b} at this strength: too few to composite, so nothing is drawn. Widen the period or lower the strength.`
      : `A composite of ${S.ph==='enln'?nE+' El Niño and '+nL+' La Niña':S.ph==='en'?nE+' El Niño':nL+' La Niña'} years${neu?` against ${nN} neutral years`:''}: read coherent patterns (dotted = unlikely to be chance), not the value in any single box.`+
        (S.sig&&SIGNOW&&SIGNOW!=='pending'&&!(REND.D&&REND.D.sig&&REND.D.sig.some(v=>v))?' Note: no patch on this map passes the significance test.':'');
    drawColorbar(document.getElementById('cbMain'),domD,pctOn()?'% change':isCount()?unitAbs()+'/'+perWord():unitAbs(),true);
  }
  writeBubbles();
  document.querySelectorAll('.emptychip').forEach(e=>{ e.style.display='none'; e.textContent=''; });
  const m=MSEQ[S.mi];
  document.querySelectorAll('#mTicks > span').forEach((s,i)=>s.classList.toggle('on',S.av==='mon'&&i===S.mi));
  document.querySelectorAll('#avSeg button').forEach(bt=>{ const on=bt.dataset.av===S.av;
    bt.classList.toggle('on',on); bt.setAttribute('aria-pressed',on); });
  document.getElementById('monthbar').classList.toggle('avg',S.av!=='mon');
  ['mRange','mPrev','mNext'].forEach(id=>document.getElementById(id).disabled=S.av!=='mon');
}
/* where the numbers come from, on both map headers */
function srcTag(){
  const f=F();
  const s = f.src==='era5' ? 'ERA5 reanalysis (ECMWF)'
          : f.src==='tc' ? 'IBTrACS best tracks (NOAA NCEI)'
          : 'NOAA NCEI Storm Events';
  return ` · <span class="srctag">Data: ${esc(s)}</span>`;
}
/* the map title bubbles: the variable in large type, then what the map shows */
function thrShort(){
  const f=F(); if(!f.thresholds) return '';
  const l=f.thresholds[Math.min(S.thr,f.thresholds.length-1)].label||'';
  const par=(l.match(/\(([^)]*)\)/)||[])[1]||'';
  if(/^Vmax/.test(l)) return par;                       // TS+, Cat 1+, Cat 3+
  if(/^Any/.test(l)) return /^EF/.test(par)?par:'';     // "Any tornado (EF0+)" -> EF0+; any hail/wind -> ''
  return l.replace(/\s*\(.*\)\s*$/,'');             // "≥ 1.00″ (severe)" -> "≥ 1.00″"
}
function varName(){
  const f=F();
  const base = f.k==='t2m'?'2 m temperature' : f.k==='pr'?'Precipitation' : f.k==='sf'?'Snowfall'
    : f.k==='tcd'?'Tropical cyclone track density' : f.k==='tcace'?'Tropical cyclone energy (ACE)'
    : f.k==='tcgen'?'Tropical cyclone formation'
    : f.k==='wind'?'Thunderstorm wind days' : f.label+' days';
  const t=thrShort(); return t?`${base} · ${t}`:base;
}
/* the variable as it reads in the forecast page's title: "change in snowfall" (Dan 2026-11-13) */
function fcVar(){ const s=menuItem()[2]; return s.charAt(0).toLowerCase()+s.slice(1); }
function writeBubbles(){
  const when = FCST&&FCO ? tkLong() : S.av==='mon' ? MFULL[MSEQ[S.mi]-1] : S.av==='yr' ? 'ENSO year (Jun–May)' : AV().label;
  const base = S.base==='neu' ? ' minus neutral years' : ' minus climatology';
  const ph = S.ph==='en'?'<span class="ph-en">El Niño</span>'+base
           : S.ph==='ln'?'<span class="ph-ln">La Niña</span>'+base
           : '<span class="ph-en">El Niño</span> minus <span class="ph-ln">La Niña</span>';
  const v=`<div class="bv">${esc(menuItem()[2])}</div>`, a=document.getElementById('mapMainBubble');
  if(REG){ if(a) a.innerHTML=v+(S.mode==='clim' ? `<div class="bs">Climatology · ${esc(when)}</div>`
      : `<div class="bs">${roSpan(S.ro)} minus climatology · ${esc(when)}${pctOn()?' · % change':''}</div>`); return; }
  if(a) a.innerHTML=v+(S.mode==='clim' ? `<div class="bs">Climatology · ${esc(when)}</div>`
                                        : `<div class="bs">${ph} · ${esc(when)}${pctOn()?' · % change':''}</div>`);
}
function smTag(){
  if(!isCount()) return '';
  return smoothOn() ? ` · <span class="smtag">${DS.grid.g}° Gaussian smoothed</span>`
                    : ` · <span class="smtag">Raw data</span>`;
}

/* ----------------------------------------------------- the lower panels */
const FF=`-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
function xesc(s){
  return String(s).replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);)/g,'&amp;')
    .replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function txt(x,y,s,o){
  o=o||{};
  return `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-family="${FF}" font-size="${o.size||12}"`+
    `${o.weight?` font-weight="${o.weight}"`:''} fill="${o.fill||T().ink}"`+
    `${o.anchor?` text-anchor="${o.anchor}"`:''}${o.rot?` transform="rotate(${o.rot} ${(+x).toFixed(1)} ${(+y).toFixed(1)})"`:''}`+
    `${o.op?` opacity="${o.op}"`:''}${o.halo?` stroke="${o.halo}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"`:''}>${xesc(s)}</text>`;
}
const PANEL_BREAK=780;
function panelLayout(){
  const narrow=(typeof window!=='undefined'&&window.innerWidth&&window.innerWidth<PANEL_BREAK);
  /* two separate SVGs (RONI in "Defining El Nino and La Nina", the year-by-year panel
     under "Other advanced"), drawn at the maps' 1100 px so text is not scaled down */
  return narrow ? {W:760,roni:[0,0,760,410],box:[0,0,760,374]}
                : {W:1100,roni:[0,0,1100,390],box:[0,0,1100,344]};
}
function ensoLabel(Y){ return `${Y}–${Y+1}`; }
function roniPanel(x,y,w,h){
  const t=T(), [a,b]=yearsSel(), cls=classify(S.str), win=windowYears();
  const inWin=new Map(win.map(w=>[w.Y,w.c]));
  const v=RONI.v, n=v.length, i0=0;
  const L=x+58,R=x+w-18,TOP=y+76,BOT=y+h-40;
  let vmin=-1,vmax=1; v.forEach(u=>{ if(u==null) return; vmin=Math.min(vmin,u); vmax=Math.max(vmax,u); });
  /* headroom above the strongest El Nino and below the strongest La Nina for the
     rotated year labels, so they stay clear of the legend and the year axis */
  const AX=niceAxis(Math.min(vmin-1.4,-3),Math.max(vmax+1.4,3),5);
  const X=i=>L+(R-L)*(i-i0+0.5)/(n-i0), Y=u=>BOT-(BOT-TOP)*(u-AX.lo)/(AX.hi-AX.lo);
  const nE=win.filter(w=>w.c==='EN').length, nL=win.filter(w=>w.c==='LN').length;
  let o=`<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${t.panel}" stroke="${t.line}"/>`;
  o+=txt(x+14,y+22,REG?'Relative Oceanic Niño Index (RONI) — every year in the fit, at its Dec–Feb value':'Relative Oceanic Niño Index (RONI) — the years in each composite',{size:14.5,weight:650});
  o+=txt(x+14,y+38, REG
     ? (w<1000 ? `NOAA CPC ${RONI.year0}–${RONI.last} · each ENSO year at its Dec–Feb value · map: ${roTxt(S.ro)}`
        : `NOAA CPC ${RONI.year0}–${RONI.last} · each ENSO year (June – May) enters the regression at its two-decimal Dec–Feb value · the map shows the fit at ${roTxt(S.ro)}`)
     : w<1000
     ? `NOAA CPC ${RONI.year0}–${RONI.last} · by Dec–Feb value, ±${S.str.toFixed(1)}°C, in events lasting about half a year or more`
     : w<1400
     ? `NOAA CPC, ${RONI.year0} – ${RONI.last} · an ENSO year is El Niño if its Dec–Feb value is ≥ +${S.str.toFixed(1)}°C (La Niña: ≤ −${S.str.toFixed(1)}°C) `+
       `and part of an event lasting at least 5 overlapping 3-month seasons (about half a year)`
     : `NOAA CPC, 3-month running seasons ${RONI.year0} – ${RONI.last} · each ENSO year (June – May) is classified by its Dec–Feb value · `+
       `El Niño ≥ +${S.str.toFixed(1)}°C, La Niña ≤ −${S.str.toFixed(1)}°C, inside an episode of ≥ 5 consecutive seasons beyond ±0.5°C (values rounded to 0.1, as CPC does)`,{size:11,fill:t.mute});
  /* legend */
  const lx=x+14, ly=y+56;
  if(REG){ const nP=win.filter(q=>q.x>0).length, nM=win.filter(q=>q.x<0).length;
    o+=`<circle cx="${lx+5}" cy="${ly-4}" r="5" fill="${t.en}" stroke="${t.panel}"/>`;
    o+=txt(lx+15,ly,`RONI above 0: El Niño slope (${nP})`,{size:11.5,weight:650,fill:t.en});
    o+=`<circle cx="${lx+245}" cy="${ly-4}" r="5" fill="${t.ln}" stroke="${t.panel}"/>`;
    o+=txt(lx+255,ly,`below 0: La Niña slope (${nM})`,{size:11.5,weight:650,fill:t.ln});
    o+=`<circle cx="${lx+452}" cy="${ly-4}" r="3" fill="none" stroke="${t.mute}"/>`;
    o+=txt(lx+461,ly,`outside ${a}–${b}`,{size:11.5,fill:t.mute});
  } else {
  o+=`<circle cx="${lx+5}" cy="${ly-4}" r="5" fill="${t.en}" stroke="${t.panel}"/>`;
  o+=txt(lx+15,ly,`El Niño years used (${nE})`,{size:11.5,weight:650,fill:t.en});
  o+=`<circle cx="${lx+180}" cy="${ly-4}" r="5" fill="${t.ln}" stroke="${t.panel}"/>`;
  o+=txt(lx+190,ly,`La Niña years used (${nL})`,{size:11.5,weight:650,fill:t.ln});
  o+=`<circle cx="${lx+357}" cy="${ly-4}" r="3" fill="none" stroke="${t.mute}"/>`;
  o+=txt(lx+366,ly,`neutral, or outside ${a}–${b} / below strength`,{size:11.5,fill:t.mute});
  }
  /* the composite window */
  const wa=roniIdx(a,5)-0.5, wb=roniIdx(b+1,4)+0.5;
  o+=`<rect x="${X(wa).toFixed(1)}" y="${TOP}" width="${(X(wb)-X(wa)).toFixed(1)}" height="${BOT-TOP}" fill="${t.fit}" opacity=".07"/>`;
  o+=txt(X(wa)+4,BOT-6,`period ${a}–${b}`,{size:10.5,fill:t.fit});
  /* axes */
  for(let u=AX.lo;u<=AX.hi+1e-9;u+=AX.step){
    const yy=Y(u);
    o+=`<line x1="${L}" y1="${yy.toFixed(1)}" x2="${R}" y2="${yy.toFixed(1)}" stroke="${Math.abs(u)<1e-9?t.axis:t.grid}" stroke-width="1"/>`;
    o+=txt(L-8,yy+4,(u>0?'+':'')+fmt(u,decFor(AX.step)),{size:11,fill:t.mute,anchor:'end'});
  }
  const y0=RONI.year0, yEnd=y0+Math.floor((n-1)/12);
  for(let yr=Math.ceil(y0/10)*10; yr<=yEnd; yr+=(w<1000?10:5)){
    const xx=X(roniIdx(yr,0));
    o+=`<line x1="${xx.toFixed(1)}" y1="${BOT}" x2="${xx.toFixed(1)}" y2="${BOT+5}" stroke="${t.axis}"/>`;
    o+=txt(xx,BOT+19,String(yr),{size:11,fill:t.mute,anchor:'middle'});
  }
  /* bars, one per season */
  const bw=Math.max(1,(R-L)/(n-i0)*0.92);
  let bars='';
  for(let i=i0;i<n;i++){
    const u=v[i]; if(u==null) continue;
    const col=u>=0.5?t.en:u<=-0.5?t.ln:t.neu;
    const yy=Math.min(Y(u),Y(0)), hh=Math.abs(Y(u)-Y(0));
    bars+=`<rect x="${(X(i)-bw/2).toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(2)}" height="${Math.max(.5,hh).toFixed(1)}" fill="${col}" opacity="${i>=wa&&i<=wb?.55:.22}"/>`;
  }
  o+=bars;
  /* the chosen strength (regression: the slider value) */
  if(REG){ if(S.ro){ const c=S.ro>0?t.en:t.ln, yy=Y(S.ro).toFixed(1);
    o+=`<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 4" opacity=".9"/>`;
    o+=txt(L+6,S.ro>0?+yy-4:+yy+12,`map: ${roTxt(S.ro)}`,{size:10,fill:c,weight:650}); } }
  else [[S.str,t.en],[-S.str,t.ln]].forEach(([u,c])=>{
    o+=`<line x1="${L}" y1="${Y(u).toFixed(1)}" x2="${R}" y2="${Y(u).toFixed(1)}" stroke="${c}" stroke-width="1" stroke-dasharray="5 4" opacity=".8"/>`;
  });
  if(!REG){
  o+=txt(R-4,Y(S.str)-4,`+${S.str.toFixed(1)}`,{size:10,fill:t.en,anchor:'end'});
  o+=txt(R-4,Y(-S.str)+12,`−${S.str.toFixed(1)}`,{size:10,fill:t.ln,anchor:'end'}); }
  /* one marker per ENSO year, at its classifying DJF */
  cls.forEach((c,Y0)=>{
    const i=roniIdx(Y0+1,0), u=v[i]; if(u==null) return;
    const used=inWin.get(Y0);
    const cx=X(i).toFixed(1), cy=Y(u).toFixed(1);
    if(REG){
      if(!used){ o+=`<circle cx="${cx}" cy="${cy}" r="2.6" fill="${t.panel}" stroke="${t.mute}" stroke-width="1"><title>${ensoLabel(Y0)}: DJF RONI ${sgn(u,2)} (outside the period)</title></circle>`; return; }
      const col=u>0?t.en:u<0?t.ln:t.neu;
      o+=`<circle cx="${cx}" cy="${cy}" r="${Math.abs(u)>=0.5?4.6:3.4}" fill="${col}" stroke="${t.panel}" stroke-width="1.2"><title>${ensoLabel(Y0)}: DJF RONI ${sgn(u,2)}</title></circle>`;
      if(Math.abs(u)>=0.5) o+=txt(Math.min(+cx,R-5),u>0?Y(u)-8:Y(u)+8,ensoLabel(Y0),{size:9.5,fill:col,weight:650,anchor:u>0?'start':'end',rot:-90});
      return;
    }
    if(used==='EN'||used==='LN'){
      const col=used==='EN'?t.en:t.ln;
      o+=`<circle cx="${cx}" cy="${cy}" r="5.2" fill="${col}" stroke="${t.panel}" stroke-width="1.4"><title>${ensoLabel(Y0)}: DJF RONI ${sgn(u,2)} → ${used==='EN'?'El Niño':'La Niña'}</title></circle>`;
      const ly2=used==='EN'?Y(u)-9:Y(u)+9;
      o+=txt(cx,ly2,ensoLabel(Y0),{size:9.5,fill:col,weight:650,anchor:used==='EN'?'start':'end',rot:-90});
    } else {
      o+=`<circle cx="${cx}" cy="${cy}" r="2.6" fill="${t.panel}" stroke="${t.mute}" stroke-width="1"><title>${ensoLabel(Y0)}: DJF RONI ${sgn(u,2)}${used==='W'?' → weaker event, in neither composite':used?' → neutral':''}</title></circle>`;
    }
  });
  o+=`<line x1="${L}" y1="${BOT}" x2="${R}" y2="${BOT}" stroke="${t.axis}"/><line x1="${L}" y1="${TOP}" x2="${L}" y2="${BOT}" stroke="${t.axis}"/>`;
  o+=`<text x="${x+18}" y="${(TOP+BOT)/2}" transform="rotate(-90 ${x+18} ${(TOP+BOT)/2})" font-family="${FF}" font-size="12" fill="${t.mute}" text-anchor="middle">RONI (°C)</text>`;
  o+=txt((L+R)/2,BOT+35,REG?'Markers sit on each ENSO year\'s Dec–Feb season; years beyond ±0.5°C are labeled (1997–1998 = June 1997 – May 1998)'
    :'Markers sit on the Dec–Feb season that classifies each ENSO year, labeled with the ENSO year (1997–1998 = June 1997 – May 1998)',{size:11,fill:t.mute,anchor:'middle'});
  return o+'</g>';
}
/* the regression page's box panel: each year's anomaly against its Dec-Feb RONI, with
   the two fitted lines and the slider value */
function regBoxPanel(x,y,w,h,bs){
  const t=T(), [a,b]=yearsSel(), m=MSEQ[S.mi], st=bs.st, mon=S.av==='mon', narrow=w<1000;
  let o=`<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${t.panel}" stroke="${t.line}"/>`;
  const sc=selCell(), a1=sc>=0?admin1At(DS.lat[sc],DS.lon[sc]):'';
  const where=placeName(sc)+(a1?` (${a1})`:'');
  o+=txt(x+14,y+22,`${tkShort()} ${qtyWord()} against Dec–Feb RONI — ${where}`,{size:14.5,weight:650});
  if(!st){ o+=txt(x+14,y+44,'Too few years with data here to compute anything.',{size:12,fill:t.mute}); return o+'</g>'; }
  if(isCount() && bs.ys.every(v=>v===0)){
    o+=txt(x+14,y+44,`None on record here in ${mon?MFULL[m-1]:AV().long} in any year of ${a}–${b}: nothing to fit.`,{size:12,fill:t.mute});
    return o+'</g>'; }
  if(Math.min(st.kp,st.kn)<3){
    o+=txt(x+14,y+44,`Only ${Math.min(st.kp,st.kn)} year${Math.min(st.kp,st.kn)===1?'':'s'} here with a Dec–Feb RONI ${st.kp<st.kn?'above':'below'} 0 in ${a}–${b}: too few to fit both lines.`,{size:12,fill:t.mute});
    return o+'</g>'; }
  const pct=pctOn(), qP=pct?pctDenom(st.mean,STATS?STATS.climRef:0):NaN;
  const okPct=pct && isFinite(qP);
  const cv=u=> okPct?100*u/qP : cvD(u);
  const unit=okPct?'% change from climatology':unitAbs(), uS=okPct?'%':unitAbs();
  const clim=cvC(st.mean), dd=decs();
  /* one decimal for small percentages, and never "−0" */
  const num=u=>{ const d=okPct&&Math.abs(u)<10?1:dd.d, s=sgn(u,d); return /^[−+]0(\.0+)?$/.test(s)?'0':s; };
  o+=txt(x+14,y+38,`Each dot: one ENSO year's departure from climatology${S.dt==='on'?' (trend removed)':''}, ${a}–${b}, against its Dec–Feb RONI (${unit})`,{size:11,fill:t.mute});
  o+=txt(x+14,y+53,`climatology ${fmt(clim,dd.c)} ${unitAbs()}`+
     (S.dt==='on'?` · trend ${sgn(cvD(st.slope*10),dd.c+1)} ${unitAbs()}/decade, removed`:'')+
     (smoothOn()&&selCell()>=0?' · this box only, not smoothed':'')+(pct&&!okPct?' · climatology too small for %, shown as amount':''),
     {size:11,fill:t.mute});
  const pstr=p=>!isFinite(p)?'p —':p<0.001?'p < 0.001':'p = '+fmt(p,3);
  const onP=S.ro>0, onN=S.ro<0;
  const sP=`El Niño slope ${num(cv(st.bp))} ${uS} per °C (${st.kp} yrs, ${pstr(st.pp)})`;
  const sN=`La Niña slope ${num(cv(-st.bn))} ${uS} per °C colder (${st.kn} yrs, ${pstr(st.pn)})`;
  const sV=`at ${roTxt(S.ro)}: ${num(cv(st.d))} ${uS}`;
  let ys=y+73;
  o+=txt(x+14,ys,sP,{size:12,weight:onP?650:400,fill:t.en,op:onP?1:.75});
  if(narrow){ o+=txt(x+w-18,ys,sV,{size:12,weight:650,anchor:'end',fill:S.ro>0?t.en:S.ro<0?t.ln:t.ink}); ys+=17;
    o+=txt(x+14,ys,sN,{size:12,weight:onN?650:400,fill:t.ln,op:onN?1:.75}); }
  else { o+=txt(x+14+Math.max(330,sP.length*6.7),ys,sN,{size:12,weight:onN?650:400,fill:t.ln,op:onN?1:.75});
    o+=txt(x+w-18,ys,sV,{size:12,weight:650,anchor:'end',fill:S.ro>0?t.en:S.ro<0?t.ln:t.ink}); }
  const L=x+70,R=x+w-18,TOP=ys+16,BOT=y+h-40;
  const XLO=-2.5, XHI=2.5;
  /* dots: each year's departure from climatology (minus the fitted trend); the lines: the
     fit, measured from climatology, so the ring at the slider value is the map's value */
  const rs=Array.from(st.r,cv), fitAt=u=>cv(mapAt(st,u));
  const fl=[XLO,0,XHI].map(fitAt).filter(isFinite);
  let lo=Math.min(0,...rs,...fl), hi=Math.max(0,...rs,...fl);
  const AX=niceAxis(lo,hi,5);
  const X=u=>L+(R-L)*(u-XLO)/(XHI-XLO), Y=u=>BOT-(BOT-TOP)*(u-AX.lo)/(AX.hi-AX.lo);
  for(let u=AX.lo;u<=AX.hi+1e-9;u+=AX.step){
    const yy=Y(u);
    o+=`<line x1="${L}" y1="${yy.toFixed(1)}" x2="${R}" y2="${yy.toFixed(1)}" stroke="${Math.abs(u)<1e-9?t.axis:t.grid}"/>`;
    o+=txt(L-8,yy+4,(u>0?'+':'')+fmt(u,decFor(AX.step)),{size:11,fill:t.mute,anchor:'end'});
  }
  for(let u=XLO;u<=XHI+1e-9;u+=0.5){
    const xx=X(u).toFixed(1);
    o+=`<line x1="${xx}" y1="${TOP}" x2="${xx}" y2="${BOT}" stroke="${Math.abs(u)<1e-9?t.axis:t.grid}" opacity="${Math.abs(u)<1e-9?1:.6}"/>`;
    o+=txt(xx,BOT+17,(u>0?'+':u<0?'−':'')+Math.abs(u).toFixed(1),{size:11,fill:Math.abs(u)<1e-9?t.mute:u>0?t.en:t.ln,anchor:'middle'});
  }
  /* the slider value */
  { const xx=X(S.ro).toFixed(1), c=S.ro>0?t.en:S.ro<0?t.ln:t.mute;
    o+=`<line x1="${xx}" y1="${TOP}" x2="${xx}" y2="${BOT}" stroke="${c}" stroke-width="1.4" stroke-dasharray="4 4"/>`; }
  /* the fit: solid over the RONI range of the years, dashed beyond it */
  const ex=roExtremes(windowYears()), dlo=ex.lo?ex.lo.x:0, dhi=ex.hi?ex.hi.x:0;
  const seg=(u0,u1,c,dash,on)=>{ const y0=fitAt(u0), y1=fitAt(u1); if(!isFinite(y0)||!isFinite(y1)) return '';
    return `<line x1="${X(u0).toFixed(1)}" y1="${Y(y0).toFixed(1)}" x2="${X(u1).toFixed(1)}" y2="${Y(y1).toFixed(1)}" stroke="${c}" stroke-width="${on?2.4:1.4}"${dash?' stroke-dasharray="6 5"':''} opacity="${on?1:.7}"/>`; };
  o+=seg(XLO,dlo,t.ln,true,onN)+seg(dlo,0,t.ln,false,onN)+seg(0,dhi,t.en,false,onP)+seg(dhi,XHI,t.en,true,onP);
  bs.rx.forEach((u,i)=>{
    const col=u>0?t.en:u<0?t.ln:t.neu, v=rs[i], Y0=bs.xs[i];
    o+=`<circle cx="${X(u).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="4" fill="${col}" stroke="${t.panel}" stroke-width="1" opacity=".9">`+
       `<title>${mon?MONTHS[m-1]+' '+calYear(Y0,S.mi)+' (ENSO year '+ensoLabel(Y0)+')':AV().label+' '+ensoLabel(Y0)}: RONI ${sgn(u,2)}°C, ${num(v)} ${xesc(unit)}; value ${fmt(cvC(bs.ys[i]),dd.c)} ${xesc(unitAbs())}</title></circle>`;
  });
  { const yv=fitAt(S.ro); if(isFinite(yv)) o+=`<circle cx="${X(S.ro).toFixed(1)}" cy="${Y(yv).toFixed(1)}" r="5.5" fill="none" stroke="${S.ro>0?t.en:S.ro<0?t.ln:t.ink}" stroke-width="2.2"/>`; }
  o+=`<line x1="${L}" y1="${TOP}" x2="${L}" y2="${BOT}" stroke="${t.axis}"/>`;
  o+=`<text x="${x+20}" y="${(TOP+BOT)/2}" transform="rotate(-90 ${x+20} ${(TOP+BOT)/2})" font-family="${FF}" font-size="12" fill="${t.mute}" text-anchor="middle">${xesc(narrow?'Departure':'Departure ('+uS+')')}</text>`;
  o+=txt((L+R)/2,BOT+35,narrow?`Dec–Feb RONI (°C) · lines: the fit (dashed beyond the record) · ring: the map's value`
     :`Dec–Feb RONI (°C) · lines: the fit, dashed beyond the strongest year · ring: the map's value · click the map to pick a box, again for the ${aggLabel()}`,{size:11,fill:t.mute,anchor:'middle'});
  return o+'</g>';
}
/* the forecast page's RONI panel: the last two years observed, then CPC's outlook */
function fcRoniPanel(x,y,w,h){
  const t=T(), v=RONI.v, n=v.length;
  const [iy,im]=RFC.issued.split('-').map(Number);
  const fcs=RFC.seasons.map(q=>{ const [cy,cm]=q.center.split('-').map(Number); return {i:roniIdx(cy,cm-1),q:q.q,code:q.code,cy,cm}; });
  const i0=roniIdx(iy-2,im-1), i1=fcs[fcs.length-1].i;
  const L=x+58,R=x+w-18,TOP=y+70,BOT=y+h-46;
  let lo=-1,hi=1; for(let i=i0;i<n;i++){ const u=v[i]; if(u!=null){ lo=Math.min(lo,u); hi=Math.max(hi,u); } }
  fcs.forEach(f=>{ lo=Math.min(lo,f.q['5']); hi=Math.max(hi,f.q['95']); });
  const ex=roExtremes(windowYears());
  if(S.ro>0&&ex.hi) hi=Math.max(hi,ex.hi.x); if(S.ro<0&&ex.lo) lo=Math.min(lo,ex.lo.x);
  const AX=niceAxis(lo-0.3,hi+0.3,6);
  const X=i=>L+(R-L)*(i-i0+0.5)/(i1-i0+1), Y=u=>BOT-(BOT-TOP)*(u-AX.lo)/(AX.hi-AX.lo), bw=(R-L)/(i1-i0+1)*0.8;
  const iss=`${MFULL[im-1]} ${iy}`;
  let o=`<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${t.panel}" stroke="${t.line}"/>`;
  o+=txt(x+14,y+22,'Relative Oceanic Niño Index (RONI): recent seasons and NOAA CPC\'s outlook',{size:14.5,weight:650});
  o+=txt(x+14,y+38,w<1000?`Observed to ${SEAS[(n-1)%12]} ${RONI.year0+Math.floor((n-1)/12)} · CPC outlook issued ${iss}`
    :`Observed 3-month seasons to ${SEAS[(n-1)%12]} ${RONI.year0+Math.floor((n-1)/12)} · CPC outlook issued ${iss}: dot = median (most likely), dark = middle 50%, light = middle 90%`,{size:11,fill:t.mute});
  for(let u=AX.lo;u<=AX.hi+1e-9;u+=AX.step){ const yy=Y(u);
    o+=`<line x1="${L}" y1="${yy.toFixed(1)}" x2="${R}" y2="${yy.toFixed(1)}" stroke="${Math.abs(u)<1e-9?t.axis:t.grid}"/>`;
    o+=txt(L-8,yy+4,(u>0?'+':'')+fmt(u,decFor(AX.step)),{size:11,fill:t.mute,anchor:'end'}); }
  [[0.5,t.en],[-0.5,t.ln]].forEach(([u,c])=>{ if(u>=AX.lo&&u<=AX.hi) o+=`<line x1="${L}" y1="${Y(u).toFixed(1)}" x2="${R}" y2="${Y(u).toFixed(1)}" stroke="${c}" stroke-dasharray="2 4" opacity=".6"/>`; });
  /* the forecast region */
  const fx=X(fcs[0].i)-(R-L)/(i1-i0+1)/2;
  o+=`<rect x="${fx.toFixed(1)}" y="${TOP}" width="${(R-fx).toFixed(1)}" height="${BOT-TOP}" fill="${t.mute}" opacity=".08"/>`;
  o+=txt(fx+6,TOP+14,'forecast',{size:11,fill:t.mute,weight:650});
  /* observed */
  for(let i=i0;i<n;i++){ const u=v[i]; if(u==null) continue; const col=u>=0.5?t.en:u<=-0.5?t.ln:t.neu;
    o+=`<rect x="${(X(i)-bw/2).toFixed(1)}" y="${Math.min(Y(u),Y(0)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(.6,Math.abs(Y(u)-Y(0))).toFixed(1)}" fill="${col}" opacity=".75"><title>${SEAS[i%12]} ${RONI.year0+Math.floor(i/12)}: RONI ${sgn(u,2)}°C (observed)</title></rect>`; }
  /* forecast */
  let path='';
  fcs.forEach((f,k)=>{ const xx=X(f.i), q=f.q, col=q['50']>=0.5?t.en:q['50']<=-0.5?t.ln:t.neu;
    o+=`<rect x="${(xx-bw/2).toFixed(1)}" y="${Y(q['95']).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(q['5'])-Y(q['95'])).toFixed(1)}" fill="${col}" opacity=".22"/>`;
    o+=`<rect x="${(xx-bw/2).toFixed(1)}" y="${Y(q['75']).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(q['25'])-Y(q['75'])).toFixed(1)}" fill="${col}" opacity=".5"/>`;
    path+=(k?'L':'M')+xx.toFixed(1)+','+Y(q['50']).toFixed(1);
    const yr=f.cm===1?`${f.cy-1}–${String(f.cy).slice(2)}`:f.cy;
    o+=`<circle cx="${xx.toFixed(1)}" cy="${Y(q['50']).toFixed(1)}" r="${f.code==='DJF'?5:3.4}" fill="${col}" stroke="${t.panel}" stroke-width="1.2"><title>${f.code} ${yr}: CPC median ${sgn(q['50'],2)}°C; 50% chance between ${sgn(q['25'],2)} and ${sgn(q['75'],2)}; 90% between ${sgn(q['5'],2)} and ${sgn(q['95'],2)}</title></circle>`;
    if(f.code==='DJF') o+=txt(xx+9,Y(q['50'])-8,`Dec–Feb ${sgn(q['50'],2)}`,{size:11,fill:col,weight:650});
  });
  o+=`<path d="${path}" fill="none" stroke="${t.ink}" stroke-width="1.2" opacity=".5"/>`;
  /* the strongest Dec-Feb of the fit's period on the forecast side, and the maps' value */
  const rec = S.ro>0?ex.hi:S.ro<0?ex.lo:null;
  if(rec){ const yy=Y(rec.x).toFixed(1);
    o+=`<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="${t.mute}" stroke-dasharray="6 4"/>`;
    o+=txt(L+6,rec.x>0?+yy-5:+yy+13,`strongest Dec–Feb in ${yearsSel().join('–')}: ${sgn(rec.x,2)} (${ensoLabel(rec.Y)})`,{size:10.5,fill:t.mute}); }
  /* season labels: every third month */
  for(let i=i0;i<=i1;i++){ if(i%3) continue; const xx=X(i).toFixed(1), yr=RONI.year0+Math.floor(i/12);
    o+=`<line x1="${xx}" y1="${BOT}" x2="${xx}" y2="${BOT+4}" stroke="${t.axis}"/>`;
    o+=txt(xx,BOT+17,SEAS[i%12],{size:10.5,fill:t.mute,anchor:'middle'});
    if(i%12===0) o+=txt(xx,BOT+31,String(yr),{size:10.5,fill:t.mute,anchor:'middle'}); }
  o+=`<line x1="${L}" y1="${BOT}" x2="${R}" y2="${BOT}" stroke="${t.axis}"/><line x1="${L}" y1="${TOP}" x2="${L}" y2="${BOT}" stroke="${t.axis}"/>`;
  o+=`<text x="${x+18}" y="${(TOP+BOT)/2}" transform="rotate(-90 ${x+18} ${(TOP+BOT)/2})" font-family="${FF}" font-size="12" fill="${t.mute}" text-anchor="middle">RONI (°C)</text>`;
  return o+'</g>';
}
function boxPanel(x,y,w,h,bs){
  if(REG) return regBoxPanel(x,y,w,h,bs);
  const t=T(), [a,b]=yearsSel(), m=MSEQ[S.mi], st=bs.st, mon=S.av==='mon';
  const L=x+70,R=x+w-18,BOT=y+h-40; let TOP=y+64;
  let o=`<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${t.panel}" stroke="${t.line}"/>`;
  const sc=selCell(), a1=sc>=0?admin1At(DS.lat[sc],DS.lon[sc]):'';
  const where=placeName(sc)+(a1?` (${a1})`:'');
  o+=txt(x+14,y+22,`${tkShort()} ${qtyWord()}, year by year — ${where}`,{size:14.5,weight:650});
  if(!st){ o+=txt(x+14,y+44,'Too few years with data here to compute anything.',{size:12,fill:t.mute}); return o+'</g>'; }
  if(isCount() && bs.ys.every(v=>v===0)){
    o+=txt(x+14,y+44,`None on record here in ${mon?MFULL[m-1]:AV().long} in any year of ${a}–${b}: nothing to composite.`,{size:12,fill:t.mute});
    return o+'</g>'; }
  const pct=pctOn(), qP=pct?pctDenom(st.mean,STATS?STATS.climRef:0):NaN;
  const okPct=pct && isFinite(qP);
  const cv=u=> okPct?100*u/qP : cvD(u);
  const unit=okPct?'% change from climatology':unitAbs();
  const clim=cvC(st.mean), dd=decs();
  /* decimals from each number's own size (about three significant figures), so a
     global total is not printed to the per-box precision */
  const d3=v=>!isFinite(v)||v===0?dd.c:Math.max(0,Math.min(3,2-Math.floor(Math.log10(Math.abs(v)))));
  const num=u=>sgn(u,okPct?(Math.abs(u)<10?1:0):d3(u));
  const head=(w<1000?`Departure from the ${S.dt==='on'?'trend':'mean'}, ${a}–${b}`:`Each bar is one ENSO year's departure from the ${S.dt==='on'?'least-squares trend through':'mean of'} ${a}–${b}`)+
     ` (${unit}) · climatology ${fmt(clim,d3(clim))} ${unitAbs()}`+
     (S.dt==='on'?` · trend ${sgn(cvD(st.slope*10),d3(cvD(st.slope*10)))} ${unitAbs()}/decade, removed`:'')+
     (smoothOn()&&selCell()>=0?' · this box only, not smoothed':'')+(pct&&!okPct?' · climatology too small for %, shown as amount':'');
  /* wrap the subtitle at a " · " when it would run past the panel */
  let hl=[head];
  if(head.length*5.9>w-28){ const parts=head.split(' · '); let best=1,bd=1e9;
    for(let k=1;k<parts.length;k++){ const l=parts.slice(0,k).join(' · ').length, dlt=Math.abs(l-head.length/2); if(dlt<bd){ bd=dlt; best=k; } }
    hl=[parts.slice(0,best).join(' · ')+' ·',parts.slice(best).join(' · ')]; }
  hl.forEach((l,k)=>{ o+=txt(x+14,y+38+k*14,l,{size:11,fill:t.mute}); });
  let my=y+56+(hl.length-1)*14; TOP+= (hl.length-1)*14;
  const pE=S.ph==='en'||S.ph==='enln', pL=S.ph==='ln'||S.ph==='enln';
  const st2=seriesStats(bs.xs,bs.ys,bs.cs,S.dt==='on','en'), st3=seriesStats(bs.xs,bs.ys,bs.cs,S.dt==='on','ln');
  const pstr=p=>!isFinite(p)?'p —':p<0.001?'p < 0.001':'p = '+fmt(p,3);
  let sx=x+14;
  /* with Compare with: Neutral years, report each phase against the neutral-year mean,
     as the map does, and draw that mean */
  const neu=S.base==='neu'&&S.ph!=='enln';           // the baseline does not enter El Niño − La Niña
  let mN=NaN, nN=0; if(neu){ let s0=0; bs.cs.forEach((c,i)=>{ if(c==='N'){ s0+=st.r[i]; nN++; } }); mN=nN?s0/nN:NaN; }
  const sE= neu ? `El Niño − neutral ${num(cv(st2.d))} (${st.nE} vs ${nN} yrs, ${pstr(st2.p)})`
               : `El Niño mean ${num(cv(st.mE))} (n = ${st.nE}, ${pstr(st.nE>1?st2.p:NaN)})`;
  const sL= neu ? `La Niña − neutral ${num(cv(st3.d))} (${st.nL} vs ${nN} yrs, ${pstr(st3.p)})`
               : `La Niña mean ${num(cv(st.mL))} (n = ${st.nL}, ${pstr(st.nL>1?st3.p:NaN)})`;
  const xL=sx+Math.max(270,sE.length*6.6);
  o+=txt(sx,my,sE,{size:12,weight:pE?650:400,fill:t.en,op:pE?1:.7});
  o+=txt(xL,my,sL,{size:12,weight:pL?650:400,fill:t.ln,op:pL?1:.7});
  if(S.ph==='enln'){ const sD=`El Niño − La Niña ${num(cv(st.d))} (Welch ${pstr(st.p)})`;
    /* its own line when it would run into the La Niña text */
    if(xL+sL.length*6.6+16>R-sD.length*6.6){ my+=16; TOP+=16; o+=txt(sx,my,sD,{size:12,weight:650}); }
    else o+=txt(R,my,sD,{size:12,weight:650,anchor:'end'}); }
  const rs=Array.from(st.r,cv);
  let lo=Math.min(0,...rs), hi=Math.max(0,...rs);
  const AX=niceAxis(lo,hi,5);
  const X=Y0=>L+(R-L)*((Y0-a)+0.5)/(b-a+1), Y=u=>BOT-(BOT-TOP)*(u-AX.lo)/(AX.hi-AX.lo);
  for(let u=AX.lo;u<=AX.hi+1e-9;u+=AX.step){
    const yy=Y(u);
    o+=`<line x1="${L}" y1="${yy.toFixed(1)}" x2="${R}" y2="${yy.toFixed(1)}" stroke="${Math.abs(u)<1e-9?t.axis:t.grid}"/>`;
    o+=txt(L-8,yy+4,(u>0?'+':'')+fmt(u,decFor(AX.step)),{size:11,fill:t.mute,anchor:'end'});
  }
  const bw=Math.max(2,(R-L)/(b-a+1)*0.72);
  bs.xs.forEach((Y0,i)=>{
    const c=bs.cs[i], col=c==='EN'?t.en:c==='LN'?t.ln:t.neu, u=rs[i];
    const yy=Math.min(Y(u),Y(0)), hh=Math.max(.8,Math.abs(Y(u)-Y(0)));
    o+=`<rect x="${(X(Y0)-bw/2).toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" fill="${col}" opacity="${c==='EN'||c==='LN'?.9:c==='W'?.35:.6}">`+
       `<title>${mon?MONTHS[m-1]+' '+calYear(Y0,S.mi)+' (ENSO year '+ensoLabel(Y0)+', ':AV().label+' '+ensoLabel(Y0)+' ('}${c==='EN'?'El Niño':c==='LN'?'La Niña':c==='W'?'weaker event':'neutral'}): ${num(u)} ${xesc(unit)}; value ${fmt(cvC(bs.ys[i]),d3(cvC(bs.ys[i])))} ${xesc(unitAbs())}</title></rect>`;
  });
  /* the two composite means */
  if(neu&&nN){ const yy=Y(cv(mN)).toFixed(1);
    o+=`<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="${t.neu}" stroke-width="1.8" stroke-dasharray="3 4"/>`;
    o+=txt(R-4,+yy-5,'neutral mean',{size:10.5,fill:t.mute,anchor:'end',halo:t.panel}); }
  [[st.mE,t.en,pE,st.nE],[st.mL,t.ln,pL,st.nL]].forEach(([mu,col,on,nn])=>{
    if(!nn) return;
    const yy=Y(cv(mu)).toFixed(1);
    o+=`<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="${col}" stroke-width="${on?2.2:1.2}" stroke-dasharray="7 5" opacity="${on?1:.6}"/>`;
  });
  const step=(b-a)>30?5:(b-a)>12?2:1;
  for(let Y0=Math.ceil(a/step)*step;Y0<=b;Y0+=step){
    o+=`<line x1="${X(Y0).toFixed(1)}" y1="${BOT}" x2="${X(Y0).toFixed(1)}" y2="${BOT+5}" stroke="${t.axis}"/>`;
    o+=txt(X(Y0),BOT+19,String(Y0),{size:11,fill:t.mute,anchor:'middle'});
  }
  o+=`<line x1="${L}" y1="${TOP}" x2="${L}" y2="${BOT}" stroke="${t.axis}"/>`;
  o+=`<text x="${x+20}" y="${(TOP+BOT)/2}" transform="rotate(-90 ${x+20} ${(TOP+BOT)/2})" font-family="${FF}" font-size="12" fill="${t.mute}" text-anchor="middle">${xesc('Departure ('+unit+')')}</text>`;
  const cap=`ENSO year (June – May)${mon?`, ${MONTHS[m-1]} of ${m>=6?'that year':'the following year'}`:''} · click a box on the map to change place, click it again for the ${aggLabel()}`;
  o+=txt((L+R)/2,BOT+35,cap.length*5.9>w-20?`ENSO year (June – May)${mon?`, ${MONTHS[m-1]} of ${m>=6?'year 0':'year +1'}`:''} · click the map to change place`:cap,{size:11,fill:t.mute,anchor:'middle'});
  return o+'</g>';
}
/* After a box is picked: its time-series panel is under "Other advanced". Open that box and say so on the
   map, with a link down to it, so the click visibly does something (QA 2026-11-13). */
function boxHint(){
  const adv=document.getElementById('otherAdv'); if(!adv) return;    // the forecast page has no panels
  if(!adv.open) adv.open=true;
  const host=document.getElementById('mapMain'); if(!host) return;
  let chip=document.getElementById('boxHint');
  if(!chip){ chip=document.createElement('button'); chip.id='boxHint'; chip.type='button'; chip.className='boxhint';
    chip.onclick=()=>{ const a=document.getElementById('otherAdv'); if(a) a.scrollIntoView({behavior:'smooth',block:'start'}); chip.classList.remove('on'); };
    host.appendChild(chip); }
  chip.textContent=host.clientWidth<480?'Panel for this box below ↓':'This box over the years: see the panel below ↓';
  chip.classList.add('on'); clearTimeout(chip._t); chip._t=setTimeout(()=>chip.classList.remove('on'),6000);
}
/* phones: the panels are wider than the screen; open them at their right end, where the recent years and
   the forecast are, once per page (not again after the visitor has scrolled) (QA 2026-11-13) */
function panelsToRecent(){
  ['panels'].forEach(id=>{ const el=document.getElementById(id); if(!el||el.dataset.scrolled) return;
    if(el.scrollWidth>el.clientWidth+4){ el.scrollLeft=el.scrollWidth; el.dataset.scrolled='1'; } });
}
async function drawPanels(){
  if(!DS||!RONI||!document.getElementById('cardRoni')) return;    // none on the forecast page
  const t=T(), LO=panelLayout();
  const bs=await boxSeries(curKey());
  const put=(id,h,body)=>{ const el=document.getElementById(id);
    el.setAttribute('viewBox','0 0 '+LO.W+' '+h);
    el.innerHTML=`<rect x="0" y="0" width="${LO.W}" height="${h}" fill="${t.bg}"/>`+body; };
  put('cardRoni',LO.roni[3],FCST&&RFC?fcRoniPanel(...LO.roni):roniPanel(...LO.roni));
  put('cardBox',LO.box[3],boxPanel(...LO.box,bs));
  writeFoot(bs);
  requestAnimationFrame(panelsToRecent);
}
function writeFoot(bs){
  const win=windowYears(), [a,b]=yearsSel();
  const list=c=>win.filter(w=>w.c===c).map(w=>ensoLabel(w.Y)).join(', ')||'none';
  const nE=win.filter(w=>w.c==='EN').length, nL=win.filter(w=>w.c==='LN').length;
  let s;
  if(REG){ const ex=roExtremes(win), nP=win.filter(w=>w.x>0).length, nM=win.filter(w=>w.x<0).length;
    s=`<b>All ${win.length} ENSO years of ${a}–${b}</b> enter the fit, each at its own Dec–Feb RONI: `+
      `<b style="color:var(--en)">${nP} above 0</b>`+(ex.hi?` (strongest ${ensoLabel(ex.hi.Y)}, ${sgn(ex.hi.x,2)}°C)`:'')+` and `+
      `<b style="color:var(--ln)">${nM} below 0</b>`+(ex.lo?` (strongest ${ensoLabel(ex.lo.Y)}, ${sgn(ex.lo.x,2)}°C)`:'')+`. `+
      `Each slope rests mainly on the years on its own side, but the two lines share the point where they meet at RONI 0, so every year affects both. `+
      `Each ENSO year is the twelve months June to May: <i>1997–1998</i> means June 1997 through May 1998, so the January–May maps use the second calendar year. `;
  } else
  s=`<b style="color:var(--en)">El Niño years (${nE}):</b> ${list('EN')}.<br>`+
        `<b style="color:var(--ln)">La Niña years (${nL}):</b> ${list('LN')}.<br>`+
        (()=>{ const nN=win.filter(w=>w.c==='N').length, nW=win.filter(w=>w.c==='W').length;
          return `${nW?'Of the other '+(nN+nW)+' years of '+a+'–'+b+', '+nN:'The other '+nN+' years of '+a+'–'+b} are neutral`+
          ` (Dec–Feb RONI between −0.5 and +0.5°C, or not part of an event lasting about half a year)`+
          (nW?` and ${nW} ${nW===1?'is a weaker event':'are weaker events'} (${list('W')}: beyond ±0.5 but within ±${S.str.toFixed(1)}°C), left out of both composites`+(S.base==='neu'&&S.ph!=='enln'?' and the neutral baseline':''):'')+'. '; })()+
        `Each ENSO year is the twelve months June to May: <i>1997–1998</i> means June 1997 through May 1998, so the January–May maps use the second calendar year. `;
  if(F().src==='scs'){
    const mis = S.av==='mon' ? [S.mi] : AV().mis, miss=[];
    win.forEach(w=>{ if(mis.some(mi=>(DS.gaps||[]).some(([gy,gm])=>gy===calYear(w.Y,mi)&&gm===MSEQ[mi]))) miss.push(w.Y); });
    if(miss.length) s+= S.av==='mon'
      ? `<b>${MONTHS[MSEQ[S.mi]-1]} ${miss.map(Y=>calYear(Y,S.mi)).join(', ')} is missing from Storm Events</b> (the NWS offices' records were lost when NCEI migrated the archive), so it is left out of this month rather than counted as quiet. `
      : `<b>ENSO year${miss.length>1?'s':''} ${miss.map(ensoLabel).join(', ')} ${miss.length>1?'are':'is'} left out</b>: June and July 1993 are missing from Storm Events (the NWS offices' records were lost when NCEI migrated the archive), so ${miss.length>1?'those years are':'that year is'} incomplete rather than quiet. `;
    s+='State outlines are reference only.';
  }
  document.getElementById('foot').innerHTML=s;
}
let PANELW=null;
let CBNARROW=null;
window.addEventListener('resize',()=>{
  const nb=cbNarrow(); if(CBNARROW!==null&&nb!==CBNARROW&&DOMD&&CUR){ try{ writeTitles(DOMD); }catch(e){} } CBNARROW=nb;
  const w=panelLayout().W;
  if(PANELW!==null && w!==PANELW){ PANELW=w; try{ drawPanels(); }catch(e){} }
  PANELW=w;
});

/* ------------------------------------------------------- guidance text */
/* words written for the composites, as they read on the regression page */
const REGWORDS=[['so these monthly composites are noisy','so these monthly maps are noisy'],
  ['in El Niño years are the textbook signals','with El Niño are the textbook signals'],
  ['treat these composites as exploratory','treat these maps as exploratory'],
  ['so the per-box trend is removed before compositing','so each box\'s trend is fitted along with RONI'],
  ['Because years are classified by the winter','Because years are placed by their winter RONI'],
  [', or ±100% for El Niño − La Niña',''],
  ['before the composite is formed','before the fit'],['before compositing','before the fit'],
  ['in proportion to when each phase happened','in proportion to when El Niño and La Niña happened']];
function regWords(s){ if(!REG) return s; for(const [a,b] of REGWORDS) s=s.split(a).join(b); return s; }
function guideHtml(){
  /* the forecast page: two short plain paragraphs only (Dan 2026-11-14) */
  if(FCST){ const n=windowYears().length||47;
    return `<p>These maps show most likely changes in monthly/seasonal weather based on data from the past ${n} years of weather `+
      `across years with varying El Niño and La Niña (and neutral) conditions. El Niño and La Niña change weather patterns in ways `+
      `that change how often different types of colder/warmer/drier/wetter weather happen.</p>`+
      `<p><b>Is this a forecast?</b> Yes, in that we are using past data to guess how things may be different from normal in the `+
      `future. This is similar to the forecast statement “it will warm up this summer”: different on average (because past data `+
      `shows that summer months are usually the warmest). This is <em>not</em> a regular daily weather forecast: we do not know what `+
      `the weather will be like on any specific day.</p>`; }
  return regWords(guideHtml0()); }
function guideHtml0(){
  const lead='<b class="lead">Guidance on interpreting these data:</b> ', f=F();
  const common=REG ? ' These maps are <b>regressions</b>: each box\'s values over the years are fitted to the Dec–Feb RONI '+
    'with one straight line for El Niño (RONI above 0) and one for La Niña (below 0), and the map is the fitted value at the '+
    (FCST ? 'forecast strength minus the average year. ' :
    'strength on the slider minus the average year (the climatology), as on the composite page. Dragging the slider mainly '+
    'changes how strong the map is; the pattern can differ between El Niño and La Niña. ')+'A straight line is an assumption, '+
    'and it cuts both ways. The El Niño line leans heavily on the four strongest events (1982–83, 1991–92, 1997–98, 2015–16), '+
    'so a <b>weak</b> El Niño map is largely their pattern scaled down: features seen only in strong events, such as the '+
    'coastal Peru rains, still appear at reduced size, so rain in particular can be overstated for weak events. And values '+
    'beyond the strongest year on record extend the line past the data. Any single event can look quite different from the fit. '+
    'Dots mark <b>significant patches</b>: neighboring boxes whose El Niño (or La Niña) slope passes a t-test '+
    '(p&nbsp;&lt;&nbsp;0.05) and that together are stronger than the strongest patch chance produces anywhere on the map in '+
    '95% of 1,000–2,000 reshufflings of the RONI values across the years. They test the slope, the whole line, so they are the '+
    'same at every strength on one side: a signal that is small at a weak strength is no less believable for it. The test is '+
    'strict, so an undotted pattern is not evidence of no effect, only that this sample cannot rule out chance.'
    : ' The El Niño and La Niña maps are <b>composites</b> — the average over a dozen or so years — so they '+
    'describe what El Niño or La Niña <i>tends</i> to do; any single event can look quite different. '+
    'Dots mark <b>significant patches</b>: neighboring boxes that each pass a t-test (p&nbsp;&lt;&nbsp;0.05) and that '+
    'together are stronger than the strongest patch chance produces anywhere on the map in 95% of 1,000–2,000 reshufflings '+
    'of the El Niño and La Niña labels across the years. A broad region of boxes that each only just pass can be '+
    'dotted, while an isolated box rarely is. The test is strict — it allows a 5% chance of <i>any</i> '+
    'spurious patch on the whole map — so an undotted pattern is not evidence of no effect, only that this sample '+
    'cannot rule out chance.';
  const kept=(isTemp()&&S.dt==='off')?(()=>{ const w=windowYears().slice(-8), k=w.filter(x=>x.c==='LN').length;
    return '<b>Trend kept:</b> '+(REG?'the fit now carries':'the composites now carry')+' the warming trend, in proportion to when each phase happened. '+
      `${k} of the last ${w.length} ENSO years of the period were La Niña, so La Niña inherits the recent warmth: `+
      (REG?'La Niña looks warm over much of the Arctic and northern continents. That is the ':'La Niña looks warm, and El Niño − La Niña cool, over much of the Arctic and northern continents. That is the ')+
      'trend, not ENSO; <i>Trend: removed</i> shows the ENSO signal. '; })():'';
  if(f.src==='era5') return lead+kept+'ERA5 is a <b>reanalysis</b>: a weather model continually corrected by observations. '+
    'Its temperatures are well constrained almost everywhere; its <b>precipitation and snowfall are model products</b> and '+
    'are least certain over the tropical oceans and wherever gauges are sparse, so read them at continental scale. '+
    'Snowfall is the <i>water equivalent</i> (1 mm of water is very roughly 1 cm of fresh snow); boxes that essentially '+
    'never see snow are left blank.'+common;
  if(f.src==='tc') return lead+'Tropical cyclones are rare in any one box and month: a 5° box in September may see a '+
    'storm in only a handful of the 46 years, so these monthly composites are noisy. Look for <b>basin-scale shifts</b> — '+
    'fewer Atlantic storms and an eastward, equatorward shift of West Pacific activity in El Niño years are the '+
    'textbook signals — rather than single boxes. Records begin in 1980, when satellite coverage made the best tracks '+
    'broadly comparable across basins.'+common;
  return lead+'Storm Events records <i>reports</i>, not observations from a fixed network, and report counts rose '+
    'steeply into the late 1990s, so the per-box trend is removed before compositing (2000–2025 uses only the more '+
    'uniform recent record). The best-documented ENSO links to U.S. hail and tornadoes are in '+
    '<b>winter</b> (choose Dec–Feb above): in Dec–Feb, El Niño brings fewer tornado and hail days to the Mid-South and Ohio Valley and more '+
    'to Florida and the Gulf Coast. <b>Spring</b> is less settled. '+
    '<a href="https://doi.org/10.1038/ngeo2385" target="_blank" rel="noopener">Allen, Tippett &amp; Sobel (2015)</a> '+
    (REG ? 'found fewer spring tornadoes and hailstorms in the southern Plains after El Niño over 1979–2013. Since then, '+
      'though, the springs of 2015, 2016, 2019 and 2024, all after El Niño, were very active there, so the spring maps '+
      'depend on the period chosen: a handful of years can overturn a modest signal. '
    : 'found fewer spring tornadoes and hailstorms in the southern Plains after El Niño over 1979–2013, and these data '+
    'agree for that period (fewer ≥1″ hail days, little change in tornadoes). Since then, though, the springs of '+
    '2015, 2016, 2019 and 2024, all after El Niño, were very active there, so the Mar–May maps show slightly '+
    '<i>more</i> southern-Plains tornado days after El Niño over 1979–2025, and clearly more over 2000–2025: a '+
    'handful of years can overturn a modest signal. ')+
    (()=>{ const w=windowYears(), [a,b]=yearsSel();
      if(REG) return `${a}–${b} holds ${w.filter(x=>x.x>0).length} years with RONI above 0 and ${w.filter(x=>x.x<0).length} below, `+
        `and its 2° boxes are noisy, so patches here rarely pass the significance test; a pattern that recurs in neighboring `+
        `months or seasons, and in both periods, deserves more trust than any single map. `;
      return `${a}–${b} holds only ${w.filter(x=>x.c==='EN').length} El Niño and `+
      `${w.filter(x=>x.c==='LN').length} La Niña years at this strength, and its 2° boxes are noisy, so `+
      `patches here rarely pass the significance test; a pattern that recurs in neighboring months or seasons, `+
      `and in both periods, deserves more trust than any single map. `; })()+
    'Storm Events reporting also changed <i>within</i> the period: hail reports under 1″ largely stopped after the NWS '+
    'made 1″ its severe criterion in 2010, and many wind reports carried no speed until 2003, so <b>any-hail and '+
    'wind-speed thresholds</b> are least comparable across those years.'+common;
}
function methodsHtml(){
  const f=F();
  const li=[];
  li.push(`<b>ENSO years.</b> An ENSO year is the twelve months from June of year 0 to May of year +1 — over that stretch an event
    typically grows through the boreal summer and autumn, peaks around December and decays through spring. Each is classified from NOAA CPC's
    <a href="https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt" target="_blank" rel="noopener">Relative Oceanic Niño Index (RONI)</a>
    by its <b>December–February</b> value: El Niño if RONI ≥ the chosen strength (default +0.5°C), La Niña if ≤ its negative,
    and in either case only if that season lies inside an episode of at least five consecutive overlapping 3-month seasons
    beyond ±0.5°C, which is CPC's own episode rule. As CPC does, every value is <b>rounded to 0.1°C</b> before the test,
    so a DJF of 0.45 counts as +0.5; this reproduces the warm and cold seasons of CPC's own RONI table. RONI is the
    Niño-3.4 sea-surface temperature anomaly <i>minus</i> the tropical-mean anomaly (rescaled), which CPC adopted in 2025
    because the plain ONI is pushed upward by the warming of the whole tropical ocean. Classifying by December–February
    alone is a common choice for a June–May year, but it counts a multi-year event only in its DJF years, and an event
    that peaks well away from DJF can be missed. A year whose December–February has not happened yet (the event
    developing now) is not used.`);
  li.push(`<b>Averaging.</b> The maps show ${REG?'the whole <b>ENSO year</b> (June–May) by default, a three-month season of it':
    '<b>Dec–Feb</b> by default, when El Niño and La Niña usually peak, or the whole <b>ENSO year</b> (June–May), another three-month season of it'}
    (Jun–Aug and Sep–Nov of year 0, Dec–Feb, Mar–May of year +1), or a single month. ERA5 fields are the mean of the
    monthly means (months weighted equally); the count fields are totals over the months, so an ENSO-year value is
    storm-days, hazard days or storms per year. A year missing any of its months (Storm Events June/July 1993) is left
    out of that average rather than counted short. Because years are classified by the winter, Jun–Aug and Sep–Nov
    are the <b>developing season</b>: they show an event as it builds and are weaker than Dec–Feb. Mar–May is the
    <b>decaying season</b>, and a spring can also see the next event begin (Mar–May 2023 ended a La Niña while El Niño
    was forming); it is counted with the winter before it.`);
  li.push(`<b>Climatology.</b> The mean of the chosen month, season or year over every ENSO year of the period — all years, whatever their phase.`);
  li.push(`<b>El Niño and La Niña maps.</b> For each box, every year's value is first turned into an anomaly: its departure from
    the least-squares line through the period (<i>Trend: removed</i>, the default) or from the period mean
    (<i>Trend: kept</i>). The El Niño (La Niña) map is the mean anomaly over the El Niño (La Niña) years, i.e. how those
    years differ from a typical year; <i>El Niño − La Niña</i> is the difference of the two. Removing the trend matters:
    the recent run of La Niña years would otherwise inherit some of the warming of the 2020s as a "La Niña" signal, and
    the reporting growth in Storm Events would leak into whichever phase dominated the later years.
    <i>Compare with</i> (Advanced) sets the baseline. With <i>All years</i> (the default) the baseline is the
    climatology, which includes the El Niño and La Niña years themselves; because departures from an average sum to
    zero (n<sub>EN</sub>·EN + n<sub>LN</sub>·LN + n<sub>N</sub>·neutral = 0), the La Niña map is largely forced to mirror
    the El Niño map (about −n<sub>EN</sub>/n<sub>LN</sub> times it), and <i>El Niño − La Niña</i> comes out close to
    (1 + n<sub>EN</sub>/n<sub>LN</sub>) times the El Niño map. Asymmetries between the phases then show only through the
    neutral years. With <i>Neutral years</i> the El Niño and La Niña maps are each measured against the neutral years
    alone, so they are independent and asymmetries show directly, at the cost of a small, noisier baseline whose noise
    both maps share. Neutral here always means no event at all (Dec–Feb RONI within ±0.5°C, or not part of an event
    lasting about half a year), whatever the strength chosen, so raising the strength drops the weaker events from the
    composites without adding them to the baseline: ${nNeutral(1979)} neutral years in 1979–${lastDataYear()},
    ${nNeutral(2000)} in 2000–${lastDataYear()}. <i>El Niño − La Niña</i> is the same either way.`);
  li.push(`<b>Significance.</b> A cluster-based permutation test
    (<a href="https://doi.org/10.1016/j.jneumeth.2007.03.024" target="_blank" rel="noopener">Maris &amp; Oostenveld 2007</a>),
    which judges patches rather than single boxes. (1) Each box gets Welch's two-sample t on the anomalies: El Niño (or
    La Niña) years against all the other years of the period (against the neutral years only, with <i>Compare with:
    Neutral years</i>), and for <i>El Niño − La Niña</i> the two phases against each other; the shuffles in step 3 mix
    only the years in that comparison. (2) Boxes with p &lt; 0.05 join neighboring boxes of the same sign (including diagonals) into patches,
    and each patch is scored by its <i>mass</i>, the sum of |t| × box area, so a patch means the same thing whatever the
    box size. (3) The phase labels are then shuffled at random across the years (1,000 times on the ERA5 grid, 2,000 on the tropical-cyclone and U.S. grids), and steps 1–2 are repeated on
    the same maps (smoothed, where the map is), recording the heaviest patch anywhere on the map each time. (4) A patch is
    dotted if fewer than 5% of the shuffles produced a patch as heavy. Because the shuffles reuse the real maps, they
    carry the real spatial correlation, so neighboring boxes are not mistaken for independent evidence; and because each
    patch is compared with the heaviest chance patch on the whole map, the chance of dotting any spurious patch is held to
    5%. The shuffles are seeded from the settings, so the same settings always give the same dots. Detrending is done once,
    before shuffling. Shuffling treats years as exchangeable, so back-to-back events (the La Niña of 2020–23, say) make
    the test somewhat generous. Where both groups have no spread there is nothing to test and no dot; water fluxes are not
    dotted where the climatology is below ${isSnow()?'0.05':'0.1'} mm/day (${isSnow()?'1.5':'3'} mm a month), and count fields not where it is below 5% of
    the field's typical value. The p shown on hover is the box's own t-test.`);
  li.push(`<b>Percent change</b> (the default, for every field except temperature, which is always shown in degrees)
    divides the difference by the box's climatology. For precipitation the climatology is taken as at least 0.1 mm/day (3 mm a month),
    so a desert box, where the difference is tiny too, shows a modest percentage rather than a wild one. Snowfall boxes
    below 0.05 mm/day and count-field boxes below 5% of the field's typical (98th-percentile) climatology are left
    blank in percent mode, since a percentage of a near-zero climatology is mostly noise; <i>Absolute change</i> still
    shows them. A small climatology can still give a very large percentage; the color scale
    saturates instead (ERA5: ±50%, or ±100% for El Niño − La Niña; count
    fields: the 95th percentile of the map, at most ±200%), so check the hover value or switch to <i>Absolute change</i>
    before reading a saturated box. The dots do not depend on this choice.`);
  if(f.src==='era5'){
    li.push(`<b>ERA5 data.</b> ECMWF's ERA5 reanalysis (Copernicus Climate Change Service): 2 m air temperature,
      mean total precipitation rate and mean snowfall rate (water equivalent), monthly means. 1979–2022 from NCAR's copy of the ECMWF monthly-mean product
      (<a href="https://gdex.ucar.edu/datasets/d633001/" target="_blank" rel="noopener">GDEX ds633.1</a>); January 2023
      onward averaged here from the hourly fields of
      <a href="https://github.com/google-research/arco-era5" target="_blank" rel="noopener">ARCO-ERA5</a>, which was
      checked against ds633.1 for December 2022 and agrees to within 0.001 K and 0.001 mm/day in every box (its monthly
      global-mean temperatures also match Copernicus's published values to 0.003°C).
      The 0.25° fields are averaged to 1° boxes (trapezoid rule, cos-latitude weighted) and then to the
      <b>2° boxes</b> shown. The period runs to the 2025–26 ENSO year (May 2026).`);
    li.push(`<b>Reading the temperatures.</b> Over the ocean, the 2 m air temperature anomaly is smaller than the
      sea-surface temperature anomaly beneath it (here roughly 0.85 times), and the ENSO-year mean also takes in the onset
      and decay: in Dec–Feb the El Niño composite warms the Niño-3.4 region (5°S–5°N, 170°W–120°W) by about 1.0°C, against
      about 1.2°C in the SST index for the same years. Two large volcanic eruptions, El Chichón (1982) and Pinatubo (1991), cooled the globe
      in years that were also El Niño years (1982–83, 1991–92 and 1992–93); this damps the El Niño composite of
      global-mean temperature slightly (by about 0.015°C over the ENSO year).`);
  } else if(f.src==='tc'){
    li.push(`<b>Tropical cyclone data.</b> NOAA NCEI's IBTrACS v04r01: main and provisional tracks, synoptic 6-hourly
      positions only, the 1-minute <code>USA_WIND</code>, at ≥ 34 kt, leaving out extratropical and disturbance stages —
      an extratropical remnant is not counted. Positions whose stage is "not reported" are kept: IBTrACS labels the
      whole North Indian Ocean that way in 1990–95, and every provisional (most recent) track. Each position is binned into a <b>5° box</b> by the calendar month it falls in.
      <i>Track density</i> is storm-days (positions ÷ 4) at or above the threshold; <i>ACE</i> is the sum of Vmax² over
      those positions in 10⁴ kt²; <i>genesis</i> counts each storm once, in the box and month of its first such position. Conventions follow the <a href="https://extremewx.org/tc/trends/tctrend.html">TC climatology page</a>, except that page's
      default also keeps extratropical positions. Recent seasons are provisional.`);
    li.push(`<b>Smoothing.</b> The maps (not the panels) use a Gaussian of sigma one box (5°), cut off at two boxes,
      normalized over the boxes present and wrapping in longitude — the same smoother as the TC page — applied to each
      year's map before the composite is formed, so the colors and the dots describe the same field. The smoother
      does not know about land: across Central America it blurs the Atlantic and eastern Pacific into each other, so a
      strong Atlantic signal can spill a box or two into the Pacific off Mexico (and back). Turn smoothing off to check
      a coastal box.`);
  } else {
    li.push(`<b>U.S. severe weather data.</b> The same 2° hazard-day grid as
      <a href="https://extremewx.org/scs/trends/scstrend_grid.html">the 2° climatology page</a>, from NOAA/NCEI Storm Events: for each box,
      the number of distinct days in the month with at least one qualifying report (summed over the months for a season
      or the ENSO year). June and July 1993, missing from the database itself,
      are dropped from those months rather than counted as quiet.`);
    li.push(`<b>Smoothing.</b> The maps (not the panels) use a Gaussian of sigma one box (2°), cut off at two boxes and
      normalized over the boxes present, as on the 2° page — applied to each year's map before compositing.`);
  }
  li.push(`<b>Panels.</b> The RONI panel shows every season since ${RONI?RONI.year0:1950}, with the chosen period shaded and
    one marker per ENSO year; the years actually used are filled and labeled. The panel under <i>Other advanced</i> shows the selected box
    (or, with none selected, the ${aggLabel()}) as one bar per year, colored by phase, with the two composite means.`);
  li.push(`<b>Map outlines.</b> Coastlines and country borders from Natural Earth 1:110m; first-level divisions
    (U.S. states, Canadian provinces, Indian states, …) from Natural Earth 1:10m admin-1, simplified, and used to name
    the place under the cursor. Boundaries are reference only and do not change what is computed.`);
  li.push(`<b>Color scales.</b> Fixed for ERA5 for a given averaging length (month, season or year), so the colors mean
    the same thing in every month and phase.
    For the count fields they follow the map on screen (the seasonal cycle is far too strong for one scale):
    the 98th percentile of climatology and the 95th of the size of the difference (percent or absolute), over the boxes drawn — so check the
    color bar when you change month.`);
  if(REG){ regMethods(li); for(let i=0;i<li.length;i++) li[i]=regWords(li[i]); }
  if(FCST&&RFC) li.unshift(`<b>The forecast.</b> NOAA CPC's
    <a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/outlook/" target="_blank" rel="noopener">official RONI outlook</a>
    (issued ${MFULL[+RFC.issued.slice(5)-1]} ${RFC.issued.slice(0,4)}; read ${RFC.fetched.slice(0,10)}) gives, for nine coming overlapping
    3-month seasons, the 5th–95th percentiles of the forecast RONI, set by a team of about ten forecasters from multi-model ensembles and
    the latest observations. This page takes the <b>median</b> (the 50th percentile, the most likely value) for the Dec–Feb that
    classifies each ENSO year, or the observed Dec–Feb once it is in the record, and maps every month of that ENSO year (June–May)
    with the strength page's regression at that value: the fitted value at that RONI minus the climatology of ${yearsSel().join('–')}.
    The months offered run from the current month to the center of CPC's last forecast season. The forecast's spread is shown in the
    RONI panel and quoted above the map, but the maps use the median only; to see a weaker or stronger outcome, use the
    <a href="ensoreg.html">strength page</a>. CPC updates the outlook on the second Thursday of each month (refetched by
    <code>build_enso_fcst.py</code>).`);
  return '<ol>'+li.map(x=>'<li>'+x+'</li>').join('')+'</ol>';
}
/* the regression page's Methods: the same list with the composite items rewritten */
function regMethods(li){
  const [a,b]=yearsSel();
  const rep=(head,html)=>{ const i=li.findIndex(x=>x.trimStart().startsWith(head)); if(i>=0) li[i]=html; };
  rep('<b>ENSO years.</b>',`<b>ENSO years and RONI.</b> An ENSO year is the twelve months from June of year 0 to May of year +1 — over that stretch an event
    typically grows through the boreal summer and autumn, peaks around December and decays through spring. Each year is placed by its
    <b>December–February</b> value of NOAA CPC's
    <a href="https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt" target="_blank" rel="noopener">Relative Oceanic Niño Index (RONI)</a>,
    used as published (two decimals), with no threshold and no episode rule: every year of the period enters, neutral years
    included. RONI is the Niño-3.4 sea-surface temperature anomaly <i>minus</i> the tropical-mean anomaly (rescaled), which CPC adopted
    in 2025 because the plain ONI is pushed upward by the warming of the whole tropical ocean. A year whose December–February
    has not happened yet is not used. The composite version of this page, which averages the years past a RONI threshold instead,
    is <a href="/enso/ensogrid" data-comp>here</a>.`);
  rep('<b>El Niño and La Niña maps.</b>',`<b>The regression maps.</b> Each box's values over the period are fitted by least squares,
    in one step, to <i>y = y<sub>0</sub> + a·(year − mean year) + b<sub>+</sub>·max(x, 0) + b<sub>−</sub>·min(x, 0)</i>, where x is the
    year's Dec–Feb RONI: two straight lines that meet at RONI 0, so El Niño and La Niña get their own slopes (a single straight line
    would make La Niña the exact mirror image of El Niño). The trend term is fitted <i>together</i> with RONI (<i>Trend: removed</i>,
    the default) or left out (<i>Trend: kept</i>); fitting it first and separately would hand part of the La Niña signal to the trend,
    since RONI itself has drifted toward La Niña over 1979–2025. The map at slider value v is the fitted value at v minus the
    climatology, the mean of all the years of the period (the composite page's reference too): b<sub>+</sub>·(max(v,0) − mean of
    max(x,0)) + b<sub>−</sub>·(min(v,0) − mean of min(x,0)). It is measured from the climatology rather than from the fitted value
    at RONI 0 because the two lines share that point: a curved El Niño response (rain on the Peru coast in only the strongest events,
    say) or noise in that point would otherwise leak into the La Niña map with El Niño's sign. At RONI 0 the map shows how the
    fitted neutral year differs from the climatology. Each slope rests mainly on the years on its own side, and the El Niño slope
    especially on the four years with RONI ≥ 2 (1982–83, 1991–92, 1997–98, 2015–16), so a weak-El Niño map is largely their pattern
    scaled down and can overstate what weak events do, especially for rain; the composite page at strength ≥ 0.5 shows weak and
    moderate events directly. Values of v beyond the strongest year of the period on that side extend the line past the record and
    are flagged under the map. Strength names (weak 0.5, moderate 1.0, strong 1.5, very strong 2.0 and up) follow RONI, which ranks
    some events differently from the ONI used in most news coverage (RONI puts 1991–92 among the very strong, 2023–24 at moderate).`);
  rep('<b>Significance.</b>',`<b>Significance.</b> The same cluster-based permutation test as the composite page
    (<a href="https://doi.org/10.1016/j.jneumeth.2007.03.024" target="_blank" rel="noopener">Maris &amp; Oostenveld 2007</a>), on the
    slope of the side shown. (1) Each box gets the t statistic of that slope (b<sub>+</sub> for El Niño, b<sub>−</sub> for La Niña;
    n − 3 degrees of freedom, one fewer with the trend). (2) Boxes with p &lt; 0.05 join neighboring boxes of the same sign
    (including diagonals) into patches, each scored by its <i>mass</i>, the sum of |t| × box area. (3) The years' RONI values are then
    shuffled at random across the years (1,000 times on the ERA5 grid, 2,000 on the tropical-cyclone and U.S. grids) and the whole fit,
    trend included, repeated, recording the heaviest patch anywhere on the map each time. (4) A patch is dotted if fewer than 5% of the
    shuffles produced a patch as heavy. The dots test the slope, the whole line, so they are the same at every strength on one side
    (a signal that is small at a weak strength is no less believable for it); RONI 0 has no slope and no dots. Shuffles are seeded from
    the settings, so the same settings give the same dots, and a patch whose chance is very close to 5% can fall on either side of the
    line. Shuffling treats years as exchangeable, which they are not quite: ENSO tends to alternate from one year to the next, and the
    maps share that rhythm, which makes the real chance of a spurious dotted patch about 6–9% rather than 5%. Water fluxes are not
    dotted where the climatology is below ${isSnow()?'0.05':'0.1'} mm/day (${isSnow()?'1.5':'3'} mm a month), nor count fields below 5% of their typical value. The p
    shown on hover is the box's own t-test of the slope.`);
  rep('<b>Reading the temperatures.</b>',`<b>Reading the temperatures.</b> Over the ocean, the 2 m air temperature anomaly is
    smaller than the sea-surface temperature anomaly beneath it (roughly 0.85 times). Two large volcanic eruptions, El Chichón
    (1982) and Pinatubo (1991), cooled the globe in two of the four strongest El Niño years (1982–83 and 1991–92). Because the El Niño
    line leans on those years, this lowers the fitted El Niño warming of the global and tropical mean: by about a third in Mar–May and
    about an eighth over the ENSO year.`);
  rep('<b>Panels.</b>',`<b>Panels.</b> The RONI panel shows every season since ${RONI?RONI.year0:1950}, with the period shaded and
    every ENSO year of ${a}–${b} marked at its Dec–Feb value. The panel under <i>Other advanced</i> plots the selected box (or, with
    none selected, the ${aggLabel()}) one dot per year against that year's RONI, with the two fitted lines and the map's value.`);
}

/* ------------------------------------------------------------ controls */
function syncControls(){
  const f=F();
  const tog=(id,on)=>{ const b=document.getElementById(id); b.classList.toggle('off',!on);
    b.querySelectorAll('select,input').forEach(e=>e.disabled=!on); };
  tog('unBox',!isCount()); tog('smBox',isCount());
  document.getElementById('unSel').value=S.un;
  /* the forecast page's own U.S. / Metric buttons (its Advanced settings are hidden; Dan 2026-11-13) */
  { const us=document.getElementById('unSeg'); if(us){ us.parentElement.classList.toggle('off',isCount());
      us.parentElement.title=isCount()?'Counts have no units to switch.':'';
      us.querySelectorAll('button').forEach(b=>{ const on=b.dataset.un===S.un; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); b.disabled=isCount(); }); } }
  /* "Show as" lives in the difference map's header; temperature is always a change in degrees */
  /* temperature: Absolute shown as chosen, % change grayed out (the stored choice
     is left alone, so precipitation etc. come back in whatever was picked there) */
  /* Climatology has no difference to show as anything: the whole control grays out */
  const pg=document.getElementById('pcSeg'), tmp=isTemp(), clim=S.mode==='clim';
  pg.parentElement.classList.toggle('off',clim);
  pg.parentElement.title=clim?'Applies to the El Niño and La Niña maps.':tmp?'Temperature is always shown as a change in degrees.':'';
  pg.querySelectorAll('button').forEach(b=>{ const on=b.dataset.pc===(tmp?'abs':S.pc);
    b.disabled=clim||(tmp&&b.dataset.pc==='pct'); b.classList.toggle('locked',!clim&&tmp&&on);
    b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  document.getElementById('smSel').value=S.sm; document.getElementById('dtSel').value=S.dt;
  if(!REG) document.getElementById('strSel').value=String(S.str);
  document.getElementById('sigChk').checked=!!S.sig;
  document.getElementById('ctChk').checked=!!S.ct;
  /* the climatology map is the plain average: strength, dots and the trend choice do not change it */
  ['strSel','sigChk','dtSel'].forEach(id=>{ const e=document.getElementById(id); if(!e) return;
    const box=e.closest('.fld')||e.closest('label'); e.disabled=clim;
    if(box) box.classList.toggle('off',clim); });
  if(FCST){
    /* the month buttons and the forecast line */
    const L=fcMonths(), seg=document.getElementById('fmSeg'), sseg=document.getElementById('fsSeg');
    seg.innerHTML=L.map(q=>`<button data-fm="${ymStr(q.y,q.m)}" title="${MFULL[q.m-1]} ${q.y}">${MONTHS[q.m-1]}<span class="yr">${q.y}</span></button>`).join('');
    if(sseg) sseg.innerHTML=fcSeasons().map(q=>`<button data-fm="${q.key}" title="${q.long}">${q.label}<span class="yr">${q.yr}</span></button>`).join('');
    document.querySelectorAll('#fmSeg button,#fsSeg button').forEach(b=>{ const on=b.dataset.fm===S.fm; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on);
      b.onclick=()=>{ S.fm=b.dataset.fm; refresh(); }; });
    const o=FCO, nt=document.getElementById('fcNote');
    if(o){ const ph=o.x>=0.5?'El Niño':o.x<=-0.5?'La Niña':'', cls=o.x>0?'ph-en':'ph-ln';
      const isd=o.from||RFC.issued, yy=`${o.Y}–${String(o.Y+1).slice(2)}`, iss=`${MFULL[+isd.slice(5)-1]} ${isd.slice(0,4)}`;
      /* one plain sentence (Dan, 2026-11-13); the ranges are in the RONI panel further down */
      const word=Math.abs(o.x)<0.5-1e-9?'neutral year':`${roWord(o.x)} ${o.x>0?'El Niño':'La Niña'}`;
      nt.innerHTML = (o.obs
        ? `Maps are based on the observed ${esc(word)} of ${yy} (<b class="${cls}">${roTxt(o.x)}</b>, RONI DJF).`
        : `Maps are based on the current <a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/outlook/" target="_blank" rel="noopener">official forecast</a> `+
          `of a ${esc(word)} (<b class="${cls}">${roTxt(o.x)}</b>, RONI DJF).`)+
        (fcStale()?' <span class="stale">NOAA issues a new forecast on the second Thursday of each month; this one may have been replaced.</span>':''); }
    document.querySelectorAll('#phSeg button').forEach(b=>{ const on=b.dataset.ph===(S.mode==='clim'?'clim':'reg');
      b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  } else if(REG){
    /* the RONI slider and its readout; Difference / Climatology */
    document.getElementById('roRange').value=String(S.ro);
    const rv=document.getElementById('roVal'), ex=roExtremes(windowYears());
    const far=(S.ro>0&&ex.hi&&S.ro>ex.hi.x+1e-9)||(S.ro<0&&ex.lo&&S.ro<ex.lo.x-1e-9);
    const fitOK=Math.min(windowYears().filter(w=>w.x>0).length,windowYears().filter(w=>w.x<0).length)>=3;
    rv.innerHTML=roSpan(S.ro)+(far&&fitOK?' <span class="rofar">beyond the record</span>':'')+(S.mode==='clim'?' <span class="rofar">(map shows the climatology)</span>':'');
    rv.classList.toggle('dim',S.mode==='clim');
    document.getElementById('roRange').setAttribute('aria-valuetext',roName(S.ro));
    document.querySelectorAll('#phSeg button').forEach(b=>{ const on=b.dataset.ph===(S.mode==='clim'?'clim':'reg');
      b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
    document.getElementById('roWrap').classList.toggle('dim',S.mode==='clim');
  } else {
  /* Compare with: all years (climatology) or neutral years; moot for El Nino - La Nina and Climatology */
  const bs=document.getElementById('baseSeg'), bmoot=S.ph==='enln'||S.mode==='clim';
  bs.parentElement.classList.toggle('off',bmoot);
  bs.parentElement.title='What the El Niño and La Niña maps are measured against. All years: the climatology, which includes '+
    'the El Niño and La Niña years themselves, so the two maps are close mirror images by construction. Neutral years: only '+
    'the years with no El Niño or La Niña event at all (Dec–Feb RONI within ±0.5°C), so El Niño and La Niña are measured '+
    `independently and asymmetries can show, but the baseline is small (${nNeutral(1979)} years since 1979, ${nNeutral(2000)} since 2000) and noisier.`;
  bs.querySelectorAll('button').forEach(b=>{ const on=b.dataset.base===S.base;
    b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); b.disabled=bmoot; });
  /* Show: El Nino / La Nina / Climatology; El Nino - La Nina appears only when the
     Advanced "compare" box is ticked */
  const shown=S.mode==='clim'?'clim':S.ph;
  document.querySelectorAll('#phSeg button').forEach(b=>{ b.classList.toggle('on',b.dataset.ph===shown);
    b.setAttribute('aria-pressed',b.dataset.ph===shown); });
  document.body.classList.toggle('cmp',S.ph==='enln');
  document.getElementById('cmpChk').checked=S.ph==='enln';
  }

  /* period buttons, labeled with the years they give for this field */
  document.querySelectorAll('#perSeg button').forEach(b=>{ const on=b.dataset.per===S.per;
    const a=Math.max(PERIOD_START[b.dataset.per],DS.ey0);
    if(b.dataset.per!=='custom') b.textContent=`${a}–${DS.ey1}`;
    b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  document.body.classList.toggle('custom-period',S.per==='custom');
  const [a,b]=yearsSel(), i0=document.getElementById('y0In'), i1=document.getElementById('y1In');
  i0.min=i1.min=DS.ey0; i0.max=i1.max=DS.ey1; i0.value=a; i1.value=b;
  document.getElementById('fldSel').value=S.f+':'+menuItem()[1];
  { const r=document.getElementById('mRange'); r.value=S.mi; const m=MSEQ[S.mi]; r.setAttribute('aria-valuetext',MFULL[m-1]+(m>=6?' (year 0)':' (year +1)')); }
}
function writeHash(){
  const p=new URLSearchParams();
  if(SCI&&REG) p.set('view','reg');
  p.set('f',S.f); if(S.thr) p.set('t',S.thr);
  if(FCST){ if(S.mode==='clim') p.set('ph','clim'); if(S.fm) p.set('mo',S.fm); }
  else if(REG){ if(S.mode==='clim') p.set('ph','clim'); p.set('r',S.ro); }
  else { p.set('ph',S.mode==='clim'?'clim':S.ph); p.set('s',S.str);
    if(S.mode==='clim'&&S.ph!=='en') p.set('cp',S.ph); }       // the phase to return to from Climatology
  if(!FCST) p.set('m',S.av==='mon'?MSEQ[S.mi]:S.av);
  if(S.per==='custom'){ const [a,b]=yearsSel(); p.set('p',a+'-'+b); }
  else if(S.per!==defaultPer()) p.set('p',S.per);
  if(S.dt!=='on') p.set('dt',S.dt);
  if(S.pc!=='pct') p.set('pc',S.pc);
  if(S.un!=='F') p.set('u',S.un);
  if(S.sm!=='on') p.set('sm',S.sm);
  if(!S.sig) p.set('sg','0');
  if(S.ct) p.set('ct','1');
  if(S.base==='neu'&&!REG) p.set('b','neu');
  if(S.pt) p.set('c',S.pt[0].toFixed(2)+','+S.pt[1].toFixed(2));
  if(S.theme!=='light') p.set('k',S.theme);
  if(mapA){ const c=mapA.getCenter(); p.set('v',c.lat.toFixed(2)+','+c.lng.toFixed(2)+','+mapA.getZoom()); }
  try{ history.replaceState(null,'','#'+p.toString()); }catch(e){}
}
/* with no choice made yet: the units of where the visitor is, from the browser's time zone (no location
   prompt needed), else its language's region; U.S. units when neither says (Dan, 2026-11-13; same rule as ensolocal) */
function unitsAuto(){
  try{ const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';
    if(tz&&!/^(UTC|GMT|Etc\/)/.test(tz))
      return /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Boise|Detroit|Menominee|Indianapolis|Louisville|Fort_Wayne|Knox_IN|Shiprock|Atka|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Puerto_Rico)|Pacific\/(Honolulu|Guam|Saipan|Pago_Pago)|US\/.+)$/.test(tz)?'us':'metric';
  }catch(e){}
  const l=(navigator.language||'').toUpperCase(); return !l||/-US$/.test(l)||!/-/.test(l)?'us':'metric';
}
function readHash(){
  { const u=FCST?null:unitsSaved(); if(u==='F'||u==='C') S.un=u; else S.un=unitsAuto()==='us'?'F':'C'; }   // forecast page: the country's units every visit (Dan 2026-11-15)   // the last choice, also when the link has no settings
  if(!location.hash) return null;
  const p=new URLSearchParams(location.hash.slice(1));
  if(p.get('f')&&FIELDS.some(f=>f.k===p.get('f'))) S.f=p.get('f');
  if(p.get('t')) S.thr=Math.max(0,+p.get('t')||0);
  S.thr=menuItem()[1];                                  // only menu combinations exist
  if(FCST){ if(/^\d{4}-(\d{2}|djf|mam)$/.test(p.get('mo')||'')) S.fm=p.get('mo'); }
  else if(REG){ if(p.get('ph')==='clim') S.mode='clim';
    const rq=p.get('r'), r=parseFloat(rq);
    if(rq&&isFinite(r)) S.ro=Math.max(-2.5,Math.min(2.5,Math.sign(r)*Math.round(Math.abs(r)*2)/2)); }
  else {
  if(['en','ln','enln'].includes(p.get('ph'))){ S.ph=p.get('ph'); S.mode='diff'; }
  else if(p.get('ph')==='clim'){ S.mode='clim'; if(['ln','enln'].includes(p.get('cp'))) S.ph=p.get('cp'); }
  if([0.5,1,1.5].includes(parseFloat(p.get('s')))) S.str=parseFloat(p.get('s'));
  }
  const mq=p.get('m');
  if(mq && AVGS.some(a=>a.k===mq&&a.k!=='mon')) S.av=mq;
  else if(mq && MSEQ.includes(+mq)){ S.av='mon'; S.mi=MSEQ.indexOf(+mq); }
  /* p=recent, or p=YYYY-YYYY for a custom range. Older links always carried a range:
     one that is just a preset (1979/1980-2025, 2000-2025) opens as that preset */
  const pq=p.get('p');
  if(pq==='recent'||pq==='all') S.per=pq;
  else if(pq){ let [a,b]=pq.split('-').map(Number); if(a&&b&&a>b) [a,b]=[b,a];
    /* only a range that IS the preset for this field is read as the preset (a custom
       1980-2025 on an ERA5 field, or 1955-2025 on hail, stays custom) */
    const f0=FIELDS.find(x=>x.k===S.f), a0=f0&&f0.src==='tc'?1980:1979, bEnd=2025;
    if(a&&b){ if(b>=bEnd&&a===a0) S.per='all'; else if(b>=bEnd&&a===2000) S.per='recent';
      else { S.per='custom'; S.y0=a; S.y1=b; } } }
  if(p.get('dt')==='off') S.dt='off';
  if(p.get('pc')==='abs') S.pc='abs'; else if(p.get('pc')==='pct') S.pc='pct';
  { const u=p.get('u')||(FCST?null:unitsSaved()); if(u==='F'||u==='C') S.un=u; }   // a link's units, else the last choice (not on the forecast page)
  if(p.get('sm')==='off') S.sm='off';
  if(p.get('sg')==='0') S.sig=0;
  if(p.get('ct')==='1') S.ct=1;
  if(p.get('b')==='neu'&&!REG) S.base='neu';
  if(p.get('c')){ const [la,lo]=p.get('c').split(',').map(Number); if(isFinite(la)&&isFinite(lo)&&Math.abs(la)<=90&&Math.abs(lo)<=540) S.pt=[la,lo]; }
  if(p.get('k')==='light'||p.get('k')==='dark') S.theme=p.get('k');
  return p.get('v');
}
function fileStem(){
  return ((FCST?'ensofcst_':REG?'ensoreg_':'ensogrid_')+S.f+'_'+(FCST?S.fm:REG?'r'+S.ro:S.ph)+'_'+(S.av==='mon'?MONTHS[MSEQ[S.mi]-1]:S.av)+'_'+yearsSel().join('-')).toLowerCase();
}
function dl(blob,name){
  const u=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=u; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function exportPNG(){
  /* both panels, stacked, whether or not "Other advanced" is open */
  const img=new Image(), scale=2, L0=panelLayout(), gap=16, h1=L0.roni[3];
  const LO={W:L0.W,H:h1+gap+L0.box[3]};
  const m='<?xml version="1.0" encoding="UTF-8"?>'+
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LO.W}" height="${LO.H}" viewBox="0 0 ${LO.W} ${LO.H}">`+
    `<rect width="${LO.W}" height="${LO.H}" fill="${T().bg}"/>`+
    document.getElementById('cardRoni').innerHTML+
    `<g transform="translate(0,${h1+gap})">`+document.getElementById('cardBox').innerHTML+'</g></svg>';
  const url=URL.createObjectURL(new Blob([m],{type:'image/svg+xml;charset=utf-8'}));
  img.onload=()=>{ const cv=document.createElement('canvas'); cv.width=LO.W*scale; cv.height=LO.H*scale;
    const c=cv.getContext('2d'); c.fillStyle=T().bg; c.fillRect(0,0,cv.width,cv.height);
    c.drawImage(img,0,0,cv.width,cv.height);
    cv.toBlob(bb=>{ dl(bb,fileStem()+'.png'); URL.revokeObjectURL(url); }); };
  img.onerror=()=>{ URL.revokeObjectURL(url); alert('PNG export failed.'); };
  img.src=url;
}

async function setMonth(mi){ S.av='mon'; S.mi=(mi+NM)%NM; document.getElementById('mRange').value=S.mi; await refresh(); }
function wire(){
  const fs=document.getElementById('fldSel');
  MENU.forEach(g=>{ const og=document.createElement('optgroup'); og.label=g.g; fs.appendChild(og);
    g.items.forEach(([k,t,lab])=>{ const o=document.createElement('option'); o.value=k+':'+t; o.textContent=lab; og.appendChild(o); }); });
  fs.value=S.f+':'+menuItem()[1];
  fs.onchange=e=>{ const prev=F().src, [k,t]=e.target.value.split(':'); S.f=k; S.thr=+t;
    if(F().src!==prev){
      /* each source opens on its own default period, unless one was chosen */
      if(S.per===defaultPer(FIELDS.find(x=>x.src===prev))) S.per=defaultPer();
    }
    /* the average (year, season or month) is never changed by switching variable */
    refresh(); };
  document.querySelectorAll('#phSeg button').forEach(b=>b.onclick=()=>{
    if(b.dataset.ph==='clim') S.mode='clim'; else { S.mode='diff'; if(!REG) S.ph=b.dataset.ph; }
    refresh(); });
  if(FCST){ /* month buttons are wired as they are drawn (syncControls) */ }
  else if(REG){
    /* the RONI slider: dragging it shows the difference map, from Climatology too */
    const rr=document.getElementById('roRange');
    rr.oninput=e=>{ const v=Math.round(+e.target.value*2)/2; if(v===S.ro&&S.mode!=='clim') return; S.ro=v; S.mode='diff'; refresh(); };
    document.querySelectorAll('#roTicks span').forEach(s=>s.onclick=()=>{ S.ro=+s.dataset.v; S.mode='diff'; refresh(); });
  } else {
  document.getElementById('cmpChk').onchange=e=>{ S.ph=e.target.checked?'enln':'en'; S.mode='diff'; refresh(); };
  document.getElementById('strSel').onchange=e=>{ S.str=+e.target.value; refresh(); };
  }
  document.querySelectorAll('#perSeg button').forEach(b=>b.onclick=()=>{
    /* Custom opens on the range on screen, so nothing changes until a year is edited */
    if(b.dataset.per==='custom'&&S.per!=='custom'){ const [a,c]=yearsSel(); S.y0=a; S.y1=c; }
    S.per=b.dataset.per; refresh(); });
  /* Custom From/To: an empty or non-numeric entry is ignored; the stored range is always the
     normalized one on screen, so a later edit never meets a stale hidden value */
  const perEdit=(k,e)=>{ const v=parseInt(e.target.value,10);
    if(isFinite(v)){ S[k]=v; const [a,c]=yearsSel(); S.y0=a; S.y1=c; } refresh(); };
  document.getElementById('y0In').onchange=e=>perEdit('y0',e);
  document.getElementById('y1In').onchange=e=>perEdit('y1',e);
  document.getElementById('dtSel').onchange=e=>{ S.dt=e.target.value; refresh(); };
  document.querySelectorAll('#pcSeg button').forEach(b=>b.onclick=()=>{ S.pc=b.dataset.pc; refresh(); });
  document.getElementById('unSel').onchange=e=>{ S.un=e.target.value; unitsSave(); refresh(); };
  document.querySelectorAll('#unSeg button').forEach(b=>b.onclick=()=>{ S.unClicked=true; if(S.un===b.dataset.un) return; S.un=b.dataset.un; unitsSave(); refresh(); });
  document.getElementById('smSel').onchange=e=>{ S.sm=e.target.value; refresh(); };
  document.getElementById('sigChk').onchange=e=>{ S.sig=e.target.checked?1:0; refresh(); };
  document.getElementById('ctChk').onchange=e=>{ S.ct=e.target.checked?1:0; refresh(); };
  if(!REG) document.querySelectorAll('#baseSeg button').forEach(b=>b.onclick=()=>{ S.base=b.dataset.base; refresh(); });
  document.getElementById('usBtn').onclick=()=>fullView();
  document.getElementById('resetBtn').onclick=()=>{ if(location.hash) history.replaceState(null,'',location.pathname+(SCI&&REG?'#view=reg':'')); location.reload(); };
  document.getElementById('themeBtn').onclick=function(){
    S.theme=S.theme==='dark'?'light':'dark';
    applyTheme(); addRefLayers(); STATS=null; refresh(); };
  { const pb=document.getElementById('pngBtn'); if(pb) pb.onclick=exportPNG; }
  { const a=document.getElementById('dlMap'), b=document.getElementById('dlAll');
    if(a) a.onclick=()=>dlCSV(S.f,a); if(b) b.onclick=()=>dlCSV('all',b);
    const c=document.getElementById('dlCopy');
    if(c) c.onclick=()=>{ const o=location.origin.includes('elninolanina')?location.origin:'https://elninolanina.org';
      const t=`El Niño / La Niña forecast data from elninolanina.org (the numbers behind the forecast maps, free to reuse with credit).\n`+
        `File list, updated monthly: ${o}/enso/data/forecast/index.json\n`+
        `What every field means, units, how to find a location, and a Python example: ${o}/enso/data/forecast/README.md\n`;
      const s0=c.textContent, done=ok=>{ c.textContent=ok?'Copied':'Copy failed'; setTimeout(()=>c.textContent=s0,ok?1500:3000); };
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>done(true),()=>done(false)); else done(false); }; }
  document.getElementById('linkBtn').onclick=function(){ writeHash(); const btn=this, s0=btn.textContent;
    const done=ok=>{ btn.textContent=ok?'Copied':'Copy failed: use the address bar'; setTimeout(()=>btn.textContent=s0,ok?1200:3000); };
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(()=>done(true),()=>{ try{ prompt('Copy this link:',location.href); }catch(e){} done(false); });
    else { try{ prompt('Copy this link:',location.href); }catch(e){} done(false); } };
  /* averaging: ENSO year, a season, or a single month */
  document.querySelectorAll('#avSeg button').forEach(b=>b.onclick=()=>{ S.av=b.dataset.av; refresh(); });
  /* month strip */
  const tk=document.getElementById('mTicks');
  MSEQ.forEach((m,i)=>{ const s=document.createElement('span');
    s.innerHTML=`<span class="mf">${MONTHS[m-1]}</span><span class="mi">${MONTHS[m-1][0]}</span><span class="yr">${m>=6?'(0)':'(+1)'}</span>`;
    s.onclick=()=>{ setMonth(i); }; tk.appendChild(s); });
  const rg=document.getElementById('mRange');
  rg.oninput=e=>{ setMonth(+e.target.value); };
  document.getElementById('mPrev').onclick=()=>{ setMonth(S.mi-1); };
  document.getElementById('mNext').onclick=()=>{ setMonth(S.mi+1); };
}
function applyTheme(){
  document.documentElement.dataset.theme=S.theme;
  document.getElementById('themeBtn').textContent=S.theme==='dark'?'Light':'Dark';
  /* light: the stylesheet's sky background (2026-11-13); dark: the plain theme colour */
  const lt=S.theme!=='dark';
  document.documentElement.style.background=lt?'':T().bg; document.body.style.background=lt?'':T().bg;
}

async function init(){
  if(typeof L==='undefined'||typeof topojson==='undefined'){
    document.getElementById('msg').textContent='Could not load the map library from unpkg.com. Check your connection, '+
      'or try again in a few minutes.';
    return;
  }
  if(FCST){ document.body.classList.add('fcst');
    const b=document.querySelector('#phSeg button[data-ph="reg"]'); if(b){ b.textContent='Expected change';
      b.title='What past years at the forecast strength suggest for this month, minus the average year (the climatology)'; } }
  if(REG){ document.body.classList.add('reg');
    const tt=(sel,s)=>{ const e=document.querySelector(sel); if(e) e.title=s; };
    tt('#sigChk',''); tt('label.chk:has(#sigChk)','Dot the patches of boxes where the fitted El Niño (or La Niña) slope is significant: each box at p < 0.05 (t-test on the slope), and the patch as a whole stronger than chance (permutation test; see Methods)');
    tt('.fld:has(#dtSel)','Fit a linear trend over the period along with RONI, so the warming trend, or a reporting trend, is not read as an ENSO signal.');
    tt('#smBox','A Gaussian blur of one grid box, applied to each year’s map before the fit.'+(FCST?'':' Maps only; the panels below are never smoothed.')); }
  const v=readHash();
  /* the forecast page refines the time-zone guess with the visitor's country from Cloudflare (as the home page does):
     U.S. units in the U.S. and its territories, metric elsewhere; not when a link set the units or after a click */
  if(FCST&&!/[#&]u=/.test(location.hash)&&/^https?:$/.test(location.protocol))
    fetch('/cdn-cgi/trace',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(s=>{
      const m=/^loc=([A-Z]{2})$/m.exec(s||''); if(!m||S.unClicked) return;
      const un=/^(US|PR|GU|VI|AS|MP|UM)$/.test(m[1])?'F':'C';
      if(un!==S.un){ S.un=un; if(DS) refresh(); } }).catch(()=>{});
  if(!S.per) S.per=defaultPer();
  applyTheme();
  wire();
  try{
    const [roni,world]=await Promise.all([
      fetch(ENSO_BASE+'data/roni.json').then(r=>{ if(!r.ok) throw new Error('could not fetch data/roni.json'); return r.json(); }),
      fetch(ENSO_BASE+'geo/countries-110m.json').then(r=>{ if(!r.ok) throw new Error('could not fetch the coastlines'); return r.json(); })]);
    RONI=roni; WORLD=world;
    if(FCST) RFC=await fetch(ENSO_BASE+'data/roni_fcst.json',{cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error('could not fetch the CPC forecast (data/roni_fcst.json)'); return r.json(); });
  } catch(err){ document.getElementById('msg').textContent='Could not load: '+err.message; return; }
  document.getElementById('body').style.display='';
  mapA=makeMap('mapMain',true);
  if(FCST) document.getElementById('mapMain').setAttribute('aria-label','Map. Hover or tap to read a box; click a box to keep its readout up.');
  /* give the map a view at once: the outline layers (and a shared link's selected box)
     can be added before the first refresh fits the view, and Leaflet throws on a map
     without one (shared links with a box selected used to open blank) */
  fullView();
  /* Leaflet re-measures its maps on a window resize only; a map whose box changes
     size for any other reason (a scrollbar appearing, the guidance text reflowing)
     would keep painting tiles for its old size. */
  if('ResizeObserver' in window){
    const ro=new ResizeObserver(()=>{ mapA.invalidateSize({pan:false}); });
    ro.observe(document.getElementById('mapMain')); }
  wireHover(mapA,'tipA');
  addRefLayers();
  /* state / province lines worldwide, fetched once the maps are up */
  gzFetch(ENSO_BASE+'geo/admin1-10m.json.gz').then(t=>{ setAdmin1(t); addRefLayers(); if(DS) drawSelection(); drawPanels(); }).catch(()=>{});
  await refresh();
  if(v){ const [la,lo,z]=v.split(',').map(Number);
    if(isFinite(la)&&isFinite(lo)&&isFinite(z)){ syncing=true; mapA.setView([la,lo],z,{animate:false});
      syncing=false; writeHash(); } }
  /* a link with a place but no view (from the location page): open zoomed in around the place,
     about continent-wide, instead of on the whole world. The U.S. maps are already that size. */
  else if(S.pt) zoomToPt();
  if(FCST) wirePlaceSearch();
  mapA.on('moveend',writeHash);
  /* a link pasted into a tab already on this page changes only the hash: reload so it
     opens exactly as shared (the page itself only ever uses replaceState, which does not
     fire hashchange) */
  window.addEventListener('hashchange',()=>location.reload());
  mapA.on('zoomend',a1Zoom);
  PANELW=panelLayout().W;
}
/* page-level const/let are not reachable from a test harness's eval; expose the
   few accessors the offline checks need */
window.__enso={S,get DS(){return DS;},get CUR(){return CUR;},classify,seriesStats,windowYears,yearsSel,
  boxSeries,refresh,cellAt,MSEQ,AVGS,curKey};
init();

// Leaflet focuses the map itself on a click, which Chrome then outlines as if it were keyboard focus.
// Hide that outline for mouse/touch; Tab removes the flag so keyboard users still see it.
document.addEventListener('pointerdown',e=>{const m=e.target.closest&&e.target.closest('.leaflet-container'); if(m) m.classList.add('ptrfocus');},true);
document.addEventListener('keydown',e=>{if(e.key==='Tab') document.querySelectorAll('.ptrfocus').forEach(x=>x.classList.remove('ptrfocus'));},true);
