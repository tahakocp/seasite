#!/usr/bin/env node
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { decode, evaluate, rank, nearest, compareSources, CLASSES, DEFAULTS } from "../src/seasite.js";
import { SITES, siteCell } from "../src/sites.js";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const help = `usage: seasite [options]
  --class W17|W27|W32|W40|W45   cooling class (default ${DEFAULTS.cls})
  --approach K                  heat exchanger approach (default ${DEFAULTS.approach})
  --depth MIN-MAX               seabed depth band in m (default ${DEFAULTS.depthMin}-${DEFAULTS.depthMax})
  --landing KM                  max distance to a cable landing (default ${DEFAULTS.landingKm})
  --top N                       print N best cells (default 15)
  --at LAT,LON                  evaluate the cell nearest to a point
  --sites                       evaluate the known seabed deployments
  --compare                     feasible area: water at depth vs surface water
  --json                        machine-readable output`;

function args(argv) {
  const o = { top: 15 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === "--class") o.cls = v().toUpperCase();
    else if (a === "--approach") o.approach = Number(v());
    else if (a === "--depth") { const [x, y] = v().split("-").map(Number); o.depthMin = x; o.depthMax = y; }
    else if (a === "--landing") o.landingKm = Number(v());
    else if (a === "--top") o.top = Number(v());
    else if (a === "--at") { const [x, y] = v().split(",").map(Number); o.at = [x, y]; }
    else if (a === "--sites") o.sites = true;
    else if (a === "--compare") o.compare = true;
    else if (a === "--json") o.json = true;
    else if (a === "-h" || a === "--help") { console.log(help); process.exit(0); }
    else { console.error(`unknown option ${a}\n${help}`); process.exit(2); }
  }
  if (o.cls && !(o.cls in CLASSES)) { console.error(`unknown class ${o.cls}`); process.exit(2); }
  return o;
}

const o = args(process.argv.slice(2));
const gridPath = fileURLToPath(new URL("../data/grid.json", import.meta.url));
const cells = decode(JSON.parse(fs.readFileSync(gridPath, "utf8")));
const f1 = (x) => (x == null ? "-" : x.toFixed(1));

function line(c, e) {
  return `${c.lat.toFixed(2).padStart(7)} ${c.lon.toFixed(2).padStart(8)} ${String(c.depth).padStart(5)} m  ` +
    `worst ${f1(e.worst).padStart(5)} C (${MONTHS[e.worstMonth]})  headroom ${f1(e.headroom).padStart(5)} K  ` +
    `surface max ${f1(c.sstMax).padStart(5)} C  ${String(c.landingKm).padStart(4)} km to ${c.landing}`;
}

if (o.at || o.sites) {
  const list = o.sites
    ? SITES.map((s) => ({ name: s.name, cell: siteCell(cells, s, nearest) }))
    : [{ name: `${o.at[0]},${o.at[1]}`, cell: nearest(cells, o.at[0], o.at[1]) }];
  const rows = list.map(({ name, cell }) => ({ name, cell, ...evaluate(cell, { ...o, depthMin: 0, depthMax: 1e9, landingKm: 1e9 }) }));
  if (o.json) console.log(JSON.stringify(rows, null, 1));
  else for (const r of rows) {
    console.log(r.name);
    console.log("  " + line(r.cell, r));
    console.log(`  months within ${o.cls || DEFAULTS.cls}: ${r.monthsOk}/12, warming of worst month since 1971-2000: ${f1(r.warming)} K`);
    console.log("  " + r.cell.bottom.map((t, m) => `${MONTHS[m]} ${t.toFixed(1)}`).join("  "));
  }
} else if (o.compare) {
  const rows = Object.keys(CLASSES).map((cls) => ({ cls, ...compareSources(cells, { ...o, cls }) }));
  if (o.json) console.log(JSON.stringify(rows, null, 1));
  else for (const r of rows) {
    const gain = r.surfaceKm2 ? ((r.bottomKm2 / r.surfaceKm2 - 1) * 100).toFixed(0) + "%" : "n/a";
    console.log(`${r.cls}: water at depth ${(r.bottomKm2 / 1e6).toFixed(2)}M km2, surface water ${(r.surfaceKm2 / 1e6).toFixed(2)}M km2, +${gain}`);
  }
} else {
  const r = rank(cells, o);
  if (o.json) console.log(JSON.stringify(r.slice(0, o.top), null, 1));
  else {
    console.log(`${r.length} feasible cells of ${cells.length}`);
    for (const x of r.slice(0, o.top)) console.log(line(x.cell, x));
  }
}
