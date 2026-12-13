# seasite

Where on Earth can seawater cool a data center, and how close to the limit is each spot?

[![test](https://github.com/tahakocp/seasite/actions/workflows/test.yml/badge.svg)](https://github.com/tahakocp/seasite/actions/workflows/test.yml)

**Map: https://tahakocp.github.io/seasite/**

![seasite map: shelf cells colored by cooling headroom for ASHRAE class W32](docs/seasite.png)

seasite is a global 0.25° grid of 83,959 seabed cells (5 to 500 m deep). For each cell it holds the
monthly water temperature *at the seabed*, not at the surface, from NOAA's World Ocean Atlas 2023
(1991-2020 climatology), plus the same value for 1971-2000 and the distance to the nearest submarine
cable landing. A small model turns that into one number per cell: how many kelvin of margin are left in
the warmest month once the water has gone through a heat exchanger and has to meet an
[ASHRAE liquid cooling class](https://www.ashrae.org/file%20library/technical%20resources/bookstore/emergence-and-expansion-of-liquid-cooling-in-mainstream-data-centers_wp.pdf)
(W17 to W45).

It is a screening tool. It says where to look and where not to, with numbers you can check.

## Run it

Browser: open the map above. Change class, heat exchanger approach, depth band and cable distance;
click any cell for its monthly profile.

CLI (Node 18+):

```sh
npx github:tahakocp/seasite --class W27 --top 5
npx github:tahakocp/seasite --at 59.3,18.9        # nearest cell to a point
npx github:tahakocp/seasite --sites               # the three known seabed deployments
npx github:tahakocp/seasite --compare             # water at depth vs surface water
```

```
$ seasite --at 59.3,18.9
59.3,18.9
    59.38    19.13    19 m  worst  16.1 C (Aug)  headroom  11.9 K  surface max  17.4 C    27 km to Stavsnas, Sweden
  months within W32: 12/12, warming of worst month since 1971-2000: 1.4 K
  Jan 3.4  Feb 2.3  Mar 1.9  Apr 2.7  May 5.6  Jun 8.7  Jul 13.0  Aug 16.1  Sep 14.0  Oct 11.1  Nov 7.0  Dec 5.5
```

## The model

For a cell with monthly seabed temperatures `T[m]`:

```
supply   = max(T) + approach          # facility water after the heat exchanger
headroom = class_limit - supply       # W17=17, W27=27, W32=32, W40=40, W45=45 C
feasible = headroom >= 0
           and depth in band          # default 10-200 m
           and cable landing <= km    # default 100 km
           and no winter sea ice      # coldest-month surface water > -1.0 C
```

Seabed temperature is the World Ocean Atlas value at the deepest standard level at or above the seabed
in the enclosing 1° cell (falling back to the nearest 1° neighbour with data, up to two cells away).
Ranking is by headroom, then cable distance. Defaults: W32, 4 K approach.

## Results

Numbers below come from `seasite --compare` and `seasite --sites` on the committed grid
(10-200 m, within 100 km of a landing, 4 K approach, no sea ice).

**Sizing with water at depth instead of sea surface temperature.** The open siting tools and studies I found use air
climate or sea surface temperature. Pods sit on the seabed, where the
warmest month is colder:

| class | feasible area, water at depth | feasible area, SST | difference |
|---|---|---|---|
| W17 | 1.28M km² | 0.36M km² | +253% |
| W27 | 2.81M km² | 1.91M km² | +47% |
| W32 | 3.57M km² | 2.77M km² | +29% |
| W40 | 4.98M km² | 4.98M km² | 0 |

Median gap between the warmest SST month and the warmest seabed month, by depth: 1.0 K at 10-50 m,
4.7 K at 50-100 m, 6.6 K at 100-200 m (9,824 cells). Every cell that passes on SST also passes on
seabed water; the extra area is all cells that only pass at depth.

**Warming.** The warmest seabed month in those cells is 0.4 K warmer (median) in the 1991-2020
climatology than in 1971-2000, and warmer in 78.5% of them. 151 W27 cells have less than 1 K of
headroom left.

**The three seabed deployments with public locations**, read off the nearest matching cell:

| site | cell depth | warmest month at depth | SST max | W27 | W32 | W40 |
|---|---|---|---|---|---|---|
| [Natick, Orkney](https://www.emec.org.uk/press-release-naval-group-deploy-microsoft-underwater-data-centre-at-emec/) (36 m) | 20 m | 12.7 °C | 13.2 °C | +10.3 K | +15.3 K | +23.3 K |
| [Lingshui, Hainan](http://en.people.cn/n3/2024/0119/c90000-20124209.html) (35 m) | 61 m | 25.0 °C | 30.1 °C | -2.0 K | +3.0 K | +11.0 K |
| [Lingang, Shanghai](https://www.marineinsight.com/worlds-first-offshore-wind-powered-underwater-data-center-begins-operations-off-shanghai/) (10 m) | 5 m | 27.9 °C | 28.4 °C | -4.9 K | +0.1 K | +8.1 K |

Orkney has room for anything. Both Chinese sites only work for warm-water classes (W32 at the edge,
W40 comfortably), and Lingang's worst month warmed by 1.0 K since 1971-2000. Lingshui shows how much the
depth matters: the 23 m cell next to the 61 m one has a 29.2 °C worst month, 4.2 K warmer.

Speed: decoding the grid takes about 110 ms and a full ranking about 36 ms in Node 24 on one core.

## What is new

I could not find an open tool that answers "where can seabed water cool compute" at all. The closest
projects:

- [not-vibhu/datacenter-geo](https://github.com/not-vibhu/datacenter-geo): land data-center site
  selection with 59 factors, air climate only, no water temperature at depth.
- [Sanket-prog45/sustainable-ai-data-center-cooling](https://github.com/Sanket-prog45/sustainable-ai-data-center-cooling)
  and [sharanankathi/bay-breeze-cooling](https://github.com/sharanankathi/bay-breeze-cooling): single-site
  seawater cooling studies.
- [mhmtkcn/piri](https://github.com/mhmtkcn/piri) and TeleGeography's map: where cables and data centers
  are, nothing about cooling.

seasite is global, uses seabed temperature by month from the World Ocean Atlas rather than SST, ties it
to the cooling classes vendors design to, adds a 1971-2000 baseline for warming, and is checked against
the sites that exist. The SST comparison above is the measured part of that claim.

YC lists compute at sea in its Fall 2026 requests for startups; this is the open data layer I wanted
for thinking about it.

## Limits

Read these before trusting a cell.

- 1° temperature on a 0.25° depth grid. Coastal 1° cells are often empty, so many shallow cells borrow a
  neighbour's column. Fjords, bays and estuaries are not resolved.
- Climatology, not weather. Marine heatwaves can push a single summer several kelvin above the monthly
  mean. Keep margin.
- No currents, waves, storms, seabed type, shipping lanes, fishing, protected areas, permits or grid
  power. Cable landing distance is the only connectivity term; landings marked TBD are excluded.
- "Approach" lumps the whole heat path (hull, heat pipes or heat exchanger) into one number.
- The deployment coordinates are my reading of the published descriptions, about 0.1° accurate.
- Only checked against three real sites. Nothing here was tested in the water.

## Rebuild the grid

```sh
./scripts/fetch.sh                                   # about 1.5 GB into data-raw/
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/build_grid.py               # writes data/grid.json, ~15 s
npm test
```

`data/inputs.sha256` has the hashes of the inputs used for the committed grid.

## Licence

Code: MIT. `data/grid.json` includes landing data adapted from TeleGeography's Submarine Cable Map
(© TeleGeography, submarinecablemap.com) and is CC BY-NC-SA 3.0; see [data/LICENSE.md](data/LICENSE.md).
