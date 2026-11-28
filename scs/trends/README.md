# U.S. Severe Convective Storm Climatology, Trends and Events

> **How to cite.** Chavas, D. R., 2026: extremewx.org: Climatologies and trends of weather and
> climate extremes — data and code. Zenodo, https://doi.org/10.5281/zenodo.23839256 (concept DOI,
> always the latest version). To pin exact numbers cite the version DOI; v2026.10 is
> https://doi.org/10.5281/zenodo.23839257.

Three live pages over the same NOAA/NCEI Storm Events record, plus the SPC derecho archive.

**`scstrend.html`** — climatology and trend side by side on one shared, pannable map: drag
or zoom either and both follow, so the pair is always over the same ground. Click a *new* state
to center on it; clicking inside the state you are already on leaves the view where you put it,
so your own zoom survives. Pick a county from the County menu to pin it, with an annual series
(95% confidence band) and all twelve months as small multiples below. Covers hail, tornado,
thunderstorm wind, derecho, freezing rain and peak wind.

**`scstrend_grid.html`** — the same two maps on a 2° × 2° grid instead of counties. States
and counties are drawn as geographic reference only; every number is per grid box.

**`scsevents.html`** — individual storms rather than the climatology. The SPC derecho
archive (184 wind swaths, 1956–2025) and the biggest days on record for hail, tornado and
thunderstorm wind: top 50 for any state, top 100 nationally, or type any date as `YYYYMMDD`.

(The earlier deprecated pages — `scstrend_state.html`, `scstrend_map.html`, `scscard.html` — and
their `old/` test folder are no longer in this repo.)

## What a "hazard day" is

A hazard day is a **(county, calendar date)** pair with at least one report meeting the
selected magnitude threshold. Counting days rather than reports removes most of the
duplicate-report inflation you get when one storm generates a dozen calls to the same
office.

Two hazards do not use that definition, on purpose:

- **Derecho** is counted in **events per year**, not hazard days. A derecho is one coherent
  storm, and it is dated by its swath's start rather than by each report's local date —
  half these swaths cross a date boundary, and dating by report counted one storm twice in
  any county hit either side of midnight.
- **Station hazards** (freezing rain, peak wind) are per station, and a station-year below
  90% complete is dropped as *no observation* rather than counted as zero. That is the
  opposite of the county rule, and both are right: every county exists every year, a
  station does not.

## Data

| Hazard | Source | Record | Thresholds |
|---|---|---|---|
| Hail | NOAA/NCEI Storm Events | 1955–latest | any, ≥1″, ≥2″, ≥3″ |
| Tornado | NOAA/NCEI Storm Events | 1950–latest | EF0+, EF1+, EF2+, EF3+ |
| Thunderstorm wind | NOAA/NCEI Storm Events | 1955–latest | any, ≥50 kt, ≥65 kt, ≥80 kt |
| Derecho | SPC archive + Storm Events | 1996–end of archive | ≥50 kt, ≥64 kt, ≥74 kt |
| Freezing rain | NOAA GHCNh hourly, lower 48 | 2001–2026 seasons | any, ≥3 h, ≥6 h |
| Peak wind | NOAA ISD hourly | 2000–2024 (ISD frozen) | ≥40 kt, ≥50 kt, ≥60 kt |

"latest" is whatever `update_storm_events.py` last fetched; `data/*.json.gz` `meta.year1` is
the authority. The newest year is usually only partly published — see *Updating* below.

Only `CZ_TYPE == "C"` (county) records are used; the county GEOID is built from
`STATE_FIPS` + `CZ_FIPS` rather than by matching county names, which avoids the
name-collision and independent-city problems.

### County days vs. state days

The build emits two different things, and they are not interchangeable:

- **County days** (`ci`/`yi`/`mi`/`v`) — per county, used for the maps.
- **State and national days** (`rri`/`ryi`/`rmi`/`rv`) — calendar dates on which
  *anywhere* in the state (or country) qualified. This is what the lower panels plot, and
  it is deliberately **not** the sum of county days: one storm can hit twenty counties on
  the same afternoon. Indiana averages 28 statewide hail days a year but 125 county-days.

Note also that the original per-county scripts divided each county's total by the number
of years *present in the data* rather than by the length of the period, which inflates
counties that had quiet years. Everything here divides by the full period: Marion County
was 3.60 mean annual hail days for 2000–2024 (3.58 for 2000–2025), not 3.91.

Geometry is the Census `cb_2023_us_county_500k` cartographic boundary file, simplified
to 4% with mapshaper: 3,221 counties across 50 states + DC + Puerto Rico (the Pacific
territories are dropped). Aleutians West is shifted across the antimeridian so it draws
contiguously. State outlines are the same file dissolved by `STATEFP`.

## Three things about the source that bite

**June and July 1993 do not exist.** Not sparse — absent. NCEI's own documentation: *"A best
effort was made to import these files into the original Storm Events Database in FoxPro 3.0
format. (June & July 1993 were misplaced and are not included)."* Verified against all three
files: zero rows in those two months, non-zero in every other month of 1993. Unrecoverable,
so it is masked (`NODATA` in the builders, `meta.gaps` on the wire). Left unmasked, 1993 read
40% low for hail, 46% for tornado and 53% for wind, which looks like a quiet year rather
than a partial one.

**Tornado rows are county segments, not tornadoes.** Storm Events splits a tornado at every
county line: 3 April 1974 holds 239 segments for 148 tornadoes. County-based quantities are
unaffected and in fact *want* segments — each of those counties genuinely had a tornado —
which is why `scsevents.html` ranks days by counties. Segments cannot be collapsed back into
tornadoes across the record: `TOR_OTHER_CZ_FIPS` is empty for every row before ~1990 and
populated on only 13% of rows since 2010. So the column is labeled *Segments*, not *Reports*.

**1993–1995 carries no coordinates.** Report lat/lon is ~100% present 1955–1992 and 1996 on,
and 0% in between. Anything needing a position (the 2° grid, the derecho swaths) falls back
to the county centroid for those years.

## Updating to newer NOAA data

```sh
BC="/path/to/Baseball Cards"
python3 update_storm_events.py "$BC" --isd "$BC/Freezing Rain Baseball Card/global_hourly_downloads"
```

This compares NCEI's yearly Storm Events "details" files with what was used last time
(`storm_events_coverage.json` in the Baseball Cards folder), downloads any year that is new
or re-issued (the three most recent years are watched; `--full` refreshes all), and splices
the hail, tornado and thunderstorm-wind rows into the Baseball Cards CSVs. `--dry-run` only
reports. Exit status 0 means something changed, 3 means already current. Network access to
`www.ncei.noaa.gov` and `noaa-global-hourly-pds.s3.amazonaws.com` is required.

**The newest year is usually partial.** NCEI publishes a year piecemeal and finishes it
some eight months later. Complete years go into `<hazard>_events_complete_years.csv`
as before; the incomplete one goes into `<hazard>_events_partial_year.csv`, with its last
published month recorded as `partial_through`. The builders (via `storm_coverage.py`) add
the unpublished months to `meta.gaps`, exactly like June/July 1993, so the pages drop that
year from means, trends and annual plots but still show its published months in the
monthly panels. Every page opens on the latest *complete* year; the partial year is
reachable from the To box.

**ISD is frozen.** NOAA stopped updating ISD Global Hourly on 24 Aug 2025 and, from
31 Jul 2026, serves the CSVs only from the NODD bucket
`noaa-global-hourly-pds.s3.amazonaws.com`. `--isd` fills in missing station-years up to 2025
from there. Peak wind (calendar years, Indiana) cannot pass 2024 because 2025 fails the 90%
completeness screen. Freezing rain has moved to GHCNh, NOAA's successor product, and is now
national — see *Freezing rain (national, GHCNh)* below; peak wind can follow the same way
(the GHCNh daily tables already carry the PK WND gust).

## Rebuilding

Order matters: the county builder owns `index.json` and the others merge into it, and the
derecho builder reads the grid definition from `grid_index.json`.

```sh
python3 build_hazard_data.py   "/path/to/Baseball Cards" data   # hail, tornado, wind
python3 build_station_data.py  "/path/to/ISD csvs"        data   # pkwnd (fzra: build_fzra_data.py)
python3 extract_derecho_archive.py SquitieriWadeJirak2026_supp.pdf   # only if the archive changes
python3 build_scs_grid.py      "/path/to/Baseball Cards" data   # 2 deg grid
python3 build_derecho_data.py  "/path/to/Baseball Cards" data   # derecho swaths + county + grid
python3 build_events_data.py   "/path/to/Baseball Cards" data   # biggest-days lists
```

(`build_scs_grid.py` keeps any Derecho entry already in `grid_index.json`, so running it
after the derecho builder no longer drops Derecho from the grid page.)

`build_station_data.py` needs the raw NOAA ISD Global Hourly station-year CSVs, which are
in `Freezing Rain Baseball Card/global_hourly_downloads/` (a copy also sits under Peak
Winds). It refuses to write an empty file if it finds none — an earlier version silently
overwrote good data with zero stations.

Geometry:

Two exceptions to the 2023 file, both because Storm Events codes counties differently:

- **Connecticut** uses its eight historical counties (09001–09015) from `cb_2021`. The 2023
  file has the nine planning regions (09110–09190) the Census adopted in 2022, which Storm
  Events does not use — with them, every Connecticut report was dropped.
- **Puerto Rico** is filed under state code 99, not 72. `storm_coverage.state_fips()` maps it
  to 72 from 2009 on; before 2009 PR rows carry forecast-zone numbers, not municipio codes,
  so they stay out.

```sh
M=mapshaper
$M cb_2023_us_county_500k.shp -filter '["60","66","68","69","78","09"].indexOf(STATEFP) === -1' \
   -filter-fields GEOID,NAME,STUSPS,ALAND,STATEFP -o rest.json format=geojson
$M cb_2021_us_county_500k.shp -filter 'STATEFP==="09"' \
   -filter-fields GEOID,NAME,STUSPS,ALAND,STATEFP -o ct.json format=geojson
# merge the two FeatureCollections, and move the part of Aleutians West (02016) east of
# 180 deg to negative longitudes (lon - 360) so it draws contiguously -> merged.json
$M merged.json -simplify 4% keep-shapes -each 'AREA = Math.round(ALAND/1e6)' \
   -filter-fields GEOID,NAME,STUSPS,AREA -rename-layers counties_raw \
   -o format=topojson geo/counties.topo.json
gzip -9 -k geo/counties.topo.json
```

The output is sparse and columnar — `ci` (county index), `yi` (year offset), `mi` (month),
and one count array per cumulative threshold — so the browser holds every county-year-month
cell in memory and recomputes means, trends and regressions on every control change.

`build_events_data.py` splits its output: the ranked lists plus a per-day county aggregate
(0.24–0.84 MB, always loaded) and the individual reports (0.6–3.9 MB, fetched only when the
reader switches to the points view).

Adding a hazard means adding an entry to `HAZARDS` in the relevant builder and re-running;
the pages read `data/index.json` and build their menus from whatever is there. Hazards carry
a `kind` (`station`, `event`, or absent for county) and the pages filter on it — filtering by
name broke twice as new hazards arrived.

## Caveat that matters

Storm Events is a **report** database, not a fixed observing network. National report counts
rose roughly 30-fold between 1955 and the late 1990s as population, spotter networks,
NEXRAD and NWS verification practice changed. Long-period trends therefore partly measure
the evolution of reporting. Trends from ~2000 on are much more defensible, and high
thresholds (≥2″ hail, EF2+ tornadoes) are far less sensitive to reporting practice than
"any report."

Further caveats now shown on the pages (2026-10-22 review):

- **Hail opens on ≥ 1″** on both map pages: the NWS raised its severe-hail criterion from ¾″ to
  1″ in January 2010 and sub-inch reports largely stopped, so 935 of 941 significant county
  any-hail trends were negative.
- **Intermountain West wind** is largely automated measured gusts entering the database (Utah:
  6 measured ≥ 50 kt reports in 2004, 234 in 2023), not more storms.
- **Tornado ratings** changed F → EF in February 2007, and unrated EFU segments roughly tripled
  from 2015–19 to 2020–24, so EF1+ and higher trends partly measure rating.
- **County size**: a county's report days grow with its area (big western counties), so the
  county page points to the 2° grid for like-with-like comparison.
- **Derechos** credit a county only where it has a qualifying wind report inside the swath (about
  a third of counties at least half inside the swath polygons have none), and all 96 definitive
  cases fall in April–August.
- **Grid boxes** are weighted by their U.S. land fraction in the smoothing and the national panel
  (`geo/grid_landfrac.json`), so mostly-water and border boxes no longer drag inland boxes down.
- **Peak wind** (Indiana, ISD) shows no trends: every full-record station roughly doubles its
  ≥ 40 kt days at 2008, a reporting change.
- **Smoothed trend maps are the trend of the smoothed field** (2026-10-31). Both map pages used to
  blur only the counties/boxes that cleared the trend gates, which left gated-out units as gray
  holes inside a smooth field (Indiana, ≥ 1″ hail, 2000–2025: 6 of 92 counties). Now every unit's
  own *ungated* OLS slope is blurred — OLS is linear, so this is exactly the slope of the
  smoothed annual series — and the gates are applied to the smoothed series (`smoothedTrend()`
  on both pages). A unit goes gray only when its whole neighbourhood is too sparse; hover still
  gives its own gated trend or says it has none. U.S. counties gray at the default view: 671 → 113
  (the remainder are Alaska, Hawaii and Puerto Rico); EF0+ tornado 2062 → 113. Smoothing off is
  unchanged.

Not changed: wind reports ≥ 100 kt (~350) are not screened as errors, and
`update_storm_events.py` re-checks only the last three years, so NCEI re-issues of older years
(tornado 2010, 2017–2020) are picked up only by a full rebuild.

## Testing

Everything runs under node with jsdom (`npm i jsdom topojson-client`):

```sh
node test_scstrend.js        .        # climatology + trend page, Leaflet stubbed
node test_scstrend_grid.js   .        # 2 deg grid page
node test_scstrend_grid_audit.js .    # grid counts against an independent recomputation
node test_derecho.js         .        # the Derecho county climatology
node test_scsevents.js       .        # derecho archive + biggest-days lists
node test_scsdash.js         .        # county multi-hazard dashboard
```

What the suites are actually for, beyond "it renders": that the projection is not upside
down (it was once, and four visual checks missed it); that a zero-filled year is a real
zero while a masked month is not; that the smoother preserves NaN and does not change which
units are drawn; that switching hazard, threshold or state cannot strand the reader on a
selection that no longer exists; that the heavy per-report file is fetched only on demand;
and that a map is never built into a hidden container, which silently pins it at maximum
zoom.

## Tropical cyclones on the dashboard (from tcviewer.org) — added 2026-11, settled 2026-11-28

`scsdash.html` has a **Tropical cyclones** section below the convective rows. It holds two rows,
plus the list of storms that reached the county.

**Rows:**

- **Wind:** storms per season whose winds of 39+ / 58+ / 74+ mph (34 / 50 / 64 kt) reached any part
  of the county. These are IBTrACS USA wind radii.
- **Rain:** storms per season whose storm-total rain reached each threshold anywhere in the county.
  This is PRISM daily 4 km data, lower 48 only.
- **Seasons:** Atlantic and East Pacific storms from 2004 to the last complete season. The current
  season's storms are listed, flagged with *, but left out of the rates.
- **Counting:** rates count storms, not days, and show **no trend**. With ~22 seasons, even a coastal
  county sees hurricane-force winds only a handful of times.

**Data:** `build_tc_county.py` reads the tcviewer.org Storm Hazards & Impacts files
(`../../../tcviewer/impacts/data`; `git pull` that repo first). For each county and storm it keeps:

- the highest wind level reached (`wl`, 0–3);
- the county-highest rain (`rr`, tenths of an inch);
- each county's distance from the sea coast (`coast`, km), from `coast_dist.py`.

Output: `data/tc_county.json.gz` (~114 KB).

`coast_dist.py` takes the coastline from the Natural Earth 1:10m admin-1 topology
(`../../enso/geo/admin1-10m.json.gz`), using the arcs that belong to only one polygon. Land
borders, including the Great Lakes (which are split between states and provinces), are shared
arcs and drop out, leaving the sea coast. The distance is measured from the county polygon in a
local projection; a county touching the sea is 0.

**Coast-aware smoothing (`smoothFieldTC`; Dan chose this 2026-11-28 over a 1° kernel or no
smoothing).**

TC wind and rain fall off steeply inland. The plain 2° neighbourhood, built for sparse Storm Events
reports, therefore read coastal counties 2–8× low. For example, Brunswick NC had hurricane-force
winds in 6 of 22 seasons (0.27/yr), but the plain 2° average gave 0.035, "one every 28 years".

The fix: each neighbour's 2°-Gaussian × area weight is also multiplied by

    exp(−½ ((c_j − c_i) / (25 km + 0.25 c_i))²)

where c is the distance from the sea coast. A coastal county is thus averaged along the coast, and
an inland one with counties equally far inland.

Storms per season, 2004–2025:

| County | Hurricane force: own / plain 2° / coast-aware | TS force: own / plain / coast-aware |
|---|---|---|
| Brunswick NC (0 km) | 0.27 / 0.035 / 0.11 | 1.59 / 0.84 / 1.36 |
| Charleston SC | 0.14 / 0.025 / 0.08 | 1.68 / 0.77 / 1.32 |
| Orleans LA | 0.18 / 0.075 / 0.16 | 0.82 / 0.54 / 0.79 |
| Galveston TX | 0.14 / 0.054 / 0.13 | 0.64 / 0.32 / 0.55 |
| Wake NC (139 km) | 0 / 0.019 / 0.004 | 0.73 / 0.57 / 0.53 |

What remains below a county's own rate, as for Brunswick, is genuine averaging along the coast.
The storm list under the rows is always the county alone.

**Tests:** `test_scsdash.js`, section "tropical-cyclone rows" (10 checks). They cover:

- the own-county rates re-derived from the data file;
- the coast-aware weighting recomputed from the neighbours the page reports (`tcSmoothDebug`, a
  test-only accessor);
- dilution fixed at the coast, and inland counties not lifted;
- storm-list links;
- the footnote.

## Extreme heat (ERA5)

Two hazards, both from the ECMWF **ERA5** reanalysis rather than reports:

| Key | What counts as a day | Thresholds |
|---|---|---|
| `heat` | daily maximum 2 m air temperature ≥ threshold | 90, 95, 100, 105 °F |
| `heatindex` | daily maximum NWS heat index ≥ threshold | 90, 100, 105, 110, 115 °F |

Hourly 2 m temperature and dewpoint, 0.25°, lower 48 (24–50 N, 125–66 W), 1950 onward, read
straight from NCAR's ERA5 copy on AWS (`nsf-ncar-era5`, ds633.0) with byte-range requests,
so only the chunks over the U.S. are downloaded (~50 MB per month). No account or key needed.

- **Heat index** follows the NWS procedure (simple formula; Rothfusz regression when the
  average of that and T is ≥ 80 °F; low- and high-humidity adjustments). RH from T and Td by
  the Magnus formula. `heatcalc.py`.
- **Days** run midnight to midnight local standard time, by longitude (UTC offset
  round(lon/15) h, halves rounded up). A day needs ≥ 16 of its 24 hours. Daily maxima are
  stored in tenths of °F **truncated**, so "stored ≥ threshold" is exactly "true value ≥
  threshold" (rounding had let 89.95 °F count as 90). UTC days, which the Indiana card used, end at 7 pm in Indiana and let one
  hot evening count on two days: about 4% more days at ≥90 °F, 10% more at ≥105 °F.
- **Counties**: each ERA5 cell gets its own day counts; a county's count is the
  area-weighted mean over the **land** cells it overlaps (ERA5 land–sea mask ≥ 0.5), each also
  weighted by its **land fraction** (`geo_heat/weights.json`, from the site's own county outlines
  and `geo_heat/lsm.nc`). Partly-sea cells (mask 0.5–0.9) still run cooler than the land beside
  them, so they count in proportion to their land (2026-10-22 review: 1991–2020 days ≥ 90 °F,
  Miami-Dade 41 → 47, Monroe FL 40 → 50, Galveston 44 → 46; inland counties unchanged). A
  stricter rule (cells ≥ 0.8 land, nearest-land fallback) would move coastal counties further
  (Miami-Dade ≈ 66 for 2015–24) but leaves counties such as Orleans with no cell at all.
  Sea and lake cells carry marine temperatures; including them had pulled coastal counties
  far down (Galveston 54 → 31 days/yr ≥ 90 °F). The 4 counties on no land cell (Nantucket,
  Dukes, San Juan WA, Northampton VA) take the nearest land cell — the days a typical place in the county saw. State and national panels
  are the area-weighted mean over counties. Values are stored as integers: tenths
  of a day for counties and boxes (`meta.vscale` = 10), hundredths for state and national series
  (`meta.rscale` = 100); the pages divide them back out. Alaska, Hawaii and Puerto Rico are outside the domain and
  show as no data.
- **2° boxes**: the land-fraction-weighted mean over the ERA5 land cells whose centres lie in a
  U.S. county in the box (252 boxes; six all-water boxes are not drawn). On the grid page, the
  national panel and the smoothing weight each box by the U.S. land it holds
  (`geo/grid_landfrac.json`, county area inside the box over the box's area), for every hazard.
- **Provisional last month.** Until the next month is published, the last local day of the
  newest month lacks its final 4–8 hours (from 16:00 LST on the Pacific coast), so that month
  is flagged `provisional` in `heat_counts/` and `meta.provisional`; `update_heat.py` redoes it
  once the next month is out.
- **No smoothing.** The heat maps are always drawn raw (the Smoothing control is hidden):
  ERA5 is already a continuous gridded field, so the 2° blur would only smear real contrasts
  such as desert against mountains.

**Validation.** Written independently of the Indiana heat-index card
(`Baseball Cards/Heat Index Baseball Card`), then run with that card's settings (UTC days,
May–Sep, its 21 × 21 box) for 2000, 2005, 2012 and 2024: day counts at every threshold agree
at all but 2 of ~86,000 point-days; daily maxima agree to 0.2 °F wherever HI ≥ 80 °F (the
two codes use different formulas below 80 °F, which no threshold reaches).

**Caveats** (on the pages too): ERA5's daily maximum is the warmest *hourly* value over a
~25 km cell, so **temperature counts run well below airport stations**: about 0.6× the station's
days ≥ 90 °F at the median of 26 airports (2000–2025), 0.1–0.4× in some coastal and lake cities
(Seattle, Boston, Chicago, New Orleans), and Las Vegas 41 vs 82 days ≥ 100 °F. **Heat-index counts
are much closer** (Houston 2023: 139 vs 140 days ≥ 90 °F; Indianapolis 21 vs 22). Trends and
geography are more trustworthy than the absolute numbers. Before 1979 no satellite data fed
ERA5, so the earliest decades rest on fewer observations, and **the pages open on 1979**. **Heat index at 110/115 °F is
unreliable before ~1960**: early ERA5 has isolated one-hour dewpoint spikes (88 °F in Nebraska,
11 Jul 1954) that the heat index turns into 130–145 °F values; 1953–57 carry most of the
record's ≥ 130 °F cell-days. Not screened (the data are ERA5's own); flagged on the pages.
Credit: contains modified Copernicus Climate Change Service information; ERA5 is produced by
ECMWF.

**Independent audit (2026-10-19).** A separate reimplementation (own heat index, own
local-day grouping from raw hourly ERA5 at Phoenix, Houston/Gulf, 97.5 W, 82.5 W, a year end,
Nebraska 1954; own equal-area county weights; own box membership) reproduced the archive, the
counts, the boxes, the state/US series and the page JSON to within storage rounding, and
`update_heat.py` byte-for-byte. It found the coastal, rounding and truncated-last-day
problems fixed above.

### Building

```sh
# 1. daily maxima, one year per call (~10 min/yr; several in parallel is fine)
python3 era5_daily_max.py 2024            # -> daily/2024.npz (0.25°, tenths of °F)
# 2. monthly counts per county and 2° box
python3 build_heat_data.py counts daily heat_counts geo_heat/weights.json
# 3. the page files, merged into index.json and grid_index.json
python3 build_heat_data.py site heat_counts geo_heat/weights.json geo/counties.topo.json.gz data
```

`build_weights.py` makes `weights.json` from the county outlines (rerun if they change). It reads
`geo/counties.geojson` (the site's `geo/counties.topo.json.gz` converted to GeoJSON) and
`geo/lsm.nc` (ERA5 land–sea mask, kept as `geo_heat/lsm.nc`) relative to where it runs, and
writes `geo/weights.json`; copy that to `geo_heat/`.

### Monthly update

Needs `pip install numpy scipy fsspec aiohttp h5py`. The 0.25° daily archive (`daily/`,
~1.5 GB) is not kept in the repo; `heat_counts/` (one small file per year) is all the
update needs.

`update_heat.py heat_counts geo_heat/weights.json` processes the next month NCAR has
published (about a minute; `--max N` for several) straight into the counts, without the
0.25° daily archive; then rerun step 3. NCAR's AWS copy runs a month or two behind real time.

## Heavy rain (PRISM)

One hazard, `rain`: days whose **PRISM** daily precipitation total reached 1, 2 or 3 inches,
on PRISM's 4 km grid (PRISM Group, Oregon State University), lower 48, **1981 onward**
(PRISM's daily record). **The pages open on 2002** (changed 2026-10-22): from 1 January 2002
PRISM's daily precipitation uses radar (NWS Stage II/IV, MRMS from July 2020) to place rain
between gauges in the central and eastern U.S., and PRISM's own dataset document warns of
non-climatic trend effects. An independent check against long-record ACIS stations found
PRISM's heavy-rain days stepping up at 2002 in all 14 eastern states tested (PRISM ÷ station,
1981–2001 → 2002–2025: ≥ 1″ 0.83 → 0.97, ≥ 2″ 0.61 → 0.86, ≥ 3″ 0.47 → 0.78), with no step
in the West. Most of Indiana's 1981–2025 trend (≈ 0.47 of +0.75/decade) is that step. The
pages also smooth only the **trend** map for rain; the climatology is drawn raw (a blur moved
western rain-shadow counties by up to two orders of magnitude).

- **No daily data are downloaded.** ACIS (grid 21 = PRISM) counts the days on its own server:
  one `GridData` request per year with `"interval":"mly","reduce":"cnt_ge_0.995"` (and
  1.995, 2.995) returns monthly day counts for every cell of the lower 48 — about 175 MB of
  JSON and 2–3 minutes per year. The Indiana card instead downloaded every daily value
  (2.5 GB for one state). `prism_fetch.py`.
- **Thresholds** are on the daily total rounded to hundredths of an inch, the precision rain is
  reported in (so `≥ 0.995`). That is what the card's download did, and it reproduces the card
  **exactly**: all 8,002 Indiana cells × 3 thresholds, 2000–2007, cell by cell. Testing the
  unrounded value instead (≥ 25.4 mm) gives about 0.8% fewer ≥ 1″ days.
- **A day** is PRISM's: the 24 hours ending 12 UTC (about 7 am EST), the cooperative
  observers' day.
- **Counties**: each PRISM cell counts its own days; a county's value is the area-weighted mean
  of the cells it overlaps (`geo_rain/weights.json`); state and national panels are the
  area-weighted mean over counties — the days a typical place saw, the statistic of the card's
  maps. (The card's *statewide time series* counted days on which **any** cell in Indiana
  reached the threshold, ~130 days/yr at ≥ 1″; that is not shown here.) PRISM is land-only, so
  no land mask is needed; a cell is used only if it has data in every month of the record.
- **2° boxes**: the plain mean over the PRISM cells whose centres lie in a lower-48 county.
- **Provisional months**: PRISM revises about the last six months as late reports arrive; they
  are flagged `provisional` in `rain_counts/` and fetched again by every update.
- **Caveats** (on the pages): PRISM interpolates whichever gauges reported each day, and that
  network changes over time, so trends carry some network uncertainty; a 4 km cell smooths the
  most intense local downpours.

### Building

```sh
# 1. per-cell monthly counts, one request per year (2-3 min each; 3 at a time is fine)
python3 prism_fetch.py 2024                 # -> cells/2024.npz (kept outside the repo)
python3 prism_fetch.py 2026 9               # a partial year: through September
# 2. county/box weights (needs cells/, geo/counties.geojson); copy geo/weights.json to geo_rain/
python3 build_rain_weights.py
# 3. per-year county and box counts, then the page files (merged into index.json etc.)
python3 build_rain_data.py counts cells rain_counts geo_rain/weights.json
python3 build_rain_data.py site rain_counts geo_rain/weights.json geo/counties.topo.json.gz data
```

`build_rain_data.py site` reuses `build_heat_data.py`'s site stage (same file format).

### Monthly update

`prism_update.py rain_counts geo_rain/weights.json` re-fetches every month from the oldest
provisional one through last month (one request per calendar year in that window, a minute or
two), rewrites the affected `rain_counts/<YEAR>.npz`, and exits 0 if anything was new or
revised (3 otherwise); then rerun the `site` step. Needs `numpy scipy requests`.

## Snowfall (COOP / first-order stations)

Station hazard `snow` ("Snowfall"): days with at least **1, 4, 6 or 12 inches** of new snow, over
a **July–June season** labelled by its ending year (1951 = 1950–51 … 2026 = 2025–26), at NOAA
Cooperative Observer and first-order stations (GHCN-Daily, through ACIS). No gridded product
estimates daily snowfall well enough for trends (PRISM has none; NOAA's National Gridded
Snowfall Analysis starts in the late 2000s; Kluver et al.'s 1° grid ends in 2009), so this is
station-based. CoCoRaHS is left out: its records mostly begin after 2000.

**Quality control**, after Kunkel et al. (2009, *JTECH* 26, 33–44), automated (`snow_qc.py`):

- *Days.* Trace = 0. A blank snowfall becomes 0 when precipitation was 0, or fell with Tmin
  above 32 °F (Kunkel's zero-fill). Accumulated multi-day values (A/S) are missing. Set to
  missing as suspect: > 60 in; ≥ 1 in with exactly 0.00 in precipitation.
- *Seasons* (a failed season is no observation, never zero): October–May ≥ 90% complete after
  zero-fill; at least one snowfall **report** (judged before zero-fill) in each of December,
  January and February; not *estimated* — EPA's screen: more than 10 days with snow and
  precipitation, over half of them exactly 10:1.
- *Changed 2026-10-22 after an independent review:* the December–February check used to run
  after zero-fill, so a station that had stopped measuring snowfall (e.g. Sea-Tac 1997–2003,
  Atlantic City Marina) still got "valid" seasons of zeros — 2,967 such seasons in the old QC
  set. And two screens Kunkel did not use (ratio > 60:1; snowfall equal to the depth already on
  the ground) were dropped: they removed real heavy-snow days, mostly at first-order stations
  (Syracuse's 1991–2020 mean 111″ with them vs the 128″ normal).
- *Stations.* Shown with ≥ 30 valid seasons (6,673). The default **QC set** (1,134) also needs
  ≥ 60 of 76 seasons, ≥ 5 valid in 1951–60 and in 2017–26, and no break or drift against its
  neighbours: log ratio of seasonal totals to the median of up to 10 neighbours (≤ 200 km,
  ≤ 500 m elevation difference, each scaled to the station's mean); inhomogeneous if a Pettitt
  change point has p < 0.01 and a step > 20%, or a linear drift has p < 0.01 and > 5%/decade.
  That replaces Kunkel's seven-expert panel. Stations averaging < 3 in a season, or with too
  few neighbours (285 of the QC set: 849 homogeneous + 285 untestable), cannot be tested that
  way and are kept on length.
- Every station's verdict, test statistics and membership of Kunkel's own 420-station set
  (NCAR ds510.5) are in `snow_station_qc.txt` (CSV). Of Kunkel's 393 stations that still have
  ≥ 30 seasons here, 201 pass, 141 fail the length rules (many closed or degraded after 2007,
  where Kunkel's period ends), and 51 show a break against neighbours.

Sanity check (mean seasonal snowfall, all valid seasons): Buffalo 94″, Syracuse 107″,
Denver 57″, Minneapolis 52″, Boston 43″, Indianapolis 25″, Seattle 8″, Atlanta 2″ (before the
2026-10-22 rerun). QC-set national panel (558 stations in ≥ 90% of seasons), 1951–2026: 11.0
days a season at ≥ 1″ (trend −0.23/decade, p = 0.01), 2.5 at ≥ 4″ (−0.04, p = 0.10), 1.1 at
≥ 6″, 0.14 at ≥ 12″ (no significant trend). The mean is higher than before the rerun (7.1)
because the invented zero seasons, mostly at low-snow stations, are gone.

The lower panels average stations observed in ≥ 90% of the window's seasons, as departures from
each station's own mean (added back to their average), so a station missing a season does not
shift the series (other station hazards require every year). Station trend maps apply the same
coverage gates as counties, over the station's observed seasons (which must cover at least half
the period); stations that fail are drawn hollow.

### Building (about an hour, in the cloud)

```sh
python3 snow_candidates.py          # station list per state -> candidates.json (~8,600 with >= 30 yr)
python3 snow_fetch.py 6             # daily snow, depth, precip, Tmin per station -> daily/*.npz (~45 min)
python3 snow_qc.py daily candidates.json data/snow.json.gz --report snow_report.json
python3 snow_index.py data/snow.json.gz data/index.json
```

Rebuild once a year, after a season ends (e.g. in August): COOP reports arrive with a lag, and
the homogeneity tests use the whole record.

## Freezing rain (national, GHCNh)

`fzra`: days with freezing rain at airport weather stations across the **lower 48**, July–June
seasons labelled by the ending year, **2001–2026** (the 2025–26 season is the newest complete one).
Levels: any, ≥ 3 h, ≥ 6 h of freezing rain in the day.

- **Source: NOAA GHCNh** (Global Historical Climatology Network-hourly), NCEI's successor to ISD
  Global Hourly, which froze in Aug 2025. GHCNh carries the same raw METAR text, is rewritten
  daily, and runs about three months behind real time. Per station-year **parquet** files
  (~1.2 MB, against 13 MB as PSV): the whole national record, 1,062 ids × 27 years, downloads
  in ~6 minutes (`ghcnh_fetch.py`).
- **Method unchanged from the Indiana build** (`build_station_data.py`, which this replaces for
  freezing rain): a day counts when any report that UTC day contains `FZRA` (`FZRANO` excluded);
  higher levels count distinct UTC hours with such a report; a season below 90% of days reported
  is *no observation*. Rebuilt from GHCNh, the 12 Indiana stations reproduce the ISD counts in
  **258 of 264 station-seasons**; the other six are GHCNh carrying reports the ISD copies lacked
  (Goshen 2002–04) or one-hour boundary cases (Indianapolis 2004–05 at ≥ 3/≥ 6 h).
- **Stations** (`fzra_stations.py` → `fzra_stations.csv`): every federal ASOS in the lower 48
  (NCEI HOMR `asos-stations.txt`), plus other GHCNh airfields that had round-the-clock observers
  before automation (mostly military fields), inside a lower-48 lat/lon box (GHCNh files Aruba
  and Curaçao under state "CA"). 948 stations have at least one complete season.
  Stations within 3 km are one site, read as the union of their ids (GHCNh often files a site's
  pre-ASOS years under an older WBAN, e.g. Terre Haute 93823 / 03868).
- **Fog and rime sites left out** (2026-10-22): `ghcnh_daily.py` also counts, of each day's
  FZRA hours, those reported with freezing fog (`fg`) and with visibility ≤ ½ mile (`lv`).
  `build_fzra_data.py` drops a site when either share is ≥ 50% over its record (with ≥ 20 FZRA
  hours): Mount Washington, Sexton Summit, Stampede Pass, Blue Canyon, Mullan Pass, Guadalupe
  Mountains and Bryce Canyon (listed in `meta.fogExcluded`). Their "freezing rain" is mostly ice
  from cloud or fog (Sexton Summit: 79% of FZRA reports with no measurable precipitation). Across
  the 676 sites with ≥ 20 FZRA hours the median shares are 0.7% and 1.3%.
- **QC set, the default** (`dp` = 1; 547 stations): DelPizzo et al. (2025)'s criterion, an
  overnight human observer, applied nationally from the data. A site qualifies if in 1985, 1987
  or 1990 it had a report in the local small hours (01–05 LST) on ≥ 90% of its observing days
  (`overnight.py`; the distribution is bimodal but not cleanly: about 546 sites pass, 127 never
  observed overnight and 285 did so on 5–90% of nights). The test describes 1985–90, not today:
  many QC sites are now fully automated, and sites opened after 1990 (Denver International) fail
  it by construction.
  This reproduces their Great Lakes list: **75 of their 76 U.S. sites pass**; the 76th,
  Champaign (0.55), is kept because it is on their list (`dpl` = 1 marks their sites). In
  Indiana it keeps exactly their five plus Terre Haute and Grissom AFB. In their region it also
  passes ~38 sites they did not keep; about 14 of those have long gaps in 1979–2020, their
  period, and the rest (mostly military fields, Terre Haute, Quincy, Waterloo, Dubuque…) are
  unexplained without their station-selection notes.
- **How much the screen matters**: less than assumed. Over 165 pairs of an unscreened station
  and a QC station within 60 km, the unscreened one averages **+5%** freezing-rain days (median;
  +4% at ≥ 3 h, −5% at ≥ 6 h). In Indiana the unscreened sites run ~+20%. (The older "74% more,
  Eagle Creek 3.5× Indianapolis" figure predates the FZRANO fix.)
- **Results, 2001–2026, QC stations in every season (487)**: 2.49 freezing-rain days a season
  on average, trending **−0.37 days/decade (p = 0.04)**; ≥ 3 h −0.26 (p = 0.01), ≥ 6 h −0.12
  (p = 0.005). Treat the decline cautiously: p moves to 0.08 for 2001–2025 or 2002–2026, no region
  is significant alone, and the unscreened/QC ratio fell from 1.11–1.26 in 2001–05 to about 1.0
  after (trend p = 0.008), pointing to an early-2000s change in automated reporting. Highest
  lowland climatologies: Bradford PA, Rochester MN, Worcester MA, northern Maine and New York
  (9–13 days a season).
- `daily/` is kept as `fzra_daily.tgz` (3.8 MB): per station id, every observed UTC day with its
  FZRA hour count, the fog and low-visibility subsets of those hours, and the highest PK WND gust
  (kept for a future national peak-wind build).

### Building

```sh
# stl.csv, inv.txt = GHCNh doc/ghcnh-station-list.csv and doc/ghcnh-inventory.txt (not kept: 95 MB)
python3 ghcnh_fetch.py cache 1985 @cand_usw.txt   # and 1987, 1990: USW sites with 1980s data and a modern record
python3 overnight.py 1985; python3 overnight.py 1987; python3 overnight.py 1990
python3 fzra_stations.py                     # -> fzra_stations.csv
python3 ghcnh_fetch.py cache 2000-2026 @ids_all.txt
python3 ghcnh_daily.py cache daily           # reduces and deletes the parquet files
python3 build_fzra_data.py fzra_stations.csv daily data
```

### Monthly update

`tar xzf fzra_daily.tgz && python3 fzra_update.py fzra_stations.csv daily data` re-fetches the
current and previous calendar years for every id (GHCNh revises both), re-reduces them, rebuilds,
and exits 0 if `fzra.json.gz` changed (3 otherwise); then re-pack `fzra_daily.tgz`.
Needs `numpy pandas pyarrow requests`.
