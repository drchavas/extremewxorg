# El Niño / La Niña forecast data (elninolanina.org)

These JSON files hold the numbers behind the forecast maps at https://elninolanina.org/enso/ensofcst
(metric view), box by box. They show how temperature, precipitation and snowfall are expected to differ from
normal over the coming months, given NOAA's current forecast of El Niño / La Niña strength.

Start here: **https://elninolanina.org/enso/data/forecast/index.json**

The files can be read from any website or script (CORS open) and are free to reuse with credit (see below).

No code needed for a spreadsheet: on the forecast maps page, the buttons under the map download the month or
season on screen as CSV, in U.S. or metric units.

## Files

| File | What it covers |
|---|---|
| `index.json` | The list of current files (`files`: `file`, `period`), plus the metadata below. Read this first. |
| `YYYY-MM.json` | One calendar month, e.g. `2027-01.json` = January 2027. |
| `YYYY-djf.json` | December–February of the El Niño / La Niña year starting in June of `YYYY`, e.g. `2026-djf.json` = Dec 2026 – Feb 2027. |
| `YYYY-mam.json` | March–May of that year, e.g. `2026-mam.json` = Mar–May 2027. |

There is one file per month and season still ahead in the current El Niño / La Niña year (June–May), the same
choices as the map's buttons. A month's file is removed once the month is over, so use `index.json` to find
what's there instead of guessing file names.

## What is in each file

```
{
  "source": "https://elninolanina.org/enso/ensofcst",
  "period": "January 2027",
  "el_nino_strength": { "roni_djf": 2.2, "basis": "...", "enso_year": "2026-27", "outlook": "..." },
  "units": {...}, "grid": {...}, "method": "...", "credit": "...", "built": "2026-12-15T14:19Z",
  "lat": [...], "lon": [...],                      // box centres, 10,308 boxes
  "temperature":   { "normal": [...], "change": [...], "expected": [...] },
  "precipitation": { "normal": [...], "change": [...], "expected": [...], "change_pct": [...] },
  "snowfall":      { "normal": [...], "change": [...], "expected": [...], "change_pct": [...] }
}
```

Every array has one value per box, in the same order as `lat` and `lon`.

- **`lat`, `lon`**: the centre of each 2° × 2° box (about 200 km across), with longitude from −180 to 180.
  The boxes cover land, nearby coastal ocean and small islands: every box in a 10° tile that touches land, plus
  every box holding land in Natural Earth's 1:10m outline (islands such as the Azores, Tahiti or Guam) and a short
  list of remote islands too small even for that (Easter Island, Pitcairn, Tristan da Cunha and others). Open
  ocean is not included, and near the South Pole the interior of Antarctica is only partly covered. The maps
  themselves cover the whole globe, so for any box here the file and the map agree.
- **`normal`**: the average for that month or season over 1979–2025 (47 El Niño / La Niña years, each June to
  May).
- **`change`**: the expected difference from normal this year.
- **`expected`**: `normal + change`.
- **`change_pct`** (precipitation and snowfall only): `change` as a % of normal, as the maps' "Percentage"
  view shows it. For precipitation the denominator is the normal or 0.1 mm/day, whichever is larger. For
  snowfall it is `null` where the normal is under 0.05 mm/day.
- **`null`**: the map leaves that box blank. This is common for snowfall: about 40% of boxes (39–46% depending on
  the month) are `null` because it almost never snows there (normal under 0.01 mm/day). Code that reads the files
  should expect `null` in any array.
- **`el_nino_strength.roni_djf`**: the strength used, NOAA CPC's December–February Relative Oceanic Niño Index
  (°C). It is the observed value once CPC has it, otherwise the most likely (median) value of CPC's latest
  forecast. `basis` says which, and the issue month.

## Units

| Variable | Units |
|---|---|
| temperature | °C, average over the month or season |
| precipitation | mm/month, as liquid water (rain plus melted snow), average over the month or season |
| snowfall | mm/month of liquid water; fresh snow depth is roughly 10× this |

mm/month = mm/day × 30.44 (an average month). A season's value is its average month, not the 3-month total.
Values are rounded to 0.01, and % values to whole numbers.

## How the numbers are made

For each box and each month or season, ERA5 reanalysis values (ECMWF / Copernicus) for every year from 1979 on
are fitted against that year's December–February RONI. The fit uses one straight line for El Niño years and
one for La Niña years, with the long-term trend removed. The fit is then read at this year's strength.

The change in precipitation or snowfall is capped so it never takes the expected value below zero. The files
are produced by running the forecast map's own code (`enso/src/build_fcst_grids.js` in
github.com/drchavas/extremewxorg), so they match the maps exactly.

This is a guide from history (what years of similar El Niño / La Niña strength looked like), not a weather
forecast for a particular day or a substitute for NOAA's official outlooks. A 2° box is an area average, not a
single weather station.

## Updates

The files are rebuilt automatically after NOAA CPC's monthly ENSO outlook (issued on the second Thursday of each
month), when CPC's observed index updates, and at the start of each month. `built` gives the build time, and
`el_nino_strength.basis` gives the CPC issue used.

## Finding a location

Each value covers a whole 2° box, about 200 km across, not a single point. A box can mix very different terrain:
the boxes holding Los Angeles and Lima both show some snowfall, from the mountains inside them, though it
practically never snows in either city.

To read a place, take the box that **contains** it, using the same rule as the maps: a box holds every place with
`box lat − 1 ≤ lat < box lat + 1` and `box lon − 1 ≤ lon < box lon + 1`, with longitude compared across the date
line. A place exactly on an edge (whole even degrees, such as 40° N, 86° W) belongs to the box to its north and
east, as on the map. If no box contains it, the place is in open
ocean (or in the uncovered part of Antarctica) and the files have no value for it. Taking the *nearest* box
instead always returns something, even for a point in mid-ocean hundreds of kilometres from any box, and a simple
squared-degree distance picks wrong boxes near the poles and the date line.

## Example (Python)

```python
import json, urllib.request
base = "https://elninolanina.org/enso/data/forecast/"

def get(name):  # send a User-Agent of your own: the site's firewall turns away Python's default one
    req = urllib.request.Request(base + name, headers={"User-Agent": "enso-forecast-reader/1.0"})
    return json.load(urllib.request.urlopen(req))

def box(d, lat, lon):
    """Index of the 2-degree box that contains (lat, lon), or None if the files have no box there."""
    for i, (la, lo) in enumerate(zip(d["lat"], d["lon"])):
        if -1 <= lat - la < 1 and -1 <= (lon - lo + 180) % 360 - 180 < 1:
            return i
    return None

idx = get("index.json")
d = get(idx["files"][0]["file"])
i = box(d, 39.8, -86.2)                       # Indianapolis
print(d["period"], d["temperature"]["change"][i], "°C,", d["precipitation"]["change_pct"][i], "% precipitation")
# e.g. -> December 2026 2.92 °C, 21 % precipitation (the first file changes each month)
print(box(d, 35.0, -45.0))                    # mid-Atlantic -> None
```

Python `requests`, `curl` and web browsers work without the User-Agent line.

## Credit

Please credit: elninolanina.org (Prof Dan Chavas, Purdue University); ERA5: Copernicus Climate Change Service;
RONI: NOAA Climate Prediction Center.
