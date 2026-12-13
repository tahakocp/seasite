import { decode, evaluate, rank, nearest, compareSources, areaKm2 } from "./src/seasite.js";
import { SITES, siteCell } from "./src/sites.js";

const $ = (id) => document.getElementById(id);
const canvas = $("map");
const ctx = canvas.getContext("2d");
const MONTHS = "JFMAMJJASOND";
let cells = [];
let land = "";
let selected = null;

const x = (lon) => ((lon + 180) / 360) * canvas.width;
const y = (lat) => ((90 - lat) / 180) * canvas.height;

function opts() {
  return {
    cls: $("cls").value,
    approach: +$("approach").value,
    depthMin: +$("dmin").value,
    depthMax: +$("dmax").value,
    landingKm: +$("land").value,
    source: $("surface").checked ? "surface" : "bottom",
  };
}

function color(h) {
  const t = Math.max(0, Math.min(1, h / 20));
  const stops = [[242, 193, 78], [59, 178, 115], [42, 125, 225]];
  const k = t < 0.5 ? 0 : 1, f = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  return stops[k].map((v, i) => Math.round(v + (stops[k + 1][i] - v) * f));
}

function draw() {
  const o = opts();
  for (const [id, v] of [["approachV", o.approach], ["dminV", o.depthMin], ["dmaxV", o.depthMax], ["landV", o.landingKm]]) $(id).textContent = v;
  ctx.fillStyle = "#05090e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1a2530";
  for (let r = 0; r < 360; r++) {
    for (let k = 0; k < 720; k++) if (land[r * 720 + k] === "1") ctx.fillRect(k * 2, r * 2, 2, 2);
  }
  let area = 0, n = 0;
  const ok = [];
  ctx.fillStyle = "#3a4d5e";
  for (const c of cells) {
    const e = evaluate(c, o);
    if (e.feasible) { area += areaKm2(c); n++; ok.push([c, e]); }
    else ctx.fillRect(x(c.lon) - 1, y(c.lat) - 1, 2, 2);
  }
  ok.sort((a, b) => a[1].headroom - b[1].headroom);
  for (const [c, e] of ok) {
    ctx.fillStyle = `rgb(${color(e.headroom).join(",")})`;
    ctx.fillRect(x(c.lon) - 1.5, y(c.lat) - 1.5, 3, 3);
  }
  ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 2;
  for (const s of SITES) { ctx.beginPath(); ctx.arc(x(s.lon), y(s.lat), 7, 0, 7); ctx.stroke(); }
  if (selected) { ctx.strokeStyle = "#fff"; ctx.strokeRect(x(selected.lon) - 4, y(selected.lat) - 4, 9, 9); }
  const cmp = compareSources(cells, { ...o, source: undefined });
  $("stats").textContent = `${n.toLocaleString()} cells, ${(area / 1e6).toFixed(2)}M km² feasible. ` +
    `Sizing with water at depth instead of surface water: ${(cmp.bottomKm2 / 1e6).toFixed(2)}M vs ${(cmp.surfaceKm2 / 1e6).toFixed(2)}M km².`;
  const top = rank(cells, o).slice(0, 12);
  $("top").innerHTML = "";
  for (const r of top) {
    const li = document.createElement("li");
    li.textContent = `${r.cell.lat.toFixed(2)}, ${r.cell.lon.toFixed(2)} · ${r.cell.depth} m · ${r.headroom.toFixed(1)} K · ${r.cell.landing}`;
    li.onclick = () => show(r.cell);
    $("top").append(li);
  }
  if (selected) show(selected, false);
}

function spark(vals, limit) {
  const lo = Math.min(...vals, limit) - 1, hi = Math.max(...vals, limit) + 1;
  const sy = (v) => 75 - ((v - lo) / (hi - lo)) * 70;
  const pts = vals.map((v, m) => `${10 + m * 24},${sy(v).toFixed(1)}`).join(" ");
  const labels = vals.map((_, m) => `<text x="${6 + m * 24}" y="80" font-size="8" fill="#7d8f9e">${MONTHS[m]}</text>`).join("");
  return `<svg viewBox="0 0 280 82"><line x1="0" x2="280" y1="${sy(limit)}" y2="${sy(limit)}" stroke="#ff5d73" stroke-dasharray="3 3"/>` +
    `<polyline points="${pts}" fill="none" stroke="#7cc4ff" stroke-width="2"/>${labels}</svg>`;
}

function show(c, redraw = true) {
  selected = c;
  const o = opts();
  const e = evaluate(c, o);
  const limit = { W17: 17, W27: 27, W32: 32, W40: 40, W45: 45 }[o.cls] - o.approach;
  $("detail").innerHTML = `<h3>${c.lat.toFixed(2)}, ${c.lon.toFixed(2)} · seabed ${c.depth} m (WOA level ${c.level} m)</h3>
    Warmest month ${e.worst.toFixed(1)} °C at depth, surface max ${c.sstMax?.toFixed(1) ?? "-"} °C.<br>
    ${o.cls} headroom ${e.headroom.toFixed(1)} K, ${e.monthsOk}/12 months within class.<br>
    Warmest month vs 1971-2000: ${e.warming == null ? "-" : (e.warming >= 0 ? "+" : "") + e.warming.toFixed(1) + " K"}.<br>
    ${c.landingKm} km to ${c.landing}${e.ice ? "<br>Sea ice likely in winter." : ""}
    ${spark(c.bottom, limit)}`;
  if (redraw) draw();
}

canvas.addEventListener("click", (ev) => {
  const r = canvas.getBoundingClientRect();
  const lon = ((ev.clientX - r.left) / r.width) * 360 - 180;
  const lat = 90 - ((ev.clientY - r.top) / r.height) * 180;
  show(nearest(cells, lat, lon));
});
for (const id of ["cls", "approach", "dmin", "dmax", "land", "surface"]) $(id).addEventListener("input", () => draw());

const grid = await (await fetch("data/grid.json")).json();
cells = decode(grid);
land = grid.land05;
const q = new URLSearchParams(location.search);
if (q.has("cls")) $("cls").value = q.get("cls");
selected = siteCell(cells, SITES[0]);
draw();
