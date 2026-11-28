#!/usr/bin/env python3
"""
Build gridded extratropical-cyclone (ETC) activity data for etctrend.html.

    python3 build_etc_trends.py <release_dir> [out_dir]      # out_dir defaults to data/

<release_dir> holds the global ETC track release (etc_global_points.csv.gz and
etc_global_tracks.csv; draft of 2026-11-13: TempestExtremes on hourly ERA5 SLP,
Gore et al. 2023 / Kiefer et al. 2026 settings).  The AR6 region file
geo/IPCC-WGI-reference-regions-v4.geojson must sit beside this script.

The output has exactly the schema tctrend.html reads (data/index.json +
data/grid_etc.json.gz), so the ETC page is a light edit of the TC page rather than
a second implementation.  To guarantee that, the aggregation functions are
*imported* from ../../tc/trends/build_tc_trends.py and only its TC-specific module
constants are swapped for ETC ones (thresholds, stages, regions).  Change those
functions there and this file follows; run both pages' tests after any change.

What is counted
---------------
* Synoptic positions only (00/06/12/18 UTC), as for TCs: one position = one 6-hour
  storm step, so track density = positions / 4 = storm-days.
* The release's suggested ETC filter: drop tracks with `lowlat` (never reach 30 deg),
  points with an IBTrACS tropical-stage match (`tc_sid`), points inside the track's
  tropical phase (`tc_phase_start`..`tc_phase_end`, inclusive), and points over
  terrain >= 1,500 m (`elev_m`; sea-level pressure there is extrapolated).
* Year = calendar year of the position (an NH winter is split across two years).
  1980-2025; the 2026 part-year is left out.
* Central pressure is rounded to whole hPa, so every sum, minimum and percentile is
  exact on the same integers the value histograms store.
* "Intensity" thresholds are central-pressure thresholds: all positions, <= 1000,
  <= 990 and <= 980 hPa.  Internally the TC builder bins a wind column; here that
  column holds the pressure deficit 1010 - P, with bin edges 10/20/30 hPa.
* PACE = sum over positions of (1010 - P)^2 where P < 1010 hPa, the same
  pressure-deficit index as on the TC page (`sump2`).
* Regions: the 58 IPCC AR6 reference regions (Iturbide et al. 2020, ESSD 12, 2959)
  grouped into 19 basin-like regions, each 5-degree cell assigned by its centre
  point (the AR6 polygons tile the globe, so every cell lands in exactly one).
  Global and the two hemispheres are cell masks, as on the TC page.
"""
import argparse, gzip, json, os, sys, time
import numpy as np
import pandas as pd
from shapely.geometry import shape, Point

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'tc', 'trends'))
import build_tc_trends as tc                      # noqa: E402

P0 = tc.PACE_P0                                   # 1010 hPa, shared with the TC page

# ---- thresholds: pressure, carried in the "wind" column as the deficit 1010 - P ----
tc.EDGES = [10, 20, 30]
tc.BIN_LABELS = ['no pressure', 'P > 1000 hPa', '990 < P ≤ 1000 hPa',
                 '980 < P ≤ 990 hPa', 'P ≤ 980 hPa']
tc.THRESH = [
    {'k': 'all',  'label': 'All ETC positions', 'bins': [0, 1, 2, 3, 4], 'cut': None},
    {'k': 'p1000', 'label': 'P ≤ 1000 hPa',     'bins': [2, 3, 4],       'cut': 10},
    {'k': 'p990',  'label': 'P ≤ 990 hPa',      'bins': [3, 4],          'cut': 20},
    {'k': 'p980',  'label': 'P ≤ 980 hPa',      'bins': [4],             'cut': 30},
]
# one stage: every position that passed the ETC filter
tc.NATURES = ['ETC']
tc.STAGE_SETS = [('all', 'All positions', None)]

# R34 (and the wind) do not exist here; the TC histogram helper assumes at least one
# value, so an all-missing column returns an empty histogram instead
_vh = tc.value_hist
def _value_hist(t, rec, nrec, col, scale):
    if not np.isfinite(t[col].to_numpy(dtype=float)).any():
        z = np.zeros(0, np.int64)
        return np.zeros(nrec, np.int64), z, z
    return _vh(t, rec, nrec, col, scale)
tc.value_hist = _value_hist

# ---- regions: AR6 reference regions, grouped ---------------------------------------
GROUPS = [
    # Northern Hemisphere oceans
    ('NPO', 'North Pacific',            ['NPO']),
    ('NAO', 'North Atlantic',           ['NAO']),
    ('MED', 'Mediterranean',            ['MED']),
    # North America, west to east (the template Dan suggested)
    ('WNA', 'Western North America',    ['NWN', 'WNA']),
    ('CNA', 'Central North America',    ['CNA']),
    ('ENA', 'Eastern North America',    ['ENA', 'NEN']),
    # Eurasia
    ('EUR', 'Europe',                   ['NEU', 'WCE', 'EEU']),
    ('NAS', 'Northern Asia',            ['WSB', 'ESB', 'RFE']),
    ('CAS', 'Central & East Asia',      ['WCA', 'ECA', 'TIB', 'EAS']),
    ('ARC', 'Arctic',                   ['ARO', 'GIC', 'RAR']),
    # everything equatorward of the storm tracks
    ('TRO', 'Tropics',                  ['NCA', 'SCA', 'CAR', 'NWS', 'NSA', 'NES', 'SAM',
                                         'SAH', 'WAF', 'CAF', 'NEAF', 'SEAF', 'ARP', 'SAS',
                                         'SEA', 'NAU', 'EPO', 'EAO', 'ARS', 'BOB', 'EIO']),
    # Southern Hemisphere oceans
    ('SAO', 'South Atlantic',           ['SAO']),
    ('SIO', 'South Indian',             ['SIO']),
    ('SPO', 'South Pacific',            ['SPO']),
    ('SOO', 'Southern Ocean',           ['SOO']),
    # Southern Hemisphere land
    ('SSA', 'Southern South America',   ['SWS', 'SES', 'SSA']),
    ('SAF', 'Southern Africa',          ['WSAF', 'ESAF', 'MDG']),
    ('AUS', 'Australia & New Zealand',  ['CAU', 'EAU', 'SAU', 'NZ']),
    ('ANT', 'Antarctica',               ['EAN', 'WAN']),
]
COMPOSITE = [('GL', 'Global', (-90, 90)), ('NH', 'Northern Hemisphere', (0, 90)),
             ('SH', 'Southern Hemisphere', (-90, 0))]


def cell_regions(grid):
    """AR6 acronym of every cell (by its centre), and the cell -> group map."""
    g = json.load(open(os.path.join(HERE, 'geo', 'IPCC-WGI-reference-regions-v4.geojson')))
    polys = [(f['properties']['Acronym'], shape(f['geometry'])) for f in g['features']]
    nlat, nlon = int(180 // grid), int(360 // grid)
    acr = []
    for li in range(nlat):
        for ki in range(nlon):
            lat = -90 + grid * (li + 0.5)
            lon = grid * (ki + 0.5)
            lon = lon - 360 if lon > 180 else lon
            # nudged 1e-6 deg toward the equator, so a centre lying exactly on a
            # shared AR6 boundary (one does: 27.5N 92.5E, Tibetan Plateau / S. Asia)
            # goes by a stated rule rather than by floating-point luck
            q = Point(lon - 1e-6, lat - 1e-6 * np.sign(lat))
            hit = [a for a, p in polys if p.covers(q)]
            assert len(hit) == 1, (lat, lon, hit)
            acr.append(hit[0])
    a2g = {a: k for k, _n, members in GROUPS for a in members}
    assert set(a2g) == {a for a, _p in polys}, set(a for a, _ in polys) ^ set(a2g)
    return np.array(acr), np.array([a2g[a] for a in acr]), nlat, nlon


def lon_span(lons, grid):
    """Smallest 0-360 interval [lo, hi) covering a set of cell-centre longitudes;
    lo > hi means it wraps the prime meridian (as the TC page's North Atlantic does)."""
    ks = np.unique(np.floor(np.asarray(lons) / grid).astype(int))
    n = int(360 // grid)
    if len(ks) == n:
        return [0, 360]
    occ = np.zeros(n, bool); occ[ks] = True
    # the longest run of empty columns, cyclically, is what the box leaves out
    best, start = 0, 0
    for s in range(n):
        if occ[s]:
            continue
        L = 0
        while L < n and not occ[(s + L) % n]:
            L += 1
        if L > best:
            best, start = L, s
    lo = ((start + best) % n) * grid
    hi = (start % n) * grid
    return [float(lo), float(hi if hi > 0 else 360)]


def load(release, y0, y1, grid):
    t0 = time.time()
    tr = pd.read_csv(os.path.join(release, 'etc_global_tracks.csv'),
                     usecols=['track_id', 'lowlat', 'tc_phase_start', 'tc_phase_end'])
    pts = pd.read_csv(os.path.join(release, 'etc_global_points.csv.gz'),
                      usecols=['track_id', 'iso_time', 'lat', 'lon', 'slp_hpa', 'elev_m', 'tc_sid'],
                      dtype={'tc_sid': str})
    n0 = len(pts)
    t = pd.to_datetime(pts.iso_time, format='%Y-%m-%d %H:%M')
    syn = t.dt.hour.isin([0, 6, 12, 18]) & (t.dt.minute == 0)
    pts = pts[syn.to_numpy()].copy()
    t = t[syn]
    pts['t'] = t.to_numpy()
    n1 = len(pts)
    pts = pts.merge(tr, on='track_id', how='left')
    assert pts.lowlat.notna().all(), 'points without a track row'
    drop_low = pts.lowlat.to_numpy() == 1
    drop_tc = pts.tc_sid.notna().to_numpy()
    ps = pd.to_datetime(pts.tc_phase_start, format='%Y-%m-%d %H:%M')
    pe = pd.to_datetime(pts.tc_phase_end, format='%Y-%m-%d %H:%M')
    drop_ph = ((pts.t >= ps) & (pts.t <= pe)).fillna(False).to_numpy()
    drop_hi = (pts.elev_m >= 1500).to_numpy()
    keep = ~(drop_low | drop_tc | drop_ph | drop_hi)
    yr = pts.t.dt.year.to_numpy()
    keep &= (yr >= y0) & (yr <= y1)
    stats = {'hourly_points': int(n0), 'synoptic_points': int(n1),
             'dropped_lowlat': int(drop_low.sum()), 'dropped_tc_sid': int(drop_tc.sum()),
             'dropped_tc_phase': int(drop_ph.sum()), 'dropped_high_terrain': int(drop_hi.sum())}
    d = pts[keep].copy()
    stats['kept'] = int(len(d))
    stats['tracks'] = int(d.track_id.nunique())
    print(f'  read {n0:,} hourly points in {time.time()-t0:.0f}s; {n1:,} synoptic; kept {len(d):,} '
          f'({stats["tracks"]:,} tracks) after the ETC filter')
    print('   ', stats)

    p = np.rint(d.slp_hpa.to_numpy(dtype=float))          # whole hPa (see docstring)
    lat = d.lat.to_numpy(dtype=float)
    lon = d.lon.to_numpy(dtype=float) % 360.0
    nlat, nlon = int(180 // grid), int(360 // grid)
    li = np.clip(np.floor((lat + 90.0) / grid).astype(int), 0, nlat - 1)
    ki = np.clip(np.floor(lon / grid).astype(int), 0, nlon - 1) % nlon
    out = pd.DataFrame({
        'SID': d.track_id.to_numpy(), 'SEASON': d.t.dt.year.to_numpy(),
        'month': d.t.dt.month.to_numpy(), 'NATURE': 'ETC',
        'DEF': P0 - p, 'P': p, 'r34': np.nan,
        'ci': li * nlon + ki, 'yi': d.t.dt.year.to_numpy() - y0,
        'trop': True, 'na': 0,
    })
    return out, stats


def build(args):
    grid, y0, y1 = args.grid, args.y0, args.y1
    print('regions ...')
    acr, grp, nlat, nlon = cell_regions(grid)
    print('loading ETC tracks ...')
    d, fstats = load(args.release, y0, y1, grid)

    lat_c = (np.arange(nlat) + 0.5) * grid - 90.0
    lon_c = (np.arange(nlon) + 0.5) * grid
    LON, LAT = np.meshgrid(lon_c, lat_c)
    LONr, LATr = LON.ravel(), LAT.ravel()

    basins, mask = [], {}
    for k, name, (la, lb) in COMPOSITE:
        m = (LATr >= la) & (LATr < lb)
        mask[k] = m
        basins.append({'k': k, 'name': name, 'lon': [0, 360], 'lat': [la, lb]})
    for k, name, members in GROUPS:
        m = grp == k
        mask[k] = m
        lats = LATr[m]
        basins.append({'k': k, 'name': name, 'ar6': members,
                       'lon': lon_span(LONr[m], grid),
                       'lat': [float(lats.min() - grid / 2), float(lats.max() + grid / 2)]})
    bkeys = [b['k'] for b in basins]
    named = [k for k, _n, _m in GROUPS]
    cb = np.zeros(nlat * nlon, dtype=np.int8)
    for k in named:
        assert not cb[mask[k]].any()
        cb[mask[k]] = bkeys.index(k)
    assert (cb > 0).all(), 'a cell outside every region'
    d['pb'] = cb[d.ci.to_numpy()]

    def _member(k):
        if k in named:
            j = bkeys.index(k)
            return lambda ci, pbv: pbv == j
        m = mask[k]
        return lambda ci, pbv: m[ci]
    member = {k: _member(k) for k in bkeys}

    nyear = y1 - y0 + 1
    print('aggregating ...')
    a, ah = tc.aggregate(d, 'DEF', 'P', nyear)
    sc = tc.storm_counts(d, 'DEF', member, nlon, np.array([], int))
    mt, mh = tc.month_table(d, 'DEF', 'P', member)
    ah = {'hp': ah['hp']}
    mh = {'hp': mh['hp']}
    q, ns = tc.q, tc.ns_cols
    zero = [0] * len(a)
    obj = {
        'ci': a.ci.tolist(), 'yi': a.yi.tolist(), 'bi': a.bi.tolist(),
        'na': a.na.tolist(), 'pb': a.pb.tolist(), 'n': a.n.tolist(),
        'sump2': q(a.sump2),
        'sump': q(a.sump), 'np': a.npr.tolist(), 'minp': q(a.minp),
        # TC-only fields (Vmax, ACE, R34): kept as zeros so the shared page code
        # needs no special cases; they gzip to almost nothing
        'sumv': zero, 'sumv2': zero, 'nv': zero, 'maxv': [-1] * len(a),
        'sumr': zero, 'nr': zero, 'maxr': [-1] * len(a),
        'sc': dict({'ci': sc['cell'].ci.tolist(), 'yi': sc['cell'].yi.tolist(),
                    'ti': sc['cell'].ti.tolist()}, **ns(sc['cell'])),
        'sb': dict({'bk': [bkeys.index(x) for x in sc['band'].bk],
                    'li': sc['band'].li.tolist(), 'yi': sc['band'].yi.tolist(),
                    'ti': sc['band'].ti.tolist()}, **ns(sc['band'])),
        'sr': dict({'bk': [bkeys.index(x) for x in sc['basin'].bk],
                    'yi': sc['basin'].yi.tolist(),
                    'ti': sc['basin'].ti.tolist()}, **ns(sc['basin'])),
        'mo': dict({'bk': [bkeys.index(x) for x in mt.bk], 'yi': mt.yi.tolist(),
                    'mi': mt.mi.tolist(), 'ti': mt.ti.tolist(), 'na': mt.na.tolist(),
                    'n': mt.n.tolist(), 'sump2': q(mt.sump2),
                    'sump': q(mt.sump), 'np': mt.npr.tolist(), 'minp': q(mt.minp),
                    'sumv': [0] * len(mt), 'sumv2': [0] * len(mt), 'nv': [0] * len(mt),
                    'maxv': [-1] * len(mt), 'sumr': [0] * len(mt), 'nr': [0] * len(mt),
                    'maxr': [-1] * len(mt), **tc.hist_cols(mh)}, **ns(mt)),
        **tc.hist_cols(ah),
    }
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, 'grid_etc.json.gz')
    with gzip.open(path, 'wt', compresslevel=9) as f:
        json.dump(obj, f, separators=(',', ':'))
    print(f'    wrote {path}  {os.path.getsize(path)/1e6:.2f} MB gz')

    first = {}
    ssn = d.SEASON.to_numpy()
    for k in bkeys:
        m = member[k](d.ci.to_numpy(), d.pb.to_numpy())
        if m.any():
            first[k] = int(ssn[m].min())
    index = {
        'meta': {
            'source': 'Global ETC tracks from ERA5 (TempestExtremes; draft release 2026-11-13)',
            'draft': True,
            'built': time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()),
            'note': 'synoptic (00/06/12/18 UTC) positions only; one count unit = one 6-hour '
                    'storm position; release ETC filter applied (no lowlat tracks, no tropical '
                    'phase or IBTrACS tropical-stage points, no points over terrain >= 1500 m)',
            'filter': fstats,
            'regions': 'IPCC AR6 reference regions v4 (Iturbide et al. 2020, ESSD 12, 2959-2970), '
                       'grouped; cells assigned by centre point',
        },
        'grid': grid, 'nlat': nlat, 'nlon': nlon, 'y0': y0, 'y1': y1,
        'provisional_from': None,
        'bins': tc.BIN_LABELS, 'edges': tc.EDGES, 'thresholds': tc.THRESH,
        'natures': tc.NATURES,
        'stage_sets': [{'k': k, 'label': l, 'nat': n} for k, l, n in tc.STAGE_SETS],
        'basins': basins,
        'basin_cells': {k: np.flatnonzero(v).tolist() for k, v in mask.items()},
        'cell_region': [bkeys.index(g) for g in grp],
        'cell_ar6': acr.tolist(),
        'flag_basins': [], 'basin_extra': {}, 'mixed_cells': [],
        'field_start': {'any': first, 'pmin': first, 'pace': first},
        'pace_p0': P0,
        'sources': {'etc': {'label': 'ERA5 central sea-level pressure (TempestExtremes tracks)',
                            'file': 'grid_etc.json.gz'}},
    }
    with open(os.path.join(args.out, 'index.json'), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    print('wrote index.json')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('release')
    ap.add_argument('out', nargs='?', default=os.path.join(HERE, 'data'))
    ap.add_argument('--grid', type=float, default=5.0)
    ap.add_argument('--y0', type=int, default=1980)
    ap.add_argument('--y1', type=int, default=2025)
    build(ap.parse_args())
