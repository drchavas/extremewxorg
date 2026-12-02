#!/usr/bin/env python3
"""
Independent reference values for etctrend.html, straight from the release CSVs.
Shares no code with build_etc_trends.py, build_tc_trends.py or the page: the ETC filter,
the AR6 cell assignment and the sea-cell rule (matplotlib Path point-in-polygon rather than
shapely, its own topojson decoding and its own breadth-first search), the hourly storm
counts, the 555-km cap counts (brute-force haversine), the thresholds and every statistic
are written out again here.

    python3 ref_etc.py <release_dir> > ref_etc.json
"""
import json, os, sys
import numpy as np
import pandas as pd
from matplotlib.path import Path

REL = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
Y0, Y1, G = 1980, 2025, 5.0

# ---- filter ----------------------------------------------------------------------
tr = pd.read_csv(os.path.join(REL, 'etc_global_tracks.csv'), dtype=str)
pt = pd.read_csv(os.path.join(REL, 'etc_global_points.csv.gz'), dtype=str,
                 usecols=['track_id', 'iso_time', 'lat', 'lon', 'slp_hpa', 'elev_m', 'tc_sid'])
pt = pt.merge(tr[['track_id', 'lowlat', 'tc_phase_start', 'tc_phase_end']], on='track_id')
iso = pt.iso_time                                   # 'YYYY-MM-DD HH:MM' sorts as text
in_phase = pt.tc_phase_start.notna() & (iso >= pt.tc_phase_start.fillna('~')) & \
           (iso <= pt.tc_phase_end.fillna(''))
ok = (pt.lowlat != '1') & pt.tc_sid.isna() & ~in_phase & (pt.elev_m.astype(float) < 1500)
pt = pt[ok]
pt = pt.assign(year=pt.iso_time.str[:4].astype(int), month=pt.iso_time.str[5:7].astype(int),
               lat=pt.lat.astype(float), lon=pt.lon.astype(float),
               P=np.rint(pt.slp_hpa.astype(float)))      # whole hPa, round-half-even (the build's convention)
pt = pt[(pt.year >= Y0) & (pt.year <= Y1)]
hr = pt                                               # every kept hourly position (storm counts)
pt = pt[pt.iso_time.str[11:16].isin(['00:00', '06:00', '12:00', '18:00'])]   # 6-hourly (the rest)

# ---- AR6 cell assignment -------------------------------------------------------------
gj = json.load(open(os.path.join(HERE, 'geo', 'IPCC-WGI-reference-regions-v4.geojson')))
paths = []
for f in gj['features']:
    geo = f['geometry']
    polys = [geo['coordinates']] if geo['type'] == 'Polygon' else geo['coordinates']
    paths.append((f['properties']['Acronym'], [Path(np.array(p[0])) for p in polys]))
GROUP = {'NPO': ['NPO'], 'NAO': ['NAO'], 'MED': ['MED'], 'WNA': ['NWN', 'WNA'], 'CNA': ['CNA'],
         'ENA': ['ENA', 'NEN'], 'EUR': ['NEU', 'WCE', 'EEU'], 'NAS': ['WSB', 'ESB', 'RFE'],
         'CAS': ['WCA', 'ECA', 'TIB', 'EAS'], 'ARC': ['ARO', 'GIC', 'RAR'],
         'SAO': ['SAO'], 'SIO': ['SIO'], 'SPO': ['SPO'], 'SOO': ['SOO'],
         'SSA': ['SWS', 'SES', 'SSA'], 'SAF': ['WSAF', 'ESAF', 'MDG'],
         'AUS': ['CAU', 'EAU', 'SAU', 'NZ'], 'ANT': ['EAN', 'WAN']}
a2g = {a: g for g, m in GROUP.items() for a in m}
nlat, nlon = 36, 72
cellgrp = []
for li in range(nlat):
    for ki in range(nlon):
        la, lo = -90 + G * (li + .5), G * (ki + .5)
        lo = lo - 360 if lo > 180 else lo
        # the build's tie rule for a centre on a shared boundary: nudge 1e-6 deg
        # west and toward the equator
        q = (lo - 1e-6, la - 1e-6 * np.sign(la))
        hit = [a for a, ps in paths if any(p.contains_point(q) for p in ps)]
        cellgrp.append(a2g.get(hit[0], 'TRO') if hit else None)
cellgrp = np.array(cellgrp, dtype=object)
cellar6 = []
for li_ in range(nlat):
    for ki_ in range(nlon):
        la, lo = -90 + G * (li_ + .5), G * (ki_ + .5)
        lo = lo - 360 if lo > 180 else lo
        q = (lo - 1e-6, la - 1e-6 * np.sign(la))
        cellar6.append([a for a, ps in paths if any(p.contains_point(q) for p in ps)][0])
TYPE = {f['properties']['Acronym']: f['properties']['Type'] for f in gj['features']}

# ---- the sea-cell rule, re-implemented -------------------------------------------------
# land fraction from Natural Earth 1:110m land, decoded here from the topojson
topo = json.load(open(os.path.join(HERE, '..', '..', 'tc', 'trends', 'geo', 'land-110m.json')))
(sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
ARC = []
for a in topo['arcs']:
    xy = np.cumsum(np.array(a, float), axis=0)
    ARC.append(np.c_[xy[:, 0] * sx + tx, xy[:, 1] * sy + ty])
def _ring(ix):
    seg = [ARC[i] if i >= 0 else ARC[~i][::-1] for i in ix]
    r = np.vstack([seg[0]] + [x[1:] for x in seg[1:]])
    # Eurasia's ring crosses the antimeridian (Chukotka) and back; unwrap it so it is one
    # continuous loop, and test every point at lon and lon +/- 360 below
    r[:, 0] = np.degrees(np.unwrap(np.radians(r[:, 0])))
    r[:, 0] -= 360 * np.round(np.median(r[:, 0]) / 360)       # keep its bulk in [-180, 180]
    if abs(r[-1, 0] - r[0, 0]) > 180:          # Antarctica: encircles the pole, close it there
        pl = -90.0 if r[:, 1].mean() < 0 else 90.0
        r = np.vstack([r, [r[-1, 0], pl], [r[0, 0], pl]])
    return r
shells, holes = [], []
for gm in topo['objects']['land']['geometries']:
    for pg in (gm['arcs'] if gm['type'] == 'MultiPolygon' else [gm['arcs']]):
        shells.append(Path(_ring(pg[0])))
        holes += [Path(_ring(r)) for r in pg[1:]]
sub = np.arange(0.125, G, 0.25)
landfrac = np.zeros(nlat * nlon)
for c in range(nlat * nlon):
    li_, ki_ = divmod(c, nlon)
    LA, LO = np.meshgrid(-90 + G * li_ + sub, G * ki_ + sub, indexing='ij')
    pts_ = np.c_[np.where(LO > 180, LO - 360, LO).ravel(), LA.ravel()]
    inside = np.zeros(len(pts_), bool)
    for sh in shells:
        for k in (-360, 0, 360):
            inside |= sh.contains_points(pts_ + [k, 0])
    for ho in holes:
        for k in (-360, 0, 360):
            inside &= ~ho.contains_points(pts_ + [k, 0])
    w = np.cos(np.radians(LA.ravel()))
    landfrac[c] = (inside * w).sum() / w.sum()
SRC = {'WNA', 'CNA', 'ENA', 'EUR', 'NAS', 'CAS', 'SSA', 'SAF', 'AUS', 'ANT'}
clat = -90 + G * (np.arange(nlat * nlon) // nlon + .5)
movable = {c for c in range(nlat * nlon)
           if (cellgrp[c] in SRC or cellar6[c] in ('GIC', 'RAR')) and landfrac[c] < 0.5
           and abs(clat[c]) <= 72.5}
label = {c: cellgrp[c] for c in range(nlat * nlon) if TYPE[cellar6[c]] == 'Ocean'}
frontier = sorted(label)
reach = {}
while frontier:                       # level by level; a tie goes to the earliest-reached neighbour
    nxt = []
    for c in frontier:
        li_, ki_ = divmod(c, nlon)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                lj = li_ + di
                if (di or dj) and 0 <= lj < nlat:
                    n = lj * nlon + (ki_ + dj) % nlon
                    if n in movable and n not in label:
                        label[n] = label[c]; nxt.append(n)
    frontier = nxt
moved = 0
for c, g in label.items():
    if c in movable and cellgrp[c] != g:
        cellgrp[c] = g; moved += 1
li = np.floor((pt.lat.to_numpy() + 90) / G).astype(int).clip(0, nlat - 1)
ki = (np.floor((pt.lon.to_numpy() % 360) / G).astype(int)) % nlon
pt = pt.assign(cell=li * nlon + ki, li=li)
pt = pt.assign(grp=cellgrp[pt.cell.to_numpy()])
li = np.floor((hr.lat.to_numpy() + 90) / G).astype(int).clip(0, nlat - 1)
ki = (np.floor((hr.lon.to_numpy() % 360) / G).astype(int)) % nlon
hr = hr.assign(cell=li * nlon + ki, li=li)
hr = hr.assign(grp=cellgrp[hr.cell.to_numpy()])


def region(d, r):
    if r == 'GL': return d
    if r == 'NH': return d[d.lat >= 0]   # cell centres: a cell is NH iff its centre is
    if r == 'SH': return d[d.lat < 0]
    return d[d.grp == r]


CUT = {'all': 9999, 'p1000': 1000, 'p990': 990, 'p980': 980}


def series(r, thr, field, stat='mean', band=None, months=False):
    d = region(hr if field == 'storms' else pt, r)
    d = d[d.P <= CUT[thr]]
    if band is not None:
        d = d[d.li == int((band + 90) // G)]
    out = []
    for y in range(Y0, Y1 + 1):
        row = []
        for m in (range(1, 13) if months else [None]):
            e = d[d.year == y] if m is None else d[(d.year == y) & (d.month == m)]
            if field == 'density':
                v = len(e) / 4.0
            elif field == 'storms':
                v = float(e.track_id.nunique())
            elif field == 'pace':
                q = e.P[e.P < 1010]
                v = float(((1010 - q) ** 2).sum()) * 1e-4
            else:
                z = e.P.to_numpy()
                if not len(z): v = None
                elif stat == 'mean': v = float(z.mean())
                elif stat == 'ext': v = float(z.min())
                else: v = float(np.percentile(z, int(stat[1:])))
            row.append(v)
        out.append(row if months else row[0])
    return out


cases = []
for name, r, thr, f, st, band in [
        ('density GL all', 'GL', 'all', 'density', 'mean', None),
        ('density NAO all', 'NAO', 'all', 'density', 'mean', None),
        ('density ENA p990', 'ENA', 'p990', 'density', 'mean', None),
        ('storms NPO all', 'NPO', 'all', 'storms', 'mean', None),
        ('storms SOO p980', 'SOO', 'p980', 'storms', 'mean', None),
        ('storms GL all 40-45N', 'GL', 'all', 'storms', 'mean', 40),
        ('pace NAO all', 'NAO', 'all', 'pace', 'mean', None),
        ('pace SH p1000', 'SH', 'p1000', 'pace', 'mean', None),
        ('pmin EUR all mean', 'EUR', 'all', 'pmin', 'mean', None),
        ('pmin NPO p990 p10', 'NPO', 'p990', 'pmin', 'p10', None),
        ('pmin MED all min', 'MED', 'all', 'pmin', 'ext', None),
        ('pmin AUS all median', 'AUS', 'all', 'pmin', 'p50', None),
        ('density TRO all', 'TRO', 'all', 'density', 'mean', None),
        ('density CNA all', 'CNA', 'all', 'density', 'mean', None)]:
    cases.append({'name': name, 'r': r, 'thr': thr, 'field': f, 'stat': st, 'band': band,
                  'series': series(r, thr, f, st, band)})
monthly = [{'name': 'density NAO all', 'r': 'NAO', 'thr': 'all', 'field': 'density', 'stat': 'mean',
            'grid': series('NAO', 'all', 'density', months=True)},
           {'name': 'pace NPO all', 'r': 'NPO', 'thr': 'all', 'field': 'pace', 'stat': 'mean',
            'grid': series('NPO', 'all', 'pace', months=True)}]
monthly.append({'name': 'storms NAO p990', 'r': 'NAO', 'thr': 'p990', 'field': 'storms',
                'stat': 'mean', 'grid': series('NAO', 'p990', 'storms', months=True)})

# ---- 555-km cap storm counts for sample cells, brute force ------------------------------
R_E = 6371.0088
cap_cells = [(62.5, 322.5), (57.5, 212.5), (-62.5, 122.5), (42.5, 287.5), (87.5, 2.5),
             (-87.5, 182.5), (32.5, 242.5), (52.5, 17.5), (-47.5, 297.5), (2.5, 92.5)]
la_r, lo_r = np.radians(hr.lat.to_numpy()), np.radians(hr.lon.to_numpy())
cap = []
for la, lo in cap_cells:
    a, b = np.radians(la), np.radians(lo)
    h = np.sin((la_r - a) / 2) ** 2 + np.cos(la_r) * np.cos(a) * np.sin((lo_r - b) / 2) ** 2
    near = 2 * np.arcsin(np.sqrt(np.minimum(h, 1))) <= np.radians(5.0) + 1e-12
    sel = hr[near]
    for thr in ('all', 'p990'):
        e = sel[sel.P <= CUT[thr]]
        n = e.groupby('year').track_id.nunique().reindex(range(Y0, Y1 + 1), fill_value=0)
        c = int((la + 90) // G) * nlon + int(lo // G)
        cap.append({'cell': c, 'lat': la, 'lon': lo, 'thr': thr, 'series': n.astype(float).tolist()})

json.dump({'n_points': int(len(pt)), 'n_tracks': int(pt.track_id.nunique()),
           'n_hourly': int(len(hr)), 'moved_cells': moved, 'landfrac': [round(float(x), 3) for x in landfrac],
           'cell_region': [str(x) for x in cellgrp], 'cap': cap,
           'cases': cases, 'monthly': monthly}, sys.stdout)
