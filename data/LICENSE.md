# Data licence

`grid.json` combines three sources:

- NOAA World Ocean Atlas 2023 temperature (US government work, public).
- ETOPO1 depth, NOAA (free to use and redistribute).
- Cable landing names and the distances to them, adapted from TeleGeography's
  Submarine Cable Map, © TeleGeography, submarinecablemap.com, licensed
  CC BY-NC-SA 3.0.

Because of the last part, `grid.json` is shared under
[CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/), not MIT.
The code in this repository is MIT. For commercial use, rebuild the grid with
`scripts/build_grid.py` against landing data you are licensed to use.

`inputs.sha256` lists the exact input files the committed grid was built from.
