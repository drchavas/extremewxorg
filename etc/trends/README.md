# etctrend.html — Extratropical Cyclone Climatology and Trends (DRAFT)

The tropical-cyclone trends page (`../../tc/trends/tctrend.html`) applied to extratropical
cyclones (ETCs), using the draft global ETC track database. Started 2026-11-28 at Dan's request
("an etctrend.html the same as tctrend.html but for the etc track database").
**Draft. The page is not linked from the site, is `noindex`, and is uncommitted.**

## What it shows

It uses the same single-SVG figure as tctrend:

- gridded climatology and trend, each with a zonal profile;
- the region's annual series;
- the seasonal cycle;
- twelve monthly panels.

The reduction, statistics, trend gates, smoothing and drawing code are tctrend's, unchanged.

| Field | What a cell-year holds | Statistics |
|---|---|---|
| Track density | 6-hourly positions ÷ 4 (cyclone-days) | mean |
| Storm count | distinct tracks through the box | mean |
| PACE (pressure deficit) | Σ (1010 − P)² over positions with P < 1010 hPa, in 10⁴ hPa² | mean |
| Central pressure | sea-level pressure at the cyclone centre | mean, median, 25th, 10th percentile, minimum |

- **Thresholds:** all positions, P ≤ 1000, ≤ 990 and ≤ 980 hPa.
- **Grid:** 5°, the whole globe (−90 to 90).
- **Years:** calendar years 1980–2025, and the page opens on all of them.
- **Not offered:** there are no Vmax, ACE, R34 or Stages controls. The Stages element exists but is
  hidden, because the shared code fills it.

## Data

The source is the global ETC track release of 2026-11-13. It is TempestExtremes run on hourly ERA5
mean sea-level pressure, with the Gore, Zarzycki & Gervais (2023) and Kiefer et al. (2026)
settings. A copy is in `Claude outputs/etc_tracks/release_2026-11-13/`, and its README covers the
method and validation (PROJECT.md §5).

- **Positions:** 6-hourly only (00/06/12/18 UTC), the same convention as tctrend.
- **ETC filter:** the filter the release itself suggests. Of 1,301,667 6-hourly positions it drops:
  - 45,739 on `lowlat` tracks, which never reach 30°;
  - 73,190 with an IBTrACS tropical-stage match (`tc_sid`);
  - 85,462 inside a track's tropical phase (`tc_phase_start`..`tc_phase_end`, inclusive);
  - 41,384 over terrain at 1,500 m or more (`elev_m`).

  The groups overlap. The result is **1,150,118 positions on 63,331 tracks**.
- **Pressure** is rounded to whole hPa, half to even. Every sum, minimum and percentile is
  then exact on the integers the value histograms store.
- **Year** is the calendar year of the position, so a Northern Hemisphere winter is split across
  two years.

## Regions

No standard set of extratropical "basins" exists. The regions are the 58 IPCC AR6 reference
regions (Iturbide et al. 2020, ESSD 12, 2959; `geo/IPCC-WGI-reference-regions-v4.geojson`, from the
IPCC-WG1 Atlas repository). They are grouped into 19 regions:

- **Each ocean storm track is one region:**

  | Region | AR6 regions |
  |---|---|
  | N. Pacific | NPO |
  | N. Atlantic | NAO |
  | Mediterranean | MED |
  | S. Atlantic | SAO |
  | S. Indian | SIO |
  | S. Pacific | SPO |
  | Southern Ocean | SOO |

- **North America is split west / central / east,** as Dan suggested:

  | Region | AR6 regions |
  |---|---|
  | West | NWN + WNA |
  | Central | CNA |
  | East | ENA + NEN |

- **Other land regions:**

  | Region | AR6 regions |
  |---|---|
  | Europe | NEU + WCE + EEU |
  | Northern Asia | WSB + ESB + RFE |
  | Central & East Asia | WCA + ECA + TIB + EAS |
  | Arctic | ARO + GIC + RAR |
  | S. South America | SWS + SES + SSA |
  | Southern Africa | WSAF + ESAF + MDG |
  | Australia & NZ | CAU + EAU + SAU + NZ |
  | Antarctica | EAN + WAN |

- **Tropics:** the 21 tropical regions together.
- **Composites:** Global, NH and SH are cell masks, as on the TC page.

Each 5° cell belongs to the AR6 region that contains its centre. The AR6 polygons tile the globe,
so the 19 regions partition it exactly and region totals add up to the global total (this is
tested).

One centre lies exactly on a shared boundary: 27.5°N 92.5°E, between the Tibetan Plateau and
S. Asia. The rule is therefore to test the centre nudged 1e-6° west and toward the equator, which
puts that cell in S. Asia (Tropics). The map picker and the outlines read `cell_region` from
`index.json`, not boxes.

## Files

| File | Role |
|---|---|
| `build_etc_trends.py` | Builder (see below) |
| `make_etc_page.py` | Writes `etctrend.html` from `tctrend.html` |
| `data/index.json` | Grid, regions (`basins`, `basin_cells`, `cell_region`, `cell_ar6`), thresholds, filter counts |
| `data/grid_etc.json.gz` | Sparse columnar records, 3.4 MB |
| `ref_etc.py` | Independent reference values |
| `ref_etc.json` | Output of `ref_etc.py` |
| `test_etctrend.js` | Page tests |

### Builder

`build_etc_trends.py` **imports `../../tc/trends/build_tc_trends.py`** and swaps that module's
TC constants for ETC ones:

- **Thresholds:** the "wind" column carries the deficit 1010 − P, with bin edges 10/20/30 hPa.
- **Stages:** one stage, `ETC`.
- **Regions:** the AR6 groups.

It then calls the TC module's `aggregate`, `storm_counts` and `month_table`. The output therefore
has exactly the schema tctrend reads. The TC-only arrays (Vmax, ACE, R34) are written as zeros,
which gzip to nothing.

**If you change those functions in the TC builder, rebuild and test both pages.**

### Page

`make_etc_page.py` writes `etctrend.html` from `tctrend.html` with anchored replacements, each of
which must match exactly once. The changes are:

- header and DRAFT labels;
- fields;
- defaults (1980–2025, all positions);
- `basinAt` reads `cell_region`;
- map rows 600 px tall, for a 180° globe;
- subtitle, footer and context notes;
- Methods.

Two ways to keep it current:

- After TC page changes, re-run `make_etc_page.py`. It fails loudly if an anchor moved.
- Or edit `etctrend.html` directly and stop regenerating it.

```sh
python3 build_etc_trends.py "../../../Claude outputs/etc_tracks/release_2026-11-13"   # ~20 s
python3 make_etc_page.py ../../tc/trends/tctrend.html etctrend.html
python3 ref_etc.py "../../../Claude outputs/etc_tracks/release_2026-11-13" > ref_etc.json
NODE_PATH=... node --max-old-space-size=8192 test_etctrend.js .                  # 36 checks
```

## Testing (36 checks, 2026-11-28)

`ref_etc.py` shares no code with the builder, the TC builder or the page. It re-implements:

- the ETC filter, as string comparisons on ISO times;
- the AR6 cell assignment, with matplotlib point-in-polygon instead of shapely;
- the thresholds and every statistic.

It reproduces the filter totals exactly (1,150,118 / 63,331).

The page then matches the reference in every year:

- annual series for 14 cases:
  - fields: density, storm count, PACE, and pressure (mean, p10, minimum, median);
  - regions: ocean, land, hemisphere and Tropics;
  - one latitude band.
- two complete month × year grids.

Other checks:

- the 19 regions tile the globe;
- region totals sum to the global total;
- NH + SH PACE equals the global PACE;
- months sum to the year;
- North Atlantic DJF exceeds JJA;
- Southern Ocean mean pressure is below 985 hPa;
- no TC wording remains in the figure;
- the DRAFT labels are present.

## Caveats (also on the page)

- The track database is a draft: unpublished and not peer reviewed. The filter is the release's
  suggestion.
- Monsoon and heat lows that reach 30° are not filtered out.
- High-terrain cells are empty or thin by construction.
- Trends come from one reanalysis seen through one tracker. ERA5's observing system changes (above
  all over the Southern Hemisphere oceans early on), and counts of shallow lows are the least
  robust part of the record.
- The early read (not checked against literature) is a global track density trend of
  +41 cyclone-days/yr per decade (p = 0.002, about +0.7% per decade, 1980–2025). PACE rises along
  60°S and falls over the central North Pacific.
