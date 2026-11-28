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
    + '\n;window.__state=()=>({IX,S,A,G,NLAT,NLON,NCELL,NY,GRID,Y0,VARS,THEME,CMAP});';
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
