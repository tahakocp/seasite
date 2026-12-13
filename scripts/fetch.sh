#!/bin/sh
# Download the inputs for scripts/build_grid.py into data-raw/ (about 1.5 GB).
set -eu
mkdir -p data-raw && cd data-raw
WOA=https://www.ncei.noaa.gov/data/oceans/woa/WOA23/DATA/temperature/netcdf
for p in decav91C0 decav71A0; do
  for m in 01 02 03 04 05 06 07 08 09 10 11 12; do
    curl -fsSL -o "woa23_${p}_t${m}_01.nc" "$WOA/$p/1.00/woa23_${p}_t${m}_01.nc"
  done
done
curl -fsSL -o etopo_q.nc "https://upwell.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(-89.875):15:(89.875)%5D%5B(-179.875):15:(179.875)%5D"
curl -fsSL -o landing.json https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json
