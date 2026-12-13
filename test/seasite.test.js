import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decode, evaluate, rank, nearest, compareSources, areaKm2, CLASSES } from "../src/seasite.js";
import { SITES, siteCell } from "../src/sites.js";

const flat = (t, extra = {}) => ({
  lat: 0, lon: 0, depth: 50, level: 50, bottom: Array(12).fill(t),
  sstMax: t + 3, sstMin: t, bottomMax71: t - 0.5, landingKm: 20, landing: "x", ...extra,
});

test("headroom is class limit minus worst month plus approach", () => {
  const c = flat(20);
  c.bottom[7] = 24;
  const e = evaluate(c, { cls: "W32", approach: 4 });
  assert.equal(e.worst, 24);
  assert.equal(e.worstMonth, 7);
  assert.equal(e.headroom, 4);
  assert.equal(e.monthsOk, 12);
  assert.ok(e.feasible);
  assert.equal(evaluate(c, { cls: "W27", approach: 4 }).monthsOk, 11);
  assert.ok(!evaluate(c, { cls: "W27", approach: 4 }).feasible);
});

test("surface source uses the warmest surface month", () => {
  const c = flat(22); // sstMax 25
  assert.ok(evaluate(c, { cls: "W27", approach: 4 }).feasible);
  assert.ok(!evaluate(c, { cls: "W27", approach: 4, source: "surface" }).feasible);
  assert.equal(evaluate(c).surfaceGain, 3);
});

test("depth band, landing distance and ice gate feasibility", () => {
  assert.ok(!evaluate(flat(10, { depth: 300 })).feasible);
  assert.ok(!evaluate(flat(10, { landingKm: 500 })).feasible);
  assert.ok(!evaluate(flat(-1.2, { sstMin: -1.6 })).feasible);
  assert.ok(evaluate(flat(-1.2, { sstMin: -1.6 }), { noIce: false }).feasible);
  assert.throws(() => evaluate(flat(10), { cls: "W99" }));
});

test("rank orders by headroom then cable distance", () => {
  const cells = [flat(15, { landingKm: 80 }), flat(10), flat(15, { landingKm: 10 }), flat(40)];
  const r = rank(cells);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.cell.landingKm), [20, 10, 80]);
});

test("cell area shrinks with latitude", () => {
  assert.ok(Math.abs(areaKm2({ lat: 0 }) - 774.5) < 1);
  assert.ok(Math.abs(areaKm2({ lat: 60 }) - 387.2) < 1);
});

const grid = JSON.parse(fs.readFileSync(new URL("../data/grid.json", import.meta.url)));
const cells = decode(grid);

test("grid is complete and in range", () => {
  assert.ok(cells.length > 80000);
  for (const c of cells) {
    assert.equal(c.bottom.length, 12);
    assert.ok(c.depth >= 5 && c.depth <= 500);
    assert.ok(c.level <= c.depth + 1);
    for (const t of c.bottom) assert.ok(t > -3 && t < 36, `${t} at ${c.lat},${c.lon}`);
    assert.ok(c.landingKm >= 0 && c.landingKm < 5000);
  }
});

test("water at depth never qualifies less area than surface water", () => {
  for (const cls of Object.keys(CLASSES)) {
    const r = compareSources(cells, { cls });
    assert.ok(r.bottomKm2 >= r.surfaceKm2 - 1e-6, cls);
  }
});

test("known deployments land on shallow shelf cells near a landing", () => {
  for (const s of SITES) {
    const c = siteCell(cells, s, nearest);
    assert.ok(Math.abs(c.lat - s.lat) < 0.5 && Math.abs(c.lon - s.lon) < 0.5, s.name);
    assert.ok(c.landingKm < 60, s.name);
  }
  const orkney = siteCell(cells, SITES[0], nearest);
  assert.ok(evaluate(orkney, { cls: "W17" }).worst < 14);
});
