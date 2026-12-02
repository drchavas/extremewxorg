/* Render etctrend.html under jsdom and check the numbers it draws.
 *
 *   npm i jsdom topojson-client
 *   node test_tctrend.js [dir] ['v=vmax&b=NA&...']
 *
 * The reference values come from ref_etc.py, which recomputes the same quantities
 * straight from the ETC release CSVs with no shared code (own filter, own AR6 cell
 * assignment, own statistics).
 */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { JSDOM, VirtualConsole } = require('jsdom');
const topojson = require('topojson-client');

const DIR = process.argv[2] || '.';
const HASH = process.argv[3] || '';

let fails = 0, checks = 0;
function ok(name, cond, got, want) {
  checks++;
  if (cond) { console.log(`  ok   ${name}`); }
  else { fails++; console.log(`  FAIL ${name}\n         got  ${got}\n         want ${want}`); }
}
function near(name, got, want, tol) {
  ok(name, Math.abs(got - want) <= tol, got, `${want} ± ${tol}`);
}

async function load(hash) {
  const html = fs.readFileSync(path.join(DIR, 'etctrend.html'), 'utf8')
    // the CDN topojson script cannot be fetched offline; inject the module instead
    .replace(/<script src="https:\/\/unpkg\.com\/topojson-client[^>]*><\/script>/, '')
    // the feedback pop-up is a separate script after the page's own; not under test here
    .replace(/<script src="[^"]*feedback\.js"[^>]*><\/script>/, '');

  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { console.error('jsdom error:', e.message); });
  ['error', 'warn'].forEach(k => vc.on(k, (...a) => console.error('page ' + k + ':', ...a)));

  const dom = new JSDOM(html, {
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc,
    url: 'http://localhost/extremewx/etc/trends/etctrend.html' + (hash ? '#' + hash : '')
  });
  const w = dom.window;
  w.topojson = topojson;

  // minimal fetch over the local filesystem
  w.fetch = async (url) => {
    const p = path.join(DIR, url.replace(/^\.?\//, ''));
    const buf = fs.readFileSync(p);
    return { ok: true, status: 200,
             json: async () => JSON.parse(buf.toString('utf8')),
             arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
  // DecompressionStream stand-in
  w.DecompressionStream = class { };
  w.Blob = class { constructor(parts) { this.parts = parts; }
                   stream() { return { pipeThrough: () => this.parts[0] }; } };
  w.Response = class { constructor(ab) { this.ab = ab; }
                       async text() { return zlib.gunzipSync(Buffer.from(this.ab)).toString('utf8'); } };

  // `const`/`let` at the top level of an eval'd script are not reachable as
  // window properties, so close over them explicitly.  Function declarations
  // do become window properties and need no help.
  const script = /<script>([\s\S]*)<\/script>\s*<\/body>/.exec(html)[1]
    + '\n;window.__state=()=>({IX,S,A,G,NLAT,NLON,NCELL,NY,GRID,Y0,VARS,THEME,CMAP,SCELL});';
  w.eval(script);

  for (let i = 0; i < 200; i++) {
    await new Promise(r => setTimeout(r, 25));
    if (w.document.getElementById('card').style.display === 'block') break;
  }
  w.st = w.__state();
  return w;
}

(async () => {
  const REF = JSON.parse(fs.readFileSync(path.join(DIR, 'ref_etc.json'), 'utf8'));

  console.log('render: default view');
  let w = await load(HASH);
  const svg = w.document.getElementById('card');
  ok('figure rendered', svg.style.display === 'block', svg.style.display, 'block');
  ok('viewBox (taller: the globe is 180 deg here)', svg.getAttribute('viewBox') === '0 0 1520 2232',
     svg.getAttribute('viewBox'), '0 0 1520 2232');
  const g = svg.innerHTML;
  ok('all panels present', ['Climatology', 'Trend', 'cyclone-days', 'Seasonal cycle',
     'Month by month'].every(s => g.includes(s)), 'missing', 'all');
  ok('labelled DRAFT in the figure and the header',
     g.includes('DRAFT data') && /DRAFT/.test(w.document.querySelector('h1').textContent),
     'missing', 'both');
  ok('opens on the whole record, 1980-2025', w.st.S.y0 === 1980 && w.st.S.y1 === 2025,
     `${w.st.S.y0}-${w.st.S.y1}`, '1980-2025');
  const fields = [...w.document.querySelectorAll('#varSel option')].map(o => o.value).join(',');
  ok('fields: density, storms, PACE, pressure only (no ACE / Vmax / R34)',
     fields === 'density,storms,pace,pmin', fields, 'density,storms,pace,pmin');
  ok('thresholds are central-pressure thresholds',
     [...w.document.querySelectorAll('#thrSel option')].map(o => o.value).join(',') === 'all,p1000,p990,p980',
     'other', 'all,p1000,p990,p980');
  ok('the Stages control is hidden (one stage)',
     w.document.getElementById('stgSel').closest('.fld').style.display === 'none', 'shown', 'hidden');
  ok('no TC wording left in the figure', !/IBTrACS|NHC|JTWC|1-min winds|ACE definition/.test(g),
     (g.match(/IBTrACS|NHC|JTWC|1-min winds|ACE definition/) || [''])[0], 'none');
  const foot = w.document.getElementById('foot').innerHTML;
  ok('Methods name the filter counts and the AR6 regions',
     foot.includes('1,150,118') && foot.includes('IPCC AR6 reference regions') && foot.includes('NPO'),
     'missing', 'present');

  console.log('\nregions');
  const IX = w.st.IX, NC = IX.nlat * IX.nlon;
  const named = IX.basins.filter(b => b.ar6).map(b => b.k);
  const cnt = new Uint16Array(NC);
  named.forEach(k => IX.basin_cells[k].forEach(c => cnt[c]++));
  ok(`${named.length} named regions tile the globe exactly (every cell once)`,
     cnt.every(v => v === 1), [...cnt].filter(v => v !== 1).length + ' cells off', 0);
  ok('  cell_region agrees with basin_cells',
     named.every(k => IX.basin_cells[k].every(c => w.st.IX.basins[IX.cell_region[c]].k === k)), 'differs', 'same');
  ok('  click-picking finds the North Atlantic at 45N 40W, Europe at 50N 10E, Southern Ocean at 55S 90E',
     w.basinAt(320, 45) === 'NAO' && w.basinAt(10, 50) === 'EUR' && w.basinAt(90, -55) === 'SOO',
     [w.basinAt(320, 45), w.basinAt(10, 50), w.basinAt(90, -55)].join(','), 'NAO,EUR,SOO');
  w = await load('v=density&t=all&b=GL');
  let sumReg = 0;
  for (const k of named) { w.setBasin(k); sumReg += w.totalValue(w.basinCells(), 25); }
  w.setBasin('GL');
  near('  region totals add up to the global total (2005 cyclone-days)', sumReg,
       w.totalValue(w.basinCells(), 25), 1e-3);

  console.log('\nsea cells of AR6 land regions (review 2026-11-28)');
  ok('every cell\'s region equals ref_etc.py\'s independent assignment (own land mask, own search)',
     IX.cell_region.every((j, c) => IX.basins[j].k === REF.cell_region[c]),
     IX.cell_region.filter((j, c) => IX.basins[j].k !== REF.cell_region[c]).length + ' differ', 0);
  ok(`  ${REF.moved_cells} sea cells moved, the same number in both`,
     REF.moved_cells > 200 && IX.cell_region.filter((j, c) => IX.basins[j].k !== ({GIC:'ARC',RAR:'ARC',ARO:'ARC'}[IX.cell_ar6[c]] || IX.basins.find(b => b.ar6 && b.ar6.includes(IX.cell_ar6[c])).k)).length === REF.moved_cells,
     REF.moved_cells, '> 200, equal');
  ok('  the Irminger Sea and Iceland are North Atlantic; the Gulf of Alaska North Pacific; Lapland Europe',
     w.basinAt(322.5, 62.5) === 'NAO' && w.basinAt(342, 64) === 'NAO' && w.basinAt(212.5, 57.5) === 'NPO' && w.basinAt(22.5, 67.5) === 'EUR',
     [w.basinAt(322.5, 62.5), w.basinAt(342, 64), w.basinAt(212.5, 57.5), w.basinAt(22.5, 67.5)].join(','), 'NAO,NAO,NPO,EUR');
  ok('  the North Atlantic region now reaches north of 60N',
     IX.basin_cells.NAO.some(c => Math.floor(c / IX.nlon) * IX.grid - 90 >= 60), 'no', 'yes');

  console.log('\nper-unit-area maps (review 2026-11-28)');
  w = await load('v=density&t=all&b=GL&p=1980-2025&sm=off');
  {
    const R = 6371.0088, d2r = Math.PI / 180;      // written out again here: 2 pi R^2 (sin b - sin a) / 72
    const area = c => { const a = (Math.floor(c / 72) * 5 - 90) * d2r; return 2 * Math.PI * R * R * (Math.sin(a + 5 * d2r) - Math.sin(a)) / 72 / 1e6; };
    near('a 5° box at the equator is 0.309 million km²', area(18 * 72), 0.3087, 5e-4);
    const cs = [18 * 72 + 10, 30 * 72 + 64, 34 * 72 + 5, 6 * 72 + 30];
    ok('map value = the box\'s cyclone-days / its area, at 2.5N, 62.5N, 82.5N, 57.5S',
       cs.every(c => Math.abs(w.cellValue(c, 25) - w.cellTotal(c, 25) / area(c)) < 1e-9 * Math.max(1, w.cellValue(c, 25))), 'differs', 'equal');
    let tot = 0; for (const c of w.basinCells()) tot += w.cellTotal(c, 25);
    near('  the box totals still add up to the global total', tot, w.totalValue(w.basinCells(), 25), 1e-3);
    const Z = w.zonalMetrics(), z62 = Z.find(r => r.lat === 62.5);
    let bt = 0, ba = 0; const cm = w.cellMetrics();
    for (let ki = 0; ki < 72; ki++) { ba += area(30 * 72 + ki); }
    let s = 0; for (let y = 0; y < 46; y++) { let t = 0; for (let ki = 0; ki < 72; ki++) t += w.cellTotal(30 * 72 + ki, y); s += t / ba; }
    near('  the latitude profile at 62.5N is the band total / band area', z62.mean, s / 46, 1e-6);
    const g = w.document.getElementById('card').innerHTML;
    ok('  map units say per 10⁶ km²; the region series stays a total',
       /cyclone-days\/yr per 10⁶ km²/.test(g) && /Track density \[cyclone-days\/yr\]/.test(g), 'missing', 'both');
  }

  console.log('\nstorm counts: hourly positions, 555-km caps (review 2026-11-28)');
  w = await load('v=storms&t=all&b=GL&p=1980-2025&sm=off');
  {
    let bad = 0, n = 0;
    for (const cp of REF.cap) {
      if (cp.thr !== 'all') continue;
      for (let y = 0; y < 46; y++) { n++; if (w.st.SCELL[cp.cell * 46 + y] !== cp.series[y]) bad++; }
    }
    const w9 = await load('v=storms&t=p990&b=GL&p=1980-2025&sm=off');
    for (const cp of REF.cap) {
      if (cp.thr !== 'p990') continue;
      for (let y = 0; y < 46; y++) { n++; if (w9.st.SCELL[cp.cell * 46 + y] !== cp.series[y]) bad++; }
    }
    ok(`per-box storm count = distinct cyclones within 555 km, brute-force haversine: ${n} cell-years incl. both poles`, bad === 0, bad + ' differ', 0);
    const g = w.document.getElementById('card').innerHTML;
    ok('  map says "within 555 km", not per area', /cyclones\/yr within 555 km/.test(g) && !/cyclones\/yr per 10⁶/.test(g), 'wrong', 'within 555 km');
    const cm = w.cellMetrics();
    ok('  a box is drawn wherever a cyclone passed within 555 km', w.basinCells().filter(c => isFinite(cm.mean[c])).length > 2000,
       w.basinCells().filter(c => isFinite(cm.mean[c])).length, '> 2000');
  }

  console.log('\nwording and notes');
  w = await load('v=density&t=all&b=GL&p=1980-2025');
  {
    const g = w.document.getElementById('card').innerHTML, body = w.document.body.innerHTML;
    ok('no "with a storm" left', !/with a storm/.test(body), 'present', 'absent');
    ok('month panels give values per month', /cyclone-days\/month/.test(g), 'missing', 'per month');
    ok('Global warns that the seasonal panels add both hemispheres', /add both hemispheres/.test(w.document.getElementById('fieldnote').innerHTML), 'missing', 'present');
    ok('Methods describe the sea-cell rule, the per-area maps and the hourly cap counts',
       /One change to AR6/.test(body) && /per 10⁶ km², about a 1,000/.test(body) && /Storm counts are the exception/.test(body) && /spherical cap/.test(body), 'missing', 'all');
  }

  console.log('\nannual series vs the independent recomputation');
  for (const c of REF.cases) {
    w = await load(`v=${c.field}&s=${c.stat}&t=${c.thr}&b=${c.r}&p=1980-2025`);
    let cells = w.basinCells(), li = null;
    if (c.band !== null) {
      li = Math.round((c.band + 90) / IX.grid);
      cells = cells.filter(x => Math.floor(x / IX.nlon) === li);
    }
    const vals = [];
    for (let y = 0; y < 46; y++) vals.push(li === null ? w.totalValue(cells, y) : w.bandValue(li, cells, y));
    const bad = vals.filter((v, i) => c.series[i] === null ? isFinite(v)
                                                            : !(Math.abs(v - c.series[i]) <= 1e-6 * Math.max(1, Math.abs(c.series[i])))).length;
    ok(`${c.name}: 46 yearly values match`, bad === 0, `${bad} mismatched (e.g. ${vals[25]} vs ${c.series[25]})`, 0);
  }
  for (const m of REF.monthly) {
    w = await load(`v=${m.field}&s=${m.stat}&t=${m.thr}&b=${m.r}&p=1980-2025`);
    let bad = 0;
    for (let y = 0; y < 46; y++) for (let mo = 0; mo < 12; mo++) {
      const got = w.monthValue(mo, y), want = m.grid[y][mo];
      if (!(Math.abs(got - want) <= 1e-6 * Math.max(1, Math.abs(want)))) bad++;
    }
    ok(`${m.name}: all 552 month-years match`, bad === 0, bad, 0);
  }

  console.log('\nPACE');
  w = await load('v=pace&t=all&b=NAO&p=1980-2025');
  ok('PACE starts with the record (ERA5 always has a pressure)', w.st.S.y0 === 1980, w.st.S.y0, 1980);
  let ms = 0; for (let m = 0; m < 12; m++) ms += w.monthValue(m, 25);
  near('  months sum to the year', ms, w.totalValue(w.basinCells(), 25), 1e-3);
  w = await load('v=pace&t=all&b=GL&p=1980-2025');
  let nh = 0, sh = 0;
  w.setBasin('NH'); nh = w.totalValue(w.basinCells(), 25);
  w.setBasin('SH'); sh = w.totalValue(w.basinCells(), 25);
  w.setBasin('GL');
  near('  NH + SH = global', nh + sh, w.totalValue(w.basinCells(), 25), 1e-3);
  ok('  Southern Hemisphere PACE exceeds Northern (deeper, more persistent lows)', sh > nh,
     `${sh.toFixed(0)} vs ${nh.toFixed(0)}`, 'SH > NH');

  console.log('\nsanity');
  w = await load('v=density&t=all&b=NAO&p=1980-2025');
  const sea = []; for (let m = 0; m < 12; m++) sea.push(w.seasonValue(m, 0, 45));
  ok('North Atlantic: more cyclone-days in winter (DJF) than summer (JJA)',
     sea[11] + sea[0] + sea[1] > sea[5] + sea[6] + sea[7], sea.map(v => v.toFixed(0)).join(' '), 'DJF > JJA');
  w = await load('v=pmin&s=mean&t=all&b=SOO&p=1980-2025');
  const so = w.totalValue(w.basinCells(), 25);
  ok('Southern Ocean mean central pressure is deep (< 985 hPa)', so < 985, so, '< 985');

  console.log(`\n${checks - fails}/${checks} checks passed`);
  process.exit(fails ? 1 : 0);
})();
