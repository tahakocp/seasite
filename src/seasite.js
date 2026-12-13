// Siting model for seawater-cooled compute. Pure functions, no I/O,
// shared by the CLI, the tests and the browser page.

// ASHRAE TC 9.9 (2021) liquid cooling classes: upper limit of the
// facility water supply temperature, in degrees C.
export const CLASSES = { W17: 17, W27: 27, W32: 32, W40: 40, W45: 45 };

export const DEFAULTS = {
  cls: "W32",
  approach: 4, // K between seawater and facility water across the heat exchanger
  depthMin: 10,
  depthMax: 200,
  landingKm: 100,
  noIce: true,
};

// Surface water this cold in the coldest month means sea ice is likely
// (fresher polar water freezes near -1 C).
export const ICE_SST = -1.0;

const CELL_DEG = 0.25;
const KM_PER_DEG = 111.32;

export function decode(grid) {
  return grid.cells.map((c) => ({
    lat: c[0],
    lon: c[1],
    depth: c[2],
    level: c[3],
    bottom: c[4].map((v) => v / 10),
    sstMax: c[5] == null ? null : c[5] / 10,
    sstMin: c[6] == null ? null : c[6] / 10,
    bottomMax71: c[7] == null ? null : c[7] / 10,
    landingKm: c[8],
    landing: grid.landings[c[9]],
  }));
}

export function areaKm2(cell) {
  const side = CELL_DEG * KM_PER_DEG;
  return side * side * Math.cos((cell.lat * Math.PI) / 180);
}

// Evaluate one cell. `source` picks which water temperature feeds the heat
// exchanger: "bottom" (water at the pod's depth) or "surface" (SST, what
// most siting studies use).
export function evaluate(cell, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const limit = CLASSES[o.cls];
  if (limit === undefined) throw new Error(`unknown class ${o.cls}`);
  let worst = -Infinity;
  let worstMonth = 0;
  cell.bottom.forEach((t, m) => {
    if (t > worst) { worst = t; worstMonth = m; }
  });
  const water = o.source === "surface" ? cell.sstMax : worst;
  const supply = water + o.approach;
  const headroom = limit - supply;
  const monthsOk = cell.bottom.filter((t) => t + o.approach <= limit).length;
  const ice = cell.sstMin != null && cell.sstMin <= ICE_SST;
  const inDepth = cell.depth >= o.depthMin && cell.depth <= o.depthMax;
  const nearLanding = cell.landingKm <= o.landingKm;
  return {
    worst,
    worstMonth,
    supply,
    headroom,
    monthsOk,
    surfaceGain: cell.sstMax == null ? null : cell.sstMax - worst,
    warming: cell.bottomMax71 == null ? null : worst - cell.bottomMax71,
    ice,
    inDepth,
    nearLanding,
    feasible: inDepth && nearLanding && headroom >= 0 && !(o.noIce && ice),
  };
}

// Feasible cells, best first: most thermal headroom, then shortest cable run.
export function rank(cells, opts = {}) {
  const out = [];
  for (const c of cells) {
    const e = evaluate(c, opts);
    if (e.feasible) out.push({ cell: c, ...e });
  }
  out.sort((a, b) => b.headroom - a.headroom || a.cell.landingKm - b.cell.landingKm);
  return out;
}

export function nearest(cells, lat, lon) {
  let best = null;
  let bd = Infinity;
  const cl = Math.cos((lat * Math.PI) / 180);
  for (const c of cells) {
    let dl = Math.abs(c.lon - lon);
    if (dl > 180) dl = 360 - dl;
    const d = (c.lat - lat) ** 2 + (dl * cl) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

// Feasible area under bottom-water vs surface-water sizing.
export function compareSources(cells, opts = {}) {
  let bottom = 0, surface = 0, both = 0, nb = 0, ns = 0;
  for (const c of cells) {
    if (c.sstMax == null) continue;
    const b = evaluate(c, { ...opts, source: "bottom" }).feasible;
    const s = evaluate(c, { ...opts, source: "surface" }).feasible;
    const a = areaKm2(c);
    if (b) { bottom += a; nb++; }
    if (s) { surface += a; ns++; }
    if (b && s) both += a;
  }
  return { bottomKm2: bottom, surfaceKm2: surface, bothKm2: both, bottomCells: nb, surfaceCells: ns };
}

export function median(xs) {
  const s = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
