#!/usr/bin/env python3
"""Which 2-degree boxes of the ENSO maps' grid hold any land, from Natural Earth 1:10m (v5.1.2, public domain):
ne_10m_land + ne_10m_minor_islands. Writes enso/geo/landboxes_2deg.json, read by enso/src/landmask.js.

    python3 enso/src/build_landboxes.py ne_10m_land.geojson ne_10m_minor_islands.geojson enso/geo/landboxes_2deg.json

Needs shapely. Run only if the grid or the land source changes (the output is committed).
Grid: box centres at odd degrees; row = floor((lat + 90) / 2) (0 = 90S-88S), column = floor((lon + 180) / 2)
(0 = 180W-178W). Output stores, per row, runs of columns [first, last] (inclusive) that hold land."""
import json, sys
from shapely.geometry import shape, box
from shapely.strtree import STRtree
from shapely import make_valid
def main(land, minor, out):
    geoms = []
    for f in (land, minor):
        for ft in json.load(open(f))['features']:
            g = shape(ft['geometry'])
            if not g.is_valid: g = make_valid(g)
            geoms += list(g.geoms) if hasattr(g, 'geoms') else [g]
    tree = STRtree(geoms)
    rows, n = {}, 0
    for r in range(90):
        cols = [c for c in range(180) if len(tree.query(box(-180 + 2*c, -90 + 2*r, -178 + 2*c, -88 + 2*r), predicate='intersects'))]
        runs = []
        for c in cols:
            if runs and runs[-1][1] == c - 1: runs[-1][1] = c
            else: runs.append([c, c])
        if runs: rows[str(r)] = runs
        n += len(cols)
    json.dump({'source': 'Natural Earth 1:10m v5.1.2 (public domain): ne_10m_land + ne_10m_minor_islands',
               'grid': '2-degree boxes; row = floor((lat+90)/2), column = floor((lon+180)/2); runs of columns [first,last]',
               'boxes': n, 'rows': rows}, open(out, 'w'), separators=(',', ':'))
    print(out, n, 'land boxes')
if __name__ == '__main__':
    main(*sys.argv[1:4])
