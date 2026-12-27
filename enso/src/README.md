# ENSO page sources

The three ENSO pages in `enso/` are built from this folder. **Edit here, then build**; don't edit the built pages by hand, or the next build will overwrite the change.

| Built page | Template letter | What it is |
|---|---|---|
| `enso/ensogrid.html` | C | Composite maps. This is the public page, served at https://elninolanina.org/ |
| `enso/ensoreg.html` | R | Regression on RONI with a strength slider. Hidden (noindex) |
| `enso/ensofcst.html` | F | Month-by-month maps at CPC's forecast strength. Hidden (noindex) |

- **`ensogrid.tmpl.html`** is the HTML and CSS of all three pages.
  - Text inside `<!--X-->…<!--/X-->` goes only on the pages whose letter is in `X`, e.g. `<!--C-->` ensogrid only, `<!--RF-->` both hidden pages.
  - Unmarked text goes on all three.
- **`enso.js`** is the page script. It is inlined at `/*__SCRIPT__*/`, with `REG` (regression) and `FCST` (forecast) set per page.
- **`build.py`** builds the pages. It keeps the "Data last updated …" stamp that `update_stamps.py` wrote into each page.
  - `python3 enso/src/build.py` writes the three pages.
  - `python3 enso/src/build.py --check` reports whether they match the sources.
- **`check_seo.py`** checks two things the search-engine data depends on:
  - the FAQPage structured data in the `<head>` (JSON-LD) says exactly what the visible "Quick answers" box says;
  - every paper in the "Foundations: published research" box is listed as a `citation`.

  So if you edit a Quick answer or add or remove a paper, edit both places, then run the check.

## The location page (`enso/ensolocal.html`, hidden)
"How will El Niño & La Niña affect where you are?": type a place (Open-Meteo geocoding, or the browser's location), get a
table of hazards × the coming months, as % change (default) or expected amount, colored like the maps, pale where the
box's own fit has p ≥ 0.05. It is a hand-written page (no template), `noindex` and linked from nowhere yet.
- Its numbers come from **`build_local.js`** (`node enso/src/build_local.js`), which runs `enso.js` itself in a sandbox
  with the forecast page's settings (REG and FCST on, trend removed, count fields smoothed) and stores, per box and
  calendar month, the regression on the Dec–Feb RONI: climatology, the two slopes, and their p-values. Output:
  `enso/local/meta.json` (fields, grids, per-month color scales) and `enso/local/t/<lat>_<lon>.json` (10° tiles that
  touch land, ~12 MB; since 2026-12-27 also partial tiles holding only the boxes with land at 1:10m: small islands, central Siberia).
- **`landmask.js`** decides which boxes count as land, for both `build_local.js` and `build_fcst_grids.js` (the forecast
  data files in `enso/data/forecast/`), so the home page and the data files cover the same places: the 10° tiles that
  touch the 1:110m outline (land plus nearby coastal ocean), plus every 2° box holding any land in Natural Earth 1:10m
  (land + minor islands), listed in `geo/landboxes_2deg.json`. That list is made once by **`build_landboxes.py`**
  (needs shapely and the two Natural Earth v5.1.2 GeoJSON files; see its docstring) and committed; rerun it only if the
  grid or the land source changes.The page reads the fit at the Dec–Feb RONI of each month's ENSO year (observed, else CPC's
  median from `data/roni_fcst.json`), so a new CPC outlook needs no rebuild; rerun the builder when the ENSO data change
  (and it is cheap to run monthly). Checked 2026-11-12: 61 box-month values at 9 places match the forecast map page to
  the stored 3 significant figures.
- Rows: temperature (°C change), precipitation and snowfall (%), tropical-storm days (5° box), and for U.S. places
  tornado, hail and thunderstorm-wind days (2° box, all reports). A count or rain change is capped at −100%.
- **Redesign, 2026-11-13.** The page now leads with plain language; the table is behind "Detailed outlook →".
  - Headline "How is *El Niño* expected to change the weather where you are?" (the phase word follows the outlook);
    a large sentence "We are in the midst of a *very strong El Niño* … through mid-{Y+1} (NOAA)" (static in the
    HTML, rewritten by `fcStatement`).
  - Search: type-ahead suggestions (`suggest`, 220 ms debounce, Open-Meteo prefix match, cached per query), text
    after a comma filters by state/region/country (US state abbreviations mapped), postal codes work, a typo falls
    back to the name with its last letters dropped ("Did you mean"). Airports, parks, PPLX/historical places and
    ADM3+ are dropped.
  - Result card: `seasonSummary` for Dec–Feb and Mar–May (named Winter/Spring north of 23.5°N, Summer/Autumn south
    of 23.5°S, month names in the tropics) from the same cells as the table. Sizes: temperature <0.5 °C near normal,
    <1.5 °C a little, else a lot; precipitation/snow <10% / <25% / else [superseded by v18, see below]; one step lower if fewer than 2 of the 3
    months have p < 0.05 of the same sign. Snow only where the season averages ≥ 0.25 mm/day of water. `seasonLine`
    groups the near-normal items ("Near-normal temperature and precipitation."). Month tiles and the table round
    to the degree and to 10%.
  - "Forecast maps →" (was "View maps") opens `ensofcst#f=t2m&mo=<Y>-12&c=<lat,lon>` (December of this ENSO year while still ahead).
  - Look: Instrument Serif + DM Sans from Google Fonts; `.sky` layer (sun, rain streaks, drops); no banner.
  - `<meta name="version">` identifies the copy (`ensolocal-2026-11-13-v8` when it was deployed by hand).
- **Units (2026-11-13).** U.S. by default (°F, inches); the choice is shared with the map pages in `localStorage`
  key `ensoUnits` (`F`/`C`).

## Units on the map pages (2026-11-13)
`S.un` is `'F'` (U.S., default) or `'C'` (metric). `cvC`/`cvD` convert temperature to °F and the two water fluxes
(precipitation, snowfall) to in/month (× 30.44/25.4); `unitAbs` gives `in/month` or `mm/month` (metric was mm/day until 2026-11-13); `domains` swaps in round
in/month colour limits. The Units menu ("U.S. (°F, in)" / "Metric (°C, mm)") is shown for every ERA5 field. The choice
is saved in `localStorage` `ensoUnits` and read when a link has no `u=`; links carry `u=C` only for metric.

## extremewx.org → elninolanina.org (2026-11-13)
The template's first script sends a visit on `extremewx.org` (or `www.`) to the same page on elninolanina.org
(`/enso/`, `/enso/index`, `/enso/ensogrid` → `/`), keeping query and hash; `ensolocal.html` and `enso/index.html`
carry the same logic. Data files are not redirected (EarthVis reads them on extremewx.org).

## Where things are in the template
- **Header text** (title, intro lines, NOAA links, feedback and email line): the `<header>` near the top of `<body>`.
- **"Quick answers"** (`id="faqBox"`) and **"Foundations: published research"** (`id="papersBox"`): collapsed boxes at the bottom. Both are ensogrid only.
- **Structured data:** `<script type="application/ld+json">` in the ensogrid `<head>`.
- **Methods, "How to read these maps", tooltips and panel text:** written by `enso.js` (`methodsHtml`, `guideHtml`, `writeTitles`, `boxPanel`, …).

## History
These sources first lived only in a cloud workspace, which was reset on 2026-11-12. They were rebuilt from the deployed pages, and `build.py --check` confirmed all three come out byte-identical. The earlier split of the script into `src_part1-5.js` and the generators for the papers box and Quick answers did not survive. The content they produced is now edited directly in the template.

## The science page (`enso/ensoscience.html`, 2026-11-13, hidden)
"El Niño & La Niña Weather Effects: Science View": the composite and regression views on one page behind two
big tabs, **Composite view** and **Regression view** (Dan's names), with the Quick answers and Foundations boxes
under both. `ensogrid.html` and `ensoreg.html` stay as they were (Dan: keep the old pages).
- Built as a fourth page (`S`) by `build.py`. Template markers may now also carry `S` (kept on the science page as
  is) and `N` (dropped there). Other `C` / `R` blocks in the body are kept inside `<v-c>` / `<v-r>`; `C`/`R`/`F`
  blocks in the head and `F`-only blocks are left out.
- `REG` is decided at load: `#view=reg` is the regression view. At the top of `enso.js`, `SCI` (true only on this
  page) removes the other view's `<v-c>`/`<v-r>` blocks before anything reads the page and unwraps the rest.
- A tab click reloads the page in the other view, keeping the shared settings in the link (variable, threshold,
  season/month, period, units, smoothing, dots, contours, point, map view) and dropping the view-only ones
  (`ph`, `s`, `cp`, `b`, `r`). `writeHash` adds `view=reg`; "Reload default" keeps the view.
- The header is the composite page's and stays the same in both views (Dan): its intro block is marked `CS`, the
  regression intro `RN`; only what is below the tabs changes.
- `noindex` like the other hidden pages; `update_stamps.py` stamps it. The location page's "Deeper science view"
  opens its Regression tab.

## Background (2026-11-13)
In the light theme all four map pages use the location page's sky: a warm gradient (`html[data-theme="light"] body`),
and a `.sky` layer right after `<body>` with a sun at top left, rain streaks at right and drops toward the bottom
(`z-index:-1` inside the body's own stacking context, so it sits behind everything). The header is transparent there.
`applyTheme` leaves the light background to the stylesheet and sets the plain colour only in the dark theme.

## Headers and banner (2026-11-13)
`ensofcst` ("El Niño & La Niña Weather Effects: Forecast View") and `ensoscience` ("… Science View") share the composite
page's intro (marker `CSF`). The red work-in-progress banner is kept only on `ensogrid` and `ensoreg` (marker `CRN`).
All four map pages carry the same credit line with the data stamp (restored on ensofcst and ensoscience the same day,
Dan), and `update_stamps.py` stamps all four.

## Fixes from the independent test (2026-11-13)
- Map readout (hover, and now also on a tap) is kept inside the map and wraps on phones; it sits above the map's title bubble.
- Clicking a box opens "Other advanced" (its panel) and shows a chip on the map, "This box over the years: see the panel
  below ↓", that scrolls there.
- On phones the RONI panel opens scrolled to its recent (right) end, once.
- Regression pages cap a count or water change at minus the climatology (−100%), as the location page does (`dispDiff`).
- Keyboard focus is drawn inside segmented buttons; dark-theme active tab and El Niño/La Niña buttons use dark text;
  the light theme's muted text is darker (`--muted:#4d5c6b`).
- Saved units are read even when a link has no settings.
- Location page: Enter takes the top suggestion; a tiny exact name no longer hides a large place ("Lond" → London);
  no late suggestions over results; Escape closes the list without clearing it; the status line sits above the list
  and is a live region; month-tile values that could be chance are pale, with a note; accepts `u=C`/`u=F` and passes
  metric on to the maps; darker muted text and a clearer focus ring. "Deeper science view" link removed (Dan);
  "View maps" renamed "Forecast maps". Table row "Precipitation" (was "Rain and snow").

## Round 3 (2026-11-13): units, labels, derechos, links
- **Derechos removed** from every ENSO map page (menu, field list, notes, methods text, the three derecho papers and their
  JSON-LD citations, the description/keywords). Reason: 96 events in 1996–2025, none Sep–Mar, two Aprils, and only
  three post-strong-El-Niño springs, too few for a composite or regression. Old `f=derechoday` links fall back to temperature.
  The Storm Events grid file stays in `scs/trends/data/` for the 2° climatology page.
- **Metric rain/snow in mm/month** on the maps (×30.44, `MM_MO`), matching the location page; metric colour bars
  0–400 (rain) / 0–120 (snow) mm/month with round difference ranges; contour levels 10–400 / 2–100 mm/month;
  mm/month shows 0 decimals (climatology) and 1 (change).
- **Round °F colour bars:** temperature climatology −30…90 °F (was −22…86, converted °C); differences 6/8/4/3/4 °F;
  U.S. rain climatology 0–16 in/month, snow 0–4 in/month (quarter ticks are whole numbers).
- **Location → maps links** pass the centre of the box the location page used (`boxCtr`), so a place on a box edge
  opens the same box; a link with `c=` but no `v=` opens zoomed in (+2 levels) around the place (not on U.S.-only fields).
- **Location page:** no "+" before "warmer" (the word gives the direction); event counts "0.3 days" (was "0.27 d");
  search results with identical "Name — Region, Country" are merged (most populous kept).

- **Forecast page trimmed (later 2026-11-13):** no RONI/years section, no "Other advanced" panel, no Panels PNG
  (template `<!--CRS-->` block around `#defSect`+`#otherAdv`, and around the PNG button); Methods is a one-line
  pointer to the Science page's Regression tab. `build.py` resolves nested block markers (inner first, at their
  template position). JS skips the panels when `#cardRoni` is absent.
- **Units default (later 2026-11-13):** link `u=` > saved click (`ensoUnits2`; was `ensoUnits` until 2026-11-13) > `unitsAuto()` (browser time zone: U.S. zones →
  U.S. units, any other zone → metric; UTC/unknown → language region; else U.S.). Same function in `enso.js` and
  `ensolocal.html`. The location page's toggle now sits beside the place name ("U.S." / "Metric").
- **Pinned readout (later 2026-11-13):** a clicked box's readout stays up (`pinTip()`, `#tipPin`, × to close); hover
  readouts pause while a box is selected; `pinTip` runs on map move/zoom and from `drawSelection` (so after every refresh).
- **Location-page wording (v18, 2026-11-13):** no uncertainty language or pale tiles on the summary (Dan); sizes from the
  numbers alone. Rain/snow on the season change rounded to 10%: 0–10% near normal, 20–30% a little, 40%+ a lot.
  Temperature (v19): season change rounded to whole °F, 0–1 near normal, 2–4 a little, 5+ a lot (same in metric).
  The Detailed outlook table keeps p-values/pale cells.
- **Location page v21 (2026-11-13):** the place is not kept in the address bar (`writeHash` only cleans it); a hash
  place link opens once on a fresh navigation (`performance` navigation type), never on reload. Clear button `#clearBtn`.
