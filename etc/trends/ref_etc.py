#!/usr/bin/env python3
"""
Independent reference values for etctrend.html, straight from the release CSVs.
Shares no code with build_etc_trends.py, build_tc_trends.py or the page: the ETC filter,
the AR6 cell assignment (via matplotlib Path point-in-polygon rather than shapely), the
thresholds and every statistic are written out again here.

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
pt = pd.read_csv(os.path.join(REL, 'etc_global_points.csv.gz'), dtype=str)
pt = pt[pt.iso_time.str[11:16].isin(['00:00', '06:00', '12:00', '18:00'])]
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
li = np.floor((pt.lat.to_numpy() + 90) / G).astype(int).clip(0, nlat - 1)
ki = (np.floor((pt.lon.to_numpy() % 360) / G).astype(int)) % nlon
pt = pt.assign(cell=li * nlon + ki, li=li)
pt = pt.assign(grp=cellgrp[pt.cell.to_numpy()])


def region(d, r):
    if r == 'GL': return d
    if r == 'NH': return d[d.lat >= 0]   # cell centres: a cell is NH iff its centre is
    if r == 'SH': return d[d.lat < 0]
    return d[d.grp == r]


CUT = {'all': 9999, 'p1000': 1000, 'p990': 990, 'p980': 980}


def series(r, thr, field, stat='mean', band=None, months=False):
    d = region(pt, r)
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
json.dump({'n_points': int(len(pt)), 'n_tracks': int(pt.track_id.nunique()),
           'cases': cases, 'monthly': monthly}, sys.stdout)
