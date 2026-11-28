# Tropical Cyclone Trends

> **How to cite.** Chavas, D. R., 2026: extremewx.org: Climatologies and trends of weather and
> climate extremes — data and code. Zenodo, https://doi.org/10.5281/zenodo.23839256 (concept DOI,
> always the latest version). To pin exact numbers cite the version DOI; v2026.10 is
> https://doi.org/10.5281/zenodo.23839257.

**`tctrend.html`** is the page. The whole story of one field in one frame:

1. a gridded **climatology**, with its **zonal mean** beside it
2. a gridded **trend**, with its **zonal trend** and 95% band beside it
3. the region-aggregate **annual series**
4. the climatological **seasonal cycle**
5. a **month-by-month** grid of twelve small multiples, each with its own trend

The two map rows run the full width, and each profile is drawn inside its map's own
coordinate group using the map's `Y()` — so a band at 20°N sits exactly level with the 20°N
row of cells. That alignment is the point of pairing them: the eye reads "the increase is at
15–25°N" off the two together without converting between panels.

The whole figure is a single SVG, so it exports cleanly to PNG or SVG for a talk or a paper,
and it has a light theme for print. It mirrors `../../scs/trends/scstrend_state.html` for U.S.
severe convective hazards.

### How the maps are meant to be read

**The two maps are not equally certain, and only the trend map carries a caveat.** A cell's
climatology pools every year in the window — 45 of them by default — so at 5° it is reasonably
well determined and can be read at that scale. A cell's *trend* is a slope through only the
storms that happened to cross that box, which is a far smaller and noisier sample; it should be
read for the broad pattern, with the zonal profile beside it, rather than box by box. The page
says exactly this under the trend map.

Neither map is an estimate for a particular place *inside* a cell — risk at a point depends on
landfall geometry a 5° grid cannot resolve.

This is also why this is the primary page rather than the zoomable map: a fixed frame does
not invite anyone to zoom to their own town and read a value off one box.

**The trend map carries no significance marking, on purpose.** Whether a 5° box clears *p* < 0.05
depends mostly on how many storms happened to cross it, so a significant box beside a
non-significant one says nothing physical — and stippling one and not the other implies it
does. Significance is nested, too: a pooled region can be significant while every sub-box
inside it is not, and vice versa. So it is shown only where the sample is pooled enough to
carry it, in the zonal trend profile (filled markers) and in the basin series and each monthly
panel (slope and *p*, bold when significant). Per-cell *p*-values are still
computed; they are simply not drawn (this page has no CSV export — an earlier note here said they went into one).

**No R² anywhere.** R² answers "how much of the interannual variance does a straight line
explain", which is not the question these panels ask. Interannual TC variability is dominated
by ENSO and weather noise that no linear trend is meant to capture, so a low R² alongside a
clearly significant slope invites the wrong conclusion. What is reported instead is the slope
and its *p* — the size of the change and how confident one can be of its sign. The 95% limits
are drawn as the shaded band rather than spelled out, which keeps the headers readable.

<details>
<summary><b><code>trendmaps.html</code></b> — a pannable map explorer, kept but not actively maintained</summary>

One zoomable global map with live climatology, trend, late-vs-early change and single-year
views, plus a docked panel holding the trend by latitude and the annual series for whichever
region you pick, with the region's box outlined on the map. Hover any cell for a readout, click
for its full numbers; CSV export and shareable URLs included.

**Not in this repo.** `trendmaps.html` was never committed here, and as of 2026-10-10 no copy
exists anywhere in the Personal Website folder either; `test_maps.js` and `dump_maps.js`, which
could only crash without it, were removed then. The description is kept in case the approach
is wanted again. (Its notes below on longitude framing and °E/°W labels still apply to any
rebuild.)
</details>

## Fields

| Field | What a cell holds | Statistic |
|---|---|---|
| Track density (default) | storm-days: 6-hourly positions ÷ 4 | mean |
| Storm count | distinct cyclones through the box | mean |
| ACE | Σ Vmax² over the positions, in 10⁴ kt² | mean |
| PACE (pressure deficit) | Σ (1010 − Pmin)² over the same positions, in 10⁴ hPa² (added 2026-11-28) | mean |
| Intensity (Vmax) | 1-min sustained wind at those positions | mean, median, 75th or 90th percentile, maximum |
| Minimum pressure | central pressure at those positions | mean, median, 25th or 10th percentile, minimum |
| Size (R34) | mean radius of 34-kt winds, n mi (2004+) | mean, median, 75th or 90th percentile, maximum |

**Track density** counts 6-hourly best-track positions ÷ 4, so a storm lingering in a box counts
for more — a measure of exposure. It is the default because it is the simpler quantity: a
plain sum that adds up cleanly from cell to basin, and directly comparable with the notebook's
track density (which is the same thing without the ÷ 4).

**Storm count** counts each cyclone once per box per year however long it stayed — frequency
rather than exposure. It is the more careful quantity but the more awkward one, because
distinct counts do not sum between levels (see below).

These two were once a single "Track density" field with a Statistic toggle. They are now
separate fields, because the toggle read as a formatting choice when it is a change of
question — exposure versus frequency — and the two are not convertible into one another.
Links written under the old scheme (`?v=density&s=storms`) still resolve to the field they
named.

**ACE** — accumulated cyclone energy — is the sum of Vmax² over every 6-hourly position, in
10⁴ kt². It is time-integrated activity, so it rises with how many storms there were, how
strong each got, and how long each lasted; a season of many weak short-lived storms and one of
a few long-lived major hurricanes can have the same storm count and very different ACE. Like
storm-days it is extensive, so it sums cleanly from cell to basin.

Two details of the standard definition matter. ACE counts only **6-hourly synoptic positions**,
which is what these pages restrict to anyway, and only **tropical and subtropical stages** —
extratropical and remnant-low positions are excluded even when the wind is still above
threshold. That exclusion is not cosmetic: in the North Atlantic 14% of positions at ≥34 kt are
post-tropical, and counting them inflates the 2005 season to 273 against a published 245.
Excluding them gives 257, and 1994 lands exactly on its published 32. The conventional
threshold is ≥34 kt, which is this page's default; other thresholds work but are non-standard.

### PACE — a pressure-deficit index (added 2026-11-28)

**PACE** here is Σ (1010 hPa − Pmin)² over every 6-hourly position with Pmin below 1010 hPa,
in 10⁴ hPa², over exactly ACE's positions (tropical and subtropical stages, outside the Stages
control, same intensity threshold). It is the pressure analogue of ACE: extensive, so it sums
from cell to basin and month to season, and it grows with the number, duration and intensity of
storms. North Atlantic 2005 = 64.3, the largest of 1980–2024 (ACE 257).

The 1010 hPa background is the one Zarzycki, Ullrich & Reed (2021, *J. Appl. Meteor. Climatol.*)
use, but **this is not their PACE**. Theirs first converts the deficit to a wind with a fitted
quadratic wind–pressure relation so that it reads on the ACE scale. Dan's choice (2026-11-28) was
to sum the deficit itself: a wind–pressure fit ties Pmin one-to-one to Vmax, but central pressure
also depends on storm size and the Coriolis parameter, and the conversion only exists to match an
oversimplified convention. The plain deficit also carries over unchanged to extratropical
cyclones (planned etctrend page). Build: `PACE_P0 = 1010.0`; accumulator `sump2` in the main
records and the month table (`p2 = (1010 − p)²` where the position is tropical/subtropical and
p < 1010, else 0).

**PACE starts later than ACE, per region** (`field_start.pace` in `index.json`). Because it is a
sum, a season in which only some positions carry a pressure is biased low, not just noisier.
JTWC issued no central pressures before 1999–2002, and summing through that gap gives a global
1980–2024 trend of +56 ×10⁴ hPa²/decade that is almost entirely reporting; from 2002 the global
trend is −51 ×10⁴ hPa²/decade, in line with ACE. So a region's PACE begins in the first season
from which ≥ 90% of its tropical/subtropical positions at ≥ 34 kt carry a USA pressure, in every
later season; the page returns NaN (missing, not zero) before that for map cells, region totals
and months. The 34 kt floor is deliberate: the positions without a pressure later on are almost
all weak systems another agency tracked and the USA one did not (no USA wind either, so they are
not in ACE), and NHC's 1980–91 gaps are 25–30 kt depressions that add almost nothing to a squared
deficit. Multi-basin regions start with their latest basin; the South Atlantic (first storm 2004)
does not hold the southern hemisphere back.

| Region | NA | EP | WP | NI | SI | AU | SP | SA | NH | SH | Global |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PACE starts | 1980 | 1995 | 2001 | 2001 | 2002 | 2002 | 2002 | 2004 | 2001 | 2002 | 2002 |

**Choosing PACE starts the period at that region's start year** (Dan, 2026-11-28): `fieldY0()`
returns it for PACE, so the From box is clamped there and follows the region when it changes
(`setBasin` re-syncs the years); the reader's own start year (`Y0REQ`) comes back on leaving PACE
or moving to a region that starts earlier. Global PACE therefore opens on 2002–2024, the North
Atlantic on the usual 1990–2024. This is the same mechanism that holds Size (R34) at 2004+.

### Size (R34) — a much shorter and more uneven record

**Size** is the mean 34-kt wind radius (`USA_R34_NE/SE/SW/NW`) over the quadrants that *have*
gale-force winds, requiring **at least three of the four**, in nautical miles with a km toggle.
It measures how *large* a storm is, not how strong. This follows

> Chavas, D. R., J. A. Knaff and P. Klotzbach (2025). A simple model for predicting tropical
> cyclone minimum central pressure from intensity and size. *Weather and Forecasting* **40**(2),
> 333–346. [doi:10.1175/WAF-D-24-0031.1](https://doi.org/10.1175/WAF-D-24-0031.1)

**Why zeros are excluded rather than averaged in.** A zero quadrant says the storm has no gales
on that side at all — a statement about *asymmetry*, not radial extent. Averaging zeros in makes
size partly a proxy for intensity, because asymmetry is overwhelmingly a weak-storm phenomenon:

| Vmax | positions with ≥1 zero quadrant | dropped by the ≥3 gate |
|---|---|---|
| 34–49 kt | 35.0% | 24.6% |
| 50–63 kt | 6.7% | 1.5% |
| 64–95 kt | 0.1% | 0.0% |
| ≥96 kt | 0.0% | 0.0% |

On the 5,340 positions with at least one zero the two conventions differ by nearly a factor of
two — **46 n mi** with zeros against **86 n mi** without. Over the whole record the change moves
the median from 80.0 to 87.5 n mi. The ≥3 gate then removes 3,464 of 37,308 positions (9.3%):
below three quadrants what survives describes a lopsided fragment of a wind field, not a size.

**Missingness needs no rule.** IBTrACS fills these all-or-nothing — across 1980–2025 every
position has either 0 or 4 quadrants present, never 1–3 — and missing is blank, not a `-999`
sentinel. So a minimum-*present* threshold would never fire; the ≥3 rule is entirely about
non-zero quadrants.

**Selecting it pulls the period to 2004**, and the period box will not go earlier. The radii
appear in the file from about 2001, but 2004 is the first season NHC and CPHC best-track them
for *every* tropical-storm-force position:

| TS+ positions with all four quadrants present | NA | EP | WP | SI | SP | NI |
|---|---|---|---|---|---|---|
| 1980–2003 | 11% | 7% | 10% | 7% | 4% | 6% |
| 2004–2025 | **100%** | **100%** | 90% | 87% | 87% | 84% |

Note that *usable* coverage after the ≥3-non-zero gate reorders this: NA falls to 74% and EP to
82%, while the JTWC basins are untouched at 84–90%. That is not NHC being worse — it is NHC
recording genuine zero quadrants for asymmetric weak storms, which JTWC essentially never does.
The gate removes exactly the positions where the two agencies' practice differs most, which is
an argument for it rather than against it.

The reason the JTWC basins plateau instead of filling is documented: JTWC considers position and
intensity reliable from 2000, but its **34-kt wind radii were not retrospectively
quality-controlled until 2016**, with accuracy improving gradually thereafter. Before that they
are operational estimates that never went through post-storm review.

> Howell, B., A. Howard, M. Kucas, C. R. Sampson, L. Cowan and B. Strahl (2025). *The Joint
> Typhoon Warning Center Tropical Cyclone Best Tracks, 1945–2025.* Naval Research Laboratory
> Report NRL/7550/FR--2025/3.
> [PDF](https://www.metoc.navy.mil/jtwc/products/best-tracks/JTWC_TC_Best_Tracks_NRL_Report.pdf)

So the page's caveat is **basin-aware** rather than generic: it says "this region is NHC/CPHC
best-tracked throughout" in the Atlantic and East Pacific, and in a JTWC basin with a pre-2016
start it names the region and suggests setting the start year to 2016. Saying "some basins are
worse" in the abstract is easy to read past; naming the one on screen is not.

**Storage note.** R34 is a mean of three or four integer quadrants, so it lands on thirds or
quarters of a nautical mile. The build's `q()` rounds to integers — exact for winds and
pressures, which are integers in kt and mb — so the R34 sums are stored as **1/12-nmi fixed
point** (`×12`, `R34S`, the lcm of 3 and 4) and divided once on load. Without that, `ref_values.py` caught 23 of 45 annual values disagreeing in the fourth
significant figure. It is a good example of why the reference re-derivation is worth keeping.

Each field is available at four cumulative intensity thresholds — all positions, ≥34 kt (TS+),
≥64 kt (Cat 1+), ≥96 kt (Cat 3+) — over any year window in 1980–2025, on a 5° grid.

## Stages: which part of a cyclone's life counts

IBTrACS classifies every position into one of six `NATURE` stages. This is a closed list — there
is no "post-tropical" category, which is an NHC product term rather than an IBTrACS one.

| code | meaning | positions 1980–2025 | at ≥34 kt |
|---|---|---|---|
| `TS` | Tropical | 115,688 (75.6%) | 72,548 |
| `DS` | Disturbance | 11,601 (7.6%) | 542 |
| `NR` | Not reported | 8,816 (5.8%) | 599 |
| `ET` | Extratropical | 8,166 (5.3%) | 2,366 |
| `MX` | Mixture (agencies disagree) | 7,632 (5.0%) | 1,351 |
| `SS` | Subtropical | 1,093 (0.7%) | 562 |

Where each falls relative to a storm's tropical/subtropical phase:

| | before | during | after | never tropical |
|---|---|---|---|---|
| `ET` | 4% | 1% | **95%** | 0% |
| `DS` | **43%** | 8% | **48%** | 1% |
| `MX` | 23% | 35% | 41% | 0% |
| `NR` | 44% | 2% | 30% | **25%** |
| `SS` | — | **100%** | — | — |

So **`ET` is in effect the post-tropical stage** — 95% of it follows the tropical phase.
**`DS` is not**, being split almost evenly between the pre-genesis disturbance and the decaying
remnant; labeling it post-tropical would be wrong about half the time. Splitting it by position
within the track would give a genuine remnant-low category, but that is a derived quantity, not
one the file carries. `SS` is always mid-life, never a transition state.

### The nine selections

**`NR` and `MX` are not stages.** They say the stage is unknown (`NR`, not reported) or contested
(`MX`, agencies disagree). In some basins they are a large share of the record: every North
Indian position in 1990, 1991, 1993, 1994 and 1995 is `NR` (and 30.5 of 36.75 TS+ storm-days in
1992). So the composite selections treat them as **tropical-or-unknown and keep them**, the same
rule as the ENSO page's TC builder (`enso/build_enso_tc.py`, which drops only `ET` and `DS`).

| key | selection | stages | NA, TS+, 2004–2024 storm-days |
|---|---|---|---|
| `all` | All stages | all six | 1949.5 |
| **`tset`** | **Tropical + extratropical (all but disturbance)** — default | TS SS ET MX NR | **1880.75** |
| `trop` | Tropical (all but extratropical and disturbance) | TS SS MX NR | 1602.0 |
| `ts` | TS-labeled only | TS | 1546.5 |
| `et` | Extratropical only | ET | 278.75 |
| `ss` | Subtropical only | SS | 55.5 |
| `ds` | Disturbance only | DS | 68.75 |
| `mx` | Mixture only | MX | 0 |
| `nr` | Not reported only | NR | 0 |

**The default** — a cyclone and the post-transition storm it becomes, which is what most hazard
questions mean by the event — drops only disturbances. **`trop`** is the tropical-cyclone-only
view. **`ts`** is the strict label, kept for completeness; it drops `NR` and so shows the same
false North Indian rise the old default did.

The six single stages partition the record exactly (they sum to `all`), `tset = all − ds` and
`trop = tset − et = ts + ss + mx + nr`, all to machine precision. `test_tctrend.js` asserts each.

**Corrected 2026-10-22: the default used to be `TS + ET` only.** That deleted every `NR`
position, which erased the North Indian Ocean for 1990–95 (TS+ storm-days 0, 0, 6.25, 0, 0, 0
against 9, 11, 36.75, 6, 12, 11) and turned its trend into **+5.06 storm-days/yr per decade,
*p* < 0.001**. With `NR` kept it is **+1.31, *p* = 0.36** — small and not significant (found by an
independent review). It also dropped `SS` and `MX`. Other basins moved by much less: at TS+
over 1990–2024 the global storm-day trend went from −20.4 to −20.1 per decade and the South
Indian from −3.7 to −2.1 (its early `NR`/`MX` positions); global TS+ storms went from 86.0 to
87.3 a year. The stage labels in old links still resolve (`g=tset`, `g=ts`, …) — `ts` now
means the strict TS label, as its new name says.

**Extratropical positions dominate high latitudes.** Under the default, ET is under 1% of TS+
positions equatorward of 30°, 6% at 30–35°, 15% at 35–40°, 56% at 40–50° and 98% at 50–60° (global, 1980–2025). So the
deep pressures and large radii on the poleward side of the Pmin and R34 maps and profiles are
post-transition lows. The default was kept rather than switched per field (a control that
silently changes with the field is worse than a note), and the page says so in a note whenever
Pmin or R34 is shown with ET included.

### ACE ignores this control

ACE is defined over tropical **and subtropical** stages. Letting a selection like
*TS-labeled only* apply to it would silently drop the subtropical contribution (and the default
would add extratropical positions) and
produce a non-standard number under a standard name, so ACE is summed outside the stage filter
and is identical under all nine settings — asserted to 1e-6.

Worth noting that even a careful outside source leaves this implicit:
[global-tropical-cyclones.com](https://global-tropical-cyclones.com/methodology) states the
stage restriction in its *Named Storm* definition ("≥ 34 kt while in a tropical or subtropical
stage") but omits it from its *ACE* definition ("over all synoptic fixes at or above 34 kt").
Their numbers are consistent with applying it — see
[`COMPARISON_vs_gtc.md`](COMPARISON_vs_gtc.md) — but it is inferred, not stated.

### How it is stored

Sums are additive over stage, so the build puts the `NATURE` index in the key of every additive
record — `(cell, year, bin, stage)` — and the page adds whichever groups a selection names. That
costs +17% rows (34,552 → 40,325) rather than eight copies of everything.

**Distinct storm counts are not additive over stages.** A cyclone with both tropical and
extratropical positions in one box is one storm there, not two — summing the per-stage counts
over-counts, which `test_tctrend.js` asserts directly. So the build emits **one count column per
selection** (`ns`, `ns_tset`, `ns_trop`, `ns_ts`, …) on the all-stages key set. Fourteen
reference cases in `ref_values.py` re-derive stage-filtered series independently, storm counts
included.

Payload: 0.47 → 0.68 MB gzipped (0.71 MB with the ninth selection and the per-position basin).

## Period: 1980–2025 in the data, 1990–2024 by default

The build ingests from **1980**, but both pages open on **1990**. Klotzbach et al. (2022)
take 1990 as the point from which the global best-track record is reasonably reliable and
homogeneous — geostationary coverage and Dvorak practice had settled by then — and that is a
better default than an era whose apparent trends partly measure the observing system. Earlier
years stay one keystroke away in the period control.

> Klotzbach, P. J., K. M. Wood, C. J. Schreck III, S. G. Bowen, C. M. Patricola and M. M. Bell
> (2022). Trends in Global Tropical Cyclone Activity: 1990–2021. *Geophysical Research Letters*
> **49**(6), e2021GL095774. [doi:10.1029/2021GL095774](https://doi.org/10.1029/2021GL095774)

**The last season is provisional.** IBTrACS best tracks are reanalyzed after the season, and
until that happens the positions carry a `PROVISIONAL` track type and intensities can still
move — 70% of 2025's synoptic positions are provisional as of this build. The season is
complete in coverage (105 storms, 97 at TS+, comparable with recent years), so it is included
in the data rather than dropped, and the build records the first such year in `index.json` as
`provisional_from`.

**The default window ends the year before it** — 1990–2024 as of this build. A season whose
intensities are still going to move should not be the endpoint that anchors every trend on the
page, and an endpoint is the most influential point in a slope. Extend the period control to
2025 and it is included, with the header saying what it is. The cutoff is derived from
`provisional_from` rather than hardcoded, so the next rebuild advances it without a code change.

2026 is excluded outright: it is a partial season.

(`trendmaps.html`, if you use it, adds three more ways to look at the same cell values: trend
per decade, change between the late and early halves of the period, and a single year with a
play button.)

## Three decisions that matter

**Synoptic positions only.** About half of all IBTrACS rows are 3-hourly interpolated
positions (03/09/15/21 UTC). Counting them doubles the track density for no extra
information. Only 00/06/12/18 UTC are used, so one count unit is one 6-hour storm position
and four is one storm-day. The 3-hourly fraction is stable at ~50% across 1980–2024, so this
is a scaling choice, not a trend correction.

**USA winds, not WMO.** `USA_WIND` is NHC in the Atlantic and East Pacific and JTWC
everywhere else: a uniform 1-minute sustained wind, present for 84% of synoptic positions.
`WMO_WIND` is whatever the responsible RSMC reports — it mixes 1-minute and 10-minute
averaging across basins, covers only 47% of West Pacific positions, and its global
availability climbs from 55% in 1980 to 85% by 2015. Any wind-thresholded field built on it
inherits that climb as a spurious upward trend, so it is not used. This is the main
departure from the source notebook.

**Empty ocean is not zero.** A grid cell that never sees a storm is left unpainted, and the
color ranges are quantiles weighted by how many positions a cell carries. Without both, the
~95% of cells that are empty or marginal set the scale and every basin collapses into the
bottom few percent of the color bar.

## Statistics

**Every trend on the page is ordinary least squares**, with a *t*-test for significance and a
95% band of slope ± *t*(0.975, *n*−2) · SE. There is no estimator menu. `test_tctrend.js` checks
the slope, p, R² and both confidence limits against `scipy.stats.linregress` to the last digit,
and re-checks the slope and CI on thirteen real basin/band series.

### Why not Theil–Sen

Theil–Sen with Mann–Kendall significance is the more general choice, and is usually preferred
because the median of pairwise slopes resists outliers. It does not work on this field:

> We use least-squares because Theil–Sen, while more general and often preferred to minimize
> the effect of outliers, doesn't work well for the map since many gridboxes have multiple
> years with zero storms, which means the median of pairwise slopes will come out simply as
> zero.

Two things compound to produce that:

- **Sparsity.** At the TS+ threshold the median active cell has storms in only **10 of 45
  years**. Most pairs of years are therefore two zeros, and their slope is exactly zero.
- **Quantisation.** Storm-days come in quarters (one 6-hour position), so even a dense cell
  has many exactly-tied years, and those pairs are exactly zero too.

Measured over the 791 active cells at TS+, **88% got a Theil–Sen slope of exactly zero** —
94.8% at Cat 1+ — versus **0%** for least squares. It was not confined to marginal cells: even
a cell with data in all 45 years could land on zero. The cells it silenced were the quiet ones
(0.34 storm-days/yr on average, against 1.92 for the rest), so the map lost precisely the
gradient it exists to show.

On the **pooled** series the problem does not arise, because summing a basin's cells removes
the sparsity: over 1980–2024 the two estimators gave −11.21 vs −11.30 storm-days/yr per decade
for the West Pacific, +15.13 vs +14.88 for the North Atlantic. The zonal profile and the annual
series would have been safe with either.

The page used to default the estimator per field and let the reader override it. That was worse
than picking one: a reader has no way to judge which estimator suits a field they are looking
at for the first time, and the two answers differ by enough on the map to matter. One estimator,
stated in the methodology, is the honest version. The Theil–Sen and Mann–Kendall code has been
removed rather than left dormant.

### The seasonal panels

The **seasonal cycle** averages each month over the selected years — the annual total falling in
that month for the extensive fields, and the position-pooled mean for the intensities, so a
busy year does not count the same as a quiet one. Under **Maximum / Minimum** and the
**percentiles** it is the mean over years of each year's monthly value (years with a storm that month) — the same statistic
as the climatology map. Until 2026-10-10 it was the single record over the whole period while
labeled an average (East Pacific October: 185 kt, Patricia, against a typical year's 106 kt).
Southern Hemisphere months are indexed by IBTrACS `SEASON`, so a December point belongs to the
following season's year. The **month-by-month** grid plots each
month's own annual series with its own trend, on one shared vertical scale so the months stay
comparable. For tropical cyclones that scale is dominated by the peak months, which is itself
the point: it shows how concentrated the season is.

Months are stored per basin rather than per cell — only these two panels need a month
dimension and both are region-level, so the table stays at ten thousand rows instead of
multiplying the 2,592-cell grid by twelve. Storm counts are counted separately per basin-month
for the usual reason: **a cyclone spanning two months is one storm in each, so the months do
not sum to the year.** `test_tctrend.js` asserts that they over-sum, so nobody can quietly wire
them back onto a total.

### Years with no storms

Most boxes are empty in most years, and "empty" means two different things depending on the
field. Conflating them would break the trends, so they are handled separately.

**Counts (storms, storm-days, ACE): a quiet year is a genuine zero and is kept.** Every year in the
window enters the fit. Dropping the zeros would regress only over the years that happened to
be active — precisely the years carrying the signal — and the slope would be meaningless. It
matters: at TS+ the median active cell is empty in **35 of 45 years**, and 49% of active cells
have storms in fewer than ten.

**Intensities (Vmax, Pmin): a quiet year has no defined mean and is dropped.** There is no
sensible zero for a wind speed, and zero-filling would drag every sparse cell's trend towards
nonsense. The series is then unevenly spaced in time, which least
squares handles correctly, dividing by the real Δx. The median active cell keeps 10 of 45 years. Verified exhaustively: across all
116,640 cell-years, no year without a qualifying position is ever assigned a value.

### The Maximum statistic

Each year contributes the single highest value among its qualifying positions — for a region,
the highest anywhere in it, not the average of its cells' peaks — and the trend is fitted through
that series of annual peaks. So it is the trend in the **extreme**, not in the distribution. A
flat maximum alongside a rising mean is perfectly possible, and because each year rests on one
observation the series is noisier than a mean.

**The intensity threshold barely affects it.** Where a cell-year survives at all, its maximum is
identical at every threshold in **100.0%** of cases — if the peak is ≥ 96 kt then restricting to
≥ 96 kt positions cannot change the peak. What the threshold changes is how many cell-years exist
at all: 15,301 at "all positions", 11,964 at TS+, 5,984 at Cat 1+, 2,449 at Cat 3+. On the
Maximum statistic the threshold is a coverage filter, not an intensity filter, which is not
obvious from the control.

**One artifact of the synoptic-only rule lands here specifically.** Agencies sometimes insert an
off-synoptic position precisely to capture peak intensity — the JTWC report says so explicitly —
and those rows are dropped. Measured over 1980–2025 it lowers the recorded peak for **57 of 4,435
storms (1.3%)**, by 5.7 kt on average, moving the global mean peak from 70.91 to 70.83 kt.

The shortfall is not stationary, which is what makes it worth recording:

| era | mean shortfall |
|---|---|
| 1980–1989 | 0.00 kt |
| 1990–1999 | 0.02 kt |
| 2000–2009 | 0.03 kt |
| 2010–2019 | 0.15 kt |
| 2020–2025 | **0.23 kt** |

Intermediate points have become more common, so this imparts a slight *downward* pressure on
maximum-Vmax trends of order 0.05 kt/decade, against typical slopes of 1–2 kt/decade. Small, but
it is an artifact of the filter rather than of the storms. Computing the maximum over all rows
including 3-hourly ones would remove it, at the cost of a statistic that no longer matches the
rest of the page.

### Smoothing

Both maps pass through a **Gaussian blur, sigma = 5°** — one grid cell, a 5×5 kernel with about
16% of the weight on the center box — on by default with an Off switch. A single 5° box is a small sample and the eye goes straight to isolated extremes;
blurring makes the coherent pattern the thing you see first, which is how the page asks these
maps to be read.

It is a **normalized convolution**: only cells that have a value contribute, and the weights are
renormalized by what was found. A plain convolution treating gaps as zero would drag every
coastal and basin-edge cell towards nothing.

| property | behavior |
|---|---|
| gated / empty cells | stay NaN — smoothing changes colors, never which boxes are drawn |
| longitude | wraps (verified symmetric across the seam); latitude clamps |
| spatial variance | falls, 0.861 → 0.645 for global TS+ storm-days |
| peak cell | 6.90 → 3.25, about **−53%** |
| sum over cells | rises ~3.7% — renormalization lifts edge cells, so totals are *not* conserved |
| zonal profiles, series panels | untouched |

Two consequences worth stating plainly. The color-bar maximum rescales with the smoothed field
(7.0 → 4.0 on the global default view), so it no longer corresponds to any real box. And because
the drawn value can sit far from the box's own number, **the hover tooltip shows both** —
`0.72 storm-days/yr (smoothed; this box 1.31)`. Without that, smoothing would quietly conceal
the data it is drawn from.

The kernel is in grid-index space rather than physical distance, so at high latitude it reaches
less far zonally than meridionally, by cos(lat). Below 40°, where nearly all the activity is,
that distortion is under 25%. Making it distance-isotropic would mean a latitude-dependent
zonal sigma — easy, but it was not worth the complexity for a display filter.

**The smoothed trend map is the trend of the smoothed field (2026-10-31).** It used to blur only
the cells that passed the trend rule, so cells with storms but too few storm years stayed gray
inside a smooth field. Now each year of each drawn cell's series is replaced by the same 5×5
normalized kernel average over the drawn cells around it, and the rule and the fit are applied to
that smoothed series (`smoothedTrend()`). For storm-days, storm counts and ACE this is exactly the
blur of every drawn cell's own ungated slope (tested); for Vmax, Pmin and R34 a year counts where
any neighbour had a storm. Global, TS+, 1990–2024: gray cells 409 → 26 (Cat 3+ density 267 → 22).
Hover still gives the cell's own trend, or says it is too sparse for one. The climatology map and
Min plot are unchanged, and nothing outside the drawn climatology cells is ever filled.

### Zonal profiles bin by latitude directly

The profiles are the same pooling operation as a basin aggregate with longitude ignored:
positions go straight into their 5° latitude band and are pooled there. For the extensive fields
that is the band total; for the intensive ones the position-weighted mean across the row. It is
*not* an average of the drawn cell values, and both map headers say so.

**The fit is two-stage: annual value first, then the slope over years.** For a cell-year, the
value is the mean (or max) over that year's positions; the trend is then fitted to that annual
series, with the gaps left out. Each year counts once regardless of how many positions it
contained. Pooling all positions instead would be a different estimator that weights busy
years more — for the cell at 20°N 155°E it gives 0.00 kt/decade where the annual-mean fit over
24 years gives −5.41.

A year represented by a single 6-hourly position is kept and weighted like any other: one
observation of a storm's intensity is still an observation. The regression is over annual
values, and how many positions produced each one does not enter it.

**Thin bands are faded (2026-10-27).** A band with fewer than `ZONAL_MIN_YRS` = 5 years with a
storm in the window is drawn on the climatology profile as a small gray marker on a dotted line,
with a "faded = < 5 yrs with a storm" note; the tooltip gives every band's year count. At the
edges of the storm belt a band can rest on one or two years and a handful of positions (47.5°S
at TS+, 1990–2024: one year, three positions), and there the mean, median, upper percentiles and
maximum collapse onto nearly the same value. The rule is fixed, does not follow Min plot, and
never touches the trend profile, whose own rule already needs at least 11 years.

### What has to be true before a cell is drawn, and before it gets a trend

Everything below counts **years that actually carry a storm**, not years used in the fit. That
distinction is what makes the thresholds work at all for counts: a count uses every year of
the window, so testing "years used" would always pass and a cell with two storms in
forty-five years would still be drawn a trend.

**To be drawn in color: `Min plot` years, default 1** — that is, show everything by default and
let the reader tighten it. Applies to every view, so the map keeps
the same cells as you switch between climatology, trend, change and single-year — the
membership does not shift under you.

**To be given a trend, three further conditions, all of which must hold.** All three are fixed
in the code and stated in the legend — there is deliberately no control, because a reader has
no way to judge what "min years = 7" buys them, so offering the dial mostly invites the wrong
answer.

| condition | value | why |
|---|---|---|
| years carrying a storm | **max(8, 30% of the period)** | sample size, scaled to how much record there is to be present for |
| those years span ≥ **70%** of the period | fixed | every cell's slope then refers to roughly the same epoch, instead of one cell reporting 1980–95 and its neighbor 2005–24 |
| ≥ **2** of them in each half | fixed | bounds leverage |

At the 1990–2024 default that first rule asks for 11 years; over 1980–2025 it asks for 14, and
on a 15-year window it falls to the floor of 8.

**Why the year count scales.** A fixed count is simultaneously too strict on a short window and
too lax on a long one. Requiring 10 years of the global TS+ track-density map:

| window | pass span + halves | + fixed `10` | + `max(8, 30%)` |
|---|---|---|---|
| 1990–2024 (35 yr) | 446 | 371 | 344 |
| 1980–2025 (46 yr) | 473 | 400 | 348 |
| 2000–2024 (25 yr) | 400 | 299 | 343 |
| 1990–2005 (16 yr) | 332 | **188** | 257 |
| 2010–2024 (15 yr) | 340 | **181** | 247 |

A fixed 10 halves the map on a 16-year window — not because those cells got worse, but because
10 is a large fraction of 16. On a 46-year window the same 10 is sparse and passes anyway. The
floor of 8 is there because a slope through fewer points means little regardless of how well
spread they are.

**None of the three subsumes another.** Span constrains only the two endpoint years: storms in
1990 and 2024 alone span 100% of the period. Adding the per-half rule only forces four years.
Conversely a year count says nothing about *where* those years fall. Measured on the global
TS+ map, 1990–2024:

| field | year count removes beyond span | span removes beyond year count |
|---|---|---|
| track density | 75 | 3 |
| ACE | 66 | 6 |
| Vmax | 75 | 3 |
| **Pmin** | 14 | **167** |

For four of the five fields the span rule is nearly redundant — but Pmin is exactly why it
stays. JTWC central pressure does not begin until 1999–2002, so a Pmin cell can satisfy any
year count entirely within the back two-thirds of the window and report a 2002–2024 trend
labeled 1990–2024. Span is the only rule that catches that.

**The zonal profiles do not respond to `Min plot`, on purpose.** They pool every cell in the
band, including any the map has grayed out, so the profile beside a map is *not* the row-average
of the boxes you can see. `Min plot` is a display threshold — "do not color a box I cannot
read" — not a claim that the storms in a thin box did not happen.

Making the profile follow the map would break it rather than reconcile it. For the extensive
fields a band value is the **total** across the row, so restricting the pool sums a smaller
region and still labels it the latitude band. Global track density, 1990–2024, at 17.5°N:

| cells pooled | band value |
|---|---|
| all 72 | 93.3 |
| 54 passing `Min plot` 5 | 93.0 |
| 35 passing `Min plot` 20 | 85.2 |
| 8 passing `Min plot` 34 | **41.2** |

That last row reads as a collapse in activity when it is only a smaller sample. At 7.5°N it
falls from 10.7 to 0.9 on one surviving cell. So the band is gated on its own terms — it needs
a year with data, nothing more — and the panel subtitle says the profile pools the whole band.
The trend profile keeps the trend rule at band level, which is a statement about the band's own
series rather than about the map's display.

**A cell that fails a gate is drawn gray, not deleted.** Gray means "storms happened here, but
not enough of them, or not spread widely enough, to put a number on it" — distinct from the
unpainted ocean, which means no storm ever crossed the box in this window. Both maps carry a
gray swatch in the legend, and hovering a gray cell says which gate it missed.

The reason not to simply drop them: a reader cannot see an absent cell, so raising `Min plot`
would appear to shrink the storm track itself rather than to raise the evidentiary bar. Graying
makes the cost of the setting visible, and the gray fringe on the climatology map is
informative in its own right — it is the outer envelope of where cyclones have ever reached, as
opposed to where they reliably recur. The gray is chosen from outside both color ramps so it
cannot be read as a value.

The per-half rule earns its place against a cell like

```
1980, 1981, 1984, 1990, 1992, 1995, 2015
```

which spans 80% while one isolated late year sets the slope almost single-handed; thirteen
cells look like that.

When a cell or a region fails, the popup and the series panel say *which* condition failed,
not just that no trend was drawn.

### Minimum pressure does not exist everywhere before 2002

The most important consequence of the span rule, and the one most likely to look like a bug.
`USA_PRES` is not a uniform field — it is a step function, because JTWC did not issue an
operational central-pressure estimate until well into the record:

| basin | Pmin from | basin's own record from |
|---|---|---|
| North Atlantic | 1980 | 1980 |
| Eastern N. Pacific | 1988 | 1980 |
| Western N. Pacific, North Indian | **2001** | 1980 |
| South Indian, Australian region, South Pacific | **2002** | 1980 |

Since 2026-10-10 a field "starts" in the first season in which at least **25% of the basin's
positions** carry it (`FIELD_COVER` in the builder). Before that it was the first stray value,
which put West Pacific Pmin at 1999 because of a single Hurricane Dora position (0.1% coverage
that year, 0% in 2000, 76% from 2001), so the page advised starting at 1999 and then drew
"1999–2024" trends resting on 2001–2024.

So a Pmin trend requested over 1990–2024 is computable in the Atlantic and East Pacific and
**not** in the JTWC basins, where the available years span only about two thirds of the
window. Before the span rule those cells were drawn anyway, silently reporting a 2002–2024
trend next to a 1990–2024 one. Now they are blank — which is correct, but blank on its own
looks broken, so the legend spells it out: how many cells have data but no trend, which
condition they failed, which basins start late and in what year, and what period to ask for
instead. Starting at 2002 fills the map back in.

`build_tc_trends.py` records the first year of each field per basin, alongside the first year
of the basin's record at all. The comparison matters: the South Atlantic's Vmax also "starts"
in 2004, but so does its entire record — that is an absence of cyclones, not a reporting gap,
and it is deliberately not reported as one.

### The median and percentiles (added 2026-10-27)

Vmax and R34 offer the median, 75th and 90th percentiles; minimum pressure the median, 25th and
10th (its intense end is the low end). Each year contributes that percentile of its qualifying
6-hourly positions — for a region or latitude band, of every
qualifying position in it, pooled, exactly as the mean pools them — with linear interpolation
between order statistics (numpy/R default, Hyndman–Fan type 7). The climatology map is the mean
of the annual values, as for the Maximum. The median is the typical position; the outer
percentiles track the strong / large / deep end without resting on one observation, so their
annual series are less noisy than the extreme. Cautions, also in the page's Methods: a cell-year
with one position returns that value for every statistic, so in sparse cells they converge; and
positions are not independent, so one slow storm can carry a cell's outer percentiles for a year.

Percentiles do not add across records, so the build stores each record's **value histogram**
(see Data) and the page regroups the kept records per cell-year and per basin-month after the
threshold, Stages and basin filters, then pools them for regions.

## Aggregation

- **Storm-days** sum across cells — the region total is the sum of its parts. This is one
  reason they are the default.
- **Vmax and Pmin** take the *position-weighted* mean, `Σ(sum)/Σ(count)`, so the region
  value equals the mean over every storm position in the region. The notebook approximates
  this by weighting the zonal mean with track density; this is the exact version.
- A cell-year with no positions is `0` for density but **missing** for Vmax and Pmin. A
  quiet year is an observation; an undefined mean is not.

### Storm counts do not add up, so they are built three times

A cyclone crossing twenty cells is one storm in each of them — and still only one storm in
the basin. Summing the per-cell counts for 2020 gives **513**; there were **102** storms.
This is the same trap as county-days versus statewide days in `../../trends/`, and the fix is
the same: count at each level separately. `build_tc_trends.py` emits

| table | key | feeds |
|---|---|---|
| `sc` | (cell, year, threshold) | the map |
| `sb` | (basin, latitude band, year, threshold) | the trend-by-latitude panel |
| `sr` | (basin, year, threshold) | the annual series panel |

and the three are deliberately **not** derivable from one another. The counts are stored per
*cumulative threshold* rather than per intensity bin for the same reason — a storm that
crosses 34 kt inside one cell appears in two bins and would otherwise be counted twice.

The pages read whichever table matches the panel. Both test suites assert that summing the
map cells over-counts the global total several-fold; if that check ever starts passing,
someone has wired a storm panel back onto a sum.

Sanity: the basin table reproduces the published climatologies — **86.5** TS+ storms per year
globally (all stages, 1980–2024), **47.0** at hurricane strength, **13.7** in the North Atlantic,
**25.9** in the West Pacific, **17.5** in the East Pacific — all verified against an independent
`nunique` in `ref_values.py`. The North Atlantic now equals the 13.7 storms/yr labeled `NA` by
IBTrACS, and over 1990–2024 at the default stages it is **14.97** (14.83 for `trop`) — exactly the
IBTrACS-labeled count, year by year (2005: 29, 2020: 30, 2023: 20). It read 16.1 before
2026-10-10 and 14.5 (15.8 at the default, 1990–2024) before 2026-10-22: see "Basins".

## Basins

Fixed longitude–latitude boxes, in 0–360° longitude, that **exactly partition the globe**.
Every cell inside |lat| < 60 belongs to one basin and one only, so basin sums add to the global
sum. **Exception: across the North Atlantic / East Pacific divide each position goes by its
IBTrACS `BASIN` label** (below), so there the partition is of positions rather than cells — it
still adds up to Global exactly. `test_tctrend.js` asserts all three halves of that — no orphan cell, no shared cell, no basin
cell outside Global — because it is the kind of property that quietly stops being true.

| | lon | lat | | | lon | lat |
|---|---|---|---|---|---|---|
| North Atlantic | 260–40 (wraps), **minus 260–275 × 0–15** | 0–60 | | South Indian | 0–**90** | −60–0 |
| Eastern N. Pacific | 180–260, **plus 260–275 × 0–15** | 0–60 | | **Australian region** | **90–160** | **−60–0** |
| Western N. Pacific | 100–180 | 0–60 | | South Pacific | **160**–290 | −60–0 |
| North Indian | 40–100 | 0–60 | | South Atlantic | 290–360 | −60–0 |
| | | | | Global | 0–360 | −60–60 |

The **Australian region** is the Bureau of Meteorology's area of responsibility, 90°E–160°E
south of the equator. It was carved out of South Indian (which previously ran to 135°E) and
South Pacific (which began there), so a cyclone in the Australian region is counted there and
**not** in either neighbor. The three remain disjoint and the global partition is unchanged —
`test_tctrend.js` checks that SI + AU + SP + SA still equals the southern hemisphere exactly.

### Picking a basin off the map

On the global view the seven basins are outlined in thin green and the map is clickable: click
anywhere inside a box to zoom into that basin, and **← Global** in the control bar comes back.
The outlines are drawn only on the global view — inside a basin they would just retrace the
frame — and the button is disabled when you are already global.

The outlines are deliberately **click-through** (`pointer-events="none"`). An overlay that
caught the events would sit above the cells and kill every per-cell hover tooltip on the one
view where the map covers the most ground. Instead the click position is inverted back through
the map group's own transform to a lon/lat and `basinAt()` decides which box contains it — the
same wrap-aware test the build uses to assign cells. Hover highlighting is driven from the same
handler by toggling a class, rather than by CSS `:hover` on a rect that no longer receives
events.

`fill="none"` on the hit rectangles matters for a second reason: an exported SVG carries no
stylesheet, so anything the export needs has to be a presentation attribute rather than a CSS
rule. The first version used `class="hit"` with `fill:transparent` in the page's `<style>`, and
the exported PNG came out solid black.

### The corner off Central America belongs to the East Pacific (corrected 2026-10-10)

The North Atlantic box used to run from 100°W all the way to the equator. That put the cells at
**100–85°W, 0–15°N** — the Gulf of Tehuantepec and the Pacific off Central America, the busiest
East Pacific genesis region — in the *North Atlantic*. An independent review found ~2.4 EP storms
a year counted as Atlantic (15% of the NA count, 3.8% of NA storm-days), 30 of them never appearing
in the East Pacific at all. The earlier text here explained the overlap as EP storms that "cross
Central America and keep their `EP` label into the Caribbean"; in fact 3.5 of the 4.06% of `EP`
TS+ positions inside the old NA box were south of 16°N and west of 85°W — in the Pacific.

Those nine cells now belong to the East Pacific. A basin in `BASINS` is its bounding box minus
any `minus` boxes: NA keeps 260–40°E but loses 260–275°E × 0–15°N; EP's box runs to 275°E (85°W)
but loses the part of that strip north of 15°N. On a 5° grid that is as close as the partition can
follow the isthmus (the Pacific coast is at 85–92°W in that band, the Caribbean coast east of 84°W).
The outlines on the global map are now traced from the cells, so the notch shows.

### Geographic boxes — except along the isthmus, where IBTrACS's `BASIN` label decides (2026-10-22)

What these pages measure is cyclone activity **at a place**, so a position belongs where the
storm physically was. Every basin boundary is open ocean except one: the North Atlantic / East
Pacific divide follows the Central American isthmus, which 5° cells cannot trace. Moving the
corner south of 15°N (above) still left the cell **15–20°N, 100–95°W** in the North Atlantic, and
it holds both the Oaxaca–Guerrero Pacific coast and the southern Bay of Campeche — 141 East
Pacific positions against 56 Atlantic ones (1980–2025). About 0.8–0.9 East Pacific storms a year were
counted as Atlantic: Otis 2023 (924 mb) was the North Atlantic's 2023 minimum pressure, Pauline
1997 its maximum wind, and Beatriz 2023, Dora 2005 and Julio 2020 were Atlantic storms.

IBTrACS assigns `BASIN` **per position**, and it changes where a storm crosses the isthmus, so it
is a geographic label with a better coastline than a 5° grid has. The build therefore gives every
position a basin `pb`: the cell's box, except that a position inside the NA or EP box takes its
own `BASIN` label when that label is `NA` or `EP` (`FLAG_BASINS` in the build). 287 positions in
15 cells change basin (189 to the East Pacific, 98 to the North Atlantic; 1980–2025). Every other boundary, and the Australian
region (which IBTrACS does not label), stays purely geographic.

How the page uses it:

- Additive records are keyed `(cell, year, bin, stage, pb)`; a named-basin view keeps only its own
  `pb`, so the shared cell shows only that basin's storms and the map, latitude bands and basin
  series agree. Global and the hemispheres keep everything.
- `index.json` lists `basin_extra` — cells outside a basin's box that hold its positions (an
  Atlantic storm crossing Nicaragua, say) — which the page draws and sums with the box, and
  `mixed_cells`, whose per-basin distinct-storm counts come from a separate `scx` table.
- The basin outlines, the click-to-zoom boxes and the "exact partition" tests are unchanged,
  because they are about cells.

Effect, TS+, 1990–2024, default stages: North Atlantic storms 15.80 → **14.97/yr** (the IBTrACS
`NA` count exactly), East Pacific unchanged at 17.14 (its storms were already counted there too).
`test_tctrend.js` pins the 2005/2020/2023 counts and that Otis is East Pacific; `audit.py`
re-derives the rule independently.

### Closing the gaps

The boxes did not originally tile the globe. Three strips were inside Global and inside no
basin — 0–40°E in the north, 0–20°E and 240–290°E in the south — holding **65 positions**
(0.04%, 12 at TS+). Small, but it made "basin sums add to the global sum" false. The four
bolded edges above close them: North Indian reaches 60°N (empty — no cyclones over Central
Asia), South Indian reaches the prime meridian, South Pacific reaches the South American coast,
and the North Atlantic wraps 260°E → 40°E to take in the eastern Atlantic and Mediterranean.

Nothing published moved. The 0–40°E strip turns out to hold only *extratropical* remnants of
storms already counted in the Atlantic that same season — Charley 1986, Lili 1996, Katia 2011,
Ophelia 2017, Kirk 2024 — so ACE is unchanged (the tropical/subtropical filter excludes them)
and distinct storm counts are unchanged (they were already counted). Only track density moves,
by 21 positions in 45 years. Every reference value in `ref_values.json` came back bit-identical
after the rebuild.

The cost is framing: the North Atlantic map now carries 40° of Europe and Africa, and the South
Pacific 50° of empty ocean off Chile. That is the honest trade — the map frame is drawn from
the basin box, so a tighter frame would mean drawing less than what is being summed, which is
exactly the mismatch removed from the zonal profiles.

The notebook's North Atlantic box stops at 308.75°E (51.25°W), which excludes the entire
Cape Verde main development region; these boxes do not.

### The map is drawn in 0–360° longitude

`trendmaps.html` does *not* use Leaflet's default −180…180 frame. It draws every cell and
every box at the longitudes the data is already stored in, 0–360, which puts the seam over
**Africa** — the one stretch of longitude with essentially no tropical cyclones. Two things
follow:

- The quiet side of the world lands at the left edge, under the controls panel, so the panel
  hides almost nothing. In the −180…180 frame it covered the East Pacific.
- **Every basin becomes contiguous except one.** In −180…180 the North Atlantic and the South
  Pacific both straddle a seam and have to be drawn as two rings each. Here the South Pacific
  (135–290°E) is a single rectangle. The North Atlantic still needs two, because closing the
  basin gaps made it wrap the prime meridian (260°E → 40°E); `boxRings()` splits it and marks
  only the outer edge of each half as closed, so the pair reads as one region. On `tctrend.html`
  this does not arise — `mapFrame()` unwraps the box to a 260–400 span and draws it whole.

Leaflet does not wrap longitudes it is handed, and Web Mercator is linear in longitude, so a
feature at 200°E simply lands one world-copy to the right of one at −160°E. The tile layer is
therefore set to `noWrap: false` so the basemap repeats to fill 180–360°E. Cell popups still
label longitudes the way people read them, so 280°E reads "80–75°W"; `test_maps.js` pins
that, the 0–360 cell geometry, and each basin's span.

## Data

- Source: NOAA **IBTrACS v04r01**, global, 1980–2025 (2025 provisional), file of
  2026-10-20. 153,119 synoptic positions from 4,858 storms.
- `spur` tracks — duplicate representations of a storm already present as `main` — are
  dropped.
- Output is sparse and columnar: one record per (cell, year, intensity bin, stage, basin) with
  counts, sums and extremes for wind, pressure and R34 — bins rather than cumulative thresholds,
  so the browser sums upward and every threshold stays consistent — plus the storm-count tables
  above and the basin × month table. 40,388 main and 20,913 month records (1980–2025), **1.29 MB
  gzipped** for the whole globe including the histograms below, small enough to hold every
  cell-year in memory and recompute everything on each control change.
- Since 2026-10-27 every (cell, year, bin, stage, basin) record and every month record also
  carries sparse value histograms for the percentile statistics: `hvn`/`hvx`/`hvc` for Vmax (kt),
  `hrn`/`hrx`/`hrc` for R34 (1/12 n mi, exact) and `hpn`/`hpx`/`hpc` for pressure (mb). `*n` is the number of distinct values in
  each record; `*x` the values, ascending and delta-coded within a record (first absolute);
  `*c` the position counts. The build is otherwise byte-identical; the file grew from 0.71 to
  1.29 MB gzipped. Every histogram's counts sum to the record's `nv`/`nr`/`np`, its top (bottom
  for pressure) value equals `maxv`/`maxr`/`minp`, and Σ value×count equals `sumv`/`sumr`/`sump`
  exactly.
- Since 2026-11-28 every record and month record also carries `sump2` (PACE), and `index.json`
  carries `field_start.pace`; every other array is byte-identical (checked against the previous
  build from the same IBTrACS file). 1.34 MB gzipped.

## Rebuilding

```sh
# 330 MB IBTrACS CSV lives one level up; takes ~4 s
# from https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/
python3 build_tc_trends.py ../ibtracs.ALL.list.v04r01.csv data --grid 5 --y0 1980 --y1 2025

# coastline (110m land, ~55 KB)
curl -sL -o geo/land-110m.json https://unpkg.com/world-atlas@2.0.2/land-110m.json
```

Adding a field means adding it to `VARS` in `tctrend.html` and, if it needs new accumulators,
to `aggregate()` in the build script.

## Testing

```sh
npm i jsdom topojson-client
python3 ref_values.py          # recomputes reference values from the CSV via scipy
node --max-old-space-size=8192 test_tctrend.js .   # tctrend.html — renders it, checks the numbers  (573)
python3 audit.py ../ibtracs.ALL.list.v04r01.csv && node audit.js .   # independent audit (157)
```

`ref_values.py` shares no code with either the build script or the pages: it re-derives the
region series straight from the CSV and the statistics from scipy.

`test_tctrend.js` (161 checks) covers the least-squares slope, *p*, R² and both confidence limits
against `scipy.stats.linregress`; the same four on thirteen real basin/band series; the full
45-year annual series for five field/basin/threshold combinations; that the zonal bands and the
map cells each sum back to the region total; and that the SVG export is well formed.

PACE (2026-11-28, 48 checks): `ref_values.py` re-derives Σ(1010 − P)² and the per-region start
year straight from the CSV (five annual cases, two month-by-year grids); the page must match every
year, return NaN before the start year (West Pacific 1995, 2000), open the period at the region's start year and follow
region changes, ignore the Stages control, sum its months to the season and its cells to the region, and
peak in the North Atlantic in 2005.

It also pins the behaviors that are easy to "fix" back into bugs later:

- raising `Min plot` must **gray** map cells, not remove them — the count of drawn boxes stays
  fixed while the gray count rises
- the zonal profile must **not** move when `Min plot` does, even as the map collapses from 755
  drawn cells to 23
- each of the three trend conditions is given a series that breaks only that one, and each must
  be rejected — so nobody deletes a rule believing it redundant
- the year requirement scales: `need(15) = 8`, `need(35) = 11`, `need(46) = 14`
- no rank-based estimator survives in the page (`theilSen`, `mannKendall` both undefined)
- legacy URLs still resolve (`?v=density&s=storms` → storm count, `?v=ace&s=sum` → mean)
- the Methods section states every step of the chain, and quotes the *live* window and wind
  coverage rather than hardcoded numbers

For a visual check of the page:

```sh
node dump_tctrend.js . out.svg 'v=density&t=hu&b=WP&p=1980-2024'
python3 -c "import cairosvg; cairosvg.svg2png(url='out.svg', write_to='out.png', scale=1.3)"
```

## Caveat that matters

Best-track intensity is not a measurement. Away from aircraft reconnaissance — which means
almost everywhere outside the Atlantic — Vmax comes from Dvorak satellite analysis, whose
procedures, sensors and analyst practice have all changed since 1980. Trends in mean and
maximum intensity therefore carry some of that history. Track *counts* above a fixed
threshold are less exposed than intensity *values*, and the post-1980 geostationary era is
the shortest defensible record; this is why the page does not offer the earlier data at all.

### What a trend here can and cannot tell you (added 2026-10-22)

The page's Methods carry a short, cited paragraph on this, and context notes appear above the
figure when they apply. In brief:

- **Multidecadal variability** is large — North Atlantic activity rose sharply after the
  mid-1990s with the AMO ([Goldenberg et al. 2001](https://doi.org/10.1126/science.1060040)).
- **Anthropogenic aerosols** reshaped regional activity separately from greenhouse warming
  ([Murakami et al. 2020](https://doi.org/10.1073/pnas.1922500117);
  [Murakami 2022](https://doi.org/10.1126/sciadv.abn9493)).
- **Detection of short-lived storms** improved with satellites and scatterometers, so part of any
  rise in counts is observing practice ([Landsea et al. 2010](https://doi.org/10.1175/2009JCLI3034.1)).
- **Agencies disagree on intensity**: JTWC and JMA give different West Pacific intensity trends
  for the same storms ([Kossin et al. 2013](https://doi.org/10.1175/JCLI-D-13-00262.1)); the page
  notes this on West Pacific Vmax, Pmin and ACE.
- **Assessments**: most observed TC changes cannot yet be confidently attributed to greenhouse
  warming, even where projections are robust
  ([Knutson et al. 2019](https://doi.org/10.1175/BAMS-D-18-0189.1),
  [2020](https://doi.org/10.1175/BAMS-D-18-0194.1)).
- **Means over several basins mix basin share.** Holding the 1990–2024 basin mix of TS+ positions
  fixed, the global mean-Vmax trend goes from −1.11 to −0.83 kt/decade (about a quarter is
  reweighting) and the Northern Hemisphere one from −1.30 to −0.71 (about half). A note says so
  whenever Vmax is shown for Global or a hemisphere.
- **North Indian** numbers are JTWC's. IMD keeps its own best track and studies based on it do not
  all agree with JTWC-based trends; the page shows a caveat whenever the North Indian is selected.
  The large "North Indian increase" in earlier builds was mostly the `NR`-stage artifact above.

## Origin

Special thanks to **Aniket Dev Roy** and **Dr. Aaron Kruskie** for developing the analyses for
the initial foundation of this site. Site development supported in part by NSF grants 2519425,
2431970 and 1945113.

Built from `Notebooks/IBTrACS.ipynb` (Aniket Dev Roy / Dan Chavas), which produces the same
climatology, trend and zonal-profile figures in matplotlib (with a Theil–Sen slope there). See
[`COMPARISON_vs_notebook.md`](COMPARISON_vs_notebook.md) for a measured comparison against that
notebook and its stored `.nc` outputs — the climatology agrees closely, and the trends differ
by about a factor of two, almost entirely because the notebook uses `WMO_WIND`.

## Checked against an outside reference

[`COMPARISON_vs_gtc.md`](COMPARISON_vs_gtc.md) compares this page's **ACE** with the global
season table at [global-tropical-cyclones.com](https://global-tropical-cyclones.com/basin/global/)
(Maue and Pielke Jr.), which is built from the same archive by a different pipeline. Over the
default 1990–2024 window the two agree to *r* = 0.992 and a mean absolute difference of 2.0%,
and the reported trend matches in sign, size and significance (−59.8 vs −66.7 ACE/decade,
*p* = 0.04 both). The ACE formula, the tropical/subtropical restriction and the Southern
Hemisphere season convention are identical.

The one systematic difference is before ~1990, where they supplement JTWC in the Indian Ocean
and South Pacific basins from the ds824 and Neumann archives and this page does not. That is the
right call for their seasonal tally and the wrong one here — mixing sources mid-record is the
same coverage-drift problem that rules out `WMO_WIND`. It leaves a documented low bias in those
basins before 1990, and is an independent argument for the 1990 default.

The Vmax/PI ratio field from that notebook is not yet ported — it needs the ERA5 monthly
potential intensity file — and neither is landfall or near-coast attribution.
