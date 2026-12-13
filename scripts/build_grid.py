"""Build data/grid.json from WOA23 monthly temperature, ETOPO1 depth and
submarine cable landing points. Inputs go in data-raw/ (see scripts/fetch.sh).

One record per 0.25 degree ocean cell with seabed depth 5..MAX_DEPTH m.
"""
import json, math, sys
from pathlib import Path
import numpy as np
import netCDF4 as nc

RAW = Path(sys.argv[1] if len(sys.argv) > 1 else "data-raw")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "data/grid.json")
MAX_DEPTH = 500
MIN_DEPTH = 5


def woa(period):
    """12 x depth x lat x lon array of t_an (NaN where no data)."""
    months = []
    for m in range(1, 13):
        d = nc.Dataset(RAW / f"woa23_{period}_t{m:02d}_01.nc")
        t = d["t_an"][0].filled(np.nan).astype(np.float32)
        depths = d["depth"][:].filled(np.nan)
        months.append(t)
    return np.stack(months), np.asarray(depths)


def column(t, depths, i, j, z):
    """Monthly temperature at depth z for WOA cell (i, j): deepest standard
    level <= z with data in all 12 months. Falls back to the nearest
    neighbouring cell (3x3, then 5x5) that has such a level."""
    best = None
    for r in (0, 1, 2):
        for di in range(-r, r + 1):
            for dj in range(-r, r + 1):
                if max(abs(di), abs(dj)) != r:
                    continue
                ii, jj = i + di, (j + dj) % 360
                if not 0 <= ii < 180:
                    continue
                col = t[:, :, ii, jj]
                ok = ~np.isnan(col).any(axis=0)
                lev = np.where(ok & (depths <= z + 1e-6))[0]
                if lev.size == 0:
                    continue
                k = lev.max()
                cand = (abs(di) + abs(dj), -depths[k], col[:, k], col[:, 0] if ok[0] else None, depths[k])
                if best is None or cand[:2] < best[:2]:
                    best = cand
        if best is not None:
            return best[2], best[3], best[4]
    return None, None, None


def main():
    t91, depths = woa("decav91C0")
    t71, _ = woa("decav71A0")
    e = nc.Dataset(RAW / "etopo_q.nc")
    alt = e["altitude"][:].filled(np.nan)
    lats = e["latitude"][:]
    lons = e["longitude"][:]

    land = json.load(open(RAW / "landing.json"))["features"]
    land = [f for f in land if not f["properties"].get("is_tbd")]
    lp = np.array([f["geometry"]["coordinates"] for f in land], dtype=np.float64)
    lp_names = [f["properties"]["name"] for f in land]
    lp_lat = np.radians(lp[:, 1]); lp_lon = np.radians(lp[:, 0])

    cells = []
    ii, jj = np.where((alt <= -MIN_DEPTH) & (alt >= -MAX_DEPTH))
    for a, b in zip(ii, jj):
        lat, lon, z = float(lats[a]), float(lons[b]), float(-alt[a, b])
        wi = min(179, int(math.floor(lat + 90)))
        wj = min(359, int(math.floor(lon + 180)))
        bot, sur, used = column(t91, depths, wi, wj, z)
        if bot is None:
            continue
        bot71, _, used71 = column(t71, depths, wi, wj, z)
        la, lo = math.radians(lat), math.radians(lon)
        h = np.sin((lp_lat - la) / 2) ** 2 + math.cos(la) * np.cos(lp_lat) * np.sin((lp_lon - lo) / 2) ** 2
        dkm = 2 * 6371.0 * np.arcsin(np.sqrt(h))
        k = int(dkm.argmin())
        cells.append([
            round(lat, 3), round(lon, 3), int(round(z)), int(used),
            [int(round(v * 10)) for v in bot],
            int(round(np.nanmax(sur) * 10)) if sur is not None else None,
            int(round(np.nanmin(sur) * 10)) if sur is not None else None,
            int(round(np.nanmax(bot71) * 10)) if bot71 is not None and used71 == used else None,
            int(round(dkm[k])), k,
        ])
    # 0.5 degree land mask for the map, rows north to south, "1" = land.
    a2 = alt.reshape(360, 2, 720, 2)
    landmask = (np.nanmax(a2, axis=(1, 3)) > 0)[::-1]
    out = {
        "land05": "".join("1" if v else "0" for v in landmask.ravel()),
        "fields": ["lat", "lon", "depth_m", "woa_level_m", "bottom_t_x10_by_month_1991_2020",
                   "sst_max_x10_1991_2020", "sst_min_x10_1991_2020", "bottom_max_x10_1971_2000", "landing_km", "landing_idx"],
        "landings": lp_names,
        "sources": {
            "temperature": "NOAA World Ocean Atlas 2023, t_an, 1.00 deg, monthly, decav91C0 and decav71A0",
            "depth": "ETOPO1 (NOAA), sampled every 15 arc-min via ERDDAP etopo180",
            "landings": "TeleGeography submarinecablemap.com landing-point-geo.json",
        },
        "cells": cells,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(len(cells), "cells", OUT.stat().st_size // 1024, "KiB")


if __name__ == "__main__":
    main()
