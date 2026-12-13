// Seabed compute deployments with public locations. Coordinates are my
// reading of the published descriptions (about 0.1 degree); depths are the
// ones given in the sources.
export const SITES = [
  {
    name: "Natick Northern Isles, Billia Croo, Orkney (Microsoft, 2018-2020)",
    lat: 58.97, lon: -3.37, depth: 36,
    src: "https://www.emec.org.uk/press-release-naval-group-deploy-microsoft-underwater-data-centre-at-emec/",
  },
  {
    name: "Lingshui, Hainan (Highlander/HiCloud, 2023)",
    lat: 18.4, lon: 110.1, depth: 35,
    src: "http://en.people.cn/n3/2024/0119/c90000-20124209.html",
  },
  {
    name: "Lingang offshore wind farm, Shanghai (HiCloud, 2025)",
    lat: 30.85, lon: 122.08, depth: 10,
    src: "https://www.marineinsight.com/worlds-first-offshore-wind-powered-underwater-data-center-begins-operations-off-shanghai/",
  },
];

// Nearest cell whose depth is within `tol` metres of the site depth.
export function siteCell(cells, site, nearest, tol = 15) {
  const pool = cells.filter((c) => Math.abs(c.depth - site.depth) <= tol &&
    Math.abs(c.lat - site.lat) < 2 && Math.abs(c.lon - site.lon) < 2);
  return nearest(pool.length ? pool : cells, site.lat, site.lon);
}
