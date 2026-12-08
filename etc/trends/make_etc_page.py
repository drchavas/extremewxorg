"""Derive etc/trends/etctrend.html from tc/trends/tctrend.html (one-off; kept for the record).

    python3 make_etc_page.py <tctrend.html> <etctrend.html>

Each replacement must match exactly once, so a change to the TC page that moves one of
these anchors fails loudly instead of silently producing a half-converted page.
"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()


def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (a[:90], c)
    s = s.replace(a, b)


def cut(a, b, new):
    """Replace everything from anchor a up to (not including) anchor b."""
    global s
    assert s.count(a) == 1 and s.count(b) == 1, (a[:60], s.count(a), b[:60], s.count(b))
    i, j = s.index(a), s.index(b)
    assert i < j
    s = s[:i] + new + s[j:]


# ------------------------------------------------------------------ head / header
# the TC page lost its red banner for an EXPERIMENTAL tag (2026-12-08); this page keeps a banner
rep('<header>\n', '<div class="alertbar">⚠ <b>EXPERIMENTAL: still a work in progress, working through kinks.</b></div>\n<header>\n')   # Dan, 2026-11-28
rep('<title>Tropical Cyclone Climatology and Trends</title>',
    '<title>Extratropical Cyclone Climatology and Trends (draft)</title>')
rep('<meta name="description" content="One-frame climatology, trend map, zonal trend profile and annual series of global tropical cyclone activity from IBTrACS.">',
    '<meta name="description" content="One-frame climatology, trend map, zonal trend profile and annual series of global extratropical cyclone activity from ERA5 cyclone tracks (draft).">\n<meta name="robots" content="noindex">')
rep('<h1>Tropical Cyclone Climatology and Trends <span class="beta">EXPERIMENTAL &mdash; beta version, in testing</span></h1>',
    '<h1>Extratropical Cyclone Climatology and Trends <span class="draft">DRAFT</span></h1>')
# the description lives in the "About this page" box (since 2026-12-08); the draft note stays in the header
cut('The page displays five plots for the selected field and basin:', '</p>\n    <p id="hmeta"></p>',
    '''Where extratropical cyclones (mid-latitude storms) travel, where that is changing, how
     the change is distributed with latitude, and how a region's total has evolved — in one frame.
     Pick a field, a central-pressure threshold, a region and a period.
     <b>Click a region on the global map to zoom into it</b>, or use &ldquo;&larr; Global&rdquo; to come back.
     <a href="../../tc/trends/tctrend.html">Tropical cyclones?</a>''')
rep(' Special thanks to Aniket Dev Roy and Dr. Aaron Kruskie for developing the analyses for the initial foundation of this site.', '')
rep('  <div class="hmeta"><span class="dataupd">',
    '''  <div class="draftnote"><b>Draft.</b> Built from a preliminary global cyclone-track database
     (ERA5, 1980–2025), published on Zenodo as a preliminary version
     (<a href="https://doi.org/10.5281/zenodo.24758556">v2026.11</a>) and not yet peer reviewed. Numbers may change.</div>
  <div class="hmeta"><span class="dataupd">''')
# the TC page's stamp changes with every data update (update_stamps.py), so match any date
import re
_m = re.findall(r'<span class="dataupd">Data last updated [^<]*</span>', s)
assert len(_m) == 1, _m
s = s.replace(_m[0], '<span class="dataupd" id="dataupd"></span>')
rep('''  header{padding-bottom:10px}
''', '''  header{padding-bottom:10px}
  h1 .draft{font-size:12px;font-weight:700;letter-spacing:.06em;vertical-align:middle;
            padding:2px 7px;border-radius:5px;margin-left:8px;color:#1a1200;background:#ffd24a}
  .draftnote{margin:6px 0 2px;font-size:12.5px;line-height:1.45;color:var(--text,#e6edf3);
             border-left:3px solid #ffd24a;padding:4px 10px;background:rgba(255,210,74,.08)}
''')
# no lifecycle stages here: keep the element (the shared code fills it) but hide it
rep('<div class="fld" title="Which IBTrACS lifecycle stages',
    '<div class="fld" hidden title="Which IBTrACS lifecycle stages')  # then display:none below
rep('''<div class="fld" title="A cell is grayed out unless at least this many years actually contain a storm.">''',
    '''<div class="fld" title="A cell is grayed out unless at least this many years actually contain a cyclone.">''')

rep('''   Tropical cyclone climatology and trends
''', '''   Extratropical cyclone climatology and trends (draft) -- derived from
   tc/trends/tctrend.html by make_etc_page.py; the reduction, statistics and
   drawing code are the TC page's, unchanged.  Data: build_etc_trends.py.
''')

# ------------------------------------------------------------------ defaults
cut('/* The record starts in 1980 but opens on 1990.', 'const DEFAULT_Y0 = 1990;',
    '/* ERA5 is one consistent reanalysis from 1980, so the page opens on the whole record. */\n')
rep('const DEFAULT_Y0 = 1990;', 'const DEFAULT_Y0 = 1980;')
rep("const S={v:'density',stat:'mean',thr:'ts',basin:'GL',y0:1980,y1:2024,\n         minPlot:1,units:'kt',runits:'nmi',stage:'tset',smooth:'on',theme:'dark'};",
    "const S={v:'density',stat:'mean',thr:'all',basin:'GL',y0:1980,y1:2025,\n         minPlot:1,units:'kt',runits:'nmi',stage:'all',smooth:'on',theme:'dark'};")
rep("  if(S.stage!=='tset') p.set('g',S.stage);", "  if(S.stage!=='all') p.set('g',S.stage);")

# ------------------------------------------------------------------ fields
cut('  ace:    {key:\'ace\',label:\'ACE\',', '  pmin:   {key:\'pmin\',label:\'Minimum pressure\',',
    '''  pace:   {key:'pace',label:'PACE (pressure deficit)',
           unit:'10⁴ hPa²',short:'PACE',qty:'PACE',
           stats:[{k:'mean',label:'Mean'}],
           desc:'Pressure-deficit activity: the sum of (1010 hPa − P)² over every 6-hourly '+
                'position with central pressure P below 1010 hPa, in 10⁴ hPa² — the same index '+
                'as on the tropical-cyclone page. It grows with how many cyclones there were and '+
                'how long-lived and how deep they were.'},
''')
rep('''  pmin:   {key:'pmin',label:'Minimum pressure',
           unit:'mb',short:'Pmin',''', '''  pmin:   {key:'pmin',label:'Central pressure',
           unit:'hPa',short:'Pmin',''')
rep("           desc:'Central pressure at the best-track positions in the cell.'}",
    "           desc:'Central sea-level pressure of the cyclone at the 6-hourly track positions in the cell (ERA5).'}")
rep('''           desc:'Storm-days: 6-hourly best-track positions divided by four, so a storm '+
                'that lingers in a box counts for more than one that races through.'},''',
    '''           desc:'Cyclone-days: 6-hourly track positions divided by four, so a cyclone '+
                'that lingers in a box counts for more than one that races through.'},''')
rep('''           desc:'Each cyclone counted once per box per year, however long it stayed. '+''',
    '''           desc:'On the maps: distinct cyclones per year passing within 555 km (a 5° spherical cap) '+
                'of the box centre, however long they stayed. In the region series: distinct cyclones '+
                'with a position in the region. Counted from the hourly positions. '+''')
rep("""    [['vmax','hv'],['size','hr'],['pmin','hp']].forEach(([v,h])=>{""",
    """    [['pmin','hp']].forEach(([v,h])=>{""")

# ------------------------------------------------------------------ regions
cut('function basinAt(lon,lat){', '/* The outline of a basin,',
    '''/* Regions are groups of IPCC AR6 reference regions assigned cell by cell, not
   boxes, so the region under the pointer is the region of the cell under it. */
function basinAt(lon,lat){
  lon=((lon%360)+360)%360;
  const li=Math.floor((lat+90)/GRID), ki=Math.floor(lon/GRID)%NLON;
  if(li<0||li>=NLAT) return null;
  const j=IX.cell_region[li*NLON+ki];
  return j==null ? null : BKEYS[j];
}
''')

# ------------------------------------------------------------------ figure layout:
# the globe is 180 deg tall here, not 120, so the two map rows grow by 170 px each
rep('const W=1520, H=1892;', 'const W=1520, H=2232;')
rep("  svg+=mapPanel(40,88,1440,430,'Climatology',", "  svg+=mapPanel(40,88,1440,600,'Climatology',")
rep("  svg+=mapPanel(40,538,1440,430,'Trend',", "  svg+=mapPanel(40,708,1440,600,'Trend',")
rep('''  svg+=annualPanel(40,988,720,400);
  svg+=seasonalPanel(780,988,720,400);
  svg+=monthlyPanel(40,1408,1440,440);''', '''  svg+=annualPanel(40,1328,720,400);
  svg+=seasonalPanel(780,1328,720,400);
  svg+=monthlyPanel(40,1748,1440,440);''')
rep("""           'IBTrACS synoptic best-track positions, USA (NHC/JTWC) 1-min winds'+
           '  ·  '+(S.v==='ace'||S.v==='pace'?'tropical + subtropical (ACE definition)':esc(stageSpec().label.toLowerCase()))+""",
    """           'ERA5 cyclone tracks (TempestExtremes), 6-hourly positions, ETC filter applied'+
           '  ·  DRAFT data'+""")
rep("""  svg+=txt(40,H-26,'Data: NOAA IBTrACS v04r01 · figure © '+new Date().getFullYear()+""",
    """  svg+=txt(40,H-26,'Data: draft global ETC tracks from ERA5 (TempestExtremes) · figure © '+new Date().getFullYear()+""")

# ------------------------------------------------------------------ context notes
cut('function contextNotes(){', '/* Click a basin on the global map to drop into it.',
    '''function contextNotes(){
  const out=[];
  if(['ANT','CAS','WNA','SSA','ARC'].includes(S.basin))
    out.push('<b>Much of this region is high terrain.</b> Positions over ground at 1,500 m or '+
      'higher are left out (sea-level pressure there is an extrapolation, and lows found there '+
      'are often artefacts), so the plateau and mountain cells here are empty or thin by '+
      'construction, not because cyclones avoid them.');
  if(S.basin==='TRO')
    out.push('<b>The Tropics region is mostly what the ETC filter leaves behind:</b> monsoon '+
      'depressions, heat lows and the equatorward ends of mid-latitude tracks. Tropical cyclones '+
      'and tracks that never reach 30° are removed, but monsoon and heat lows that do reach 30° '+
      'are not.');
  if(S.v==='pmin' && ['GL','NH','SH'].includes(S.basin))
    out.push('<b>A hemispheric or global '+esc(qtyLabel())+' mixes regions.</b> If the share of '+
      'positions shifts between regions with different typical depths, it moves even when no '+
      'region changes. Compare regions individually before reading a trend.');
  return out;
}

''')

# ------------------------------------------------------------------ methods
rep("  const cover=(IX.sources.usa.coverage*100).toFixed(0);\n", "")
cut("  return '<h2>Methods</h2>'+", "  h('Trends', '<p>Every slope on this page",
    r"""  const F=(IX.meta&&IX.meta.filter)||{};
  const N=x=>x!=null?x.toLocaleString('en-US'):'?';
  const regs=IX.basins.filter(b=>b.ar6).map(b=>'<b>'+esc(b.name)+'</b> ('+b.ar6.join(', ')+')').join('; ');
  return '<h2>Methods</h2>'+
  '<p class="lede">Everything below is computed from the track files by '+
    '<code>build_etc_trends.py</code>, which re-uses the aggregation code of the '+
    '<a href="../../tc/trends/tctrend.html">tropical-cyclone page</a>; this page itself only '+
    're-reduces and draws, with the same code as that page. Full detail is in the '+
    '<a href="README.md">README</a>.</p>'+

  h('Source data',
    '<p><b>A draft global, year-round database of surface cyclone tracks</b>, built with '+
    'TempestExtremes on hourly ERA5 mean sea-level pressure at 0.25°, using the settings of '+
    '<a href="https://doi.org/10.1029/2022EF003211">Gore, Zarzycki and Gervais (2023)</a> and '+
    '<a href="https://doi.org/10.1175/MWR-D-25-0049.1">Kiefer et al. (2026)</a>: a candidate is '+
    'a pressure minimum enclosed by a 2 hPa rise within 6°, and tracks are stitched 6-hourly '+
    '(at least 24 h long). It plays the role for extratropical cyclones that IBTrACS plays for '+
    'tropical ones. It is published as a <b>preliminary version, not yet peer reviewed</b>: '+
    '<a href="https://doi.org/10.5281/zenodo.24758556">v2026.11 on Zenodo</a> '+
    '(doi:10.5281/zenodo.24758556), the same files this page is built from'+
    (IX.meta&&IX.meta.built?' (this page built '+esc(IX.meta.built)+')':'')+'. Calendar years '+
    IX.y0+'–'+IX.y1+', on a '+GRID+'° longitude–latitude grid; the 2026 part-year is left out.</p>')+

  h('Which positions are counted', ul([
    '<b>6-hourly positions only</b> (00, 06, 12, 18 UTC), as on the tropical-cyclone page, so '+
      'one count unit is one 6-hour position and four make one cyclone-day. The database also '+
      'has hourly positions; using them would only multiply every count by six.',
    '<b>The database keeps every closed low, so it is filtered to extratropical cyclones</b> '+
      'with the filter its release suggests. Of '+N(F.synoptic_points)+' 6-hourly positions: '+
      N(F.dropped_lowlat)+' are on tracks that never reach 30° latitude (monsoon and heat lows); '+
      N(F.dropped_tc_sid)+' sit within 3° and 3 h of an IBTrACS tropical-stage position; '+
      N(F.dropped_tc_phase)+' fall in a track\'s tropical phase (the disturbance, depression and '+
      'tropical stages of a storm IBTrACS lists, so a tropical cyclone that later becomes '+
      'extratropical counts only after its tropical phase ends); and '+N(F.dropped_high_terrain)+
      ' lie over terrain at 1,500 m or higher, where sea-level pressure is an extrapolation and '+
      'lows are often artefacts (Antarctica, Greenland, Tibet, the Rockies and Andes). The '+
      'groups overlap; '+N(F.kept)+' positions on '+N(F.tracks)+' tracks remain.',
    '<b>Year = calendar year of the position</b>, so one Northern Hemisphere winter is split '+
      'between two years. Use the seasonal and month-by-month panels for the cold season.',
    '<b>Central-pressure thresholds</b>: '+thr+'. A threshold selects positions, not cyclones, '+
      'so a cyclone contributes only the part of its track that was at least that deep. '+
      'Pressure is rounded to whole hPa.',
    '<b>Not every low is an extratropical cyclone.</b> Lee troughs, heat lows and monsoon '+
      'depressions that reach 30° stay in, notably warm-season heat lows over Mexico and the '+
      'U.S. Southwest and South Asian monsoon lows.'
  ]))+

  h('Fields', '<p><b>Track density</b> (cyclone-days per year) and <b>storm count</b> (distinct '+
    'tracks per box per year) as on the tropical-cyclone page; <b>central pressure</b> of the '+
    'positions (mean, median, 25th and 10th percentile, or the annual minimum); and <b>PACE</b>, '+
    'the pressure-deficit index Σ(1010 − P)² in 10⁴ hPa² over positions below 1010 hPa. PACE is '+
    'the same index as on the tropical-cyclone page: it sums the pressure deficit itself rather '+
    'than converting it to a wind, so it applies unchanged to cyclones whose wind–pressure '+
    'relation is nothing like a tropical cyclone\'s. Like track density it is extensive, so it '+
    'sums from cell to region and from month to year. ERA5 has a central pressure for every '+
    'position, so unlike for tropical cyclones every field starts in '+IX.y0+'.</p>')+

  h('Regions', '<p>There is no standard set of extratropical "basins". These regions are the '+
    '58 <a href="https://doi.org/10.5194/essd-12-2959-2020">IPCC AR6 reference regions</a> '+
    '(Iturbide et al. 2020), which tile the globe, grouped so that each ocean storm track is '+
    'one region and each continent is split west to east. Each '+GRID+'° cell belongs to the '+
    'AR6 region containing its centre, so the regions partition the globe exactly and add up '+
    'to the global total; Global and the two hemispheres are cell masks. The groups are: '+regs+
    '. The AR6 ocean regions stop at about 10° from the equator and the Southern Ocean starts '+
    'near 35–45°S, so "South Pacific", "South Atlantic" and "South Indian" here are the '+
    'subtropical and mid-latitude oceans north of the Southern Ocean.</p>')+

  h('From positions to a number', ul([
    '<b>Two stages, in this order.</b> First each cell-year gets one value — a total for the '+
      'extensive fields (density, storm count, PACE), a position-weighted mean or percentile for '+
      'pressure. Then the trend is fitted to that annual series. Each year counts once.',
    '<b>A quiet year means different things by field.</b> For counts and PACE a year with no '+
      'cyclones is a genuine <i>zero</i> and is kept; for pressure there is no defined value, so '+
      'the year is left out.',
    '<b>Regions pool positions, not cells.</b> A region or latitude-band mean or percentile pools '+
      'every qualifying position in it. The zonal profiles bin positions straight into their '+
      GRID+'° latitude band, ignoring longitude.',
    '<b>The Minimum statistic is an annual extreme</b>: the single deepest position each year, '+
      'and the trend is fitted through those annual minima. The 25th and 10th percentiles track '+
      'the deep end without resting on one position.',
    '<b>Storm counts do not add up</b> between a cell, its latitude band and its region, '+
      'because one cyclone crosses many cells; each level is counted separately.'
  ]))+

""")
cut("  h('What a trend here can and cannot tell you',", "/* ------------------------------------------------------------------ export */",
    r"""  h('What a trend here can and cannot tell you', '<p>These are trends in one reanalysis '+
    'seen through one tracking algorithm. ERA5 is a consistent model, but the observations it '+
    'assimilates change over time (most of all over the Southern Hemisphere oceans in the early '+
    'satellite era), and a tracker counts every closed contour, so changes in how sharply the '+
    'reanalysis resolves weak or small lows can read as changes in their number. Deep cyclones '+
    'are the most robust part of the record; counts of shallow lows the least. Natural '+
    'variability (ENSO, the NAO and the Southern Annular Mode) is large over a few decades. Read '+
    'a significant slope as a description of this record over this window, not as attribution.</p>')+

  h('Known limitations', ul([
    '<b>Preliminary data.</b> The track database (v2026.11) has not yet been peer reviewed, and the '+
      'ETC filter is the release\'s suggestion, not a final choice.',
    'High terrain is removed by position, so plateau and mountain cells are empty or thin by '+
      'construction.',
    'Heat lows and monsoon lows that reach 30° are not filtered out.',
    'The record starts on 1 January 1980, so tracks already under way then are cut at their start.'
  ]))+

  h('Acknowledgements','<p>Track database: Kiefer, L. A., D. R. Chavas, M. J. Gore, C. M. Zarzycki '+
    'and D. T. Dawson II (2026), Mon. Wea. Rev., and Gore, Zarzycki and Gervais (2023), Earth\'s '+
    'Future (methods); TempestExtremes (Ullrich et al. 2021); ERA5 (Hersbach et al. 2020) via NSF '+
    'NCAR ds633.0; IBTrACS v04r01 for the tropical-cyclone flags. '+esc(NSF)+'</p>');
}

""")
rep("  return ('tc_'+S.v+", "  return ('etc_'+S.v+")

# ------------------------------------------------------------------ init
rep("      fetch('geo/land-110m.json').then(r=>r.json())", "      fetch('../../tc/trends/geo/land-110m.json').then(r=>r.json())")
rep("    msg.textContent='Loading best-track aggregates…';", "    msg.textContent='Loading track aggregates…';")
rep("    G=await gzFetch('data/'+IX.sources.usa.file);", "    G=await gzFetch('data/'+IX.sources.etc.file);")
cut("      'IBTrACS v04r01, records through '+IX.y1+", "    rebuild(); render();",
    """      'Draft global ETC tracks from ERA5 (TempestExtremes), '+IX.y0+'–'+IX.y1;   // in the About box; the NSF line is in its first paragraph
    document.getElementById('dataupd').textContent='Data built '+IX.meta.built;
""")
rep("'then open <a href=\"http://localhost:8000/tc/trends/tctrend.html\" '+",
    "'then open <a href=\"http://localhost:8000/etc/trends/etctrend.html\" '+")
rep("'style=\"color:var(--accent)\">localhost:8000/tc/trends/tctrend.html</a>.';",
    "'style=\"color:var(--accent)\">localhost:8000/etc/trends/etctrend.html</a>.';")

# ------------------------------------------------------------------ TC wording left in shared text
rep("""<div class="fld" hidden title="Which IBTrACS lifecycle stages""", """<div class="fld" style="display:none" title="Which IBTrACS lifecycle stages""")
rep("  if(isCount()) return storms()?'storms/yr':'storm-days/yr';", "  if(isCount()) return storms()?'cyclones/yr':'cyclone-days/yr';")
rep("unit:'storm-days/yr',short:'Track density',qty:'storm-days',", "unit:'cyclone-days/yr',short:'Track density',qty:'cyclone-days',")
rep("unit:'storms/yr',short:'Storm count',qty:'storm count',", "unit:'cyclones/yr',short:'Storm count',qty:'storm count',")
rep("'On this grid that silenced 88% of cells at the TS+ threshold.</p>'", "'On the tropical-cyclone grid that silenced 88% of cells at the TS+ threshold.</p>'")
rep("'trend rule and the fit are applied to that smoothed series. For storm-days, storm '+\n        'counts and ACE this is exactly the blur of every cell\\'s own slope; for Vmax, pressure '+\n        'and size a year counts wherever a neighbour had a storm.",
    "'trend rule and the fit are applied to that smoothed series. For cyclone-days, storm '+\n        'counts and PACE this is exactly the blur of every cell\\'s own slope; for pressure '+\n        'a year counts wherever a neighbour had a cyclone.")
rep("'depends on landfall geometry a '+GRID+'° grid cannot resolve.'", "'depends on detail a '+GRID+'° grid cannot resolve.'")

# ============================================================================================
# ETC-only changes after the independent review of 2026-11-28 (claude/etctrend-review-2026-11-28)
# ============================================================================================

# --- 1. per-unit-area maps and latitude profiles for the extensive fields -------------------
rep("function cellValue(c,y){\n  const i=c*NY+y;",
    """/* Exact area of a grid cell on the sphere, in 10^6 km^2 (0.309 at the equator, 0.013 at
   87.5 deg).  On a latitude-longitude grid a per-cell count shrinks toward the poles for
   geometric reasons alone -- a cell at 70 deg is a third the size of one at 20 deg -- so
   the maps and latitude profiles show the extensive fields per unit area (review
   2026-11-28).  Region totals and the time-series panels stay totals. */
const R_EARTH=6371.0088;
function cellAreaM(c){
  const la0=Math.floor(c/NLON)*GRID-90, rad=Math.PI/180;
  return R_EARTH*R_EARTH*GRID*rad*(Math.sin((la0+GRID)*rad)-Math.sin(la0*rad))/1e6;
}
function perArea(){ return isExtensive() && !storms(); }
/* Storm count is not per area: a count of tracks crossing a box grows with the box's width,
   not its area, so it is counted within a fixed 5-degree (555 km) spherical cap around each
   box centre instead (build_etc_trends.cap_counts). */
const CAP=' within 555 km';
const PER_AREA=' per 10⁶ km²';
function cellValue(c,y){
  const v=cellTotal(c,y);
  return perArea() ? v/cellAreaM(c) : v;
}
/* the cell's own total, before the per-area division */
function cellTotal(c,y){
  const i=c*NY+y;""")
rep("    const g=collect(y=>bandValue(li,cells,y),i0,i1);",
    """    // per unit area for the extensive fields, like the map beside it
    const ba=perArea()?cells.reduce((s,c)=>s+cellAreaM(c),0):1;
    // storm count: the band's mean of the map's 555-km cap counts, like the map beside it
    const g=collect(y=>storms() ? cells.reduce((s,c)=>s+SCELL[c*NY+y],0)/cells.length
                                : bandValue(li,cells,y)/ba,i0,i1);""")
rep("  const uL=unitLabel();\n  const vlab=", "  const uL=unitLabel()+(perArea()?PER_AREA:storms()?CAP:'');\n  const vlab=")
rep("        `Mean ${a}–${b} of the annual ${qtyLabel()}`+",
    "        `Mean ${a}–${b} of the annual ${qtyLabel()}`+(perArea()?PER_AREA:storms()?' within 555 km of each box centre':'')+")
rep("                        title:isExtensive()?'Zonal total':S.stat==='mean'?'Zonal mean':'Zonal '+statLabel().toLowerCase(),unit:uL}});",
    "                        title:S.stat==='mean'?'Zonal mean':'Zonal '+statLabel().toLowerCase(),unit:uL}});")

# --- 2. storm counts are hourly now, so a storms cell is "seen" by its count, not its 6-h positions
rep("    const P=S.v==='ace'?A.sumv2:S.v==='pace'?A.sump2:A.n;\n    for(let y=i0;y<=i1;y++) pos+=P[c*NY+y];",
    "    const P=S.v==='ace'?A.sumv2:S.v==='pace'?A.sump2:storms()?SCELL:A.n;\n    for(let y=i0;y<=i1;y++) pos+=P[c*NY+y];")

# --- 3. seasonal and monthly panels hold one month's value, not a yearly one
_i, _j = s.index('function seasonalPanel('), s.index('function render(')
s = s[:_i] + s[_i:_j].replace('esc(unitLabel())', 'esc(unitMonth())').replace("' ['+unitLabel()+']'", "' ['+unitMonth()+']'") + s[_j:]
rep("function unitLabel(){", "function unitMonth(){ return unitLabel().replace('/yr','/month'); }\nfunction unitLabel(){")

# --- 4. wording: cyclones, not storms
s = s.replace(' with a storm', ' with a cyclone')
rep("'storms in at least <b>'", "'cyclones in at least <b>'")
rep("Unpainted ocean means no storm ever crossed that box in this window.", "Unpainted cells mean no cyclone ever crossed that box in this window.")

# --- 5. smoothing text: the TC page's numbers do not hold here
rep("'about 4% above the raw one, because renormalization lifts edge cells.',",
    "'about 1% above the raw one (track density per unit area), because renormalization '+\n        'lifts edge cells.',")
rep("'<b>The drawn value is not the box value.</b> At this sigma the global peak moves by '+\n        'about half, so the color bar rescales with it.",
    "'<b>The drawn value is not the box value.</b> At this sigma the busiest box drops by '+\n        'about 45%, so the color bar rescales with it.")
rep("'than north–south, by cos(lat). Below 40° that is under 25%.']))",
    "'than north–south, by cos(lat): 23% less at 40°, half at 60°, two-thirds at 70°, '+\n        'which is where most of these cyclones are.']))")

# --- 6. note when the seasonal panels add opposite seasons
rep("  if(S.v==='pmin' && ['GL','NH','SH'].includes(S.basin))",
    """  if(['GL','TRO'].includes(S.basin))
    out.push('<b>The seasonal-cycle and month-by-month panels add both hemispheres here</b>, '+
      'whose winters are six months apart, so the cycle is muted. Choose the Northern or '+
      'Southern Hemisphere, or a region, for a meaningful seasonal cycle.');
  if(S.v==='pmin' && ['GL','NH','SH'].includes(S.basin))""")

# --- 7. Methods
rep("'has hourly positions; using them would only multiply every count by six.',",
    "'has hourly positions; for track density they would only multiply every count by six. '+\n      '<b>Storm counts are the exception: they use the hourly positions.</b> One 6-hourly '+\n      'step in ten jumps over a whole '+GRID+'° box (the median step is about 210 km, the '+\n      'longest over 900 km), so counting a cyclone only in the boxes holding its 6-hourly '+\n      'positions missed a quarter to a third of box crossings in mid-latitudes and two-thirds '+\n      'poleward of 70°, and missed more of them for fast cyclones.',")
rep("    'tracks per box per year) as on the tropical-cyclone page; <b>central pressure</b> of the '+",
    "    'cyclones per year; on the maps, those passing within 555 km of each box centre, the 5° '+\n    'spherical cap of Hoskins and Hodges, because a count of tracks crossing a box depends on the '+\n    'box\\'s size; in the region series, those with a position in the region); <b>central pressure</b> of the '+")
rep("'position, so unlike for tropical cyclones every field starts in '+IX.y0+'.</p>')+",
    "'position, so unlike for tropical cyclones every field starts in '+IX.y0+'.</p>'+\n    '<p><b>On the maps and latitude profiles, track density and PACE are per '+\n    'unit area</b> (per 10⁶ km², about a 1,000 × 1,000 km square). A '+GRID+'° box covers '+\n    '0.31 million km² at the equator, 0.15 near 60° and 0.01 at the pole, so per box the polar '+\n    'and subpolar regions would look far quieter than they are: per unit area the Arctic is '+\n    'about as busy as the main Northern Hemisphere storm track. The region series, seasonal '+\n    'cycle and month-by-month panels are totals over the region.</p>')+")
rep("'AR6 region containing its centre, so the regions partition the globe exactly and add up '+\n    'to the global total; Global and the two hemispheres are cell masks. The groups are: '+regs+",
    "'AR6 region containing its centre, so the regions partition the globe exactly and add up '+\n    'to the global total; Global and the two hemispheres are cell masks. '+\n    '<b>One change to AR6:</b> its land regions include their coastal seas (the Irminger Sea '+\n    'and Iceland are in Greenland/Iceland, the Gulf of Alaska in N.W. North America, the '+\n    'Labrador Sea in N.E. North America, the Antarctic coastal seas in Antarctica), which would '+\n    'put the busiest parts of the ocean storm tracks in land regions. So a box that is mostly '+\n    'sea (Natural Earth land fraction under one half) in an extratropical land region goes to '+\n    'the ocean region it reaches in the fewest steps through such boxes; enclosed seas with no '+\n    'such path (the Caspian, part of the Baltic) and boxes poleward of 72.5° stay put. The '+\n    'groups, by the AR6 regions they start from, are: '+regs+")

open(dst, 'w', encoding='utf-8').write(s)
print('wrote', dst)
